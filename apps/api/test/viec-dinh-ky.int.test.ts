import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedHeThongTk } from '../src/db/he-thong-tk.js';
import {
  baoCao,
  caiDat,
  cauHinhBangViec,
  congViec,
  congViecChecklist,
  danhMuc,
  heThongTk,
  hoSoChungTu,
  khachHang,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { createKhachHang } from './support/factory.js';
import { expectSchema } from './support/openapi.js';

/** Ngày chạy cố định: tháng 4 có cả kỳ tháng (2026-03) và kỳ quý (2026-Q1). */
const NGAY = '2026-04-05';

let w: CrmWorld;
const mau: Record<string, { id: string; code: string; version: number }> = {};

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const problem = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};
const xemTruoc = async (body: object) => {
  const r = await w.call('AD', 'POST', '/v1/recurring-tasks:preview', { body, key: null });
  expectSchema('RecurringResult', r, 200);
  return r.body;
};
const sinh = async (body: object) => {
  const r = await w.call('AD', 'POST', '/v1/recurring-tasks:generate', { body });
  expectSchema('RecurringResult', r, 200);
  return r.body;
};
const dem = async () => {
  const n = async (t: typeof congViec | typeof baoCao | typeof hoSoChungTu) =>
    (await w.tdb.db.select({ n: sql<number>`count(*)::int` }).from(t))[0]!.n;
  return { viec: await n(congViec), baoCao: await n(baoCao), chungTu: await n(hoSoChungTu) };
};
/** Phần so sánh được giữa xem trước và chạy thật (bỏ id, mã cấp lúc ghi). */
const so = (kq: { viec: Record<string, unknown>[]; chung_tu: unknown[] }) => ({
  viec: kq.viec.map((v) =>
    Object.fromEntries(
      Object.entries(v).filter(([k]) => !['id', 'code', 'bao_cao_id'].includes(k)),
    ),
  ),
  chung_tu: kq.chung_tu,
});

beforeAll(async () => {
  w = await createCrmWorld();
  await w.tdb.db.update(khachHang).set({ trangThai: 'dang_hop_tac', ngayBatDau: '2025-01-01' });
  await w.tdb.db.update(khachHang).set({ kyKeKhaiThue: 'quy' }).where(eq(khachHang.id, w.kh.K2!));
  await w.tdb.db.insert(danhMuc).values([
    { code: 'DM9001', nhom: 'LoaiChungTu', giaTri: 'Hóa đơn đầu vào' },
    { code: 'DM9002', nhom: 'LoaiChungTu', giaTri: 'Sao kê ngân hàng' },
  ]);

  const taoMau = async (ten: string, body: object) => {
    const r = await w.call('AD', 'POST', '/v1/task-templates', { body });
    expectSchema('TaskTemplate', r, 201);
    mau[ten] = r.body;
  };
  await taoMau('thang', {
    ten_viec: 'Tờ khai thuế GTGT tháng',
    chu_ky: 'thang',
    ngay_sinh: 1,
    han_ngay: 20,
    han_cong_thang: 0,
    loai_bc: 'Tờ khai GTGT',
    checklist: ['Thu chứng từ', 'Lập tờ khai'],
    sinh_ho_so_chung_tu: true,
  });
  await taoMau('quy', {
    ten_viec: 'Tạm tính thuế TNDN',
    chu_ky: 'quy',
    ngay_sinh: 1,
    han_ngay: 30,
    ap_dung_ky_ke_khai: 'quy',
  });
  await taoMau('suVu', { ten_viec: 'Giải trình thuế', chu_ky: 'su_vu', han_ngay: 45 });
}, 120_000);

afterAll(async () => {
  await w.close();
});

describe('mẫu việc', () => {
  it('mọi nhân viên đọc, chỉ CAIDAT ghi, khách không đọc', async () => {
    const r = await w.call('NV1', 'GET', '/v1/task-templates');
    expectSchema('TaskTemplateList', r, 200);
    expect(r.body.rows).toHaveLength(3);
    expect(r.body.rows[0].chi_khach).toBeNull();
    problem(await w.call('KHA', 'GET', '/v1/task-templates'), 403);
    problem(
      await w.call('QL', 'POST', '/v1/task-templates', {
        body: { ten_viec: 'x', chu_ky: 'thang' },
      }),
      403,
    );
  });

  it('cờ sinh hồ sơ chứng từ chỉ ở một mẫu tháng; PATCH cần If-Match đúng', async () => {
    problem(
      await w.call('AD', 'PATCH', `/v1/task-templates/${mau.quy!.id}`, {
        body: { sinh_ho_so_chung_tu: true },
        version: mau.quy!.version,
      }),
      400,
    );
    const phu = ok(
      await w.call('AD', 'POST', '/v1/task-templates', {
        body: { ten_viec: 'Mẫu phụ', chu_ky: 'thang', kich_hoat: false },
      }),
      201,
    );
    const bat = ok(
      await w.call('AD', 'PATCH', `/v1/task-templates/${phu.id}`, {
        body: { sinh_ho_so_chung_tu: true },
        version: phu.version,
      }),
    );
    expect(bat.sinh_ho_so_chung_tu).toBe(true);
    const cu = ok(await w.call('AD', 'GET', `/v1/task-templates/${mau.thang!.id}`));
    expect(cu.sinh_ho_so_chung_tu).toBe(false);
    problem(
      await w.call('AD', 'PATCH', `/v1/task-templates/${mau.thang!.id}`, {
        body: { sinh_ho_so_chung_tu: true },
        version: mau.thang!.version,
      }),
      409,
      'version_conflict',
    );
    mau.thang = ok(
      await w.call('AD', 'PATCH', `/v1/task-templates/${mau.thang!.id}`, {
        body: { sinh_ho_so_chung_tu: true },
        version: cu.version,
      }),
    );
  });
});

describe('sinh việc định kỳ', () => {
  it('chỉ CAIDAT; khách không tồn tại trong phạm vi → 403; mẫu lạ → 400', async () => {
    problem(
      await w.call('QL', 'POST', '/v1/recurring-tasks:preview', { body: {}, key: null }),
      403,
    );
    const la = '00000000-0000-4000-8000-000000000000';
    problem(
      await w.call('AD', 'POST', '/v1/recurring-tasks:generate', {
        body: { khach_hang_ids: [la] },
      }),
      403,
      'out_of_scope',
    );
    problem(
      await w.call('AD', 'POST', '/v1/recurring-tasks:generate', { body: { mau_ids: [la] } }),
      400,
    );
    problem(
      await w.call('AD', 'POST', '/v1/recurring-tasks:generate', { body: {}, key: null }),
      400,
    );
  });

  it('xem trước không ghi gì và khớp kết quả chạy thật; chạy lại không thêm dòng', async () => {
    const truoc = await dem();
    const xt = await xemTruoc({ ngay: NGAY });
    expect(await dem()).toEqual(truoc);
    // 3 khách × mẫu tháng, 1 khách kê khai quý × mẫu quý.
    expect(xt).toMatchObject({ xem_truoc: true, so_viec: 4, so_bao_cao: 3, so_chung_tu: 6 });
    expect(xt.theo_mau.map((m: { ky: string }) => m.ky)).toEqual(['2026-03', '2026-Q1', null]);

    const that = await sinh({ ngay: NGAY });
    expect(so(that)).toEqual(so(xt));
    expect(await dem()).toEqual({
      viec: truoc.viec + 4,
      baoCao: truoc.baoCao + 3,
      chungTu: truoc.chungTu + 6,
    });

    const lan2 = await sinh({ ngay: NGAY });
    expect(lan2).toMatchObject({ so_viec: 0, so_bao_cao: 0, so_chung_tu: 0 });
    expect(lan2.bo_qua.da_co).toBe(4);
    expect((await dem()).viec).toBe(truoc.viec + 4);
  });

  it('việc ghi đủ mẫu, kỳ, ngày đầu kỳ, checklist và nối hai chiều với phiếu', async () => {
    const ds = await w.tdb.db.select().from(congViec).where(isNotNull(congViec.mauCongViecId));
    for (const v of ds) {
      expect(v).toMatchObject({ loai: 'dinh_ky', trangThai: 'chua_bat_dau' });
      expect(v.ngayDauKy).toBe(v.ky === '2026-Q1' ? '2026-01-01' : '2026-03-01');
    }
    const coPhieu = ds.filter((v) => v.mauCongViecId === mau.thang!.id);
    expect(coPhieu).toHaveLength(3);
    for (const v of coPhieu) {
      const [bc] = await w.tdb.db.select().from(baoCao).where(eq(baoCao.id, v.baoCaoId!));
      expect(bc).toMatchObject({
        congViecId: v.id,
        khachHangId: v.khachHangId,
        ky: '2026-03',
        trangThai: 'nhap',
        loaiBc: 'Tờ khai GTGT',
      });
      const buoc = await w.tdb.db
        .select()
        .from(congViecChecklist)
        .where(eq(congViecChecklist.congViecId, v.id));
      expect(buoc).toHaveLength(2);
    }
    const k1 = coPhieu.find((v) => v.khachHangId === w.kh.K1)!;
    expect(k1.nguoiThucHien).toBe(w.id.NV1);
    ok(await w.call('NV1', 'GET', `/v1/tasks/${k1.id}`));
    problem(await w.call('NV3', 'GET', `/v1/tasks/${k1.id}`), 404);
  });

  it('việc đã hủy không bị sinh lại', async () => {
    await w.tdb.db
      .update(congViec)
      .set({ trangThai: 'huy' })
      .where(and(eq(congViec.khachHangId, w.kh.K3!), eq(congViec.ky, '2026-03')));
    expect((await sinh({ ngay: NGAY })).so_viec).toBe(0);
  });

  it('chạy chọn lọc theo mẫu, khách, nhân viên', async () => {
    const theoMau = await xemTruoc({ ngay: '2026-07-05', mau_ids: [mau.quy!.id] });
    expect(theoMau.viec.map((v: { khach_hang_id: string }) => v.khach_hang_id)).toEqual([w.kh.K2]);
    expect(theoMau.theo_mau).toHaveLength(1);

    const theoKhach = await sinh({ ngay: '2026-05-05', khach_hang_ids: [w.kh.K2] });
    expect(theoKhach.viec.map((v: { khach_hang_id: string }) => v.khach_hang_id)).toEqual([
      w.kh.K2,
    ]);

    const theoNv = await sinh({ ngay: '2026-05-05', nhan_vien_id: w.id.NV3 });
    expect(theoNv.viec.map((v: { khach_hang_id: string }) => v.khach_hang_id)).toEqual([w.kh.K3]);
  });

  it('mẫu chỉ chọn khách đã xóa thì không sinh cho khách nào', async () => {
    const k4 = await createKhachHang(w.tdb.db, { code: 'KH9004' });
    const m = ok(
      await w.call('AD', 'POST', '/v1/task-templates', {
        body: { ten_viec: 'Chỉ một khách', chu_ky: 'thang', chi_khach: [k4] },
      }),
      201,
    );
    await w.tdb.db.update(khachHang).set({ deletedAt: new Date() }).where(eq(khachHang.id, k4));
    expect((await xemTruoc({ ngay: NGAY, mau_ids: [m.id] })).so_viec).toBe(0);
    ok(
      await w.call('AD', 'PATCH', `/v1/task-templates/${m.id}`, {
        body: { kich_hoat: false },
        version: m.version,
      }),
    );
  });

  it('đọc mẫu nhập liệu và tháng bắt đầu từ cấu hình đúng dạng ETL ghi', async () => {
    // Tên không chứa "nhập liệu": domain chỉ nhận ra mẫu này nếu đọc được khóa cấu hình.
    const m = ok(
      await w.call('AD', 'POST', '/v1/task-templates', {
        body: { ten_viec: 'Ghi sổ phần mềm', chu_ky: 'thang', checklist: ['Bước của mẫu'] },
      }),
      201,
    );
    const buoc = [{ t: 'Bước theo cấu hình', lv: [], dk: '', ky: '', bat: true }];
    for (const so of [
      { w_cl: 15, pmkt_mau: m.code, pmkt_tu: '2026-04' },
      { wCL: 15, pmktMau: m.code, pmktTu: '2026-04' },
    ]) {
      await w.tdb.db.insert(cauHinhBangViec).values({ tuKy: '2026-01', buoc, so });
      // Kỳ 2026-03 trước tháng bắt đầu; kỳ 2026-04 sinh với các bước của cấu hình.
      expect((await xemTruoc({ ngay: NGAY, mau_ids: [m.id] })).so_viec).toBe(0);
      const sau = await xemTruoc({ ngay: '2026-05-05', mau_ids: [m.id] });
      expect(sau.so_viec).toBe(3);
      expect(sau.viec[0].checklist).toEqual(['Bước theo cấu hình']);
      await w.tdb.db.delete(cauHinhBangViec);
    }
    ok(
      await w.call('AD', 'PATCH', `/v1/task-templates/${m.id}`, {
        body: { kich_hoat: false },
        version: m.version,
      }),
    );
  });

  it('job: tắt mặc định; bật thì sinh một lần', async () => {
    const truoc = await dem();
    const tat = await chayHangNgay(w.tdb.db, '2026-06-05');
    expect(tat).toMatchObject({ sinh_viec_bat: false, viec_da_sinh: 0, sinh_viec_loi: false });
    expect((await dem()).viec).toBe(truoc.viec);

    await w.tdb.db.insert(caiDat).values({ code: 'CD91', ten: 'SinhViecTuDong', giaTri: 'true' });
    const bat = await chayHangNgay(w.tdb.db, '2026-06-05');
    expect(bat).toMatchObject({
      sinh_viec_bat: true,
      viec_da_sinh: 3,
      chung_tu_da_sinh: 6,
      sinh_viec_loi: false,
    });
    expect((await chayHangNgay(w.tdb.db, '2026-06-05')).viec_da_sinh).toBe(0);
  });
});

describe('lịch nghĩa vụ', () => {
  const dong = {
    loai: 'phap_luat',
    chu_ky: 'thang',
    ten_viec: 'Nộp tờ khai thuế GTGT',
    ngay: ['25'],
    can_cu: 'Văn bản thử',
  };

  it('LICH_SUA ghi, nhân viên đọc; rà soát; đổi căn cứ thì xóa rà soát; xóa thì gỡ khỏi mẫu', async () => {
    problem(await w.call('NV1', 'POST', '/v1/compliance-calendar', { body: dong }), 403);
    problem(
      await w.call('QL', 'POST', '/v1/compliance-calendar', { body: { ...dong, can_cu: '' } }),
      400,
    );
    const tao = await w.call('QL', 'POST', '/v1/compliance-calendar', { body: dong });
    expectSchema('ComplianceItem', tao, 201);
    const url = `/v1/compliance-calendar/${tao.body.id}`;

    // Mẫu hạn ngày 20 lệch lịch ngày 25.
    const gan = ok(
      await w.call('AD', 'PATCH', `/v1/task-templates/${mau.thang!.id}`, {
        body: { lich_nghia_vu_id: tao.body.id },
        version: mau.thang!.version,
      }),
    );
    expect(gan.canh_bao_lech_han).not.toBeNull();

    const nam = await w.call('NV1', 'GET', '/v1/compliance-calendar?nam=2026');
    expectSchema('ComplianceCalendar', nam, 200);
    expect(nam.body.rows[0].han).toHaveLength(12);
    expect(nam.body.rows[0].mau).toHaveLength(1);

    const raSoat = await w.call('QL', 'POST', `${url}:review`, {
      body: {},
      version: tao.body.version,
    });
    expectSchema('ComplianceItem', raSoat, 200);
    expect(raSoat.body.nguoi_ra_soat).toBe(w.id.QL);
    const doi = ok(
      await w.call('QL', 'PATCH', url, {
        body: { can_cu: 'Văn bản mới' },
        version: raSoat.body.version,
      }),
    );
    expect(doi).toMatchObject({ ngay_ra_soat: null, nguoi_ra_soat: null });

    expect((await w.call('QL', 'DELETE', url, { version: doi.version })).status).toBe(204);
    const sau = ok(await w.call('AD', 'GET', `/v1/task-templates/${mau.thang!.id}`));
    expect(sau).toMatchObject({ lich_nghia_vu_id: null, canh_bao_lech_han: null });
  });
});

describe('hồ sơ chứng từ', () => {
  const list = async (who: string, q = '?ky=2026-03') => {
    const r = await w.call(who, 'GET', `/v1/document-checklists${q}`);
    expectSchema('DocumentChecklistPage', r, 200);
    return r.body.rows as { id: string; khach_hang_id: string; version: number }[];
  };

  it('lọc theo phạm vi; mảng Pháp lý không thấy; ngoài phạm vi 404/403', async () => {
    expect(await list('AD')).toHaveLength(6);
    const cuaNv1 = await list('NV1');
    expect(new Set(cuaNv1.map((r) => r.khach_hang_id))).toEqual(new Set([w.kh.K1]));
    expect(await list('PL')).toHaveLength(0);
    problem(await w.call('KHA', 'GET', '/v1/document-checklists'), 403);
    problem(await w.call('NV2', 'GET', `/v1/document-checklists/${cuaNv1[0]!.id}`), 404);
    problem(
      await w.call('NV2', 'PATCH', `/v1/document-checklists/${cuaNv1[0]!.id}`, {
        body: { trang_thai: 'thieu' },
        version: cuaNv1[0]!.version,
      }),
      404,
    );
    problem(
      await w.call('NV1', 'POST', '/v1/document-checklists', {
        body: { khach_hang_id: w.kh.K2, ky: '2026-03', loai_chung_tu: 'Hóa đơn đầu vào' },
      }),
      403,
      'out_of_scope',
    );
  });

  it('đã nhận thì ghi ngày nhận và người cập nhật; link chỉ http(s); không trùng', async () => {
    const [dong] = await list('NV1');
    const url = `/v1/document-checklists/${dong!.id}`;
    problem(
      await w.call('NV1', 'PATCH', url, {
        body: { link_file: 'javascript:alert(1)' },
        version: dong!.version,
      }),
      400,
    );
    const nhan = await w.call('NV1', 'PATCH', url, {
      body: { trang_thai: 'da_nhan', link_file: 'https://example.test/a' },
      version: dong!.version,
    });
    expectSchema('DocumentChecklist', nhan, 200);
    expect(nhan.body.ngay_nhan).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(nhan.body.nguoi_cap_nhat).toBe(w.id.NV1);

    const body = { khach_hang_id: w.kh.K1, ky: '2026-03', loai_chung_tu: 'Hóa đơn đầu vào' };
    problem(await w.call('NV1', 'POST', '/v1/document-checklists', { body }), 409, 'duplicate');
    problem(
      await w.call('NV1', 'POST', '/v1/document-checklists', {
        body: { ...body, loai_chung_tu: 'Loại lạ' },
      }),
      400,
    );
    const moi = await w.call('NV1', 'POST', '/v1/document-checklists', {
      body: { ...body, ky: '2025-12' },
    });
    expectSchema('DocumentChecklist', moi, 201);
    expect(moi.body.trang_thai).toBe('chua_nhan');
  });
});

describe('danh mục tài khoản TT 133 / TT 99', () => {
  it('nạp chế độ đang trống; chạy lại không thêm', async () => {
    const lan1 = await seedHeThongTk(w.tdb.db);
    expect(lan1).toEqual({ tt_133: 123, tt_99: 114 });
    expect(await seedHeThongTk(w.tdb.db)).toEqual({ tt_133: 0, tt_99: 0 });
    const [con] = await w.tdb.db
      .select()
      .from(heThongTk)
      .where(and(eq(heThongTk.cheDo, 'tt_133'), eq(heThongTk.soHieu, '1111')));
    expect(con).toMatchObject({ cap: 2, tkCha: '111', nhom: 'Tài sản' });
  });
});
