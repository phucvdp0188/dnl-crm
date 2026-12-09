/**
 * Gửi push Expo nền (S6i). Hàng đợi là chính `sys.thong_bao` (`push_trang_thai = 'cho'`), nên việc tạo
 * thông báo không bao giờ phụ thuộc Expo và `jobs:daily` (tiến trình riêng) cũng xếp hàng được.
 * Mặc định tắt (`PUSH_EXPO_ENABLED`). Log chỉ có số đếm và mã lỗi ngắn, không có token hay nội dung.
 */
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import { ENV, type Env } from '../config/env.js';
import { DB, type Db } from '../db/client.js';
import { pushToken, thongBao } from '../db/schema/index.js';
import {
  chia_lo,
  cho_truoc_lan_ke_giay,
  gui_lo,
  tao_tin_push,
  TOI_DA_LAN_THU,
  TOI_DA_MOI_LO,
  trong_gio_yen_lang,
  type FetchFn,
  type TinPush,
} from './expo-client.js';

const CHU_KY_MS = 15_000;
const TOI_DA_MOI_VONG = 200;
export const HAN_CHO_GIO = 24;

type CauHinhPush = Pick<
  Env,
  'PUSH_EXPO_ENABLED' | 'PUSH_EXPO_URL' | 'PUSH_EXPO_ACCESS_TOKEN' | 'PUSH_LOAI' | 'PUSH_YEN_LANG'
>;

export interface KetQuaVongPush {
  da_gui: number;
  bo_qua: number;
  loi: number;
  thu_lai: number;
  token_chet: number;
  /** Mã lỗi → số lần (mã ngắn như `http_503`, không có nội dung phản hồi). */
  ma_loi: Record<string, number>;
  trong_gio_yen_lang?: boolean;
}

interface TrangThaiThongBao {
  oks: number;
  thu_lai: boolean;
  loi: boolean;
}

/** Một vòng gửi. Không ném lỗi ra ngoài; không làm gì khi tắt hoặc trong giờ yên lặng. */
export async function guiPushCho(
  db: Db,
  cfg: CauHinhPush,
  fetchFn?: FetchFn,
  now = new Date(),
): Promise<KetQuaVongPush> {
  const kq: KetQuaVongPush = {
    da_gui: 0,
    bo_qua: 0,
    loi: 0,
    thu_lai: 0,
    token_chet: 0,
    ma_loi: {},
  };
  if (!cfg.PUSH_EXPO_ENABLED || !cfg.PUSH_LOAI.length) return kq;
  if (trong_gio_yen_lang(now, cfg.PUSH_YEN_LANG)) return { ...kq, trong_gio_yen_lang: true };
  const dem = (ma: string) => (kq.ma_loi[ma] = (kq.ma_loi[ma] ?? 0) + 1);

  // Giai đoạn 1 (giao dịch ngắn): chọn, khóa và đánh dấu đã thử. Không gọi mạng trong giao dịch.
  const chon = await db.transaction(async (tx) => {
    const tu = new Date(now.getTime() - HAN_CHO_GIO * 3600_000);
    const ung_vien = await tx
      .select({
        id: thongBao.id,
        userId: thongBao.userId,
        loai: thongBao.loai,
        link: thongBao.link,
        soLan: thongBao.pushSoLan,
        lanCuoi: thongBao.pushLanCuoi,
      })
      .from(thongBao)
      .where(
        and(
          eq(thongBao.pushTrangThai, 'cho'),
          inArray(thongBao.loai, cfg.PUSH_LOAI),
          gt(thongBao.createdAt, tu),
          lt(thongBao.pushSoLan, TOI_DA_LAN_THU),
        ),
      )
      .orderBy(thongBao.createdAt)
      .limit(TOI_DA_MOI_VONG)
      .for('update', { skipLocked: true });
    const san_sang = ung_vien.filter(
      (r) =>
        !r.lanCuoi || now.getTime() - r.lanCuoi.getTime() >= cho_truoc_lan_ke_giay(r.soLan) * 1000,
    );
    if (!san_sang.length) return null;

    const tokens = await tx
      .select({ id: pushToken.id, userId: pushToken.userId, token: pushToken.token })
      .from(pushToken)
      .where(inArray(pushToken.userId, [...new Set(san_sang.map((r) => r.userId))]));
    const theo_nguoi = new Map<string, typeof tokens>();
    for (const t of tokens) theo_nguoi.set(t.userId, [...(theo_nguoi.get(t.userId) ?? []), t]);

    const ket_qua = new Map<string, TrangThaiThongBao>();
    const tin: { tb: string; token_id: string; tin: TinPush }[] = [];
    const bo_qua_ids: string[] = [];
    for (const r of san_sang) {
      const ds = theo_nguoi.get(r.userId) ?? [];
      if (!ds.length) {
        bo_qua_ids.push(r.id);
        continue;
      }
      ket_qua.set(r.id, { oks: 0, thu_lai: false, loi: false });
      for (const t of ds)
        tin.push({ tb: r.id, token_id: t.id, tin: tao_tin_push(t.token, r.loai, r.link) });
    }

    // Tính là đã thử ngay từ giờ: nếu tiến trình chết giữa chừng thì lần sau vẫn bị lùi và bị chặn ở ${TOI_DA_LAN_THU} lần.
    const dau_vong = san_sang.map((r) => r.id);
    await tx
      .update(thongBao)
      .set({ pushSoLan: sql`${thongBao.pushSoLan} + 1`, pushLanCuoi: now })
      .where(
        inArray(
          thongBao.id,
          dau_vong.filter((id) => ket_qua.has(id)),
        ),
      );
    if (bo_qua_ids.length) {
      await tx
        .update(thongBao)
        .set({ pushTrangThai: 'bo_qua', pushLanCuoi: now })
        .where(inArray(thongBao.id, bo_qua_ids));
      kq.bo_qua += bo_qua_ids.length;
    }
    return { san_sang: san_sang.filter((r) => ket_qua.has(r.id)), ket_qua, tin };
  });
  if (!chon || !chon.tin.length) return kq;
  const { ket_qua, tin } = chon;

  // Giai đoạn 2: gọi Expo, không giữ khóa hay kết nối DB.
  const token_chet = new Set<string>();
  for (const lo of chia_lo(tin, TOI_DA_MOI_LO)) {
    const r = await gui_lo(
      { url: cfg.PUSH_EXPO_URL, accessToken: cfg.PUSH_EXPO_ACCESS_TOKEN },
      lo.map((x) => x.tin),
      fetchFn,
    );
    if (r.loai !== 'ok') {
      dem(r.ma);
      for (const x of lo) ket_qua.get(x.tb)![r.loai === 'thu_lai' ? 'thu_lai' : 'loi'] = true;
      continue;
    }
    lo.forEach((x, i) => {
      const t = r.tickets[i]!;
      const st = ket_qua.get(x.tb)!;
      if (t.status === 'ok') st.oks++;
      else if (t.details?.error === 'DeviceNotRegistered') token_chet.add(x.token_id);
      else {
        st.loi = true;
        dem(`expo_${t.details?.error ?? 'khong_ro'}`.slice(0, 60));
      }
    });
  }

  // Giai đoạn 3 (giao dịch ngắn): ghi kết quả.
  await db.transaction(async (tx) => {
    if (token_chet.size) {
      await tx.delete(pushToken).where(inArray(pushToken.id, [...token_chet]));
      kq.token_chet = token_chet.size;
    }
    for (const r of chon.san_sang) {
      const st = ket_qua.get(r.id)!;
      const so_lan = r.soLan + 1;
      if (st.oks > 0) {
        await dat(tx, r.id, { pushTrangThai: 'da_gui' });
        kq.da_gui++;
      } else if (st.thu_lai && so_lan < TOI_DA_LAN_THU) {
        // Đã tính lần thử và mốc lùi ở giai đoạn 1; giữ nguyên `cho`.
        kq.thu_lai++;
      } else if (st.thu_lai || st.loi) {
        await dat(tx, r.id, { pushTrangThai: 'loi' });
        kq.loi++;
      } else {
        // Mọi token đều đã chết: không còn nơi nào để gửi.
        await dat(tx, r.id, { pushTrangThai: 'bo_qua' });
        kq.bo_qua++;
      }
    }
  });
  return kq;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
async function dat(tx: Tx, id: string, set: Partial<typeof thongBao.$inferInsert>): Promise<void> {
  await tx.update(thongBao).set(set).where(eq(thongBao.id, id));
}

/** Thông báo còn chờ quá hạn thì thôi không gửi nữa (gọi từ `jobs:daily`). Trả số dòng đóng. */
export async function dongPushQuaHan(db: Db, now = new Date()): Promise<number> {
  const han = new Date(now.getTime() - HAN_CHO_GIO * 3600_000);
  const rows = await db
    .update(thongBao)
    .set({ pushTrangThai: 'bo_qua' })
    .where(and(eq(thongBao.pushTrangThai, 'cho'), lt(thongBao.createdAt, han)))
    .returning({ id: thongBao.id });
  return rows.length;
}

/** Token lâu không thấy thiết bị (mặc định 90 ngày = hạn tối đa refresh mobile). */
export async function xoaPushTokenCu(db: Db, now = new Date(), ngay = 90): Promise<number> {
  const han = new Date(now.getTime() - ngay * 86400_000);
  const rows = await db
    .delete(pushToken)
    .where(lt(pushToken.lastSeenAt, han))
    .returning({ id: pushToken.id });
  return rows.length;
}

@Injectable()
export class PushSenderService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('PushSender');
  private timer: NodeJS.Timeout | undefined;
  private dangChay = false;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (!this.env.PUSH_EXPO_ENABLED || this.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.vong(), CHU_KY_MS);
    this.timer.unref();
    this.log.log(`Bật gửi push Expo, nhóm: ${this.env.PUSH_LOAI.join(',') || '(không)'}`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async vong(): Promise<void> {
    if (this.dangChay) return;
    this.dangChay = true;
    try {
      const kq = await guiPushCho(this.db, this.env);
      if (kq.da_gui || kq.loi || kq.thu_lai || kq.token_chet || kq.bo_qua) {
        this.log.log(
          `push: gửi ${kq.da_gui}, thử lại ${kq.thu_lai}, lỗi ${kq.loi}, bỏ qua ${kq.bo_qua}, token chết ${kq.token_chet}` +
            (Object.keys(kq.ma_loi).length ? `, mã ${JSON.stringify(kq.ma_loi)}` : ''),
        );
      }
    } catch (e) {
      // Không in message: lỗi DB/mạng có thể kèm câu lệnh hoặc tham số.
      this.log.error(`push: vòng gửi lỗi (${e instanceof Error ? e.name : 'Error'})`);
    } finally {
      this.dangChay = false;
    }
  }
}
