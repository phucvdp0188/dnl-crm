/**
 * Gói hóa đơn điện tử của khách (menu 22, K08). Hàm thuần.
 *
 * Nguồn (hệ cũ 3.16.26, **chưa đối chiếu** 3.16.28/29): `Assets.js:hddt_level_`, `hddt_calc_`, `hddt_reminders_`.
 * Số đã dùng = số hóa đơn đầu ra (Hóa đơn tháng) kể từ tháng bắt đầu gói đầu tiên, cộng "số đã dùng trước khi
 * theo dõi" của các gói; trừ lần lượt vào gói cũ nhất trước, phần vượt dồn vào gói mới nhất (còn lại âm).
 */
import { cong_ngay } from './ky.js';

export const MUC_HDDT = ['het_so', 'duoi_10', 'duoi_20', 'duoi_50', 'con_du'] as const;
export type MucHddt = (typeof MUC_HDDT)[number];

/** Nhãn hệ cũ; dùng cả trong khóa việc nhắc nên không đổi. */
export const NHAN_MUC_HDDT: Record<MucHddt, string> = {
  het_so: 'Hết số',
  duoi_10: 'Dưới 10 số',
  duoi_20: 'Dưới 20 số',
  duoi_50: 'Dưới 50 số',
  con_du: 'Còn đủ',
};

export function muc_hddt(con_lai: number): MucHddt {
  if (con_lai <= 0) return 'het_so';
  if (con_lai < 10) return 'duoi_10';
  if (con_lai < 20) return 'duoi_20';
  if (con_lai < 50) return 'duoi_50';
  return 'con_du';
}

export interface GoiHddt {
  id: string;
  code: string;
  ngay_mua: string | null;
  so_luong: number;
  da_dung_dau_ky: number;
  ngung: boolean;
}

export interface SuDungGoi {
  /** null với gói ngừng dùng. */
  da_dung: number | null;
  con_lai: number | null;
  muc: MucHddt | null;
}

export interface SuDungKhach {
  theo_goi: Map<string, SuDungGoi>;
  /** null khi khách không còn gói đang dùng. */
  tong_con_lai: number | null;
  muc: MucHddt | null;
  /** Số hóa đơn đầu ra bình quân 3 tháng có số liệu gần nhất. */
  binh_quan_thang: number;
  /** Số tháng nữa thì hết (1 số lẻ); null khi chưa có bình quân. */
  du_kien_het_thang: number | null;
  /** Gói đang dùng mới nhất (mốc nhắc gắn với gói này). */
  goi_moi_nhat: GoiHddt | null;
}

/** `goi` và `hoa_don` của **một** khách. */
export function tinh_hddt(
  goi: readonly GoiHddt[],
  hoa_don: readonly { ky: string; so_dau_ra: number }[],
): SuDungKhach {
  const khoa = (g: GoiHddt) => `${g.ngay_mua ?? ''}${g.code}`;
  const dung_duoc = goi.filter((g) => !g.ngung).sort((a, b) => khoa(a).localeCompare(khoa(b)));
  const theo_goi = new Map<string, SuDungGoi>(
    goi.filter((g) => g.ngung).map((g) => [g.id, { da_dung: null, con_lai: null, muc: null }]),
  );
  if (!dung_duoc.length) {
    return {
      theo_goi,
      tong_con_lai: null,
      muc: null,
      binh_quan_thang: 0,
      du_kien_het_thang: null,
      goi_moi_nhat: null,
    };
  }
  const tu_ky = (dung_duoc[0]!.ngay_mua ?? '').slice(0, 7);
  const theo_ky = new Map(hoa_don.map((h) => [h.ky, h.so_dau_ra]));
  const kys = [...theo_ky.keys()].filter((k) => !tu_ky || k >= tu_ky).sort();
  const tong = (ds: readonly string[]) => ds.reduce((a, k) => a + theo_ky.get(k)!, 0);
  let con_phai_tru = tong(kys) + dung_duoc.reduce((a, g) => a + g.da_dung_dau_ky, 0);
  const ba_thang = kys.slice(-3);
  const binh_quan = ba_thang.length ? tong(ba_thang) / ba_thang.length : 0;
  let tong_con = 0;
  dung_duoc.forEach((g, i) => {
    let da_dung = Math.min(g.so_luong, con_phai_tru);
    con_phai_tru -= da_dung;
    if (i === dung_duoc.length - 1 && con_phai_tru > 0) da_dung += con_phai_tru;
    const con_lai = g.so_luong - da_dung;
    tong_con += con_lai;
    theo_goi.set(g.id, { da_dung, con_lai, muc: muc_hddt(con_lai) });
  });
  return {
    theo_goi,
    tong_con_lai: tong_con,
    muc: muc_hddt(tong_con),
    binh_quan_thang: Math.round(binh_quan),
    du_kien_het_thang:
      binh_quan > 0 && tong_con > 0
        ? Math.round((tong_con / binh_quan) * 10) / 10
        : tong_con <= 0
          ? 0
          : null,
    goi_moi_nhat: dung_duoc.at(-1)!,
  };
}

/** Khóa việc nhắc đúng như hệ cũ để việc đã chuyển sang không bị tạo lại: `HDDT@<mã gói>@<nhãn mức>`. */
export const khoa_viec_hddt = (ma_goi: string, muc: MucHddt): string =>
  `HDDT@${ma_goi}@${NHAN_MUC_HDDT[muc]}`;

/** Hạn việc "mua thêm": hết số là hôm nay, dưới 50 số sau 7 ngày, dưới 20 hoặc 10 số sau 2 ngày. */
export const han_viec_hddt = (muc: MucHddt, hom_nay: string): string =>
  muc === 'het_so' ? hom_nay : cong_ngay(hom_nay, muc === 'duoi_50' ? 7 : 2);
