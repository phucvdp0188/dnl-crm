/**
 * Các bước sau của một nhóm tin (ADR-010 mục 4.4, Z41, Z42). Được gọi trong cùng transaction mỗi khi một tin của
 * nhóm đổi trạng thái (`hang-doi/doi-tuong.ts`) và khi tạo nhóm chưa có tin Zalo: khi mọi tin đã xếp đều kết
 * thúc thì xếp ZNS dự phòng, rồi email, rồi đóng nhóm và trả kết quả gộp.
 *
 * **Nhiều nhất một lần:** tin `khong_ro` (không biết đã đi chưa) được coi như đã đi, không kích hoạt dự phòng.
 */
import {
  email_theo_ket_qua,
  type DauVaoGui,
  type KeHoachGui,
  type LoaiTinKhach,
} from '@dnl/domain';
import { asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client.js';
import { nhomTin, tinDi } from '../../db/schema/index.js';
import type { KetQuaTin, TinRow } from '../hang-doi/doi-tuong.js';
import { xepTin } from '../hang-doi/xep-tin.js';
import { xepTinZns } from '../zalo/xep-tin-zalo.js';
import { ghiTinZns, khoaNganSach, kiemTinZns } from '../zns/so-zns.js';

/** Tin Zalo và ZNS quá giờ này chưa gửi được (chưa kết nối OA…) thì bỏ, chuyển sang bước sau. */
export const HAN_ZALO_MS = 24 * 3600_000;
export const HAN_EMAIL_MS = 48 * 3600_000;

/** Phần của `DauVaoGui` và `KeHoachGui` mà `email_theo_ket_qua` đọc, lưu được thành JSON. */
export interface DuPhong {
  khoa: string;
  dv: Pick<DauVaoGui, 'bang' | 'cho_phep_email' | 'khach' | 'lien_he'>;
  kh: Pick<KeHoachGui, 'loai' | 'nguoi_nhan' | 'khong_gui_zalo'>;
  zns: (NonNullable<KeHoachGui['zns']> & { tracking_id: string }) | null;
  /** null: không gửi được email (kênh tắt). */
  thu: { tieu_de: string; text: string; html?: string; reply_to?: string } | null;
}

const XONG = (t: TinRow) => t.trangThai !== 'cho' && t.trangThai !== 'dang_gui';
const CO_THE_DI = (t: TinRow) => t.trangThai === 'da_gui' || t.trangThai === 'khong_ro';

/** Kết quả gộp để báo về bản ghi nghiệp vụ. */
function gop(rows: readonly TinRow[], coTheDaGiao: boolean): KetQuaTin {
  if (rows.some((t) => t.trangThai === 'da_gui')) {
    const email = rows.find((t) => t.kenh === 'email' && t.trangThai === 'da_gui');
    return { trangThai: 'da_gui', ma: email?.ketQuaMa ?? null, chuaGiao: false };
  }
  if (!rows.every(XONG)) return { trangThai: 'dang_gui', ma: null, chuaGiao: false };
  if (rows.some((t) => t.trangThai === 'khong_ro')) {
    return { trangThai: 'khong_ro', ma: 'khong_ro', chuaGiao: false };
  }
  const cuoi = rows.find((t) => t.kenh === 'email') ?? rows.at(-1);
  return { trangThai: 'loi', ma: cuoi?.ketQuaMa ?? 'khong_co_kenh', chuaGiao: !coTheDaGiao };
}

export interface KetQuaNhom {
  doiTuong: string;
  doiTuongId: string;
  kq: KetQuaTin;
}

/** Xếp bước kế tiếp nếu còn; true = nhóm còn chờ. */
async function xepBuocSau(
  tx: DbOrTx,
  n: typeof nhomTin.$inferSelect,
  dp: DuPhong,
  rows: readonly TinRow[],
  luc: Date,
): Promise<boolean> {
  const tuVan = rows.filter((t) => t.kenh === 'zalo_tu_van');
  const zns = rows.filter((t) => t.kenh === 'zns');
  const email = rows.filter((t) => t.kenh === 'email');
  const soOk = tuVan.filter(CO_THE_DI).length;
  const chung = {
    nhomId: n.id,
    khachHangId: n.khachHangId,
    createdBy: n.createdBy,
    loai: n.loai,
    doiTuong: 'sys.nhom_tin' as const,
    doiTuongId: n.id,
  };
  if (!soOk && dp.zns && !zns.length) {
    await khoaNganSach(tx);
    const tin = {
      nguon: 'tu_dong' as const,
      khachId: n.khachHangId,
      templateId: dp.zns.mau_id,
      loaiTin: n.loai,
    };
    const gap = dp.dv.bang[n.loai as LoaiTinKhach]?.gap ?? false;
    const v = await kiemTinZns(tx, { ...tin, gap, now: luc });
    const so = {
      luc,
      nguon: tin.nguon,
      loaiTin: n.loai,
      khachHangId: n.khachHangId,
      sdt: dp.zns.sdt,
      templateId: dp.zns.mau_id,
      createdBy: n.createdBy,
    };
    if (v.duoc) {
      const r = await xepTinZns(tx, {
        ...chung,
        den: dp.zns.sdt,
        noiDung: {
          template_id: dp.zns.mau_id,
          data: dp.zns.du_lieu,
          tracking_id: dp.zns.tracking_id,
        },
        khoaTrung: `${dp.khoa}:zns`,
        hetHanLuc: new Date(luc.getTime() + HAN_ZALO_MS),
      });
      if (r) {
        await ghiTinZns(tx, { ...so, chiPhi: String(v.gia), trangThai: 'dang_cho', tinDiId: r.id });
      }
      return !!r;
    }
    // Bị chặn: bỏ hẳn bước ZNS (không để nó đi sau email) và xét email như ZNS hỏng.
    await ghiTinZns(tx, { ...so, trangThai: 'chan', ghiChu: v.thong_bao });
    await tx
      .update(nhomTin)
      .set({ duPhong: { ...dp, zns: null } })
      .where(eq(nhomTin.id, n.id));
  }
  if (!dp.thu) return false;
  const can = email_theo_ket_qua(dp.dv as DauVaoGui, dp.kh as KeHoachGui, {
    so_tin_ok: soOk,
    zns_ok: zns.some(CO_THE_DI),
    lien_he_loi: tuVan.filter((t) => !CO_THE_DI(t) && t.lienHeId).map((t) => t.lienHeId!),
  });
  // Địa chỉ đã xếp (dù kết quả thế nào) thì không gửi lần nữa.
  const da = new Set(email.flatMap((t) => t.den.split(',')));
  const den = can?.den.filter((e) => !da.has(e)) ?? [];
  if (!den.length) return false;
  const r = await xepTin(tx, {
    ...chung,
    den: den.join(','),
    soNguoiNhan: den.length,
    noiDung: dp.thu,
    khoaTrung: `${dp.khoa}:e${email.length + 1}`,
    hetHanLuc: new Date(luc.getTime() + HAN_EMAIL_MS),
  });
  return !!r;
}

/**
 * `moi` là kết quả của tin vừa đổi (không có khi mới tạo nhóm). Trả kết quả gộp khi nhóm vừa đóng hoặc đã đóng
 * (gửi lại tay), null khi còn chờ hoặc nhóm không gắn bản ghi nghiệp vụ.
 */
export async function tienNhom(
  tx: DbOrTx,
  nhomId: string,
  moi?: KetQuaTin,
  luc = new Date(),
): Promise<KetQuaNhom | null> {
  // Khóa dòng nhóm trước khi đọc các tin: hai tin kết thúc cùng lúc thì bên sau thấy kết quả bên trước.
  const [n] = await tx.select().from(nhomTin).where(eq(nhomTin.id, nhomId)).for('update');
  if (!n) return null;
  let coTheDaGiao = n.coTheDaGiao;
  if (moi && ['loi', 'bo_qua', 'het_han'].includes(moi.trangThai) && !moi.chuaGiao) {
    coTheDaGiao = true;
    await tx.update(nhomTin).set({ coTheDaGiao }).where(eq(nhomTin.id, n.id));
  }
  const rows = await tx.select().from(tinDi).where(eq(tinDi.nhomId, n.id)).orderBy(asc(tinDi.code));
  const baoCao = (kq: KetQuaTin): KetQuaNhom | null =>
    n.doiTuong && n.doiTuongId ? { doiTuong: n.doiTuong, doiTuongId: n.doiTuongId, kq } : null;
  if (n.xongLuc) return baoCao(gop(rows, coTheDaGiao));
  if (!rows.every(XONG)) return null;
  const dp = n.duPhong as DuPhong | null;
  if (dp && (await xepBuocSau(tx, n, dp, rows, luc))) return null;
  await tx.update(nhomTin).set({ xongLuc: luc, duPhong: null }).where(eq(nhomTin.id, n.id));
  return baoCao(gop(rows, coTheDaGiao));
}
