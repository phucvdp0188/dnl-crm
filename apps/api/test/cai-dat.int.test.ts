import { cong_ngay, MA_QUYEN, ngay_viet_nam } from '@dnl/domain';
import { asc, like } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, danhMuc } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  // Dòng do ETL nạp, chiếm mã đầu tiên của bộ đếm; một dòng không đọc được ngày.
  await w.tdb.db.insert(danhMuc).values([
    { code: 'DM0001', nhom: 'NgayLe', giaTri: '2/9/2027' },
    { code: 'DM9001', nhom: 'NgayLe', giaTri: 'Tết âm lịch' },
  ]);
});
afterAll(async () => {
  await w.close();
});

const thang = ngay_viet_nam().slice(0, 7);
const thangTruoc = cong_ngay(`${thang}-01`, -1).slice(0, 7);
const thangSau = cong_ngay(`${thang}-28`, 7).slice(0, 7);

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const problem = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};
const nhatKy = async (tienTo: string) =>
  w.tdb.db
    .select()
    .from(auditLog)
    .where(like(auditLog.action, `${tienTo}.%`))
    .orderBy(asc(auditLog.at));

describe('quyền của màn cài đặt', () => {
  it('chỉ CAIDAT được ghi; khách và nhà cung cấp không đọc được', async () => {
    const ghi = [
      ['POST', '/v1/holidays'],
      ['POST', '/v1/approval-workflows'],
      ['GET', '/v1/work-board/config'],
      ['PUT', `/v1/work-board/config/${thang}`],
      ['GET', '/v1/permission-matrix'],
    ] as const;
    for (const who of ['QL', 'TN1', 'NV1', 'KHA', 'NCC']) {
      for (const [m, url] of ghi) problem(await w.call(who, m, url, { body: {} }), 403);
    }
    for (const url of ['/v1/holidays', '/v1/approval-workflows']) {
      ok(await w.call('NV1', 'GET', url));
      problem(await w.call('KHA', 'GET', url), 403);
      problem(await w.call('NCC', 'GET', url), 403);
      problem(await w.call(null, 'GET', url), 401);
    }
  });
});

describe('ngày nghỉ', () => {
  it('thêm, sửa, xóa có If-Match, chặn trùng và ghi nhật ký', async () => {
    const tao = await w.call('AD', 'POST', '/v1/holidays', {
      body: { ngay: '2027-04-30', mo_ta: 'Giải phóng miền Nam' },
    });
    expectSchema('Holiday', tao, 201);
    expect(tao.body.code).toBe('DM0002');

    problem(
      await w.call('AD', 'POST', '/v1/holidays', { body: { ngay: '2027-09-02' } }),
      409,
      'trung_ngay_le',
    );

    const ds = await w.call('NV1', 'GET', '/v1/holidays?nam=2027');
    expectSchema('HolidayList', ds, 200);
    expect(ds.body.rows.map((r: { ngay: string | null }) => r.ngay)).toEqual([
      null,
      '2027-04-30',
      '2027-09-02',
    ]);
    const khac = ok(await w.call('NV1', 'GET', '/v1/holidays?nam=2026'));
    expect(khac.rows.map((r: { gia_tri: string }) => r.gia_tri)).toEqual(['Tết âm lịch']);

    const url = `/v1/holidays/${tao.body.id}`;
    problem(await w.call('AD', 'PATCH', url, { body: { ngay: '2027-05-01' } }), 428);
    problem(
      await w.call('AD', 'PATCH', url, { body: { ngay: '2027-09-02' }, version: 1 }),
      409,
      'trung_ngay_le',
    );
    const sua = ok(await w.call('AD', 'PATCH', url, { body: { ngay: '2027-05-01' }, version: 1 }));
    expect(sua).toMatchObject({ ngay: '2027-05-01', mo_ta: 'Giải phóng miền Nam', version: 2 });
    problem(await w.call('AD', 'PATCH', url, { body: {}, version: 1 }), 409, 'version_conflict');

    // Lịch nghĩa vụ dùng ngay danh sách mới.
    const lich = ok(await w.call('NV1', 'GET', '/v1/compliance-calendar?nam=2027'));
    expect(lich.ngay_le).toEqual(['2027-05-01', '2027-09-02']);

    expect((await w.call('AD', 'DELETE', url, { version: 2 })).status).toBe(204);
    problem(await w.call('AD', 'DELETE', url, { version: 3 }), 404);

    const log = await nhatKy('ngay_le');
    expect(log.map((l) => l.action)).toEqual(['ngay_le.tao', 'ngay_le.sua', 'ngay_le.xoa']);
    expect(log[1]).toMatchObject({
      actorName: 'ad',
      before: { giaTri: '2027-04-30' },
      after: { giaTri: '2027-05-01' },
    });
  });
});

describe('quy trình duyệt', () => {
  const body = {
    loai_bc: 'Tờ khai GTGT',
    tinh_trang_ps: 'tat_ca',
    duyet_tn: true,
    duyet_gd: false,
    duyet_kh: true,
    xac_nhan_sau_nop: false,
    nop_cq: true,
    cho_chap_nhan: true,
    bat_buoc_file: true,
  };

  it('thêm, sửa, xóa; chặn bộ cờ sai và dòng trùng', async () => {
    const post = (b: object) => w.call('AD', 'POST', '/v1/approval-workflows', { body: b });
    problem(await post({ ...body, duyet_tn: false }), 400, 'thieu_cap_truong_nhom');
    problem(await post({ ...body, nop_cq: false }), 400, 'cho_chap_nhan_khong_nop');
    problem(await post({ ...body, tinh_trang_ps: 'la' }), 400, 'validation');

    const tao = await post(body);
    expectSchema('ApprovalWorkflow', tao, 201);
    expect(tao.body).toMatchObject({ code: 'QT001', ky: null, ghi_chu: null });
    problem(await post(body), 409, 'trung_quy_trinh');
    const rieng = ok(await post({ ...body, tinh_trang_ps: 'khong_phat_sinh' }), 201);

    const url = `/v1/approval-workflows/${rieng.id}`;
    problem(
      await w.call('AD', 'PATCH', url, { body: { tinh_trang_ps: 'tat_ca' }, version: 1 }),
      409,
      'trung_quy_trinh',
    );
    problem(
      await w.call('AD', 'PATCH', url, { body: { nop_cq: false }, version: 1 }),
      400,
      'cho_chap_nhan_khong_nop',
    );
    const sua = await w.call('AD', 'PATCH', url, {
      body: { duyet_gd: true, ky: 'thang' },
      version: 1,
    });
    expectSchema('ApprovalWorkflow', sua, 200);
    expect(sua.body).toMatchObject({ duyet_gd: true, ky: 'thang', version: 2 });
    problem(await w.call('AD', 'DELETE', url, { version: 1 }), 409, 'version_conflict');
    expect((await w.call('AD', 'DELETE', url, { version: 2 })).status).toBe(204);

    const ds = await w.call('NV1', 'GET', '/v1/approval-workflows');
    expectSchema('ApprovalWorkflowList', ds, 200);
    expect(ds.body.rows).toHaveLength(1);
    expect(ds.body.loai_bc).toEqual(['Tờ khai GTGT']);
    expect(ds.body.mac_dinh).toMatchObject({ duyet_tn: true, nop_cq: false });

    const log = await nhatKy('quy_trinh_duyet');
    expect(log.map((l) => l.action)).toEqual([
      'quy_trinh_duyet.tao',
      'quy_trinh_duyet.tao',
      'quy_trinh_duyet.sua',
      'quy_trinh_duyet.xoa',
    ]);
  });
});

describe('cột Bảng việc', () => {
  type Cot = { id: string; ten: string; loai?: string; mau: string[] };
  const doc = async (ky = thang) => {
    const r = await w.call('AD', 'GET', `/v1/work-board/config?ky=${ky}`);
    expectSchema('WorkBoardConfig', r, 200);
    return r;
  };
  /** Cấu hình đọc được → body gửi lại. */
  const thanBody = (c: { w_cl: number; nhom: unknown[]; cot: Cot[] }) => ({
    w_cl: c.w_cl,
    nhom: c.nhom,
    cot: c.cot.map((x) => ({ ...x, loai: undefined })),
  });
  const luu = (ky: string, body: object, version: number) =>
    w.call('AD', 'PUT', `/v1/work-board/config/${ky}`, { body, version });

  it('lưu từ tháng hiện tại, giữ tháng đã qua, có If-Match và nhật ký', async () => {
    const mau = ok(
      await w.call('AD', 'POST', '/v1/task-templates', {
        body: { ten_viec: 'Rà soát hợp đồng lao động', chu_ky: 'thang', han_ngay: 20 },
      }),
      201,
    );
    const dau = await doc();
    expect(dau.body).toMatchObject({ tu_ky: null, version: 1, sua_tu_ky: thang, cac_ban: [] });
    expect(dau.headers.etag).toBe('"1"');

    const body = thanBody(dau.body);
    // Mẫu mới được tự gom vào một cột; đổi tên cột đó và tắt cột thông báo nợ.
    const cot = body.cot.find((x) => x.mau.includes(mau.code))!;
    cot.ten = 'Hợp đồng lao động';
    Object.assign(
      body.cot.find((x) => x.id === 'tb')!,
      { bat: false },
    );

    problem(await luu(thangTruoc, body, 1), 400, 'ky_da_qua');
    problem(await luu(thang, { ...body, w_cl: body.w_cl + 5 }, 1), 400, 'tong_trong_so');
    problem(
      await luu(thang, { ...body, cot: body.cot.filter((x) => x.id !== 'ps') }, 1),
      400,
      'thieu_cot_goc',
    );
    problem(await luu('2026-13', body, 1), 404);

    const moi = await luu(thang, body, 1);
    expectSchema('WorkBoardConfig', moi, 200);
    expect(moi.body).toMatchObject({ tu_ky: thang, version: 2 });
    expect(moi.body.cac_ban).toEqual([
      expect.objectContaining({ tu_ky: thang, ten_nguoi_tao: 'Người dùng ad' }),
    ]);
    problem(await luu(thang, body, 1), 409, 'version_conflict');

    expect((await doc(thangTruoc)).body).toMatchObject({ tu_ky: null, version: 1 });
    expect((await doc(thangSau)).body).toMatchObject({ tu_ky: thang, version: 2 });

    // Bảng việc tháng hiện tại dùng cột mới.
    const bang = ok(await w.call('NV1', 'GET', `/v1/work-board?ky=${thang}`));
    const ten = JSON.stringify(bang);
    expect(ten).toContain('Hợp đồng lao động');
    expect(ten).not.toContain('Thông báo nợ');

    // Bản có hiệu lực từ tháng sau tách khỏi bản tháng này.
    const sau = thanBody(moi.body);
    sau.cot.find((x) => x.mau.includes(mau.code))!.ten = 'HĐLĐ';
    expect(ok(await luu(thangSau, sau, 2))).toMatchObject({ tu_ky: thangSau, version: 3 });
    expect((await doc(thang)).body.version).toBe(2);

    // Sửa lại bản của tháng này: phiên bản tăng trên cả bảng.
    expect(ok(await luu(thang, body, 2))).toMatchObject({ tu_ky: thang, version: 4 });

    const log = await nhatKy('cau_hinh_bang_viec');
    expect(log).toHaveLength(3);
    expect(log[0]).toMatchObject({
      actorName: 'ad',
      before: { tu_ky: null },
      after: { tu_ky: thang },
    });
  });
});

describe('ma trận quyền', () => {
  it('trả vai trò và quyền đang dùng', async () => {
    const r = await w.call('AD', 'GET', '/v1/permission-matrix');
    expectSchema('PermissionMatrix', r, 200);
    expect(r.body.vai_tro.map((v: { ma: string }) => v.ma)).toEqual([
      'NV',
      'TN',
      'QL',
      'AD',
      'KH',
      'NCC',
    ]);
    expect(r.body.quyen.map((q: { ma: string }) => q.ma)).toEqual([...MA_QUYEN]);
    expect(r.body.quyen.find((q: { ma: string }) => q.ma === 'CAIDAT').vai_tro).toEqual(['AD']);
  });
});
