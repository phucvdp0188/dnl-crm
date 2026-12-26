import { ngay_viet_nam } from '@dnl/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  congViec,
  duAn,
  rolePermissions,
  thanhToan,
  thongBao,
  users,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/**
 * Lương, thù lao, KPI (K26). NV1, NV2 → TN1 → QL ← TN2 ← NV3. QL có `KPI_CHOT`, TN chỉ `KPI_XEM`.
 * Lương là dữ liệu nhạy cảm: mỗi route kiểm cả người được và không được.
 */
let w: CrmWorld;
const homNay = ngay_viet_nam();
const thangNay = homNay.slice(0, 7);
const truoc = new Date(`${thangNay}-01T00:00:00Z`);
truoc.setUTCDate(0);
const KY = truoc.toISOString().slice(0, 7);

const hopLe = (ten: string, r: Res, status = 200) => {
  expectSchema(ten, r, status);
  return r.body;
};
const ma = async (
  who: string | null,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT',
  url: string,
  opts = {},
) =>
  // prettier-ignore
  (await w.call(who, method, url, opts)).status;
const to = (nv: string, ky = KY) => `/v1/pay-sheets/${w.id[nv]}/${ky}`;
const kt = (nv: string, ky = KY) => `/v1/accounting-kpi/${w.id[nv]}/${ky}`;

const CHE_DO = { che_do_luong: 'cong_doan', luong_cb: 7_000_000, luong_hq: 5_000_000, bhxh_pt: 10.5 }; // prettier-ignore

beforeAll(async () => {
  w = await createCrmWorld();
  // Một hồ sơ pháp lý của NV1 đã xong công đoạn 1 trong tháng trước.
  const [d] = await w.tdb.db
    .insert(duAn)
    .values({
      code: 'DA90001',
      tenDa: 'Thành lập công ty thử',
      khachHangId: w.kh.K1,
      loaiDa: 'Thành lập doanh nghiệp',
      nhomHs: 'Thành lập mới',
      phuTrachHs: w.id.NV1,
      quanLyDa: w.id.NV1,
      ngayNhanHs: `${KY}-02`,
      trangThai: 'dang_thuc_hien',
    })
    .returning();
  await w.tdb.db.insert(congViec).values({
    code: 'CV90001',
    duAnId: d!.id,
    tieuDe: 'Soạn hồ sơ',
    congDoanKpi: '1',
    trangThai: 'hoan_thanh',
    ngayHoanThanh: `${KY}-10`,
    nguoiThucHien: w.id.NV1,
  });
});
afterAll(async () => {
  await w.close();
});

describe('chế độ lương, chấm công, cài đặt', () => {
  it('chỉ người chốt lương trong phạm vi, không sửa của chính mình', async () => {
    const body = { nhan_vien_id: w.id.NV1, ...CHE_DO };
    for (const who of ['NV1', 'TN1', 'KHA', 'NCC']) {
      expect(await ma(who, 'POST', '/v1/pay-profiles', { body }), who).toBe(403);
      expect(await ma(who, 'GET', '/v1/pay-profiles'), who).toBe(403);
      expect(await ma(who, 'GET', `/v1/pay-attendance?ky=${KY}`), who).toBe(403);
    }
    expect(await ma(null, 'GET', '/v1/pay-profiles')).toBe(401);
    const minh = { nhan_vien_id: w.id.QL, ...CHE_DO };
    expect(await ma('QL', 'POST', '/v1/pay-profiles', { body: minh })).toBe(403);

    const moi = hopLe('PayProfile', await w.call('QL', 'POST', '/v1/pay-profiles', { body }), 201);
    expect(moi.luong_cb).toBe(7_000_000);
    const ds = hopLe('PayProfileList', await w.call('QL', 'GET', '/v1/pay-profiles'));
    expect(ds.data).toHaveLength(1);
  });

  it('chấm công: chỉ người hưởng 3P, trong nhóm', async () => {
    const ho_so = { nhan_vien_id: w.id.NV3, che_do_luong: 'luong_3p' };
    hopLe('PayProfile', await w.call('QL', 'POST', '/v1/pay-profiles', { body: ho_so }), 201);
    const body = { ky: KY, dong: [{ nhan_vien_id: w.id.NV3, ngay_cong: 24, di_tre: 1 }] };
    expect(await ma('NV3', 'PUT', '/v1/pay-attendance', { body })).toBe(403);
    hopLe('PayAttendance', await w.call('QL', 'PUT', '/v1/pay-attendance', { body }));
    const p = hopLe('PaySheet', await w.call('NV3', 'GET', to('NV3')));
    expect(p.phieu.phuong_phap).toBe('3p');
    expect(p.phieu.cong.ngay_cong).toBe(24);
  });

  it('cài đặt đơn giá: nhân viên đọc, chỉ CAIDAT ghi; khách không đọc', async () => {
    for (const url of ['/v1/pay-settings/3p', '/v1/pay-settings/stage-rates']) {
      expect(await ma('NV1', 'GET', url), url).toBe(200);
      expect(await ma('KHA', 'GET', url), url).toBe(403);
      expect(await ma('NV1', 'POST', `${url}:init`), url).toBe(403);
      expect(await ma('QL', 'POST', `${url}:init`), url).toBe(403);
    }
    hopLe('StageRateList', await w.call('AD', 'GET', '/v1/pay-settings/stage-rates'));
    hopLe('PayRuleList', await w.call('AD', 'GET', '/v1/pay-settings/3p'));
  });
});

describe('bảng lương và thù lao', () => {
  it('xem theo phạm vi', async () => {
    const p = hopLe('PaySheet', await w.call('NV1', 'GET', to('NV1')));
    expect(p.chot).toBeNull();
    expect(p.phieu.phuong_phap).toBe('cong_doan');
    expect(p.phieu.keys).toBeUndefined();
    // Lớp ánh xạ DB → domain: hồ sơ và công đoạn đã xong phải ra tiền theo đơn giá mặc định.
    expect(p.phieu.ho_so).toHaveLength(1);
    expect(p.phieu.ho_so[0].cong_doan[0].tien).toBe(60_000);
    expect(p.phieu.tong.bhxh).toBe(735_000);

    for (const who of ['NV2', 'TN2', 'NV3']) {
      expect(await ma(who, 'GET', to('NV1')), who).toBe(404);
    }
    expect(await ma('KHA', 'GET', to('NV1'))).toBe(403);
    expect(await ma('NV1', 'GET', '/v1/pay-sheets')).toBe(403);
    const nhom = hopLe('PaySheetTeam', await w.call('TN1', 'GET', `/v1/pay-sheets?ky=${KY}`));
    expect(nhom.data.map((x: { nhan_vien: { id: string } }) => x.nhan_vien.id)).toEqual([w.id.NV1]);
    const khac = hopLe('PaySheetTeam', await w.call('TN2', 'GET', `/v1/pay-sheets?ky=${KY}`));
    expect(khac.data.map((x: { nhan_vien: { id: string } }) => x.nhan_vien.id)).toEqual([w.id.NV3]);
    hopLe('PaySheetMeta', await w.call('NV1', 'GET', '/v1/pay-sheets/meta'));
  });

  it('chốt: quyền, tháng chưa hết; thông báo không có số tiền', async () => {
    const body = { ky: KY, nhan_vien_id: w.id.NV1 };
    for (const who of ['NV1', 'TN1', 'KHA']) {
      expect(await ma(who, 'POST', '/v1/pay-sheets:close', { body }), who).toBe(403);
    }
    const nay = { ky: thangNay, nhan_vien_id: w.id.NV1 };
    expect((await w.call('QL', 'POST', '/v1/pay-sheets:close', { body: nay })).status).not.toBe(
      200,
    );
    const kq = hopLe(
      'PayCloseResult',
      await w.call('QL', 'POST', '/v1/pay-sheets:close', { body }),
    );
    expect(kq.da_chot).toEqual([w.id.NV1]);

    const tin = await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV1!));
    expect(tin.length).toBeGreaterThan(0);
    for (const t of tin) expect(`${t.tieuDe} ${t.noiDung}`).not.toMatch(/\d{1,3}(\.\d{3})+|\d{5,}/);
  });

  it('đổi đầu vào sau chốt không đổi kết quả', async () => {
    const truocDo = (await w.call('NV1', 'GET', to('NV1'))).body;
    const ds = (await w.call('QL', 'GET', '/v1/pay-profiles')).body.data;
    const sua = await w.call('QL', 'PATCH', `/v1/pay-profiles/${ds[0].id as string}`, {
      body: { luong_hq: 9_000_000 },
      version: ds[0].version as number,
    });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    await w.tdb.db
      .update(congViec)
      .set({ trangThai: 'chua_bat_dau' })
      .where(eq(congViec.code, 'CV90001'));
    const sau = (await w.call('NV1', 'GET', to('NV1'))).body;
    expect(sau.phieu).toEqual(truocDo.phieu);
  });

  it('điều chỉnh, xác nhận, chi một lần, mở chốt', async () => {
    const dong = { dong: [{ ten: 'Thưởng thử', so_tien: 200_000, dot: 1 }] };
    expect(await ma('NV1', 'POST', `${to('NV1')}:adjust`, { body: dong })).toBe(403);
    expect(await ma('TN2', 'POST', `${to('NV1')}:recalculate`)).toBe(403);
    hopLe('PaySheet', await w.call('QL', 'POST', `${to('NV1')}:adjust`, { body: dong }));

    expect(await ma('NV2', 'POST', `${to('NV1')}:confirm`, { body: {} })).toBe(404);
    expect(await ma('QL', 'POST', `${to('NV1')}:confirm`, { body: {} })).toBe(404);
    hopLe('PaySheet', await w.call('NV1', 'POST', `${to('NV1')}:confirm`, { body: {} }));
    expect(await ma('QL', 'POST', `${to('NV1')}:recalculate`)).toBe(409);

    const chi = { dot: 1 };
    for (const who of ['NV1', 'TN1']) {
      expect(await ma(who, 'POST', `${to('NV1')}:pay`, { body: chi }), who).toBe(403);
    }
    const da = hopLe('PaySheet', await w.call('QL', 'POST', `${to('NV1')}:pay`, { body: chi }));
    expect(da.chot.ma_tt1).toBeTruthy();
    expect((await w.call('QL', 'POST', `${to('NV1')}:pay`, { body: chi })).status).not.toBe(200);
    const phieu = await w.tdb.db.select().from(thanhToan).where(eq(thanhToan.nguonCu, 'kpi'));
    expect(phieu).toHaveLength(1);

    expect(await ma('QL', 'POST', `${to('NV1')}:reopen`)).toBe(403);
    expect((await w.call('AD', 'POST', `${to('NV1')}:reopen`)).status).not.toBe(200);
    // Phiếu chi lương không hiện ở sổ cho người không có `DT_QL`.
    const so = await w.call('TN1', 'GET', `/v1/cash-entries?thang=${thangNay}`);
    expect(JSON.stringify(so.body)).not.toContain(phieu[0]!.code);
  });

  it('khoản đã trả ở tháng này không tính lại ở tháng sau', async () => {
    await w.tdb.db
      .update(congViec)
      .set({ trangThai: 'hoan_thanh' })
      .where(eq(congViec.code, 'CV90001'));
    const sau = hopLe('PaySheet', await w.call('NV1', 'GET', to('NV1', thangNay)));
    const tien = sau.phieu.ho_so.flatMap((h: { cong_doan: ({ tra: number } | null)[] }) =>
      h.cong_doan.map((c) => c?.tra ?? 0),
    );
    expect(tien.reduce((a: number, b: number) => a + b, 0)).toBe(0);
  });
});

describe('KPI kế toán', () => {
  it('xem theo phạm vi, chốt, bản chốt không đổi khi đổi cài đặt', async () => {
    const p = hopLe('AccountingKpi', await w.call('NV1', 'GET', kt('NV1')));
    expect(p.chot).toBeNull();
    for (const who of ['NV2', 'TN2']) expect(await ma(who, 'GET', kt('NV1')), who).toBe(404);
    expect(await ma('KHA', 'GET', kt('NV1'))).toBe(403);
    expect(await ma('NV1', 'GET', '/v1/accounting-kpi')).toBe(403);
    hopLe('AccountingKpiTeam', await w.call('TN1', 'GET', `/v1/accounting-kpi?ky=${KY}`));

    const body = { ky: KY, nhan_vien_id: w.id.NV1 };
    for (const who of ['NV1', 'TN1']) {
      expect(await ma(who, 'POST', '/v1/accounting-kpi:close', { body }), who).toBe(403);
    }
    hopLe(
      'AccountingKpiCloseResult',
      await w.call('QL', 'POST', '/v1/accounting-kpi:close', { body }),
    );
    const chot = hopLe('AccountingKpi', await w.call('NV1', 'GET', kt('NV1')));

    const cd = hopLe('AccountingKpiSettings', await w.call('NV1', 'GET', '/v1/accounting-kpi/settings')); // prettier-ignore
    expect(await ma('QL', 'PUT', '/v1/accounting-kpi/settings', { body: cd })).toBe(403);
    hopLe('BonusLevelList', await w.call('NV1', 'GET', '/v1/accounting-kpi/bonus-levels'));
    // Người không phải Admin được cấp CAIDAT (ma trận lệch) vẫn không tự đặt mức của mình.
    const [{ roleId }] = (await w.tdb.db
      .select({ roleId: users.roleId })
      .from(users)
      .where(eq(users.id, w.id.QL!))) as [{ roleId: number }];
    const cap = { roleId, permissionCode: 'CAIDAT' };
    await w.tdb.db.insert(rolePermissions).values(cap);
    const minh = { nhan_vien_id: w.id.QL, tu: KY, muc: 9_000_000 };
    expect(await ma('QL', 'PUT', '/v1/accounting-kpi/bonus-levels', { body: minh })).toBe(403);
    await w.tdb.db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionCode, 'CAIDAT')));
    const muc = { nhan_vien_id: w.id.NV1, tu: KY, muc: 9_000_000 };
    expect(await ma('NV1', 'PUT', '/v1/accounting-kpi/bonus-levels', { body: muc })).toBe(403);
    const sau = hopLe('AccountingKpi', await w.call('NV1', 'GET', kt('NV1')));
    expect(sau.phieu).toEqual(chot.phieu);

    expect(await ma('QL', 'POST', `${kt('NV1')}:reopen`)).toBe(403);
    hopLe('AccountingKpi', await w.call('AD', 'POST', `${kt('NV1')}:reopen`));
  });
});

describe('hiệu suất, thẻ KPI dự án', () => {
  it('hiệu suất: xem người ngoài phạm vi bị chặn', async () => {
    hopLe('PerformanceReport', await w.call('NV1', 'GET', '/v1/performance'));
    hopLe('PerformanceReport', await w.call('TN1', 'GET', `/v1/performance?nhan_vien_id=${w.id.NV1}`)); // prettier-ignore
    for (const who of ['NV2', 'TN2']) {
      expect(await ma(who, 'GET', `/v1/performance?nhan_vien_id=${w.id.NV1}`), who).toBe(404);
    }
    expect(await ma('KHA', 'GET', '/v1/performance')).toBe(403);
  });

  it('thẻ KPI dự án theo phạm vi dự án', async () => {
    const [d] = await w.tdb.db.select().from(duAn).where(eq(duAn.code, 'DA90001'));
    const url = `/v1/projects/${d!.id}/kpi`;
    hopLe('ProjectKpi', await w.call('NV1', 'GET', url));
    expect(await ma('NV3', 'GET', url)).toBe(404);
    expect(await ma('KHA', 'GET', url)).toBe(403);
    expect(await ma('NV3', 'PATCH', url, { body: { so_loi_hs: 1 }, version: d!.version })).toBe(404); // prettier-ignore
  });

  it('thẻ KPI: số tiền chỉ cho người xem được lương người đó', async () => {
    const [d] = await w.tdb.db.select().from(duAn).where(eq(duAn.code, 'DA90001'));
    const url = `/v1/projects/${d!.id}/kpi`;
    const nhom = hopLe('PayRuleList', await w.call('AD', 'GET', '/v1/pay-settings/3p')).data.find(
      (r: { loai: string }) => r.loai === 'nhom_p3',
    ).ma;
    const ma_nv = async (x: string) =>
      (await w.tdb.db.select().from(users).where(eq(users.id, w.id[x]!)))[0]!.code;
    const [nv1, nv2] = [await ma_nv('NV1'), await ma_nv('NV2')];
    await w.tdb.db
      .update(duAn)
      .set({ thanhVien: [w.id.NV2!], nhomP3: nhom, chiaP3: `${nv1}=60; ${nv2}=40` })
      .where(eq(duAn.id, d!.id));

    const xem = async (who: string) => hopLe('ProjectKpi', await w.call(who, 'GET', url));
    const tien = (b: Awaited<ReturnType<typeof xem>>, code: string) =>
      b.p3.du_an.chia.find((x: { code: string }) => x.code === code).tien;

    // NV2 là thành viên: thấy phần của mình, không thấy của NV1.
    const cuaNv2 = await xem('NV2');
    expect(typeof tien(cuaNv2, nv2)).toBe('number');
    expect(tien(cuaNv2, nv1)).toBeNull();
    expect(cuaNv2.ho_so.tien_cong_doan).toEqual([null, null, null, null]);
    expect(cuaNv2.sua).toBe(false);
    // TN1 xem được lương cấp dưới; Admin tất cả.
    for (const who of ['TN1', 'AD']) {
      const b = await xem(who);
      expect(typeof tien(b, nv1), who).toBe('number');
      expect(typeof tien(b, nv2), who).toBe('number');
      expect(b.ho_so.tien_cong_doan[0], who).toBe(60_000);
    }
  });

  it('người có phần trên hồ sơ không tự sửa đầu vào lương', async () => {
    const hienTai = async () =>
      (await w.tdb.db.select().from(duAn).where(eq(duAn.code, 'DA90001')))[0]!;
    const d = await hienTai();
    const url = `/v1/projects/${d.id}/kpi`;
    const sua = async (who: string, path: string, body: object) =>
      ma(who, 'PATCH', path, { body, version: (await hienTai()).version });

    // NV1: quản lý dự án và phụ trách hồ sơ.
    expect(hopLe('ProjectKpi', await w.call('NV1', 'GET', url)).sua).toBe(false);
    expect(await sua('NV1', url, { ngay_thu_du: `${KY}-20` })).toBe(403);
    expect(await sua('NV1', `/v1/projects/${d.id}`, { ngay_nhan_hs: `${KY}-03` })).toBe(403);
    // Gửi lại giá trị cũ không phải là sửa.
    expect(await sua('NV1', `/v1/projects/${d.id}`, { ngay_nhan_hs: d.ngayNhanHs })).toBe(200);

    // QL không có phần: sửa được, nhưng không tự thêm mình.
    expect(await sua('QL', url, { ngay_thu_du: `${KY}-20` })).toBe(200);
    const chia = { chia_p3: [{ nhan_vien_id: w.id.QL, ty_le: 100 }] };
    expect(await sua('QL', url, chia)).toBe(403);
    expect(await sua('QL', url, { nguoi_chot: w.id.QL })).toBe(403);
    expect(await sua('QL', `/v1/projects/${d.id}`, { phu_trach_hs: w.id.QL })).toBe(403);
    const sau = await hienTai();
    expect([sau.chiaP3, sau.nguoiChot, sau.phuTrachHs]).toEqual([d.chiaP3, null, d.phuTrachHs]);

    expect(await sua('AD', url, { nguoi_chot: w.id.QL })).toBe(200);
  });
});
