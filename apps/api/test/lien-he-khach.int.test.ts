/** S35: gắn, sửa, gỡ người liên hệ của khách (`lk_khSave_`, `lk_khRemove_`). Dữ liệu giả. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { khachHang } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
});

afterAll(() => w?.close());

const loi = (res: Res, status: number, code: string) => {
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  expect(res.body.code).toBe(code);
};
const url = (kh: string, lh?: string) => `/v1/customers/${w.kh[kh]}/contacts${lh ? `/${lh}` : ''}`;
const gan = (who: string, kh: string, body: object) => w.call(who, 'POST', url(kh), { body });
const go = (who: string, kh: string, lh: string) => w.call(who, 'DELETE', url(kh, lh));
const dauMoi = async (kh: string) =>
  (await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh[kh]!)))[0]!.lienHeId;

interface Dong {
  lien_he_id: string;
  version: number | null;
}

describe('người liên hệ của khách', () => {
  let giamDoc: string;
  let keToan: string;

  it('người đầu tiên thành đầu mối chính; người thứ hai thì không', async () => {
    const a = await gan('NV1', 'K1', {
      moi: { ho_ten: 'Giám đốc Giả', sdt: '0900 000 111' },
      vai_tro: 'Giám đốc',
    });
    expectSchema('CustomerContacts', a, 201);
    giamDoc = a.body.rows[0].lien_he_id;
    expect(await dauMoi('K1')).toBe(giamDoc);

    const b = await gan('NV1', 'K1', {
      moi: { ho_ten: 'Kế toán Giả', email: 'ketoan@example.test' },
      vai_tro: 'Kế toán',
      nhan_tb: true,
      loai_tin: ['chungTu'],
      kenh_tin: 'Chỉ Email',
    });
    expect(b.status, JSON.stringify(b.body)).toBe(201);
    keToan = (b.body.rows as Dong[]).find((r) => r.lien_he_id !== giamDoc)!.lien_he_id;
    expect(await dauMoi('K1')).toBe(giamDoc);
    expect(b.body.rows[1]).toMatchObject({
      nhan_tb: true,
      loai_tin: ['chungTu'],
      kenh_tin: 'Chỉ Email',
      la_chinh: false,
    });
  });

  it('một người gắn hai khách; số trùng dùng lại người đã thấy được', async () => {
    const r = await gan('TN1', 'K2', { moi: { ho_ten: 'Tên khác', sdt: '0900000111' } });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.rows).toEqual([expect.objectContaining({ lien_he_id: giamDoc })]);
    loi(await gan('TN1', 'K2', { lien_he_id: giamDoc }), 409, 'da_gan');
  });

  it('người ngoài phạm vi không gắn được, kể cả khi biết id hay số điện thoại', async () => {
    loi(await gan('NV3', 'K3', { lien_he_id: keToan }), 404, 'not_found');
    loi(await gan('NV3', 'K3', { moi: { ho_ten: 'x', sdt: '0900000111' } }), 409, 'trung_sdt');
    expect((await gan('NV3', 'K1', { lien_he_id: giamDoc })).status).toBe(404);
    expect((await gan('KHA', 'K1', { lien_he_id: giamDoc })).status).toBe(403);
    expect((await go('NV3', 'K1', keToan)).status).toBe(404);
  });

  it('sửa vai trò, đặt đầu mối chính; phiên bản cũ bị chặn', async () => {
    const r = await w.call('NV1', 'PATCH', url('K1', keToan), {
      body: { vai_tro: 'Kế toán trưởng', loai_tin: [], la_chinh: true },
      version: 1,
    });
    expectSchema('CustomerContacts', r, 200);
    expect(r.body.rows[0]).toMatchObject({
      lien_he_id: keToan,
      vai_tro: 'Kế toán trưởng',
      loai_tin: null,
      la_chinh: true,
      version: 2,
    });
    expect(await dauMoi('K1')).toBe(keToan);
    const cu = await w.call('NV1', 'PATCH', url('K1', keToan), {
      body: { vai_tro: 'x' },
      version: 1,
    });
    loi(cu, 409, 'version_conflict');
  });

  it('gỡ đầu mối chính thì chuyển sang người còn lại, khách kia không mất', async () => {
    const r = await go('NV1', 'K1', keToan);
    expectSchema('CustomerContacts', r, 200);
    expect((r.body.rows as Dong[]).map((x) => x.lien_he_id)).toEqual([giamDoc]);
    expect(await dauMoi('K1')).toBe(giamDoc);

    expect((await go('NV1', 'K1', giamDoc)).body.rows).toEqual([]);
    expect(await dauMoi('K1')).toBeNull();
    const k2 = await w.call('NV2', 'GET', `/v1/customers/${w.kh.K2}`);
    expect(k2.body.lien_he).toEqual([expect.objectContaining({ lien_he_id: giamDoc })]);
  });

  it('tài khoản khách không thấy cài đặt nhận tin', async () => {
    await gan('NV1', 'K1', { lien_he_id: giamDoc, kenh_tin: 'Chỉ Zalo', ghi_chu: 'nội bộ' });
    const ho = await w.call('KHA', 'GET', `/v1/customers/${w.kh.K1}`);
    expect(ho.status).toBe(200);
    expect(ho.body.lien_he[0]).toMatchObject({ kenh_tin: null, ghi_chu: null, loai_tin: null });
  });
});
