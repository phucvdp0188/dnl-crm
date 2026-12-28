/**
 * Vòng gửi `zalo_tu_van` và `zns` của `sys.tin_di`. **Nhiều nhất một lần**, như email: lỗi mạng hay 5xx không biết Zalo đã nhận chưa → `khong_ro`, không
 * tự gửi lại. Lỗi token đã được `ZaloTokenService.goi` thử lại một lần. Z23: Zalo từ chối (không phải token) thì
 * coi cửa sổ đã đóng, xóa `zalo_tuong_tac_cuoi` của uid.
 */
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { khachHang, lienHe, tinDi } from '../../db/schema/index.js';
import { baoKetQua, type TinRow } from '../hang-doi/doi-tuong.js';
import { kiemTruocKhiGui } from '../zns/truoc-khi-gui.js';
import { LoiZalo } from './zalo-client.js';
import type { ZaloCtx } from './zalo-ctx.js';
import type { NoiDungZalo, NoiDungZns } from './xep-tin-zalo.js';

const TOI_DA_MOI_VONG = 30;
const THU_LAI_TOKEN_MS = 5 * 60_000;

export interface KetQuaVongZalo {
  da_gui: number;
  loi: number;
  bo_qua: number;
  khong_ro: number;
  ma_loi: Record<string, number>;
}

export async function guiTinZaloCho(
  ctx: ZaloCtx,
  bayGio: () => Date = () => new Date(),
): Promise<KetQuaVongZalo> {
  const kq: KetQuaVongZalo = { da_gui: 0, loi: 0, bo_qua: 0, khong_ro: 0, ma_loi: {} };
  let chuaGui = false;
  for (let i = 0; i < TOI_DA_MOI_VONG && !chuaGui; i++) {
    const luc = bayGio();
    const tin = await ctx.db.transaction(async (tx) => {
      const [t] = await tx
        .select()
        .from(tinDi)
        .where(
          and(
            inArray(tinDi.kenh, ['zalo_tu_van', 'zns']),
            eq(tinDi.trangThai, 'cho'),
            lte(tinDi.guiSau, luc),
            isNotNull(tinDi.noiDung),
            or(isNull(tinDi.hetHanLuc), gt(tinDi.hetHanLuc, luc)),
          ),
        )
        .orderBy(asc(tinDi.guiSau), asc(tinDi.code))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!t) return null;
      const [da] = await tx
        .update(tinDi)
        .set({ trangThai: 'dang_gui', soLan: t.soLan + 1, lanCuoi: luc })
        .where(eq(tinDi.id, t.id))
        .returning();
      return da!;
    });
    if (!tin) break;
    // Khách đã nhắn lại sau khi job xếp tin giữ kết nối: không còn lý do gửi.
    if (tin.loai === 'giu_ket_noi' && (await khachDaNhan(ctx, tin.den, tin.createdAt))) {
      await ghi(ctx, tin, { trangThai: 'bo_qua', ketQuaMa: 'khach_da_nhan' }, false);
      kq.bo_qua++;
      continue;
    }
    const qd = await kiemTruocKhiGui(ctx, tin, luc);
    if (!qd.gui) {
      if ('hoan' in qd) {
        await ghi(ctx, tin, { trangThai: 'cho', soLan: tin.soLan - 1, guiSau: qd.hoan }, false);
      } else {
        await ghi(ctx, tin, { trangThai: 'bo_qua', ketQuaMa: qd.bo }, false);
        kq.bo_qua++;
      }
      continue;
    }
    let set: Partial<typeof tinDi.$inferInsert>;
    let dongCuaSo = false;
    let coToken = false;
    try {
      await ctx.tokens.layAccess();
      coToken = true;
      const r = await ctx.tokens.goi((a) => {
        if (tin.kenh === 'zns') {
          const z = tin.noiDung as NoiDungZns;
          return ctx.client.guiZns(a, tin.den, z.template_id, z.data, z.tracking_id);
        }
        const nd = tin.noiDung as NoiDungZalo;
        return ctx.client.guiTuVan(
          a,
          tin.den,
          nd.text,
          nd.nut ? { tieuDe: nd.nut.tieu_de, url: nd.nut.url } : undefined,
        );
      });
      set = {
        trangThai: 'da_gui',
        ketQuaMa: ctx.che_do === 'gia' ? 'gia' : null,
        ketQuaId: r.msgId,
      };
      kq.da_gui++;
    } catch (e) {
      const loi = e instanceof LoiZalo ? e : null;
      const ma = loi?.ma ?? 'khong_ro';
      kq.ma_loi[ma] = (kq.ma_loi[ma] ?? 0) + 1;
      // Không lấy được token (chưa kết nối OA, refresh hỏng) thì tin chắc chắn chưa đi: để lại hàng đợi, không
      // coi là Zalo từ chối người nhận (Z23). Tin hết hạn thì job hằng ngày đóng.
      if (!coToken || ma === 'chua_ket_noi' || ma === 'zalo_oauth') {
        set = {
          trangThai: 'cho',
          soLan: tin.soLan - 1,
          guiSau: new Date(luc.getTime() + THU_LAI_TOKEN_MS),
          ketQuaMa: ma,
        };
        chuaGui = true;
      } else if (loi?.kieu === 'tu_choi') {
        set = { trangThai: 'loi', ketQuaMa: ma };
        // Z23 chỉ áp cho tin tư vấn (ZNS không phụ thuộc cửa sổ).
        dongCuaSo = tin.kenh === 'zalo_tu_van';
        kq.loi++;
      } else if (loi?.kieu === 'token') {
        set = { trangThai: 'loi', ketQuaMa: ma };
        kq.loi++;
      } else {
        set = { trangThai: 'khong_ro', ketQuaMa: ma };
        kq.khong_ro++;
      }
    }
    await ghi(ctx, tin, set, dongCuaSo);
  }
  return kq;
}

/** Ghi kết quả một tin và báo về nhóm hay bản ghi nghiệp vụ trong cùng transaction. */
async function ghi(
  ctx: ZaloCtx,
  tin: TinRow,
  set: Partial<typeof tinDi.$inferInsert>,
  dongCuaSo: boolean,
): Promise<void> {
  await ctx.db.transaction(async (tx) => {
    const [moi] = await tx
      .update(tinDi)
      .set(set)
      .where(and(eq(tinDi.id, tin.id), eq(tinDi.lanCuoi, tin.lanCuoi!)))
      .returning();
    if (dongCuaSo) {
      await tx.update(lienHe).set({ zaloTuongTacCuoi: null }).where(eq(lienHe.zaloUid, tin.den));
      await tx
        .update(khachHang)
        .set({ zaloTuongTacCuoi: null })
        .where(eq(khachHang.zaloUid, tin.den));
    }
    const tt = set.trangThai;
    if (moi && (tt === 'da_gui' || tt === 'loi' || tt === 'bo_qua' || tt === 'khong_ro')) {
      await baoKetQua(tx, moi, {
        trangThai: tt,
        ma: set.ketQuaMa ?? null,
        // Zalo trả lỗi là chắc chắn chưa giao; không rõ thì không.
        chuaGiao: tt === 'loi' || tt === 'bo_qua',
      });
    }
  });
}

async function khachDaNhan(ctx: ZaloCtx, uid: string, tu: Date): Promise<boolean> {
  const [a] = await ctx.db
    .select({ id: lienHe.id })
    .from(lienHe)
    .where(and(eq(lienHe.zaloUid, uid), gt(lienHe.zaloTuongTacCuoi, tu)))
    .limit(1);
  if (a) return true;
  const [b] = await ctx.db
    .select({ id: khachHang.id })
    .from(khachHang)
    .where(and(eq(khachHang.zaloUid, uid), gt(khachHang.zaloTuongTacCuoi, tu)))
    .limit(1);
  return !!b;
}
