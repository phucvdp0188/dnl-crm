/**
 * Vòng gửi chiến dịch ZNS (`zns_cdTick_`): mỗi nhịp xếp tối đa 60 tin vào `sys.tin_di`, vòng Zalo sẵn có gửi
 * (nhiều nhất một lần). **Tắt mặc định** (`ZNS_VongGui`). Cả nhịp là một transaction dưới khóa ngân sách, nên
 * hai tiến trình không cùng xếp một người hay cùng vượt ngân sách.
 */
import {
  chien_dich_xong,
  du_lieu_chien_dich,
  kiem_lai_nguoi_nhan,
  noi_dung_oa_zns,
  so_tin_duoc_xep,
  thong_bao_loi_chien_dich,
  tong_ket_chien_dich,
  trong_gio_gui,
  ngay_viet_nam,
  ma_theo_doi_zns,
  type BoLocZns,
  type LichZns,
  type NguoiNhanZns,
  type TrangThaiChienDich,
} from '@dnl/domain';
import { and, asc, eq, gt, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { caiDatBat } from '../../common/du-lieu.js';
import { guiThongBao } from '../../common/thong-bao.js';
import type { DbOrTx } from '../../db/client.js';
import { znsChienDich, znsGui, znsNguoiNhan } from '../../db/schema/index.js';
import { docCauHinhGui } from '../gui-khach/cau-hinh.js';
import { HAN_ZALO_MS } from '../gui-khach/nhom-tin.js';
import { xepTinZalo, xepTinZns } from '../zalo/xep-tin-zalo.js';
import type { ZaloCtx } from '../zalo/zalo-ctx.js';
import { napKhachZns, type KhachZnsDayDu } from './khach.js';
import { LOAI_CHIEN_DICH } from './loai-tin.js';
import {
  docCauHinhZns,
  docMau,
  ghepCuaMau,
  ghiTinZns,
  khoaNganSach,
  kiemTinZns,
  tinTuRow,
} from './so-zns.js';

/** Tên cài đặt bật vòng gửi; thiếu = tắt. */
export const CAI_DAT_VONG_GUI = 'ZNS_VongGui';

/** Nhịp 10 phút, trừ hao đồng hồ. */
const NHIP_MS = 9.5 * 60_000;

export const bienKhach = (k: KhachZnsDayDu, now: Date): Record<string, string> => {
  const [nam, thang, ngay] = ngay_viet_nam(now).split('-');
  return {
    TenKH: k.ten,
    MaKH: k.code,
    MST: k.mst ?? '',
    Ngay: `${ngay}/${thang}/${nam}`,
  };
};

export async function xepTinChienDich(ctx: ZaloCtx, now = new Date()): Promise<number> {
  if (!(await caiDatBat(ctx.db, CAI_DAT_VONG_GUI))) return 0;
  if (!(await ctx.tokens.trangThai()).da_ket_noi) return 0;
  return ctx.db.transaction(async (tx) => {
    await khoaNganSach(tx);
    const ds = await tx
      .select()
      .from(znsChienDich)
      .where(
        and(
          isNull(znsChienDich.deletedAt),
          inArray(znsChienDich.trangThai, ['da_duyet', 'dang_gui']),
        ),
      )
      .orderBy(asc(znsChienDich.createdAt), asc(znsChienDich.code));
    if (!ds.length) return 0;
    const [nhip] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(znsGui)
      .where(
        and(
          isNull(znsGui.deletedAt),
          isNotNull(znsGui.chienDichId),
          isNotNull(znsGui.khachHangId),
          ne(znsGui.trangThai, 'chan'),
          gt(znsGui.createdAt, new Date(now.getTime() - NHIP_MS)),
        ),
      );
    let trongNhip = nhip!.n;
    let tong = 0;
    for (const cd of ds) {
      const n = await xepMotChienDich(tx, cd, trongNhip, now);
      trongNhip += n;
      tong += n;
    }
    return tong;
  });
}

type ChienDich = typeof znsChienDich.$inferSelect;

async function xepMotChienDich(
  tx: DbOrTx,
  cd: ChienDich,
  trongNhip: number,
  now: Date,
): Promise<number> {
  const nguoi = await tx
    .select()
    .from(znsNguoiNhan)
    .where(eq(znsNguoiNhan.chienDichId, cd.id))
    .orderBy(asc(znsNguoiNhan.stt));
  const dong = () =>
    tx
      .select()
      .from(znsGui)
      .where(and(eq(znsGui.chienDichId, cd.id), isNull(znsGui.deletedAt)));
  const da = await dong();
  const daCo = new Set(da.map((r) => r.khachHangId).filter((x): x is string => !!x));
  const homNay = ngay_viet_nam(now);
  const han = so_tin_duoc_xep({
    trang_thai: cd.trangThai as TrangThaiChienDich,
    lich: cd.lich as LichZns,
    hen_luc: cd.henLuc,
    moi_ngay: cd.moiNgay,
    da_xep_hom_nay: da.filter((r) => r.khachHangId && ngay_viet_nam(r.luc) === homNay).length,
    da_xep_trong_nhip: trongNhip,
    now,
  });
  const cho = nguoi.filter((x) => !daCo.has(x.khachHangId));
  let daXep = 0;
  let lyDo: string | null = null;
  const c = await docCauHinhZns(tx);
  if (han > 0 && cho.length) {
    if (!trong_gio_gui(now, c.gio_tu, c.gio_den)) {
      lyDo = `Tạm dừng: Ngoài giờ gửi ZNS (${c.gio_tu}–${c.gio_den})`;
    } else {
      const khach = new Map(
        (await napKhachZns(tx, { ids: cho.map((x) => x.khachHangId), now })).map((k) => [k.id, k]),
      );
      const cua_so = (await docCauHinhGui(tx)).cua_so;
      const ghep = ghepCuaMau(await docMau(tx, cd.templateId));
      for (const x of cho) {
        if (daXep >= han) break;
        const k = khach.get(x.khachHangId);
        const nhan: NguoiNhanZns = { khach_id: x.khachHangId, sdt: x.sdt, uid: x.uid };
        const so = {
          luc: now,
          nguon: 'chien_dich' as const,
          chienDichId: cd.id,
          khachHangId: x.khachHangId,
          sdt: x.sdt,
          templateId: x.uid ? null : cd.templateId,
          quaOa: !!x.uid,
          createdBy: cd.createdBy,
        };
        const kl = kiem_lai_nguoi_nhan(nhan, k ?? null, cd.boLoc as BoLocZns, {
          now,
          zalo_bat: true,
          cua_so,
        });
        if (!kl.duoc) {
          await ghiTinZns(tx, { ...so, trangThai: 'chan', ghiChu: kl.ly_do });
          continue;
        }
        const chung = {
          loai: LOAI_CHIEN_DICH,
          khachHangId: x.khachHangId,
          khoaTrung: `zns-cd:${cd.id}:${x.khachHangId}`,
          hetHanLuc: new Date(now.getTime() + HAN_ZALO_MS),
          createdBy: cd.createdBy,
        };
        let tin: { id: string } | null;
        let gia = 0;
        if (x.uid) {
          tin = await xepTinZalo(tx, {
            ...chung,
            den: x.uid,
            noiDung: { text: noi_dung_oa_zns(cd.noiDungOa ?? '', k!.ten).slice(0, 2000) },
          });
        } else {
          const v = await kiemTinZns(
            tx,
            { nguon: 'chien_dich', khachId: x.khachHangId, templateId: cd.templateId, now },
            c,
          );
          if (!v.duoc) {
            if (v.pham_vi === 'chung') {
              lyDo = `Tạm dừng: ${v.thong_bao}`;
              break;
            }
            await ghiTinZns(tx, { ...so, trangThai: 'chan', ghiChu: v.thong_bao });
            continue;
          }
          gia = v.gia;
          tin = await xepTinZns(tx, {
            ...chung,
            den: x.sdt!,
            noiDung: {
              template_id: cd.templateId,
              data: du_lieu_chien_dich(
                ghep,
                cd.thamSo as Record<string, string>,
                bienKhach(k!, now),
              ).du_lieu,
              tracking_id: ma_theo_doi_zns(cd.code, now),
            },
          });
        }
        if (!tin) continue;
        await ghiTinZns(tx, { ...so, chiPhi: String(gia), trangThai: 'dang_cho', tinDiId: tin.id });
        daXep++;
      }
    }
  }
  await capNhatTrangThai(tx, cd, nguoi, await dong(), daXep, lyDo, han > 0);
  return daXep;
}

async function capNhatTrangThai(
  tx: DbOrTx,
  cd: ChienDich,
  nguoi: readonly (typeof znsNguoiNhan.$inferSelect)[],
  dong: readonly (typeof znsGui.$inferSelect)[],
  daXep: number,
  lyDo: string | null,
  denLuot: boolean,
): Promise<void> {
  const daCo = new Set(dong.map((r) => r.khachHangId).filter((x): x is string => !!x));
  const xong =
    chien_dich_xong(
      nguoi.map((x) => ({ khach_id: x.khachHangId })),
      daCo,
    ) && !dong.some((r) => r.trangThai === 'dang_cho');
  const trangThai = xong ? 'xong' : daXep ? 'dang_gui' : cd.trangThai;
  // Chưa tới lượt thì giữ lý do cũ; đã tới lượt thì ghi lý do tạm dừng hiện tại (hoặc xóa).
  const moi = xong ? null : denLuot ? lyDo : cd.lyDo;
  if (trangThai === cd.trangThai && moi === cd.lyDo) return;
  await tx
    .update(znsChienDich)
    .set({ trangThai, lyDo: moi, version: cd.version + 1, updatedAt: new Date() })
    .where(eq(znsChienDich.id, cd.id));
  if (!xong) return;
  const tb = thong_bao_loi_chien_dich(cd.ten, tong_ket_chien_dich(dong.map(tinTuRow)));
  if (tb) {
    await guiThongBao(tx, {
      den: [cd.createdBy],
      nguoiGui: null,
      loai: 'nhac',
      tieuDe: tb.tieu_de,
      noiDung: tb.noi_dung,
      link: 'zns',
      khoaTrung: `zns-cd-loi:${cd.id}`,
    });
  }
}
