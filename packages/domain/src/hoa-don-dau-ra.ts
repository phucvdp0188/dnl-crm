/**
 * Hóa đơn GTGT đầu ra: chuẩn hóa số/ký hiệu và ghép dòng bảng kê với khoản công nợ, đơn hàng
 * (`Finance.js:hdx_keyOf_`, `hdx_text_`, `fin_hdSet_`, cách ghép ở A4b).
 * Thuần. Ghi số hóa đơn **không** đổi số tiền hay số còn lại của khoản.
 *
 * Khác hệ cũ: chưa ghép "cộng nhiều kỳ liền nhau" (chờ chủ dự án quyết); báo `khong_khop` để người ghép tay.
 */

/** `hdx_num_`: `0000063` → `63`; chuỗi có chữ giữ nguyên. */
export function chuan_so_hoa_don(so: unknown): string {
  const t = String(so ?? '').trim();
  return /^\d+$/.test(t) ? String(Number(t)) : t;
}

/** `hdx_series_`: ghép ký hiệu với mẫu số (`1` + `C26TDN` → `1C26TDN`). */
export function chuoi_ky_hieu(ky_hieu: unknown, mau: unknown): string {
  const kh = String(ky_hieu ?? '')
    .trim()
    .toUpperCase();
  const ms = String(mau ?? '')
    .trim()
    .toUpperCase();
  if (kh && /^\d$/.test(ms)) return ms + kh;
  return kh || (/^\d?[A-Z]\d{2}[A-Z0-9]{1,6}$/.test(ms) ? ms : '');
}

/** `hdx_text_`: nội dung ghi vào `so_hd_xuat`. */
export function chu_so_hoa_don(ky_hieu: string, so: string): string {
  return ky_hieu ? `${ky_hieu} – ${so}` : so;
}

export interface DongBangKe {
  readonly stt: number;
  readonly so: string;
  readonly ky_hieu?: string;
  /** `yyyy-MM-dd`. */
  readonly ngay: string;
  readonly mst_nguoi_mua: string;
  /** Tổng tiền thanh toán (gồm VAT). */
  readonly tong_tien: number;
}

export interface UngVienHoaDon {
  readonly loai: 'CN' | 'DH';
  readonly id: string;
  readonly khach_hang_id: string;
  readonly mst: string;
  /** Ngày đầu kỳ (công nợ) hoặc ngày đăng ký (đơn). */
  readonly ngay: string;
  readonly tong_tien: number;
  /** Đã có số hóa đơn. */
  readonly da_co_so: boolean;
}

export type TrangThaiGhepHd = 'khop' | 'khong_khop' | 'da_ghi' | 'loi';

export interface KetQuaGhepHd {
  readonly stt: number;
  readonly trang_thai: TrangThaiGhepHd;
  readonly ly_do: string | null;
  readonly loai: 'CN' | 'DH' | null;
  readonly id: string | null;
  readonly so_hd: string;
  readonly ngay: string;
}

const cong_thang = (ym: string, n: number): string => {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7)) - 1 + n;
  return `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}`;
};

/**
 * Ghép từng dòng bảng kê: khách theo MST người mua → khoản công nợ chưa có số **cùng tổng tiền**,
 * kỳ cũ nhất trước (tới hết tháng xuất hóa đơn, rồi thêm 3 tháng sau cho khách thu trước) → đơn hàng cùng
 * tổng tiền, ngày gần nhất trước. Một khoản chỉ ghép cho một dòng trong cùng lần chạy.
 */
export function ghep_bang_ke(
  dong: readonly DongBangKe[],
  ung_vien: readonly UngVienHoaDon[],
): KetQuaGhepHd[] {
  const dung = new Set<string>();
  const sap = [...ung_vien].sort(
    (a, b) => a.ngay.localeCompare(b.ngay) || a.id.localeCompare(b.id),
  );
  return dong.map((d): KetQuaGhepHd => {
    const base = {
      stt: d.stt,
      so_hd: chu_so_hoa_don(
        String(d.ky_hieu ?? '')
          .trim()
          .toUpperCase(),
        chuan_so_hoa_don(d.so),
      ),
      ngay: d.ngay,
    };
    const loi = (ly_do: string): KetQuaGhepHd => ({
      ...base,
      trang_thai: 'loi',
      ly_do,
      loai: null,
      id: null,
    });
    if (!d.so.trim()) return loi('Thiếu số hóa đơn');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.ngay)) return loi('Ngày hóa đơn không hợp lệ');
    if (!(d.tong_tien > 0)) return loi('Tổng tiền không hợp lệ');
    const mst = d.mst_nguoi_mua.replace(/[\s.]/g, '');
    if (!mst) return loi('Thiếu MST người mua');
    const cung = sap.filter(
      (u) =>
        u.mst.replace(/[\s.]/g, '') === mst &&
        u.tong_tien === d.tong_tien &&
        !dung.has(`${u.loai}:${u.id}`),
    );
    const chua = cung.filter((u) => !u.da_co_so);
    if (!chua.length) {
      return cung.length
        ? {
            ...base,
            trang_thai: 'da_ghi',
            ly_do: 'Khoản cùng số tiền đã có số hóa đơn',
            loai: cung[0]!.loai,
            id: cung[0]!.id,
          }
        : {
            ...base,
            trang_thai: 'khong_khop',
            ly_do: 'Không có khoản chưa xuất hóa đơn cùng số tiền',
            loai: null,
            id: null,
          };
    }
    const thang_hd = d.ngay.slice(0, 7);
    const cn = chua.filter((u) => u.loai === 'CN');
    const chon =
      cn.find((u) => u.ngay.slice(0, 7) <= thang_hd) ??
      cn.find((u) => u.ngay.slice(0, 7) <= cong_thang(thang_hd, 3)) ??
      [...chua.filter((u) => u.loai === 'DH')].sort(
        (a, b) =>
          Math.abs(Date.parse(a.ngay) - Date.parse(d.ngay)) -
          Math.abs(Date.parse(b.ngay) - Date.parse(d.ngay)),
      )[0];
    if (!chon) {
      return {
        ...base,
        trang_thai: 'khong_khop',
        ly_do: 'Không có khoản chưa xuất hóa đơn cùng số tiền trong kỳ phù hợp',
        loai: null,
        id: null,
      };
    }
    dung.add(`${chon.loai}:${chon.id}`);
    return { ...base, trang_thai: 'khop', ly_do: null, loai: chon.loai, id: chon.id };
  });
}
