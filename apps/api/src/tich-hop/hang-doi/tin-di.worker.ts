/**
 * Vòng gửi nền của `sys.tin_di` (ADR-010 mục 2), theo mẫu `notifications/push-sender.service.ts`.
 * **Nhiều nhất một lần:** tin chỉ được thử lại khi chắc chắn chưa đi; tin kẹt `dang_gui` (tiến trình chết giữa
 * chừng) hoặc không rõ kết quả thành `khong_ro`, chỉ người quản trị gửi lại được.
 * Log chỉ có số đếm và mã lỗi ngắn, không có địa chỉ hay nội dung.
 */
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, notInArray, or } from 'drizzle-orm';
import { ENV, type Env } from '../../config/env.js';
import { DB, type Db } from '../../db/client.js';
import { tinDi } from '../../db/schema/index.js';
import type { EmailSender, KetQuaGui } from '../email/email-sender.js';
import { taoCongGui } from '../email/smtp-email-sender.js';
import { baoKetQua, type KetQuaTin, type TinRow } from './doi-tuong.js';
import { daDungHomNay, dauNgayMai, emailDuTru, khoaHanMuc } from './han-muc.js';
import { khoaNganSach } from '../zns/so-zns.js';
import type { NoiDungEmail } from './xep-tin.js';

const CHU_KY_MS = 15_000;
const TOI_DA_MOI_VONG = 50;
/** `dang_gui` lâu hơn mức này là tiến trình đã chết (mỗi lần gửi có timeout dưới một phút). */
const KET_SAU_MS = 10 * 60_000;
/** Lùi nhịp sau lần thử thứ 1…5 (giây); hỏng lần thứ 6 thì `loi`. */
export const LUI_GIAY = [60, 300, 1800, 7200, 21_600] as const;
export const GIU_NOI_DUNG_NGAY = 90;

const truoc = (luc: Date, ms: number) => new Date(luc.getTime() - ms);
const sau = (luc: Date, ms: number) => new Date(luc.getTime() + ms);

/**
 * Đóng tin không còn gửi được: kẹt `dang_gui` → `khong_ro`; `cho` quá hạn (hoặc quá thời gian giữ nội dung)
 * → `het_han`. Cả vòng nền và `jobs:daily` gọi.
 */
export async function dongTinQuaHan(
  db: Db,
  luc = new Date(),
): Promise<{ khong_ro: number; het_han: number }> {
  return db.transaction(async (tx) => {
    // Đóng tin có thể xếp bước dự phòng ZNS: lấy khóa ngân sách trước khi xếp tin nào.
    await khoaNganSach(tx);
    const ket = await tx
      .update(tinDi)
      .set({ trangThai: 'khong_ro', ketQuaMa: 'tien_trinh_dung' })
      .where(and(eq(tinDi.trangThai, 'dang_gui'), lt(tinDi.lanCuoi, truoc(luc, KET_SAU_MS))))
      .returning();
    for (const t of ket) {
      await baoKetQua(tx, t, { trangThai: 'khong_ro', ma: t.ketQuaMa, chuaGiao: false });
    }
    const het = await tx
      .update(tinDi)
      .set({ trangThai: 'het_han', ketQuaMa: 'het_han' })
      .where(
        and(
          eq(tinDi.trangThai, 'cho'),
          or(
            lte(tinDi.hetHanLuc, luc),
            lt(tinDi.createdAt, truoc(luc, GIU_NOI_DUNG_NGAY * 86_400_000)),
          ),
        ),
      )
      .returning();
    for (const t of het) {
      await baoKetQua(tx, t, { trangThai: 'het_han', ma: 'het_han', chuaGiao: true });
    }
    return { khong_ro: ket.length, het_han: het.length };
  });
}

/** Sau 90 ngày chỉ giữ siêu dữ liệu: ai, khi nào, kênh, kết quả (ADR-010 mục 1.4). */
export async function xoaNoiDungCu(db: Db, luc = new Date()): Promise<number> {
  const rows = await db
    .update(tinDi)
    .set({ noiDung: null, xoaNoiDungLuc: luc })
    .where(
      and(
        isNotNull(tinDi.noiDung),
        notInArray(tinDi.trangThai, ['cho', 'dang_gui']),
        lt(tinDi.createdAt, truoc(luc, GIU_NOI_DUNG_NGAY * 86_400_000)),
      ),
    )
    .returning({ id: tinDi.id });
  return rows.length;
}

export interface KetQuaVongTin {
  da_gui: number;
  thu_lai: number;
  loi: number;
  bo_qua: number;
  khong_ro: number;
  het_han: number;
  /** Tin dời sang ngày mai vì hết hạn mức. */
  cho_han_muc: number;
  /** Mã lỗi → số lần. */
  ma_loi: Record<string, number>;
}

const dieuKienDenHan = (luc: Date) =>
  and(
    eq(tinDi.kenh, 'email'),
    eq(tinDi.trangThai, 'cho'),
    lte(tinDi.guiSau, luc),
    isNotNull(tinDi.noiDung),
    or(isNull(tinDi.hetHanLuc), gt(tinDi.hetHanLuc, luc)),
  );

/** Lấy đúng một tin: khóa, so hạn mức, đánh dấu đã thử, commit. Gọi mạng sau đó. */
async function layTin(
  db: Db,
  gioiHan: number | null,
  luc: Date,
): Promise<{ tin: TinRow } | { hoan: true } | null> {
  return db.transaction(async (tx) => {
    await khoaHanMuc(tx);
    const [tin] = await tx
      .select()
      .from(tinDi)
      .where(dieuKienDenHan(luc))
      .orderBy(asc(tinDi.uuTien), asc(tinDi.guiSau), asc(tinDi.code))
      .limit(1)
      .for('update', { skipLocked: true });
    if (!tin) return null;
    if (gioiHan !== null) {
      const chua = tin.uuTien === 'noi_bo' ? await emailDuTru(tx) : 0;
      if (gioiHan - (await daDungHomNay(tx, luc)) - tin.soNguoiNhan < chua) {
        await tx
          .update(tinDi)
          .set({ guiSau: dauNgayMai(luc) })
          .where(eq(tinDi.id, tin.id));
        return { hoan: true };
      }
    }
    const [da] = await tx
      .update(tinDi)
      .set({ trangThai: 'dang_gui', soLan: tin.soLan + 1, lanCuoi: luc })
      .where(eq(tinDi.id, tin.id))
      .returning();
    return { tin: da! };
  });
}

async function ghiKetQua(
  db: Db,
  tin: TinRow,
  r: KetQuaGui,
  luc: Date,
  kq: KetQuaVongTin,
): Promise<void> {
  const chuaGiao = r.kieu === 'chan' || r.kieu === 'ket_noi';
  const thuLai = (r.kieu === 'ket_noi' || r.kieu === 'tam') && tin.soLan <= LUI_GIAY.length;
  let set: Partial<typeof tinDi.$inferInsert>;
  let bao: KetQuaTin | null = null;
  if (r.ok) {
    const ma = r.gia ? 'gia' : r.chuyenHuong ? 'chuyen_huong' : null;
    set = { trangThai: 'da_gui', ketQuaMa: ma, ketQuaId: r.id ?? null };
    bao = { trangThai: 'da_gui', ma, chuaGiao: false };
    kq.da_gui++;
  } else {
    const ma = r.loi ?? 'khong_ro';
    kq.ma_loi[ma] = (kq.ma_loi[ma] ?? 0) + 1;
    if (thuLai) {
      set = { trangThai: 'cho', ketQuaMa: ma, guiSau: sau(luc, LUI_GIAY[tin.soLan - 1]! * 1000) };
      kq.thu_lai++;
    } else {
      const trangThai = r.loi === 'bo_qua' ? 'bo_qua' : r.kieu === 'khong_ro' ? 'khong_ro' : 'loi';
      set = { trangThai, ketQuaMa: ma };
      bao = { trangThai, ma, chuaGiao };
      kq[trangThai]++;
    }
  }
  await db.transaction(async (tx) => {
    // Vòng khác có thể vừa coi tin này là kẹt (`khong_ro`): kết quả thật của lần thử này vẫn được ghi.
    const [moi] = await tx
      .update(tinDi)
      .set(set)
      .where(
        and(
          eq(tinDi.id, tin.id),
          eq(tinDi.lanCuoi, tin.lanCuoi!),
          inArray(tinDi.trangThai, ['dang_gui', 'khong_ro']),
        ),
      )
      .returning();
    if (moi && bao) await baoKetQua(tx, moi, bao);
  });
}

async function guiMotTin(cong: EmailSender, tin: TinRow): Promise<KetQuaGui> {
  const nd = tin.noiDung as NoiDungEmail;
  try {
    return await cong.gui({
      den: tin.den,
      tieuDe: nd.tieu_de,
      noiDung: nd.text,
      ...(nd.html ? { html: nd.html } : {}),
      ...(nd.reply_to ? { replyTo: nd.reply_to } : {}),
    });
  } catch (e) {
    return { ok: false, loi: e instanceof Error ? e.name : 'Error', kieu: 'khong_ro' };
  }
}

/**
 * Một vòng gửi. Máy chủ email hỏng thì tin nằm yên, không mất lần thử. `bayGio` cho test đặt giờ.
 */
export async function guiTinCho(
  db: Db,
  cong: EmailSender,
  bayGio: () => Date = () => new Date(),
): Promise<KetQuaVongTin> {
  const dong = await dongTinQuaHan(db, bayGio());
  const kq: KetQuaVongTin = {
    da_gui: 0,
    thu_lai: 0,
    loi: 0,
    bo_qua: 0,
    khong_ro: dong.khong_ro,
    het_han: dong.het_han,
    cho_han_muc: 0,
    ma_loi: {},
  };
  const [co] = await db
    .select({ id: tinDi.id })
    .from(tinDi)
    .where(dieuKienDenHan(bayGio()))
    .limit(1);
  if (!co) return kq;
  const san = await cong.sanSang();
  if (!san.ok) {
    kq.ma_loi[san.loi ?? 'smtp_loi'] = 1;
    return kq;
  }
  for (let i = 0; i < TOI_DA_MOI_VONG; i++) {
    const luc = bayGio();
    const lay = await layTin(db, cong.gioiHanNgay, luc);
    if (!lay) break;
    if ('hoan' in lay) {
      kq.cho_han_muc++;
      continue;
    }
    await ghiKetQua(db, lay.tin, await guiMotTin(cong, lay.tin), bayGio(), kq);
  }
  return kq;
}

@Injectable()
export class TinDiWorker implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('TinDi');
  private timer: NodeJS.Timeout | undefined;
  private dangChay = false;
  private cong: EmailSender | undefined;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (this.env.NODE_ENV === 'test') return;
    this.cong = taoCongGui(this.env);
    if (!this.cong) return;
    this.timer = setInterval(() => void this.vong(), CHU_KY_MS);
    this.timer.unref();
    this.log.log(`Bật hàng đợi tin đi, EMAIL_CHE_DO=${this.env.EMAIL_CHE_DO}`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async vong(): Promise<void> {
    if (this.dangChay) return;
    this.dangChay = true;
    try {
      const { ma_loi, ...dem } = await guiTinCho(this.db, this.cong!);
      const co = Object.entries(dem).filter(([, so]) => so > 0);
      if (co.length || Object.keys(ma_loi).length) {
        this.log.log(
          `tin đi: ${co.map(([k, so]) => `${k} ${so}`).join(', ')}` +
            (Object.keys(ma_loi).length ? `, mã ${JSON.stringify(ma_loi)}` : ''),
        );
      }
    } catch (e) {
      // Không in message: lỗi DB có thể kèm câu lệnh hoặc tham số.
      this.log.error(`tin đi: vòng gửi lỗi (${e instanceof Error ? e.name : 'Error'})`);
    } finally {
      this.dangChay = false;
    }
  }
}
