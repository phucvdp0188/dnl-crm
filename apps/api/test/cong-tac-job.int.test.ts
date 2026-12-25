/** S87: công tắc job (`/v1/settings/jobs`) và nhà cung cấp mặc định của dịch vụ. Dữ liệu giả. */
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, caiDat, dichVu, doiTac } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(async () => {
  await w.close();
});

const TAT = {
  lap_phi: false,
  sinh_viec: false,
  nhac_bao_cao: false,
  nhac_gia_han: false,
  nhac_hddt: false,
  nhac_bao_cao_nv: false,
};

const xem = (ai = 'AD') => w.call(ai, 'GET', '/v1/settings/jobs');
const sua = (body: unknown, ai = 'AD') => w.call(ai, 'PATCH', '/v1/settings/jobs', { body });
const caiDatTen = async (ten: string) =>
  (
    await w.tdb.db
      .select({ gt: caiDat.giaTri })
      .from(caiDat)
      .where(and(eq(caiDat.ten, ten), isNull(caiDat.deletedAt)))
  )[0]?.gt;
const nhatKy = () =>
  w.tdb.db.select().from(auditLog).where(eq(auditLog.action, 'cai_dat.cong_tac_job'));

describe('công tắc job', () => {
  it('chưa cài thì tắt cả sáu; chỉ người có CAIDAT xem và đổi', async () => {
    const r = await xem();
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('JobSwitches', r, 200);
    expect(r.body).toEqual(TAT);
    for (const ai of ['QL', 'TN1', 'NV1']) {
      expect((await xem(ai)).status, ai).toBe(403);
      expect((await sua({ lap_phi: true }, ai)).status, ai).toBe(403);
    }
    expect(await caiDatTen('LapPhiTuDong')).toBeUndefined();
  });

  it('đổi công tắc thì ghi một dòng nhật ký, gửi lại không ghi thêm, job đọc đúng', async () => {
    const r = await sua({ nhac_bao_cao: true, lap_phi: false });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expectSchema('JobSwitches', r, 200);
    expect(r.body).toEqual({ ...TAT, nhac_bao_cao: true });
    expect(await caiDatTen('NhacBaoCaoTuDong')).toBe('true');
    expect(await caiDatTen('LapPhiTuDong')).toBeUndefined();
    let nk = await nhatKy();
    expect(nk).toHaveLength(1);
    expect(nk[0]!.before).toEqual({ nhac_bao_cao: false });
    expect(nk[0]!.after).toEqual({ nhac_bao_cao: true });

    expect((await sua({ nhac_bao_cao: true })).status).toBe(200);
    expect((await sua({})).body).toEqual(r.body);
    expect(await nhatKy()).toHaveLength(1);

    const bat = await chayHangNgay(w.tdb.db);
    expect(bat).toMatchObject({ nhac_bao_cao_bat: true, sinh_viec_bat: false });

    expect((await sua({ nhac_bao_cao: false })).body).toEqual(TAT);
    expect(await caiDatTen('NhacBaoCaoTuDong')).toBe('false');
    nk = await nhatKy();
    expect(nk).toHaveLength(2);
    expect((await chayHangNgay(w.tdb.db)).nhac_bao_cao_bat).toBe(false);
  });

  it('cả sáu công tắc bật thì job thấy bật', async () => {
    const tatCaBat = Object.fromEntries(Object.keys(TAT).map((k) => [k, true]));
    expect((await sua(tatCaBat)).body).toEqual(tatCaBat);
    expect(await chayHangNgay(w.tdb.db)).toMatchObject({
      lap_cong_no_bat: true,
      sinh_viec_bat: true,
      nhac_bao_cao_bat: true,
      nhac_gia_han_bat: true,
      nhac_hddt_bat: true,
      nhac_bao_cao_nv_bat: true,
    });
  });

  it('từ chối trường lạ và giá trị không phải boolean', async () => {
    for (const body of [{ nhac_no: true }, { lap_phi: 'true' }, { lap_phi: null }]) {
      expect((await sua(body)).status, JSON.stringify(body)).toBe(400);
    }
  });
});

describe('nhà cung cấp mặc định của dịch vụ', () => {
  const dong = [{ ma_dv: 'KT01', don_gia: 1_000_000, cach_ban: 'gioi_thieu_ncc_thu' }];
  const bao = () => w.call('NV1', 'POST', '/v1/quotes', { body: { khach_hang_id: w.kh.K1, dong } });

  it('mã đối tác phải có trong danh mục; đặt rồi thì báo giá không cần chọn', async () => {
    await w.tdb.db.insert(doiTac).values({ code: 'DT010', tenDt: 'Đối tác Giả' });
    const [kt] = await w.tdb.db.select().from(dichVu).where(eq(dichVu.maDv, 'KT01'));
    const url = `/v1/services/${kt!.id}`;

    const truoc = await bao();
    expect(truoc.status).toBe(400);
    expect(JSON.stringify(truoc.body)).toContain('chọn nhà cung cấp');

    const la = await w.call('AD', 'PATCH', url, {
      body: { doi_tac_code: 'DT999' },
      version: kt!.version,
    });
    expect(la.status).toBe(400);
    expect(JSON.stringify(la.body)).toContain('Không có đối tác DT999');
    const taoLa = await w.call('AD', 'POST', '/v1/services', {
      body: { ma_dv: 'NCC01', ten_dv: 'Dịch vụ thử', doi_tac_code: 'DT999' },
    });
    expect(taoLa.status).toBe(400);

    const dat = await w.call('AD', 'PATCH', url, {
      body: { doi_tac_code: 'DT010' },
      version: kt!.version,
    });
    expect(dat.status, JSON.stringify(dat.body)).toBe(200);
    expect(dat.body.doi_tac_code).toBe('DT010');
    const sau = await bao();
    expect(sau.status, JSON.stringify(sau.body)).toBe(201);
    expect(sau.body.dong[0].doi_tac_code).toBe('DT010');
  });

  it('mã lạ có sẵn từ dữ liệu cũ không chặn sửa trường khác; bỏ được mã', async () => {
    // CKS01 được nạp thẳng với DT001, không có trong danh mục đối tác.
    const [cks] = await w.tdb.db.select().from(dichVu).where(eq(dichVu.maDv, 'CKS01'));
    const url = `/v1/services/${cks!.id}`;
    const r = await w.call('AD', 'PATCH', url, {
      body: { ten_dv: 'Chữ ký số mới', doi_tac_code: 'DT001' },
      version: cks!.version,
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const bo = await w.call('AD', 'PATCH', url, {
      body: { doi_tac_code: null },
      version: r.body.version,
    });
    expect(bo.body.doi_tac_code).toBeNull();
  });
});
