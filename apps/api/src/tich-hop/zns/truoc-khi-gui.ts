/**
 * Kiểm ngay trước khi vòng Zalo gửi một tin: ZNS và tin chiến dịch chỉ đi trong giờ gửi; tin chiến dịch kiểm
 * lại người nhận (từ chối, đổi trạng thái, đổi số, đóng cửa sổ sau khi đã xếp).
 */
import {
  cong_ngay,
  kiem_lai_nguoi_nhan,
  ngay_viet_nam,
  trong_gio_gui,
  type BoLocZns,
} from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { znsChienDich, znsGui } from '../../db/schema/index.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import type { TinRow } from '../hang-doi/doi-tuong.js';
import type { ZaloCtx } from '../zalo/zalo-ctx.js';
import { napKhachZns } from './khach.js';
import { LOAI_CHIEN_DICH } from './loai-tin.js';
import { docCauHinhZns } from './so-zns.js';

export type QuyetDinhGui =
  | { gui: true }
  /** Ngoài giờ: để lại hàng đợi đến `den`. */
  | { gui: false; hoan: Date }
  | { gui: false; bo: string };

function gioKeTiep(now: Date, gio: string): Date {
  const ngay = ngay_viet_nam(now);
  const luc = (n: string) => new Date(`${n}T${gio.padStart(5, '0')}:00+07:00`);
  return luc(ngay) > now ? luc(ngay) : luc(cong_ngay(ngay, 1));
}

export async function kiemTruocKhiGui(ctx: ZaloCtx, tin: TinRow, luc: Date): Promise<QuyetDinhGui> {
  const chienDich = tin.loai === LOAI_CHIEN_DICH;
  if (tin.kenh !== 'zns' && !chienDich) return { gui: true };
  const c = await docCauHinhZns(ctx.db);
  if (!trong_gio_gui(luc, c.gio_tu, c.gio_den)) {
    return { gui: false, hoan: gioKeTiep(luc, c.gio_tu) };
  }
  if (!chienDich) return { gui: true };
  const [r] = await ctx.db
    .select({ khach: znsGui.khachHangId, boLoc: znsChienDich.boLoc })
    .from(znsGui)
    .innerJoin(znsChienDich, eq(znsChienDich.id, znsGui.chienDichId))
    .where(eq(znsGui.tinDiId, tin.id));
  if (!r?.khach) return { gui: false, bo: 'khong_con_khach' };
  const [khach] = await napKhachZns(ctx.db, { ids: [r.khach], now: luc });
  const oa = tin.kenh === 'zalo_tu_van';
  const kl = kiem_lai_nguoi_nhan(
    { khach_id: r.khach, sdt: oa ? null : tin.den, uid: oa ? tin.den : null },
    khach ?? null,
    r.boLoc as BoLocZns,
    { now: luc, zalo_bat: true, cua_so: (await docCauHinhGui(ctx.db)).cua_so },
  );
  return kl.duoc ? { gui: true } : { gui: false, bo: kl.ly_do };
}
