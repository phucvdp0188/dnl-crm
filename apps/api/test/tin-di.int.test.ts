/** S7-M3 lát b: hàng đợi `sys.tin_di`, vòng gửi và `/v1/outbox`. Dữ liệu giả, địa chỉ `example.*`. */
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadEmailEnv } from '../src/config/env.js';
import { auditLog, nhacNo, tinDi } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { HopThuGia, type KetQuaGui } from '../src/tich-hop/email/email-sender.js';
import { SmtpEmailSender } from '../src/tich-hop/email/smtp-email-sender.js';
import {
  dongTinQuaHan,
  guiTinCho,
  LUI_GIAY,
  xoaNoiDungCu,
} from '../src/tich-hop/hang-doi/tin-di.worker.js';
import { xepTin, type TinMoi } from '../src/tich-hop/hang-doi/xep-tin.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { taoSmtpGia, type SmtpGia } from './support/smtp-gia.js';

let w: CrmWorld;
let smtp: SmtpGia;
const NGAY = 86_400_000;
// 09:00 ngày mai giờ VN: `created_at` là giờ thật nên mốc giả không được xa quá 90 ngày.
const NGAY_T0 = ngay_viet_nam(new Date(Date.now() + NGAY));
const T0 = new Date(`${NGAY_T0}T09:00:00+07:00`);
const luc =
  (ms = 0) =>
  () =>
    new Date(T0.getTime() + ms);

const tin = (them: Partial<TinMoi> = {}): TinMoi => ({
  loai: 'thu',
  den: 'a@example.net',
  soNguoiNhan: 1,
  noiDung: { tieu_de: 'Tieu de', text: 'Noi dung' },
  guiSau: T0,
  ...them,
});
const xep = (them: Partial<TinMoi> = {}) => w.tdb.db.transaction((tx) => xepTin(tx, tin(them)));
const tatCa = () => w.tdb.db.select().from(tinDi).orderBy(tinDi.code);
const mot = async (id: string) => (await w.tdb.db.select().from(tinDi).where(eq(tinDi.id, id)))[0]!;

/** Hộp thư luôn trả cùng một kết quả lỗi. */
class HopThuLoi extends HopThuGia {
  constructor(private readonly ket: KetQuaGui) {
    super();
  }
  override gui(): Promise<KetQuaGui> {
    return Promise.resolve(this.ket);
  }
}

beforeAll(async () => {
  smtp = await taoSmtpGia();
  w = await createCrmWorld();
});
afterAll(async () => {
  await w.close();
  await smtp.dong();
});
beforeEach(async () => {
  await w.tdb.db.delete(tinDi);
  smtp.thu.length = 0;
});

describe('xếp tin', () => {
  it('transaction rollback thì không có tin', async () => {
    await expect(
      w.tdb.db.transaction(async (tx) => {
        await xepTin(tx, tin());
        throw new Error('nghiệp vụ lỗi');
      }),
    ).rejects.toThrow('nghiệp vụ lỗi');
    expect(await tatCa()).toHaveLength(0);
  });

  it('khóa trùng chỉ một dòng', async () => {
    expect(await xep({ khoaTrung: 'k1' })).toBeTruthy();
    expect(await xep({ khoaTrung: 'k1' })).toBeNull();
    expect(await tatCa()).toHaveLength(1);
  });
});

describe('vòng gửi', () => {
  it('hai vòng song song không gửi đôi', async () => {
    for (let i = 0; i < 12; i++) await xep({ den: `k${i}@example.net` });
    const cong = new SmtpEmailSender(
      loadEmailEnv({
        EMAIL_CHE_DO: 'that',
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: String(smtp.port),
        EMAIL_FROM: 'ketoan@gui.example.com',
      }),
    );
    const [a, b] = await Promise.all([
      guiTinCho(w.tdb.db, cong, luc()),
      guiTinCho(w.tdb.db, cong, luc()),
    ]);
    expect(a.da_gui + b.da_gui).toBe(12);
    expect(new Set(smtp.thu.map((t) => t.rcpt[0])).size).toBe(12);
    expect(smtp.thu).toHaveLength(12);
  });

  it('lỗi tạm: lùi 1, 5, 30 phút, 2, 6 giờ rồi thành lỗi', async () => {
    const t = (await xep())!;
    const cong = new HopThuLoi({ ok: false, loi: 'smtp_450', kieu: 'tam' });
    let gio = T0.getTime();
    for (const [i, giay] of LUI_GIAY.entries()) {
      expect((await guiTinCho(w.tdb.db, cong, () => new Date(gio))).thu_lai).toBe(1);
      const r = await mot(t.id);
      expect(r).toMatchObject({ trangThai: 'cho', soLan: i + 1, ketQuaMa: 'smtp_450' });
      expect(r.guiSau.getTime()).toBe(gio + giay * 1000);
      // Chưa tới giờ thì không lấy.
      expect((await guiTinCho(w.tdb.db, cong, () => new Date(gio + giay * 1000 - 1))).thu_lai).toBe(
        0,
      );
      gio += giay * 1000;
    }
    expect((await guiTinCho(w.tdb.db, cong, () => new Date(gio))).loi).toBe(1);
    expect(await mot(t.id)).toMatchObject({ trangThai: 'loi', soLan: 6 });
  });

  it.each([
    ['tu_choi', 'smtp_550', 'loi'],
    ['khong_ro', 'ETIMEDOUT', 'khong_ro'],
    ['chan', 'bo_qua', 'bo_qua'],
  ] as const)('%s: không thử lại', async (kieu, loi, trangThai) => {
    const t = (await xep())!;
    await guiTinCho(w.tdb.db, new HopThuLoi({ ok: false, loi, kieu }), luc());
    await guiTinCho(w.tdb.db, new HopThuGia(), luc(NGAY));
    expect(await mot(t.id)).toMatchObject({ trangThai, soLan: 1 });
  });

  it('`dang_gui` quá 10 phút thành `khong_ro`, không tự gửi lại', async () => {
    const t = (await xep())!;
    await w.tdb.db
      .update(tinDi)
      .set({ trangThai: 'dang_gui', soLan: 1, lanCuoi: T0 })
      .where(eq(tinDi.id, t.id));
    expect(await dongTinQuaHan(w.tdb.db, luc(9 * 60_000)())).toEqual({ khong_ro: 0, het_han: 0 });
    const cong = new HopThuGia();
    expect((await guiTinCho(w.tdb.db, cong, luc(11 * 60_000))).khong_ro).toBe(1);
    expect(cong.daGui).toHaveLength(0);
    expect((await mot(t.id)).trangThai).toBe('khong_ro');
  });

  it('tin `noi_bo` không ăn dự trữ; hết hạn mức thì dời sang 00:05 ngày mai', async () => {
    const cong = new HopThuGia();
    cong.gioiHanNgay = 31;
    const noiBo = (await xep({ uuTien: 'noi_bo', soNguoiNhan: 2 }))!;
    const khach1 = (await xep({ soNguoiNhan: 30 }))!;
    const khach2 = (await xep({ soNguoiNhan: 2 }))!;
    const r = await guiTinCho(w.tdb.db, cong, luc());
    expect(r).toMatchObject({ da_gui: 1, cho_han_muc: 2 });
    expect((await mot(khach1.id)).trangThai).toBe('da_gui');
    const mai = new Date(`${cong_ngay(NGAY_T0, 1)}T00:05:00+07:00`);
    for (const id of [noiBo.id, khach2.id]) {
      const t = await mot(id);
      expect(t).toMatchObject({ trangThai: 'cho', soLan: 0 });
      expect(t.guiSau).toEqual(mai);
    }
    // Sang ngày mới đếm lại: tin khách đi trước, tin nội bộ chỉ đi khi còn trên mức dự trữ 30.
    const sang = await guiTinCho(w.tdb.db, cong, () => new Date(mai.getTime() + 1000));
    expect(sang).toMatchObject({ da_gui: 1, cho_han_muc: 1 });
    expect((await mot(khach2.id)).trangThai).toBe('da_gui');
  });

  it('chế độ giả ghi `gia`', async () => {
    const t = (await xep())!;
    await guiTinCho(w.tdb.db, new HopThuGia(), luc());
    expect(await mot(t.id)).toMatchObject({ trangThai: 'da_gui', ketQuaMa: 'gia' });
  });

  it('xóa nội dung sau 90 ngày, giữ siêu dữ liệu', async () => {
    const t = (await xep({ guiSau: new Date() }))!;
    await guiTinCho(w.tdb.db, new HopThuGia());
    expect(await xoaNoiDungCu(w.tdb.db, new Date(Date.now() + 89 * NGAY))).toBe(0);
    const sau = new Date(Date.now() + 91 * NGAY);
    expect(await xoaNoiDungCu(w.tdb.db, sau)).toBe(1);
    expect(await mot(t.id)).toMatchObject({
      noiDung: null,
      den: 'a@example.net',
      trangThai: 'da_gui',
      xoaNoiDungLuc: sau,
    });
  });
});

describe('/v1/outbox', () => {
  const loi = async (them: Partial<TinMoi> = {}) => {
    const t = (await xep({ guiSau: new Date(), ...them }))!;
    await guiTinCho(w.tdb.db, new HopThuLoi({ ok: false, loi: 'smtp_550', kieu: 'tu_choi' }));
    return t;
  };

  it('chỉ CAIDAT; lọc và phân trang; không trả thân thư', async () => {
    await loi({ khachHangId: w.kh.K1! });
    await xep({ loai: 'khac' });
    for (const ai of ['QL', 'NV1', 'KHA']) {
      expect((await w.call(ai, 'GET', '/v1/outbox')).status).toBe(403);
    }
    const trang = await w.call('AD', 'GET', '/v1/outbox?limit=1');
    expect(trang.status).toBe(200);
    expect(trang.body.rows).toHaveLength(1);
    const tiep = await w.call('AD', 'GET', `/v1/outbox?limit=1&cursor=${trang.body.next_cursor}`);
    expect(tiep.body.next_cursor).toBeNull();
    const loc = await w.call('AD', 'GET', `/v1/outbox?trang_thai=loi&khach_hang_id=${w.kh.K1}`);
    expect(loc.body.rows).toEqual([
      expect.objectContaining({
        ma_khach_hang: 'KH9001',
        tieu_de: 'Tieu de',
        ket_qua_ma: 'smtp_550',
        co_noi_dung: true,
      }),
    ]);
    expect(JSON.stringify(loc.body)).not.toContain('Noi dung');
  });

  it('email đang tắt thì không nhận gửi lại', async () => {
    const t = await loi();
    const tat = await w.call('AD', 'POST', `/v1/outbox/${t.id}:retry`);
    expect([tat.status, tat.body.code]).toEqual([409, 'email_chua_bat']);
  });
});

describe('gửi lại khi email đang bật', () => {
  let bat: CrmWorld;
  beforeAll(async () => {
    bat = await createCrmWorld({ EMAIL_CHE_DO: 'gia' });
  });
  afterAll(async () => {
    await bat.close();
  });

  const retry = (id: string, key?: string) =>
    bat.call('AD', 'POST', `/v1/outbox/${id}:retry`, key ? { key } : {});

  it('về hàng chờ, báo lại nhật ký nhắc nợ, ghi audit; khách đã có thư mới hơn thì 409', async () => {
    const db = bat.tdb.db;
    const ghi = async (code: string, ketQua: string, gio: number) =>
      (
        await db
          .insert(nhacNo)
          .values({
            code,
            khachHangId: bat.kh.K1!,
            luc: new Date(Date.now() + gio),
            loai: 'tu_dong',
            moc: 7,
            kenh: 'email',
            ketQua,
          })
          .returning()
      )[0]!;
    const cu = await ghi('NN1', 'Lỗi gửi (smtp_550)', 0);
    const t = (await db.transaction((tx) =>
      xepTin(tx, tin({ doiTuong: 'fin.nhac_no', doiTuongId: cu.id })),
    ))!;
    await db.update(tinDi).set({ trangThai: 'loi', soLan: 1 }).where(eq(tinDi.id, t.id));

    const r = await retry(t.id, 'gui-lai-0001');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ trang_thai: 'cho', so_lan: 0, ket_qua_ma: null });
    // Gửi lại cùng key trả đúng kết quả cũ.
    expect((await retry(t.id, 'gui-lai-0001')).status).toBe(200);
    expect((await retry(t.id)).body.code).toBe('tin_khong_gui_lai_duoc');
    const [nn] = await db.select().from(nhacNo).where(eq(nhacNo.id, cu.id));
    expect(nn!.ketQua).toBe('Đang gửi');
    const audit = await db.select().from(auditLog).where(eq(auditLog.action, 'tin_di.gui_lai'));
    expect(audit).toHaveLength(1);

    await db.update(tinDi).set({ trangThai: 'khong_ro' }).where(eq(tinDi.id, t.id));
    await ghi('NN2', 'Đã gửi', 1000);
    expect((await retry(t.id)).body.code).toBe('da_co_thu_khac');
    await db.update(tinDi).set({ noiDung: null }).where(eq(tinDi.id, t.id));
    expect((await retry(t.id)).body.code).toBe('noi_dung_da_xoa');
    expect((await retry('00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });
});

describe('bước dọn hàng đợi trong jobs:daily', () => {
  it('jobs:daily xóa nội dung tin cũ và đóng tin quá hạn', async () => {
    const cu = (await xep())!;
    const het = (await xep({ hetHanLuc: new Date(Date.now() - 1000) }))!;
    await w.tdb.db
      .update(tinDi)
      .set({ trangThai: 'da_gui', createdAt: new Date(Date.now() - 91 * NGAY) })
      .where(eq(tinDi.id, cu.id));
    const r = await chayHangNgay(w.tdb.db);
    expect(r).toMatchObject({
      tin_di_da_dong: 1,
      tin_di_da_xoa_noi_dung: 1,
      tin_di_loi: false,
    });
    expect((await mot(het.id)).trangThai).toBe('het_han');
  });
});
