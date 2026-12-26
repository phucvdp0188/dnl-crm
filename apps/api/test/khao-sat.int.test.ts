/** K28: khảo sát hài lòng. Dữ liệu giả, địa chỉ `example.*`, không gửi ra ngoài. */
import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { napThang } from '../src/bang-viec/du-lieu-thang.js';
import {
  auditLog,
  caiDat,
  dichVu,
  duAn,
  khachHang,
  khaoSat,
  khDichVu,
  publicLink,
  thongBao,
  tinDi,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { HopThuGia } from '../src/tich-hop/email/email-sender.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
const hop = new HopThuGia();
const homNay = ngay_viet_nam();
const cong = (n: number) =>
  new Date(Date.parse(`${homNay}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

let ip = 0;
const khach = (method: 'GET' | 'POST', token: string, body?: unknown, tu?: string) =>
  w.app.inject({
    method,
    url: `/v1/public/surveys/${token}${method === 'POST' ? ':respond' : ''}`,
    remoteAddress: tu ?? `10.9.0.${++ip}`,
    ...(body === undefined ? {} : { payload: body as object }),
  });
const tokenCua = (link: string) => link.split('/khao-sat/')[1]!;

const gui = (ai: string, khachMa = 'K1', them: Record<string, unknown> = {}) =>
  w.call(ai, 'POST', '/v1/surveys', {
    body: { khach_hang_id: w.kh[khachMa], loai: 'dinh_ky', kenh: 'link', ...them },
  });

async function phieuMoi(khachMa = 'K1') {
  const r = await gui('AD', khachMa);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return { id: r.body.survey.id as string, token: tokenCua(r.body.link as string) };
}

async function donDep() {
  const db = w.tdb.db;
  await db.delete(tinDi);
  await db.delete(publicLink);
  await db.delete(thongBao);
  await db.delete(khaoSat);
  await db.delete(duAn);
  hop.xoa();
}

beforeAll(async () => {
  w = await createCrmWorld({ EMAIL_CHE_DO: 'gia' });
  for (const [k, id] of Object.entries(w.kh)) {
    await w.tdb.db
      .update(khachHang)
      .set({ email: `${k.toLowerCase()}@example.com`, trangThai: 'dang_hop_tac' })
      .where(eq(khachHang.id, id));
  }
});
afterAll(async () => {
  await w.close();
});
beforeEach(donDep);

describe('gửi và xem', () => {
  it('gửi lấy link: phản hồi đúng hợp đồng, danh sách không trả link, mỗi lần lấy link ghi nhật ký', async () => {
    const r = await gui('NV1');
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expectSchema('SurveySent', r, 201);
    expect(r.body.link).toContain('/khao-sat/');
    expect(r.body.tin_nhan).toContain(r.body.link);
    expect(r.body.survey).toMatchObject({
      trang_thai: 'cho_tra_loi',
      kenh: 'link',
      nv_id: w.id.NV1,
    });

    const ds = await w.call('NV1', 'GET', '/v1/surveys');
    expectSchema('SurveyList', ds, 200);
    expect(ds.body.data).toHaveLength(1);
    expect(JSON.stringify(ds.body)).not.toContain('/khao-sat/');

    const l = await w.call('NV1', 'POST', `/v1/surveys/${r.body.survey.id}:link`);
    expectSchema('SurveyLink', l, 200);
    expect(l.body.link).toBe(r.body.link);
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'khao_sat.lay_link'));
    expect(nk.length).toBeGreaterThan(0);
  });

  it('gửi lại cùng Idempotency-Key: một phiếu, không lưu link', async () => {
    const body = { khach_hang_id: w.kh.K1, loai: 'dinh_ky', kenh: 'link' };
    const a = await w.call('NV1', 'POST', '/v1/surveys', { body, key: 'khao-sat-lap-1' });
    const b = await w.call('NV1', 'POST', '/v1/surveys', { body, key: 'khao-sat-lap-1' });
    expect(a.body.link).toBeTruthy();
    expect(b.body.link).toBeNull();
    expect(b.body.survey.id).toBe(a.body.survey.id);
    expect(await w.tdb.db.select().from(khaoSat)).toHaveLength(1);
  });

  it('gửi email: xếp một thư có nút mở phiếu', async () => {
    const r = await gui('NV1', 'K1', { kenh: 'email' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const thu = await w.tdb.db.select().from(tinDi);
    expect(thu).toHaveLength(1);
    expect(JSON.stringify(thu[0])).toContain('/khao-sat/');
  });

  it('khách ngoài phạm vi: 404 cho gửi, xem, lấy link, xử lý', async () => {
    const { id } = await phieuMoi('K3');
    expect((await gui('NV1', 'K3')).status).toBe(404);
    expect((await w.call('NV1', 'GET', `/v1/surveys/${id}`)).status).toBe(404);
    expect((await w.call('NV1', 'POST', `/v1/surveys/${id}:link`)).status).toBe(404);
    expect(
      (
        await w.call('NV1', 'POST', `/v1/surveys/${id}:resolve`, {
          version: 1,
          body: { xu_ly: 'x' },
        })
      ).status,
    ).toBe(404);
    expect((await w.call('NV1', 'GET', '/v1/surveys')).body.data).toHaveLength(0);
    expect((await w.call('KHA', 'GET', '/v1/surveys')).status).toBe(403);
    expect((await w.call(null, 'GET', '/v1/surveys')).status).toBe(401);
  });
});

describe('trang công khai', () => {
  it('chỉ trả trường cần thiết, mở không đổi dữ liệu', async () => {
    const { id, token } = await phieuMoi();
    const r = await khach('GET', token);
    expect(r.statusCode, r.body).toBe(200);
    expectSchema('PublicSurvey', { status: 200, body: r.json(), headers: r.headers }, 200);
    expect(Object.keys(r.json()).sort()).toEqual(
      ['cong_ty', 'da_tra_loi', 'diem', 'han', 'ho_so', 'loai', 'ten_khach', 'tieu_chi'].sort(),
    );
    expect(r.headers['cache-control']).toContain('no-store');
    const [row] = await w.tdb.db.select().from(khaoSat).where(eq(khaoSat.id, id));
    expect(row!.version).toBe(1);
  });

  it('link sai 404, hết hạn 410', async () => {
    const { token } = await phieuMoi();
    expect((await khach('GET', 'x'.repeat(43))).statusCode).toBe(404);
    await w.tdb.db.update(publicLink).set({ hetHan: cong(-1) });
    expect((await khach('GET', token)).statusCode).toBe(410);
    expect((await khach('POST', token, { diem: 5 })).statusCode).toBe(410);
  });

  it('trả lời một lần; gửi lại đúng nội dung không đổi, khác thì 409', async () => {
    const { id, token } = await phieuMoi();
    const body = { diem: 5, nps: 10, tieu_chi: { 'Đúng hạn': 4 }, y_kien: 'Tốt', ten: 'Người Thử' };
    const a = await khach('POST', token, body);
    expect(a.statusCode, a.body).toBe(200);
    expectSchema('PublicSurveyResult', { status: 200, body: a.json(), headers: a.headers }, 200);
    expect(a.json()).toMatchObject({ da_tra_loi: true, diem: 5, thap: false });
    expect((await khach('POST', token, body)).statusCode).toBe(200);
    expect((await khach('POST', token, { ...body, diem: 1 })).statusCode).toBe(409);
    const [row] = await w.tdb.db.select().from(khaoSat).where(eq(khaoSat.id, id));
    expect(row).toMatchObject({ diem: 5, trangThai: 'da_tra_loi', version: 2 });
    expect((await w.call('NV1', 'POST', `/v1/surveys/${id}:link`)).status).toBe(409);
  });

  it('hai câu trả lời đồng thời: chỉ một được ghi', async () => {
    const { token } = await phieuMoi();
    const rs = await Promise.all([
      khach('POST', token, { diem: 5 }),
      khach('POST', token, { diem: 4 }),
    ]);
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  });

  it('dữ liệu sai bị từ chối', async () => {
    const { token } = await phieuMoi();
    for (const body of [{}, { diem: 6 }, { diem: 3, nps: 11 }, { diem: 3, khac: 1 }]) {
      expect((await khach('POST', token, body)).statusCode).toBe(400);
    }
  });

  it('giới hạn tần suất theo IP', async () => {
    let cuoi = 0;
    for (let i = 0; i < 70; i++)
      cuoi = (await khach('GET', 'x'.repeat(43), undefined, '10.8.8.8')).statusCode;
    expect(cuoi).toBe(429);
  });

  it('điểm thấp: cần xử lý, báo trưởng nhóm, người phụ trách, một Admin; xử lý bằng If-Match', async () => {
    await w.tdb.db
      .update(khachHang)
      .set({ truongNhom: w.id.TN1 })
      .where(eq(khachHang.id, w.kh.K1!));
    const { id, token } = await phieuMoi();
    const a = await khach('POST', token, { diem: 2, y_kien: 'Chậm' });
    expect(a.json()).toMatchObject({ thap: true });
    const tb = await w.tdb.db.select().from(thongBao);
    expect(tb.map((t) => t.userId).sort()).toEqual([w.id.AD, w.id.NV1, w.id.TN1].sort());

    const url = `/v1/surveys/${id}:resolve`;
    const xu_ly = { xu_ly: 'Đã gọi lại' };
    expect((await w.call('NV1', 'POST', url, { body: xu_ly })).status).toBe(428);
    expect((await w.call('NV1', 'POST', url, { version: 1, body: xu_ly })).status).toBe(409);
    const r = await w.call('NV1', 'POST', url, { version: 2, body: xu_ly });
    expectSchema('Survey', r, 200);
    expect(r.body).toMatchObject({ trang_thai: 'da_xu_ly', xu_ly: 'Đã gọi lại', version: 3 });
    const tk = await w.call('NV1', 'GET', '/v1/surveys/summary');
    expectSchema('SurveySummary', tk, 200);
    expect(tk.body).toMatchObject({ gui: 1, tra_loi: 1, diem_tb: 2 });
  });
});

describe('cài đặt và tự gửi', () => {
  const chay = () =>
    chayHangNgay(w.tdb.db, homNay, {
      email: hop,
      webUrl: 'http://localhost:3000',
      linkSecret: 'x'.repeat(43),
    });
  const bat = (body: Record<string, unknown>) =>
    w.call('AD', 'PATCH', '/v1/settings/surveys', { body });
  const themDuAn = async () => {
    await w.tdb.db.insert(duAn).values({
      code: 'DA9901',
      khachHangId: w.kh.K1!,
      trangThai: 'hoan_thanh',
      ngayKetThuc: cong(-5),
    });
  };

  beforeEach(async () => {
    await w.tdb.db.delete(caiDat).where(eq(caiDat.ten, 'KhaoSat_CauHinh'));
  });

  it('cài đặt chỉ CAIDAT, mặc định tắt; job tắt không tạo gì', async () => {
    expect((await w.call('NV1', 'GET', '/v1/settings/surveys')).status).toBe(403);
    expect((await w.call('QL', 'POST', '/v1/surveys:run-auto')).status).toBe(403);
    const r = await w.call('AD', 'GET', '/v1/settings/surveys');
    expectSchema('SurveySettings', r, 200);
    expect(r.body).toMatchObject({ bat: false, sau_ho_so: true, tre_ngay: 3, han_ngay: 30 });
    await themDuAn();
    const kq = await chay();
    expect(kq).toMatchObject({ khao_sat_bat: false, khao_sat_da_gui: 0 });
    expect(await w.tdb.db.select().from(khaoSat)).toHaveLength(0);
  });

  it('bật: gửi sau hồ sơ, chạy lại không nhân đôi', async () => {
    expect((await bat({ bat: true })).status).toBe(200);
    await themDuAn();
    expect((await chay()).khao_sat_da_gui).toBe(1);
    expect((await chay()).khao_sat_da_gui).toBe(0);
    const ds = await w.tdb.db.select().from(khaoSat);
    expect(ds).toMatchObject([
      { loai: 'sau_ho_so', nguon: 'DA9901', tuDong: true, nguoiGui: null, nvId: w.id.NV1 },
    ]);
    expect(await w.tdb.db.select().from(tinDi)).toHaveLength(1);
  });

  it('khách không có địa chỉ: không tạo phiếu', async () => {
    await bat({ bat: true });
    await themDuAn();
    await w.tdb.db.update(khachHang).set({ email: null }).where(eq(khachHang.id, w.kh.K1!));
    expect((await chay()).khao_sat_da_gui).toBe(0);
    expect(await w.tdb.db.select().from(khaoSat)).toHaveLength(0);
    await w.tdb.db
      .update(khachHang)
      .set({ email: 'k1@example.com' })
      .where(eq(khachHang.id, w.kh.K1!));
  });

  it('định kỳ: khách có dịch vụ kế toán từ trước mốc', async () => {
    await bat({ bat: true });
    await w.tdb.db
      .insert(dichVu)
      .values({ code: 'G0099', maDv: 'KT99', tenDv: 'Kế toán', nhomDv: 'ke_toan' });
    await w.tdb.db
      .insert(khDichVu)
      .values({ code: 'DVK9901', khachHangId: w.kh.K2!, maDv: 'KT99', tuNgay: cong(-400) });
    expect((await chay()).khao_sat_da_gui).toBe(1);
    expect(await w.tdb.db.select().from(khaoSat)).toMatchObject([
      { loai: 'dinh_ky', nguon: homNay.slice(0, 7), khachHangId: w.kh.K2 },
    ]);
    await w.tdb.db.delete(khDichVu);
  });

  it('phiếu quá hạn chuyển hết hạn', async () => {
    const { id } = await phieuMoi();
    await w.tdb.db.update(khaoSat).set({ hetHan: cong(-1) });
    expect((await w.call('NV1', 'GET', `/v1/surveys/${id}`)).body.trang_thai).toBe('het_han');
    await chay();
    const [row] = await w.tdb.db.select().from(khaoSat);
    expect(row!.trangThai).toBe('het_han');
  });

  it('điểm khảo sát vào Bảng việc đúng người, đúng tháng', async () => {
    const { token } = await phieuMoi();
    await khach('POST', token, { diem: 5 });
    const thang = await napThang(w.tdb.db, {
      ky: homNay.slice(0, 7),
      hom_nay: homNay,
      nv: [w.id.NV1!, w.id.NV2!],
    });
    expect(thang.khao_sat.get(w.id.NV1!)).toEqual([5]);
    expect(thang.khao_sat.get(w.id.NV2!)).toBeUndefined();
  });
});

describe('email tắt', () => {
  it('bật cài đặt nhưng EMAIL_CHE_DO=tat: job và gửi email không tạo phiếu', async () => {
    const t = await createCrmWorld({ EMAIL_CHE_DO: 'tat' });
    try {
      await t.tdb.db
        .update(khachHang)
        .set({ email: 'k1@example.com', trangThai: 'dang_hop_tac' })
        .where(eq(khachHang.id, t.kh.K1!));
      await t.call('AD', 'PATCH', '/v1/settings/surveys', { body: { bat: true } });
      await t.tdb.db.insert(duAn).values({
        code: 'DA9902',
        khachHangId: t.kh.K1!,
        trangThai: 'hoan_thanh',
        ngayKetThuc: cong(-5),
      });
      const run = await t.call('AD', 'POST', '/v1/surveys:run-auto');
      expectSchema('SurveyRunResult', run, 200);
      expect(run.body).toMatchObject({ bat: true, da_gui: 0 });
      const gui = await t.call('NV1', 'POST', '/v1/surveys', {
        body: { khach_hang_id: t.kh.K1, loai: 'dinh_ky', kenh: 'email' },
      });
      expect(gui.status).toBe(409);
      expect(await t.tdb.db.select().from(khaoSat)).toHaveLength(0);
    } finally {
      await t.close();
    }
  });
});
