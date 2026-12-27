// K34a: khách sắp mất Zalo (menu 06) — danh sách, phạm vi, thông báo mỗi ngày. Dữ liệu giả, Zalo giả.
import { randomBytes } from 'node:crypto';
import { ngay_viet_nam } from '@dnl/domain';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  caiDat,
  khachHang,
  khLienHe,
  lienHe,
  rolePermissions,
  roles,
  thongBao,
  zaloSuKien,
} from '../src/db/schema/index.js';
import { baoSapMat } from '../src/tich-hop/zalo/sap-mat.js';
import { ghiSuKien, xuLyChoXuLy } from '../src/tich-hop/zalo/su-kien.js';
import { ZALO_CTX, type ZaloCtx } from '../src/tich-hop/zalo/zalo-ctx.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

const GIO = 3_600_000;

interface Dong {
  lien_he_id: string;
  ho_ten: string;
  mo: boolean;
  con_gio: number | null;
  loi_nhan: string;
  khach_hang: { ma: string; vai_tro: string; nv_phu_trach: { id: string } | null }[];
}
interface Ds {
  so_sap_dong: number;
  so_da_dong: number;
  items: Dong[];
}

let w: CrmWorld;
let ctx: ZaloCtx;
const db = () => w.tdb.db;

beforeAll(async () => {
  w = await createCrmWorld({
    ZALO_CHE_DO: 'gia',
    ZALO_APP_ID: '360846524940903967',
    ZALO_OA_SECRET: 'oa-secret-gia-chi-de-test',
    TICH_HOP_KHOA: randomBytes(32).toString('base64'),
  });
  ctx = w.app.get<ZaloCtx>(ZALO_CTX);
});
afterAll(async () => {
  await w.close();
});

beforeEach(async () => {
  await db().execute(sql`truncate crm.trao_doi`);
  await db().delete(thongBao);
  await db().delete(zaloSuKien);
  await db().delete(khLienHe);
  await db().update(khachHang).set({ lienHeId: null, trangThai: 'dang_hop_tac', nvPhapLy: null });
  await db().delete(lienHe);
  await db()
    .delete(caiDat)
    .where(sql`${caiDat.ten} in ('ZaloOA_Ten', 'TenVietTat')`);
});

let so = 0;
/** Người liên hệ giả đã liên kết Zalo, cửa sổ còn `con` giờ tính từ `moc` (âm = đã đóng). */
async function nguoi(
  con: number | null,
  them: Partial<typeof lienHe.$inferInsert> = {},
  moc = Date.now(),
) {
  so++;
  const [d] = await db()
    .insert(lienHe)
    .values({
      code: `LH${7000 + so}`,
      hoTen: `Người Thử ${so}`,
      sdt: '0900000000',
      zaloUid: `70000000000000${so}`,
      // Cửa sổ 7 ngày trừ biên 12 giờ = 156 giờ; thêm nửa giờ để phép làm tròn xuống ra đúng `con`.
      zaloTuongTacCuoi: con === null ? null : new Date(moc - (156 - con - 0.5) * GIO),
      ...them,
    })
    .returning();
  return d!;
}

async function gan(lienHeId: string, khachId: string, vaiTro?: string) {
  so++;
  await db()
    .insert(khLienHe)
    .values({ code: `KL${7000 + so}`, khachHangId: khachId, lienHeId, vaiTro });
}

const xem = (who: string | null) => w.call(who, 'GET', '/v1/zalo/expiring-contacts');
async function ds(who: string): Promise<Ds> {
  const res = await xem(who);
  expectSchema('ZaloExpiringList', res, 200);
  return res.body as Ds;
}
const ids = (d: Ds) => d.items.map((x) => x.lien_he_id);

describe('GET /v1/zalo/expiring-contacts', () => {
  it('một người hai doanh nghiệp chỉ một dòng; còn mở trước, giờ còn lại tăng dần', async () => {
    await db().insert(caiDat).values({ code: 'CD7001', ten: 'ZaloOA_Ten', giaTri: 'OA Giả' });
    await db().insert(caiDat).values({ code: 'CD7002', ten: 'TenVietTat', giaTri: 'ABC' });
    const hai = await nguoi(30);
    await gan(hai.id, w.kh.K1!, 'Giám đốc');
    await gan(hai.id, w.kh.K2!, 'Kế toán');
    const gap = await nguoi(3);
    await gan(gap.id, w.kh.K1!);
    const dong = await nguoi(-20);
    await gan(dong.id, w.kh.K1!);
    const xa = await nguoi(100);
    await gan(xa.id, w.kh.K1!);
    const cu = await nguoi(-24 * 20);
    await gan(cu.id, w.kh.K1!);
    const email = await nguoi(-24 * 20, { zaloUuTienEmail: true, zaloKhongPh: 3 });
    await gan(email.id, w.kh.K1!);

    const d = await ds('AD');
    expect(ids(d)).toEqual([gap.id, hai.id, email.id, dong.id]);
    expect(d).toMatchObject({ so_sap_dong: 2, so_da_dong: 2 });
    const x = d.items[1]!;
    expect(x.con_gio).toBe(30);
    expect(x.khach_hang.map((k) => [k.ma, k.vai_tro])).toEqual([
      ['KH9001', 'Giám đốc'],
      ['KH9002', 'Kế toán'],
    ]);
    expect(x.loi_nhan).toContain('Anh/chị');
    expect(x.loi_nhan).toContain('“OA Giả” để ABC');
    expect(JSON.stringify(d)).not.toContain(hai.zaloUid);
  });

  it('người liên hệ chính chưa gắn dòng là "Chủ DN"; không trùng khi đã gắn', async () => {
    const a = await nguoi(10);
    await db().update(khachHang).set({ lienHeId: a.id }).where(eq(khachHang.id, w.kh.K1!));
    const b = await nguoi(20);
    await db().update(khachHang).set({ lienHeId: b.id }).where(eq(khachHang.id, w.kh.K2!));
    await gan(b.id, w.kh.K2!, 'Kế toán');
    const d = await ds('AD');
    expect(d.items.map((x) => x.khach_hang.map((k) => k.vai_tro))).toEqual([
      ['Chủ DN'],
      ['Kế toán'],
    ]);
  });

  it('khách không "Đang hợp tác" không hiện', async () => {
    const a = await nguoi(10);
    await gan(a.id, w.kh.K1!);
    await db().update(khachHang).set({ trangThai: 'tam_dung' }).where(eq(khachHang.id, w.kh.K1!));
    expect((await ds('AD')).items).toEqual([]);
  });

  it('phạm vi: chỉ thấy người và doanh nghiệp trong phạm vi', async () => {
    const rieng = await nguoi(10);
    await gan(rieng.id, w.kh.K1!); // NV1
    const chung = await nguoi(20);
    await gan(chung.id, w.kh.K1!);
    await gan(chung.id, w.kh.K3!); // NV3, ngoài cây TN1

    const nv2 = await ds('NV2');
    expect(nv2.items).toEqual([]);
    const nv1 = await ds('NV1');
    expect(ids(nv1)).toEqual([rieng.id, chung.id]);
    expect(nv1.items[1]!.khach_hang.map((k) => k.ma)).toEqual(['KH9001']);
    const nv3 = await ds('NV3');
    expect(ids(nv3)).toEqual([chung.id]);
    expect(nv3.items[0]!.khach_hang.map((k) => k.ma)).toEqual(['KH9003']);
    expect(JSON.stringify(nv3)).not.toContain('KH9001');
    const tn1 = await ds('TN1');
    expect(ids(tn1)).toEqual([rieng.id, chung.id]);
    expect(tn1.items[1]!.khach_hang.map((k) => k.ma)).toEqual(['KH9001']);
  });

  it('vai trò Nhân viên không thấy khách mình chỉ là NV pháp lý', async () => {
    const a = await nguoi(10);
    await gan(a.id, w.kh.K1!);
    await db().update(khachHang).set({ nvPhapLy: w.id.PL }).where(eq(khachHang.id, w.kh.K1!));
    expect((await ds('PL')).items).toEqual([]);
  });

  it('chưa đăng nhập, khách, nhà cung cấp, thiếu TD_GUI bị từ chối', async () => {
    expect((await xem(null)).status).toBe(401);
    expect((await xem('KHA')).status).toBe(403);
    expect((await xem('NCC')).status).toBe(403);
    const [nv] = await db().select().from(roles).where(eq(roles.code, 'NV'));
    const quyen = and(
      eq(rolePermissions.roleId, nv!.id),
      eq(rolePermissions.permissionCode, 'TD_GUI'),
    );
    await db().delete(rolePermissions).where(quyen);
    try {
      expect((await xem('NV1')).status).toBe(403);
    } finally {
      await db().insert(rolePermissions).values({ roleId: nv!.id, permissionCode: 'TD_GUI' });
    }
  });

  it('khách nhắn lại OA thì hạn làm mới và dòng rời danh sách', async () => {
    const a = await nguoi(10, { zaloKhongPh: 3, zaloUuTienEmail: true });
    await gan(a.id, w.kh.K1!);
    expect(ids(await ds('NV1'))).toEqual([a.id]);
    await ghiSuKien(db(), {
      maNgoai: 'z:sap-mat-1',
      nguon: 'webhook',
      uid: a.zaloUid!,
      loai: 'user_send_text',
      noiDung: 'OK',
      lucGui: new Date(),
    });
    await xuLyChoXuLy(ctx);
    expect((await ds('NV1')).items).toEqual([]);
  });
});

describe('thông báo khách sắp mất Zalo', () => {
  const HOM_NAY = ngay_viet_nam(new Date());
  const luc = (hm: string) => new Date(`${HOM_NAY}T${hm}:00+07:00`);
  const moc = luc('10:00').getTime();
  const thongBaoSapMat = () =>
    db()
      .select()
      .from(thongBao)
      .where(eq(thongBao.khoaTrung, `zalo-sap-mat:${HOM_NAY}`));

  it('trong khung 09:00–12:00, mỗi người phụ trách một lần mỗi ngày, đếm theo người liên hệ', async () => {
    const hai = await nguoi(20, { zaloKhongPh: 1 }, moc);
    await gan(hai.id, w.kh.K1!); // NV1
    await gan(hai.id, w.kh.K2!); // NV2
    const b = await nguoi(30, { zaloKhongPh: 2 }, moc);
    await gan(b.id, w.kh.K1!);
    const chuaNhac = await nguoi(20, { zaloKhongPh: 0 }, moc);
    await gan(chuaNhac.id, w.kh.K3!);
    const daDong = await nguoi(-10, { zaloKhongPh: 2 }, moc);
    await gan(daDong.id, w.kh.K3!);

    expect(await baoSapMat(db(), luc('08:59'))).toBe(0);
    expect(await baoSapMat(db(), luc('12:00'))).toBe(0);
    expect(await thongBaoSapMat()).toEqual([]);

    expect(await baoSapMat(db(), luc('10:00'))).toBe(2);
    const tb = await thongBaoSapMat();
    const cua = (nv: string) => tb.find((x) => x.userId === w.id[nv])!;
    expect(cua('NV1')).toMatchObject({
      tieuDe: '2 khách sắp mất kết nối Zalo',
      loai: 'td',
      link: 'zalo-expiring',
    });
    expect(cua('NV2').tieuDe).toBe('1 khách sắp mất kết nối Zalo');
    expect(JSON.stringify(tb)).not.toContain('Người Thử');

    expect(await baoSapMat(db(), luc('10:10'))).toBe(0);
    expect(await thongBaoSapMat()).toHaveLength(2);
  });
});
