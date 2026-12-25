/** Báo cáo công việc (menu 25) và bàn giao (menu 26), K23. NV1, NV2, KE → TN1 → QL; NV3 → TN2. */
import { randomUUID } from 'node:crypto';
import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chayHangNgay } from '../src/jobs/daily.js';
import { baoCao, congViec, khachHang, khDichVu, thongBao, users } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

let w: CrmWorld;
const homNay = ngay_viet_nam();
const thang = homNay.slice(0, 7);
/** Id việc theo mã. */
const viec: Record<string, string> = {};

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const hopLe = (ten: string, r: Res, status = 200) => {
  expectSchema(ten, r, status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

const themViec = async (code: string, them: Partial<typeof congViec.$inferInsert>) => {
  const [row] = await w.tdb.db
    .insert(congViec)
    .values({
      code,
      tieuDe: `Việc ${code}`,
      trangThai: 'dang_lam',
      createdAt: new Date(),
      ...them,
    })
    .returning();
  viec[code] = row!.id;
};
const docViec = async (code: string) =>
  (await w.tdb.db.select().from(congViec).where(eq(congViec.id, viec[code]!)))[0]!;
const docKhach = async (id: string) =>
  (await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, id)))[0]!;

beforeAll(async () => {
  w = await createCrmWorld(TEST_S3_ENV);
  // PATCH của các route này cũng là lệnh idempotent (như `/v1/requests`).
  const goc = w.call;
  w.call = (who, method, url, opts = {}) =>
    goc(who, method, url, {
      ...opts,
      ...(method === 'PATCH' ? { headers: { 'idempotency-key': randomUUID() } } : {}),
    });
  await themViec('CV900001', { nguoiThucHien: w.id.NV1, khachHangId: w.kh.K1 });
  await themViec('CV900002', { nguoiThucHien: w.id.NV2, nguoiPhoiHop: [w.id.NV1!] });
  await themViec('CV900003', { nguoiThucHien: w.id.NV2, nguoiGiamSat: w.id.NV1 });
  await w.tdb.db.insert(baoCao).values({
    code: 'BC900001',
    khachHangId: w.kh.K1,
    loaiBc: 'Tờ khai thử',
    ky: '2026-01',
    nguoiLap: w.id.NV1,
    trangThai: 'cho_tn_duyet',
    canDuyetGd: false,
    canDuyetKh: false,
    canXacNhan: false,
    canNopCq: false,
    canChapNhan: false,
  });
});

afterAll(async () => {
  await w.close();
});

describe('báo cáo công việc', () => {
  let id = '';
  let version = 0;

  const tao = (who: string, them: object = {}) =>
    w.call(who, 'POST', '/v1/staff-reports', { body: { loai_ky: 'thang', ky: thang, ...them } });

  it('lập, chụp số; một người một kỳ một báo cáo; ngoài nhóm không thấy', async () => {
    hopLe('StaffReportPeriods', await w.call('NV1', 'GET', '/v1/staff-reports/periods'));
    const r = hopLe('StaffReport', await tao('NV1'), 201);
    id = r.id;
    version = r.version;
    expect(r.nguoi_nhan).toBe(w.id.TN1);
    expect(r.so_lieu.cong_viec).toMatchObject({ dang_mo: 1, phoi_hop: 1, hoan_thanh: 0 });
    loi(await tao('NV1'), 409, 'da_co_bao_cao');
    loi(await tao('NV1', { nhan_vien_id: w.id.NV2 }), 403);
    loi(await tao('TN1', { nhan_vien_id: w.id.NV3 }), 403, 'out_of_scope');
    loi(await w.call('NV2', 'GET', `/v1/staff-reports/${id}`), 404);
    loi(await w.call('TN2', 'GET', `/v1/staff-reports/${id}`), 404);
    loi(await w.call('KHA', 'GET', '/v1/staff-reports'), 403);
    hopLe('StaffReportList', await w.call('TN1', 'GET', '/v1/staff-reports'));
  });

  it('gửi phải có kết quả và người nhận khác mình', async () => {
    loi(
      await w.call('NV1', 'POST', `/v1/staff-reports/${id}:send`, { body: {}, version }),
      400,
      'thieu_ket_qua',
    );
    loi(
      await w.call('NV1', 'POST', `/v1/staff-reports/${id}:send`, {
        body: { ket_qua: 'x', nguoi_nhan: w.id.NV1 },
        version,
      }),
      400,
    );
    const r = hopLe(
      'StaffReport',
      await w.call('NV1', 'POST', `/v1/staff-reports/${id}:send`, {
        body: { ket_qua: 'Đã xong hồ sơ' },
        version,
      }),
    );
    expect(r.trang_thai).toBe('da_gui');
    version = r.version;
    const tb = await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.TN1!));
    expect(tb.filter((t) => t.link === `/staff-reports/${id}`)).toHaveLength(1);
  });

  it('việc đổi sau khi gửi thì số đã chụp không đổi; không sửa, không làm mới, không xóa', async () => {
    const truoc = ok(await w.call('NV1', 'GET', `/v1/staff-reports/${id}`));
    await w.tdb.db
      .update(congViec)
      .set({ trangThai: 'hoan_thanh', ngayHoanThanh: homNay })
      .where(eq(congViec.id, viec.CV900001!));
    const sau = ok(await w.call('NV1', 'GET', `/v1/staff-reports/${id}`));
    expect(sau.so_lieu).toEqual(truoc.so_lieu);
    loi(
      await w.call('NV1', 'PATCH', `/v1/staff-reports/${id}`, { body: { ket_qua: 'y' }, version }),
      409,
      'da_gui',
    );
    loi(await w.call('NV1', 'POST', `/v1/staff-reports/${id}:refresh`, { version }), 409, 'da_gui');
    loi(await w.call('NV1', 'DELETE', `/v1/staff-reports/${id}`, { version }), 409);
  });

  it('nhận xét: cần BCNV_XEM, không tự nhận xét', async () => {
    const body = { nhan_xet: 'Tốt' };
    const goi = (who: string) =>
      w.call(who, 'POST', `/v1/staff-reports/${id}:review`, { body, version });
    loi(await goi('NV1'), 403);
    const r = hopLe('StaffReport', await goi('TN1'));
    expect([r.trang_thai, r.nhan_xet]).toEqual(['da_xem', 'Tốt']);
    version = r.version;
    const pdf = await w.app.inject({
      method: 'GET',
      url: `/v1/staff-reports/${id}/pdf`,
      headers: { authorization: `Bearer ${w.token.NV1}` },
    });
    expect([pdf.statusCode, pdf.headers['content-type']]).toEqual([200, 'application/pdf']);
  });

  it('xóa nháp rồi lập lại được kỳ đó; làm mới lấy số mới', async () => {
    const r = hopLe('StaffReport', await tao('NV2'), 201);
    await themViec('CV900004', { nguoiThucHien: w.id.NV2 });
    const moi = hopLe(
      'StaffReport',
      await w.call('NV2', 'POST', `/v1/staff-reports/${r.id as string}:refresh`, {
        version: r.version as number,
      }),
    );
    expect(moi.so_lieu.cong_viec.dang_mo).toBe(r.so_lieu.cong_viec.dang_mo + 1);
    loi(await w.call('NV2', 'DELETE', `/v1/staff-reports/${r.id as string}`, { version: 1 }), 409);
    ok(
      await w.call('NV2', 'DELETE', `/v1/staff-reports/${r.id as string}`, {
        version: moi.version as number,
      }),
      204,
    );
    hopLe('StaffReport', await tao('NV2'), 201);
  });
});

describe('bàn giao công việc', () => {
  let id = '';
  let version = 0;
  const lenh = (who: string, act: string, body?: object) =>
    w.call(who, 'POST', `/v1/staff-handovers/${id}:${act}`, {
      version,
      ...(body ? { body } : {}),
    });

  it('lập, chốt; số đã chốt không đổi khi việc đổi', async () => {
    const body = { nguoi_giao: w.id.NV1, nguoi_nhan: w.id.NV2 };
    loi(await w.call('NV1', 'POST', '/v1/staff-handovers', { body }), 403);
    loi(await w.call('TN2', 'POST', '/v1/staff-handovers', { body }), 403, 'out_of_scope');
    const r = hopLe(
      'StaffHandover',
      await w.call('TN1', 'POST', '/v1/staff-handovers', { body }),
      201,
    );
    id = r.id;
    version = r.version;
    expect(r.so_lieu.ds_khach.map((k: { ma: string }) => k.ma)).toEqual(['KH9001']);
    expect(r.so_lieu.ds_phoi_hop.map((t: { vai_tro: string }) => t.vai_tro).sort()).toEqual([
      'Giám sát',
      'Phối hợp',
    ]);
    loi(await lenh('TN1', 'transfer'), 409, 'chua_chot');
    const chot = hopLe('StaffHandover', await lenh('TN1', 'lock'));
    version = chot.version;
    await themViec('CV900005', { nguoiThucHien: w.id.NV1 });
    const lai = ok(await w.call('TN1', 'GET', `/v1/staff-handovers/${id}`));
    expect(lai.so_lieu).toEqual(chot.so_lieu);
    loi(
      await w.call('TN1', 'PATCH', `/v1/staff-handovers/${id}`, {
        body: { ly_do: 'khác' },
        version,
      }),
      409,
      'da_chot',
    );
  });

  it('chuyển giao một lần: khách, việc, phiếu chưa hoàn tất, vai phối hợp và giám sát', async () => {
    loi(await lenh('TN1', 'transfer', { khoa_tai_khoan: true }), 403);
    const r = hopLe('StaffHandover', await lenh('TN1', 'transfer'));
    expect(r.trang_thai).toBe('da_chuyen_giao');
    expect(r.ket_qua).toMatchObject({ khach_hang: 1, bao_cao: 1, phoi_hop: 1, giam_sat: 1 });
    expect((await docKhach(w.kh.K1!)).nvPhuTrach).toBe(w.id.NV2);
    expect((await docViec('CV900005')).nguoiThucHien).toBe(w.id.NV2);
    expect((await docViec('CV900002')).nguoiPhoiHop).toEqual([]);
    expect((await docViec('CV900003')).nguoiGiamSat).toBe(w.id.NV2);
    version = r.version;
    loi(await lenh('TN1', 'transfer'), 409, 'da_chuyen_giao');
  });

  it('khóa tài khoản người nghỉ cần ND_QL', async () => {
    const r = hopLe(
      'StaffHandover',
      await w.call('AD', 'POST', '/v1/staff-handovers', {
        body: { nguoi_giao: w.id.KE, nguoi_nhan: w.id.NV2, khoa_tai_khoan: true },
      }),
      201,
    );
    const chot = ok(
      await w.call('AD', 'POST', `/v1/staff-handovers/${r.id as string}:lock`, {
        version: r.version as number,
      }),
    );
    const xong = hopLe(
      'StaffHandover',
      await w.call('AD', 'POST', `/v1/staff-handovers/${r.id as string}:transfer`, {
        version: chot.version as number,
      }),
    );
    expect(xong.khoa_tai_khoan).toBe(true);
    const [u] = await w.tdb.db.select().from(users).where(eq(users.id, w.id.KE!));
    expect(u!.status).toBe('khoa');
  });
});

describe('bàn giao hồ sơ khách', () => {
  let id = '';
  let version = 0;

  beforeAll(async () => {
    await w.tdb.db.insert(khDichVu).values({
      code: 'DVK90001',
      khachHangId: w.kh.K2!,
      maDv: 'KT01',
      trangThai: 'dang_dung',
    });
    await themViec('CV900006', { nguoiThucHien: w.id.NV2, khachHangId: w.kh.K2 });
  });

  it('gợi ý từ mẫu, sửa từng dòng; ngoài phạm vi bị chặn', async () => {
    const goiY = hopLe(
      'HandoverRows',
      await w.call('NV2', 'GET', `/v1/customer-handovers/suggestions?khach_hang_id=${w.kh.K2}`),
    );
    expect(goiY.rows.length).toBeGreaterThan(5);
    loi(
      await w.call('NV1', 'POST', '/v1/customer-handovers', {
        body: { khach_hang_id: w.kh.K3 },
      }),
      403,
    );
    const r = hopLe(
      'CustomerHandover',
      await w.call('NV2', 'POST', '/v1/customer-handovers', {
        body: { khach_hang_id: w.kh.K2 },
      }),
      201,
    );
    id = r.id;
    const sua = hopLe(
      'CustomerHandover',
      await w.call('NV2', 'PATCH', `/v1/customer-handovers/${id}`, {
        body: { chi_tiet: [{ ten_ho_so: 'Sổ cái' }, { ten_ho_so: '  ' }] },
        version: r.version as number,
      }),
    );
    expect(sua.chi_tiet).toHaveLength(1);
    version = sua.version;
    loi(await w.call('NV3', 'GET', `/v1/customer-handovers/${id}`), 404);
  });

  it('xác nhận: thanh lý và kết thúc dịch vụ cần KH_SUA; không đụng việc nội bộ', async () => {
    const xacNhan = (who: string, body: object) =>
      w.call(who, 'POST', `/v1/customer-handovers/${id}:complete`, { body, version });
    loi(await xacNhan('NV2', { thanh_ly: true }), 403);
    const truoc = await w.tdb.db.select().from(congViec).orderBy(congViec.code);
    const r = hopLe(
      'CustomerHandoverCompleted',
      await xacNhan('TN1', { thanh_ly: true, ket_thuc_dich_vu: true }),
    );
    expect(r.ket_qua).toEqual({ thanh_ly: true, ket_thuc_dich_vu: 1 });
    expect((await docKhach(w.kh.K2!)).trangThai).toBe('da_thanh_ly');
    const [dv] = await w.tdb.db.select().from(khDichVu).where(eq(khDichVu.khachHangId, w.kh.K2!));
    expect([dv!.trangThai, dv!.denNgay]).toEqual(['ket_thuc', r.ngay_ban_giao]);
    expect(await w.tdb.db.select().from(congViec).orderBy(congViec.code)).toEqual(truoc);
    version = r.version;
    loi(await xacNhan('TN1', {}), 409, 'da_ban_giao');
  });

  it('sau khi bàn giao chỉ đính được biên bản đã ký', async () => {
    const tep = ok(
      await w.call('NV2', 'POST', '/v1/files', {
        body: { loai: 'ban_giao_kh', doi_tuong_id: id, ten_file: 'ky.pdf', kich_thuoc: 10 },
      }),
      201,
    );
    loi(
      await w.call('NV2', 'PATCH', `/v1/customer-handovers/${id}`, {
        body: { file_ky: tep.file.tham_chieu },
        version,
      }),
      400,
      'tep_khong_hop_le',
    );
    hopLe(
      'CustomerHandover',
      await w.call('NV2', 'PATCH', `/v1/customer-handovers/${id}`, {
        body: { file_ky: 'https://vi-du.test/ky.pdf' },
        version,
      }),
    );
  });
});

describe('mẫu, cài đặt và nhắc nộp', () => {
  it('chưa có mẫu thì trả mẫu mặc định; CAIDAT lưu cả bộ', async () => {
    const r = hopLe('HandoverTemplates', await w.call('NV1', 'GET', '/v1/handover-templates'));
    expect([r.mac_dinh, r.rows.length]).toEqual([true, 15]);
    const rows = [{ thu_tu: 1, nhom: 'N', ten_ho_so: 'Một', hinh_thuc: 'ban_goc' }];
    loi(await w.call('QL', 'PUT', '/v1/handover-templates', { body: { rows } }), 403);
    const luu = hopLe(
      'HandoverTemplates',
      await w.call('AD', 'PUT', '/v1/handover-templates', { body: { rows } }),
    );
    expect([luu.mac_dinh, luu.rows.length]).toEqual([false, 1]);
  });

  it('cài đặt; nhắc nộp chỉ khi bật công tắc, chạy lại trong ngày không thêm', async () => {
    const s = hopLe(
      'HandoverSettings',
      await w.call('AD', 'PATCH', '/v1/settings/handover', {
        body: { bao_cao_bat_buoc: ['tuan', 'thang'], cam_ket: 'Cam kết thử' },
      }),
    );
    expect(s).toEqual({ bao_cao_bat_buoc: ['tuan', 'thang'], cam_ket: 'Cam kết thử' });
    // 2026-12-03 là thứ năm ngày 3: đến hạn báo cáo tháng 11.
    const tat = await chayHangNgay(w.tdb.db, '2026-12-03');
    expect(tat.nhac_bao_cao_nv_bat).toBe(false);
    ok(await w.call('AD', 'PATCH', '/v1/settings/jobs', { body: { nhac_bao_cao_nv: true } }));
    const bat = await chayHangNgay(w.tdb.db, '2026-12-03');
    expect([bat.nhac_bao_cao_nv_loi, bat.nhac_bao_cao_nv_thong_bao > 0]).toEqual([false, true]);
    expect((await chayHangNgay(w.tdb.db, '2026-12-03')).nhac_bao_cao_nv_thong_bao).toBe(0);
  });
});
