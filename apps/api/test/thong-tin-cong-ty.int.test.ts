/** S78: Cài đặt → Công ty (`/v1/settings/company`). Dữ liệu giả. */
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, caiDat } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

const LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAD0lEQVR4nGNgKNwDQhAKAB4KBLUsUNttAAAAAElFTkSuQmCC';

let w: CrmWorld;
beforeAll(async () => {
  w = await createCrmWorld();
});
afterAll(async () => {
  await w.close();
});

const xem = (ai = 'AD') => w.call(ai, 'GET', '/v1/settings/company');
const sua = (body: unknown, ai = 'AD') => w.call(ai, 'PATCH', '/v1/settings/company', { body });
const caiDatTen = async (ten: string) =>
  (
    await w.tdb.db
      .select({ gt: caiDat.giaTri })
      .from(caiDat)
      .where(and(eq(caiDat.ten, ten), isNull(caiDat.deletedAt)))
  )[0]?.gt;
const nhatKy = () =>
  w.tdb.db.select().from(auditLog).where(eq(auditLog.action, 'cai_dat.thong_tin_cong_ty'));

describe('thông tin công ty', () => {
  it('chỉ CAIDAT xem và sửa', async () => {
    for (const ai of ['QL', 'NV1', 'KHA']) {
      expect((await xem(ai)).status).toBe(403);
      expect((await sua({ ten: 'X' }, ai)).status).toBe(403);
    }
  });

  it('lưu, đọc lại, xóa; nhật ký chỉ ghi trường đã đổi và không chứa ảnh', async () => {
    const r = await sua({
      ten: '  Công ty Giả ',
      mst: '0000000000-001',
      tam_ung_phan_tram: '0',
      logo: LOGO,
    });
    expect(r.status).toBe(200);
    expectSchema('CompanyProfile', r, 200);
    expect(r.body).toMatchObject({ ten: 'Công ty Giả', tam_ung_phan_tram: '0', logo: LOGO });
    expect((await xem()).body).toEqual(r.body);
    expect(await caiDatTen('TenCongTy')).toBe('Công ty Giả');
    expect(await caiDatTen('LogoCongTy')).toBe(LOGO);

    const [dong] = await nhatKy();
    expect(dong!.after).toMatchObject({
      ten: 'Công ty Giả',
      logo: { co: true, so_ky_tu: LOGO.length },
    });
    expect(JSON.stringify([dong!.before, dong!.after])).not.toContain('base64');

    // Gửi lại giá trị đang có: không ghi thêm nhật ký.
    expect((await sua({ ten: 'Công ty Giả' })).status).toBe(200);
    expect(await nhatKy()).toHaveLength(1);

    expect((await sua({ ten: '', logo: '' })).body).toMatchObject({ ten: '', logo: '' });
    expect(await nhatKy()).toHaveLength(2);
  });

  it('từ chối giá trị sai; dữ liệu cũ sai định dạng không chặn trường khác', async () => {
    for (const body of [
      { mst: '123' },
      { email: 'khong-phai-email' },
      { han_thanh_toan_ngay: '0' },
      { han_nop_chung_tu: '32' },
      { tam_ung_phan_tram: '101' },
      { mau_thuong_hieu: 'xanh' },
      { ten: 'a\nb' },
      { logo: 'data:image/png;base64,AAAA' },
      { logo: 'https://example.test/logo.png' },
      { logo: `${LOGO.replace(/=+$/, '')}${'A'.repeat(60_000)}` },
      { la: 'x' },
    ]) {
      expect((await sua(body)).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    await w.tdb.db
      .insert(caiDat)
      .values({ code: 'CD-CU', ten: 'PhatViPhamPhanTram', giaTri: '8%' });
    expect((await sua({ dia_danh: 'Huế' })).status).toBe(200);
    expect((await xem()).body).toMatchObject({ phat_vi_pham_phan_tram: '8%', dia_danh: 'Huế' });
  });

  it('đổi ngân hàng ở tài khoản nhận tiền thì tên ngân hàng in trên văn bản đổi theo', async () => {
    const luu = (bin: string) =>
      w.call('AD', 'PUT', '/v1/settings/payment-account', {
        body: { bin, so_tai_khoan: '0123456789' },
      });
    expect((await luu('970436')).status).toBe(200);
    const dau = await caiDatTen('NganHang');
    expect(dau).toBeTruthy();

    // Không đổi BIN: giữ tên đã chỉnh tay (hoặc chuyển từ hệ cũ).
    await w.tdb.db
      .update(caiDat)
      .set({ giaTri: 'Tên đầy đủ riêng' })
      .where(eq(caiDat.ten, 'NganHang'));
    expect((await luu('970436')).status).toBe(200);
    expect(await caiDatTen('NganHang')).toBe('Tên đầy đủ riêng');

    expect((await luu('970415')).status).toBe(200);
    expect(await caiDatTen('NganHang')).not.toBe('Tên đầy đủ riêng');
    expect(await caiDatTen('NganHang')).not.toBe(dau);
  });
});
