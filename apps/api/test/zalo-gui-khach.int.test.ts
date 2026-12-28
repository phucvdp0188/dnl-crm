// Lát e (S43): gửi khách qua Zalo, dự phòng, giữ kết nối, trả lời trao đổi, nhắc nợ.
import { randomBytes } from 'node:crypto';
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditService } from '../src/audit/audit.service.js';
import { defineSystemActor } from '../src/auth/system-actor.js';
import { nhacNoTuDong } from '../src/cong-no/nhac-no.service.js';
import {
  caiDat,
  congNo,
  hoSoChungTu,
  khachHang,
  nhacNo,
  khLienHe,
  lienHe as bangLienHe,
  nhomTin,
  tinDi,
  traoDoi,
  zaloSuKien,
  znsMau,
} from '../src/db/schema/index.js';
import { guiChoKhach } from '../src/tich-hop/gui-khach/thong-bao-khach.js';
import { HopThuGia } from '../src/tich-hop/email/email-sender.js';
import { dongTinQuaHan, guiTinCho } from '../src/tich-hop/hang-doi/tin-di.worker.js';
import { xepGiuKetNoi } from '../src/tich-hop/zalo/giu-ket-noi.js';
import { LoiZalo } from '../src/tich-hop/zalo/zalo-client.js';
import type { ZaloGia } from '../src/tich-hop/zalo/zalo-gia.js';
import { guiTinZaloCho } from '../src/tich-hop/zalo/tin-zalo.js';
import { ZALO_CTX, type ZaloCtx } from '../src/tich-hop/zalo/zalo-ctx.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

const GIO = 3_600_000;
const NGAY = 24 * GIO;

let w: CrmWorld;
let ctx: ZaloCtx;
let gia: ZaloGia;

beforeAll(async () => {
  w = await createCrmWorld({
    ZALO_CHE_DO: 'gia',
    ZALO_APP_ID: '360846524940903967',
    ZALO_OA_SECRET: 'oa-secret-gia-chi-de-test',
    TICH_HOP_KHOA: randomBytes(32).toString('base64'),
    EMAIL_CHE_DO: 'gia',
  });
  ctx = w.app.get<ZaloCtx>(ZALO_CTX);
  gia = ctx.client as ZaloGia;
  const t = await gia.doiMa('code', 'verifier');
  await ctx.tokens.luuSauOAuth(t, '388613280878808645', 'test');
});
afterAll(async () => {
  await w.close();
});

beforeEach(async () => {
  const db = w.tdb.db;
  await db.execute(
    sql`truncate sys.tin_di, sys.nhom_tin, crm.trao_doi, fin.nhac_no, fin.cong_no cascade`,
  );
  await db.delete(khLienHe);
  await db.delete(bangLienHe);
  await db.delete(caiDat).where(sql`${caiDat.ten} like 'Zalo%' or ${caiDat.ten} like 'NhacNo%'`);
  await db.update(khachHang).set({ email: null, zaloNhacGiuLuc: null });
  // ZNS có ngân sách và quy tắc (K35b): mẫu có giá, gửi mọi giờ, không chặn trùng mẫu giữa các ca.
  await db.execute(sql`truncate crm.zns_gui, crm.zns_mau cascade`);
  for (const [ten, gt] of [
    ['ZNS_GioTu', '00:00'],
    ['ZNS_GioDen', '23:59'],
    ['ZNS_KhongTrung', '0'],
    ['ZNS_NganSach', '1000000'],
    ['ZNS_TuDong', '300000'],
    ['ZNS_ChienDich', '700000'],
    ['ZNS_TranNgay', '100000'],
  ]) {
    await db.execute(sql`insert into sys.cai_dat (code, ten, gia_tri) values (${ten}, ${ten}, ${gt})
      on conflict (code) do nothing`);
  }
  await db.insert(znsMau).values(
    ['12345', 'mau1'].map((templateId, i) => ({
      code: `ZM900${i}`,
      templateId,
      donGia: '200',
      daDuyet: true,
    })),
  );
});

const db = () => w.tdb.db;
const vong = (luc?: Date) => guiTinZaloCho(ctx, () => luc ?? new Date());
const tin = () => db().select().from(tinDi).orderBy(tinDi.createdAt, tinDi.kenh);
const nhom = () => db().select().from(nhomTin);

let nLienHe = 0;
async function lienHe(
  uid: string | null,
  email: string | null,
  them: {
    hoTen?: string;
    sdt?: string;
    kenhTin?: string;
    vaiTro?: string;
    khachId?: string;
  } = {},
) {
  const code = `LH${8000 + ++nLienHe}`;
  const [d] = await db()
    .insert(bangLienHe)
    .values({
      code,
      hoTen: them.hoTen ?? `Người ${uid ?? email}`,
      sdt: them.sdt,
      zaloUid: uid,
      email,
    })
    .returning();
  await db()
    .insert(khLienHe)
    .values({
      code: `K${code}`,
      khachHangId: them.khachId ?? w.kh.K1!,
      lienHeId: d!.id,
      kenhTin: them.kenhTin,
      vaiTro: them.vaiTro,
      nhanTb: true,
    });
  return d!;
}

/** Mở cửa sổ tương tác: khách nhắn OA cách đây `tuoiNgay` ngày. Gọi sau khi đã tạo người liên hệ. */
async function khachNhan(uid: string, tuoiNgay = 0, moc = Date.now()) {
  await db()
    .update(bangLienHe)
    .set({ zaloTuongTacCuoi: new Date(moc - tuoiNgay * NGAY) })
    .where(eq(bangLienHe.zaloUid, uid));
}

let nCaiDat = 0;
async function datCaiDat(ten: string, giaTri: string) {
  await db().delete(caiDat).where(eq(caiDat.ten, ten));
  await db()
    .insert(caiDat)
    .values({ code: `CD7${++nCaiDat}`, ten, giaTri });
}

const traLoi = (who: string, khachId = w.kh.K1!, noiDung = 'DNL đã nhận hồ sơ.') =>
  w.call(who, 'POST', `/v1/customers/${khachId}/conversations`, {
    body: { noi_dung: noiDung },
  });

const bao = (loai: 'khac' | 'thanhToan' = 'khac') =>
  db().transaction((tx) =>
    guiChoKhach(tx, {
      khachId: w.kh.K1!,
      loai,
      noiDung: 'Thông báo thử',
      tieuDeThu: 'Thông báo từ DNL',
      zalo: true,
      email: new HopThuGia(),
    }),
  );

describe('trả lời trao đổi', () => {
  it('cửa sổ mở: gửi Zalo, không email; trạng thái gửi theo dõi được', async () => {
    await lienHe('U1', 'a@example.net');
    await khachNhan('U1');
    const r = await traLoi('NV1');
    expectSchema('ConversationReplyResult', r, 201);
    expect(r.body).toMatchObject({ tin_zalo: 1, email: 0 });
    expect(await tin()).toHaveLength(1);
    const trang = () => w.call('NV1', 'GET', `/v1/customers/${w.kh.K1}/conversations`);
    const truoc = await trang();
    expectSchema('ConversationPage', truoc, 200);
    expect(truoc.body.rows[0]).toMatchObject({ gui: { trang_thai: 'dang_gui' } });
    await vong();
    expect((await trang()).body.rows[0]).toMatchObject({ gui: { trang_thai: 'da_gui' } });
    const [n] = await nhom();
    expect(n!.xongLuc).not.toBeNull();
    expect(n!.duPhong).toBeNull();
    expect(await tin()).toHaveLength(1);
  });

  it('Zalo từ chối: đúng một email dự phòng', async () => {
    await lienHe('U1', 'a@example.net');
    await khachNhan('U1');
    await traLoi('NV1');
    gia.datLoi('guiTuVan', new LoiZalo('tu_choi', 'zalo_n213'));
    await vong();
    await vong();
    const ds = await tin();
    expect(ds.filter((t) => t.kenh === 'email').map((t) => t.den)).toEqual(['a@example.net']);
  });

  it('không rõ kết quả thì không tự dự phòng', async () => {
    await lienHe('U1', 'a@example.net');
    await khachNhan('U1');
    await traLoi('NV1');
    gia.datLoi('guiTuVan', new LoiZalo('tam', 'mang'));
    await vong();
    const ds = await tin();
    expect(ds.map((t) => [t.kenh, t.trangThai])).toEqual([['zalo_tu_van', 'khong_ro']]);
    expect((await nhom())[0]!.xongLuc).not.toBeNull();
  });

  it('đóng cửa sổ: không email thì 422 và không ghi gì; có email thì gửi email', async () => {
    const lh = await lienHe('U1', null);
    const r = await traLoi('NV1');
    expect([r.status, r.body.code]).toEqual([422, 'khong_gui_duoc']);
    expect(await tin()).toHaveLength(0);
    expect(await nhom()).toHaveLength(0);
    expect(await db().select().from(traoDoi)).toHaveLength(0);
    await db().update(bangLienHe).set({ email: 'a@example.net' }).where(eq(bangLienHe.id, lh.id));
    const r2 = await traLoi('NV1');
    expect(r2.status).toBe(201);
    expect((await db().select().from(traoDoi))[0]).toMatchObject({ kenh: 'email' });
  });

  it('hai người liên hệ cùng một Zalo chỉ nhận một tin', async () => {
    await lienHe('U1', null);
    await lienHe('U1', null, { hoTen: 'Người thứ hai' });
    await khachNhan('U1');
    expect((await traLoi('NV1')).status).toBe(201);
    expect(await tin()).toHaveLength(1);
  });

  it('ngoài phạm vi 404, tài khoản khách 403', async () => {
    await lienHe('U1', 'a@example.net');
    expect((await traLoi('NV2')).status).toBe(404);
    expect((await traLoi('KHA')).status).toBe(403);
    expect(await tin()).toHaveLength(0);
  });
});

describe('dự phòng theo bảng kênh', () => {
  it('email song song: Chỉ Zalo chỉ nhận thư bù khi Zalo bị từ chối', async () => {
    await lienHe('U1', 'zalo@example.net', { kenhTin: 'Chỉ Zalo' });
    await lienHe('U2', 'email@example.net', { kenhTin: 'Chỉ Email' });
    await khachNhan('U1');
    await khachNhan('U2');
    const kq = await bao('thanhToan');
    expect(kq.nhom_id).not.toBeNull();
    let ds = await tin();
    expect(ds.filter((t) => t.kenh === 'email').map((t) => t.den)).toEqual(['email@example.net']);
    expect(ds.filter((t) => t.kenh === 'zalo_tu_van')).toHaveLength(1);
    gia.datLoi('guiTuVan', new LoiZalo('tu_choi', 'zalo_n213'));
    await vong();
    // Thư bù chỉ xếp khi cả bước đầu đã xong, kể cả thư song song.
    await guiTinCho(db(), new HopThuGia());
    ds = await tin();
    expect(
      ds
        .filter((t) => t.kenh === 'email')
        .map((t) => t.den)
        .sort(),
    ).toEqual(['email@example.net', 'zalo@example.net']);
  });

  it('ZNS khi Zalo lỗi; ZNS cũng lỗi thì mới email', async () => {
    await datCaiDat('ZaloZNS_Template', '12345');
    await datCaiDat('ZaloZNS_DuLieu', JSON.stringify({ noi_dung: '{noiDung}' }));
    await lienHe('U1', 'a@example.net', { sdt: '0900000001' });
    await khachNhan('U1');
    await bao();
    gia.datLoi('guiTuVan', new LoiZalo('tu_choi', 'zalo_n213'));
    await vong();
    await vong();
    expect((await tin()).map((t) => t.kenh).sort()).toEqual(['zalo_tu_van', 'zns']);

    await db().execute(sql`truncate sys.tin_di, sys.nhom_tin cascade`);
    // Lần Zalo từ chối trước đã đóng cửa sổ (Z23).
    await khachNhan('U1');
    await bao();
    gia.datLoi('guiTuVan', new LoiZalo('tu_choi', 'zalo_n213'));
    gia.datLoi('guiZns', new LoiZalo('tu_choi', 'zns_loi'));
    await vong();
    await vong();
    expect((await tin()).map((t) => t.kenh).sort()).toEqual(['email', 'zalo_tu_van', 'zns']);
  });

  it('tin Zalo hết hạn thì rơi xuống email', async () => {
    await lienHe('U1', 'a@example.net');
    await khachNhan('U1');
    await bao();
    await dongTinQuaHan(db(), new Date(Date.now() + 25 * GIO));
    const ds = await tin();
    expect(ds.map((t) => t.kenh).sort()).toEqual(['email', 'zalo_tu_van']);
  });

  it('hai vòng gửi song song không xếp đôi bước sau', async () => {
    await lienHe('U1', 'a@example.net');
    await lienHe('U2', null);
    await khachNhan('U1');
    await khachNhan('U2');
    await bao();
    const spy = vi.spyOn(gia, 'guiTuVan').mockRejectedValue(new LoiZalo('tu_choi', 'zalo_n213'));
    try {
      await Promise.all([vong(), vong()]);
    } finally {
      spy.mockRestore();
    }
    expect((await tin()).filter((t) => t.kenh === 'email')).toHaveLength(1);
  });
});

describe('giữ kết nối', () => {
  // Job chạy 06:00 giờ Việt Nam ngày mai; tin được gửi từ 08:00.
  const moc = () => {
    const homNay = ngay_viet_nam(new Date(Date.now() + NGAY));
    const luc = new Date(`${homNay}T06:00:00+07:00`);
    return { homNay, luc, gio9: new Date(`${homNay}T09:00:00+07:00`) };
  };
  const xep = () => {
    const { homNay, luc } = moc();
    return db().transaction((tx) =>
      xepGiuKetNoi(tx, { homNay, webUrl: 'https://vi-du.test', now: luc }),
    );
  };
  /** Cửa sổ có tuổi `tuoi` ngày tại thời điểm job chạy. */
  const chuanBi = async (tuoi: number) => {
    await lienHe('U1', 'a@example.net');
    const { luc } = moc();
    await khachNhan('U1', tuoi, luc.getTime() - GIO);
  };

  beforeEach(async () => {
    await db().delete(hoSoChungTu);
    await db()
      .update(khachHang)
      .set({ trangThai: 'dang_hop_tac' })
      .where(eq(khachHang.id, w.kh.K1!));
    await db()
      .insert(hoSoChungTu)
      .values({
        code: 'CT-GKN-1',
        khachHangId: w.kh.K1!,
        ky: moc().homNay.slice(0, 7),
        loaiChungTu: 'Hóa đơn đầu vào',
        trangThai: 'chua_nhan',
      });
  });

  it('tắt mặc định', async () => {
    await chuanBi(4);
    expect(await xep()).toBe(0);
  });

  it('cửa sổ còn mới (3 ngày) thì chưa nhắc', async () => {
    await datCaiDat('ZaloGiuKetNoi', 'Có');
    await chuanBi(3);
    expect(await xep()).toBe(0);
  });

  it('nhắc một lần trong ngày, gửi trong khung giờ, đếm số lần không phản hồi', async () => {
    await datCaiDat('ZaloGiuKetNoi', 'Có');
    await chuanBi(4);
    expect(await xep()).toBe(1);
    expect(await xep()).toBe(0);
    const { luc, gio9 } = moc();
    await vong(luc);
    expect((await tin())[0]!.trangThai).toBe('cho');
    await vong(gio9);
    expect((await tin())[0]!.trangThai).toBe('da_gui');
    const [lh] = await db().select().from(bangLienHe);
    expect(lh!.zaloNhacLuc).not.toBeNull();
    expect(lh!.zaloKhongPh).toBe(1);
    expect(lh!.zaloUuTienEmail).toBe(false);
  });

  it('đủ số lần không phản hồi thì chuyển sang ưu tiên email', async () => {
    await datCaiDat('ZaloGiuKetNoi', 'Có');
    await chuanBi(6);
    // Đã nhắc hai lần trong cửa sổ này mà khách chưa phản hồi.
    await db()
      .update(bangLienHe)
      .set({ zaloKhongPh: 2, zaloNhacLuc: new Date(moc().luc.getTime() - NGAY) });
    expect(await xep()).toBe(1);
    await vong(moc().gio9);
    const [lh] = await db().select().from(bangLienHe);
    expect([lh!.zaloKhongPh, lh!.zaloUuTienEmail]).toEqual([3, true]);
  });

  it('khách đã nhắn lại trước giờ gửi thì bỏ qua', async () => {
    await datCaiDat('ZaloGiuKetNoi', 'Có');
    await chuanBi(4);
    await xep();
    await khachNhan('U1', 0, moc().luc.getTime() + GIO);
    await vong(moc().gio9);
    expect((await tin())[0]).toMatchObject({ trangThai: 'bo_qua', ketQuaMa: 'khach_da_nhan' });
  });
});

describe('nhắc nợ qua Zalo', () => {
  const HOM_NAY = ngay_viet_nam(new Date());
  const ACTOR = defineSystemActor('jobs-daily', ['CN_LAP', 'CN_THU', 'CN_DUYET']);
  const chay = async () =>
    (await nhacNoTuDong(db(), new AuditService(db()), ACTOR, new HopThuGia(), HOM_NAY, true))
      .da_xep;

  beforeEach(async () => {
    const r = await w.call('AD', 'PUT', '/v1/settings/dunning', {
      body: { bat: true, moc: [7, 15, 30], han_don: 30, kem_qr: false, toi_da_thang: 3 },
    });
    expect(r.status).toBe(200);
    await db().update(khachHang).set({ email: 'kt@example.net' }).where(eq(khachHang.id, w.kh.K1!));
    await db()
      .insert(congNo)
      .values({
        code: 'CN-GK-1',
        khachHangId: w.kh.K1!,
        nguon: 'no_cu',
        ky: '2026-04',
        loaiKy: 'thang',
        ngayDauKy: '2026-04-01',
        soTien: '1000000',
        tongTien: '1000000',
        hanTt: cong_ngay(HOM_NAY, -20),
        trangThai: 'chua_thu',
      });
    await lienHe('U1', 'kt@example.net', { vaiTro: 'Kế toán' });
    await khachNhan('U1');
  });

  it('cài đặt tắt: chỉ email như cũ', async () => {
    expect(await chay()).toBe(1);
    expect((await tin()).map((t) => [t.kenh, t.loai])).toEqual([['email', 'nhac_no']]);
    expect((await db().select().from(nhacNo))[0]).toMatchObject({ kenh: 'email' });
  });

  it('bật ZaloNhacNo: gửi Zalo, nhật ký nhắc nợ nhận kết quả chung', async () => {
    await datCaiDat('ZaloNhacNo', 'Có');
    expect(await chay()).toBe(1);
    expect((await db().select().from(nhacNo))[0]).toMatchObject({ kenh: 'zalo' });
    await vong();
    await guiTinCho(db(), new HopThuGia());
    const [nn] = await db().select().from(nhacNo);
    expect(nn!.ketQua).toBe('Đã gửi');
    expect((await tin()).some((t) => t.kenh === 'zalo_tu_van' && t.trangThai === 'da_gui')).toBe(
      true,
    );
    expect(await chay()).toBe(0);
  });
});

describe('cấu hình', () => {
  it('chỉ CAIDAT; đổi bảng kênh có tác dụng ngay', async () => {
    expect((await w.call('NV1', 'GET', '/v1/integrations/zalo')).status).toBe(403);
    expect((await w.call('NV1', 'PATCH', '/v1/integrations/zalo', { body: {} })).status).toBe(403);
    const truoc = await w.call('AD', 'GET', '/v1/integrations/zalo');
    expectSchema('ZaloStatus', truoc, 200);
    const r = await w.call('AD', 'PATCH', '/v1/integrations/zalo', {
      body: {
        bang_kenh: [{ loai: 'chat', email: 'khong' }],
        nhac_no_qua_zalo: true,
      },
    });
    expectSchema('ZaloStatus', r, 200);
    expect(r.body.cau_hinh.nhac_no_qua_zalo).toBe(true);
    await lienHe(null, 'a@example.net');
    expect((await traLoi('NV1')).body.code).toBe('khong_gui_duoc');
  });
});

describe('liên kết Zalo: hai điểm chặn', () => {
  it('gán tay Zalo đang thuộc khách ngoài phạm vi → 409, kể cả xac_nhan', async () => {
    await lienHe('900000009', null, { khachId: w.kh.K2! });
    await db().insert(zaloSuKien).values({
      code: 'ZSK-GK-1',
      maNgoai: 'gk-u9',
      nguon: 'webhook',
      uid: '900000009',
      loai: 'user_send_text',
      noiDung: 'xin chào',
      lucGui: new Date(),
      trangThai: 'chua_lien_ket',
    });
    const dich = await lienHe(null, null);
    for (const xacNhan of [false, true]) {
      const r = await w.call('NV1', 'POST', '/v1/zalo/unlinked/900000009:assign', {
        body: { lien_he_id: dich.id, xac_nhan: xacNhan },
      });
      expect([r.status, r.body.code]).toEqual([409, 'uid_ngoai_pham_vi']);
    }
    const [sau] = await db().select().from(bangLienHe).where(eq(bangLienHe.id, dich.id));
    expect(sau!.zaloUid).toBeNull();
  });
});

describe('gửi lại tin Zalo và ZNS (`/v1/outbox/{id}:retry`)', () => {
  const retry = (id: string) => w.call('AD', 'POST', `/v1/outbox/${id}:retry`);
  const ma = async (id: string) => {
    const r = await retry(id);
    return [r.status, r.body.code];
  };
  const hong = (id: string) =>
    db().update(tinDi).set({ trangThai: 'khong_ro' }).where(eq(tinDi.id, id));

  /** Một tin tư vấn `khong_ro` tới người liên hệ đang mở cửa sổ. */
  async function tinHong() {
    const lh = await lienHe('9100000000001', null);
    await khachNhan('9100000000001');
    await bao();
    const [t] = await tin();
    await hong(t!.id);
    return { lh, t: t! };
  }

  it('về hàng chờ 24 giờ, vòng gửi gửi được, ghi audit', async () => {
    const { t } = await tinHong();
    const r = await retry(t.id);
    expect(r.status).toBe(200);
    expectSchema('OutboxMessage', r, 200);
    expect(r.body).toMatchObject({ kenh: 'zalo_tu_van', trang_thai: 'cho', so_lan: 0 });
    const han = new Date(r.body.het_han_luc).getTime() - Date.now();
    expect(han).toBeGreaterThan(23 * GIO);
    expect(han).toBeLessThanOrEqual(24 * GIO);
    expect((await vong()).da_gui).toBe(1);
    expect(await ma(t.id)).toEqual([409, 'tin_khong_gui_lai_duoc']);
  });

  it('người nhận đã gỡ liên kết, chọn email hoặc đóng cửa sổ thì không gửi lại', async () => {
    const { lh, t } = await tinHong();
    await khachNhan('9100000000001', 8);
    expect(await ma(t.id)).toEqual([409, 'het_cua_so_zalo']);
    await khachNhan('9100000000001');
    await db().update(khLienHe).set({ kenhTin: 'Chỉ Email' });
    expect(await ma(t.id)).toEqual([409, 'nguoi_nhan_khong_con']);
    await db().update(khLienHe).set({ kenhTin: null });
    await db().update(bangLienHe).set({ zaloUid: null }).where(eq(bangLienHe.id, lh.id));
    expect(await ma(t.id)).toEqual([409, 'nguoi_nhan_khong_con']);
  });

  it('OA chưa kết nối và tin giữ kết nối thì từ chối', async () => {
    const { t } = await tinHong();
    const trangThai = vi
      .spyOn(ctx.tokens, 'trangThai')
      .mockResolvedValueOnce({ da_ket_noi: false } as never);
    expect(await ma(t.id)).toEqual([409, 'zalo_chua_ket_noi']);
    trangThai.mockRestore();
    await db().update(tinDi).set({ loai: 'giu_ket_noi' }).where(eq(tinDi.id, t.id));
    expect(await ma(t.id)).toEqual([409, 'tin_khong_gui_lai_duoc']);
  });

  it('đã gửi email dự phòng thì không gửi lại; email song song không tính', async () => {
    await lienHe('9100000000001', 'a@example.net');
    await khachNhan('9100000000001');
    // `thanhToan` gửi email song song, xếp cùng transaction với tin Zalo.
    await bao('thanhToan');
    const dau = await tin();
    expect(dau.map((x) => x.kenh).sort()).toEqual(['email', 'zalo_tu_van']);
    const z = dau.find((x) => x.kenh === 'zalo_tu_van')!;
    await hong(z.id);
    expect((await retry(z.id)).status).toBe(200);
    await db().execute(sql`truncate sys.tin_di, sys.nhom_tin cascade`);
    await bao('khac');
    const [t] = await tin();
    gia.datLoi('guiTuVan', new LoiZalo('tu_choi', 'zalo_n213'));
    await vong();
    const sau = await tin();
    expect(sau.map((x) => x.kenh).sort()).toEqual(['email', 'zalo_tu_van']);
    await khachNhan('9100000000001');
    expect(await ma(t!.id)).toEqual([409, 'da_gui_kenh_khac']);
  });

  it('ZNS: số không còn thuộc khách thì không gửi lại', async () => {
    await datCaiDat('ZaloZNS_Template', 'mau1');
    const lh = await lienHe(null, null, { sdt: '0900000001' });
    await bao('thanhToan');
    const z = (await tin()).find((t) => t.kenh === 'zns')!;
    await hong(z.id);
    expect((await retry(z.id)).status).toBe(200);
    await hong(z.id);
    await db().update(bangLienHe).set({ sdt: '0900000002' }).where(eq(bangLienHe.id, lh.id));
    await db().update(khachHang).set({ sdt: null }).where(eq(khachHang.id, w.kh.K1!));
    expect(await ma(z.id)).toEqual([409, 'nguoi_nhan_khong_con']);
  });
});
