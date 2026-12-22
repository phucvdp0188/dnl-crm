/**
 * Công nợ: phần thuần của màn hình (kỳ mặc định, kiểm ô nhập, bậc thang, tóm tắt tính lại).
 * Số tiền là số nguyên VND; kỳ lập phí là `YYYY-MM`. Quy tắc nghiệp vụ nằm ở API và `@dnl/domain`;
 * chỗ này chỉ chặn lỗi gõ sớm để người dùng khỏi chờ máy chủ.
 */
import { phanTichTien } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const KY_THANG = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Tháng trước của ngày `yyyy-MM-dd`, dạng `YYYY-MM` (tháng 1 → tháng 12 năm trước). */
export function thangTruoc(homNay: string): string {
  const nam = Number(homNay.slice(0, 4));
  const thang = Number(homNay.slice(5, 7));
  return thang === 1 ? `${nam - 1}-12` : `${nam}-${String(thang - 1).padStart(2, '0')}`;
}

export const TRANG_THAI_CN: Record<S['Receivable']['trang_thai'], string> = {
  cho_so_lieu: 'Chờ số liệu',
  chua_thu: 'Chưa thu',
  thu_mot_phan: 'Thu một phần',
  da_thu: 'Đã thu',
};

export const TUOI_NO: Record<NonNullable<S['Receivable']['tuoi_no']>, string> = {
  trong_han: 'Trong hạn',
  '1_30_ngay': '1–30 ngày',
  '31_60_ngay': '31–60 ngày',
  tren_60_ngay: 'Trên 60 ngày',
};

export const LOAI_GIAM_TRU: Record<NonNullable<S['ReceivableAdjust']['loai']>, string> = {
  xoa_no: 'Xóa nợ',
  no_dau_ky_da_thu: 'Nợ đầu kỳ đã thu',
  dieu_chinh_khac: 'Điều chỉnh khác',
};

export const LY_DO_BO_QUA: Record<string, string> = {
  khach_khong_ton_tai: 'Khách không tồn tại',
  khach_ngung: 'Khách ngừng hợp tác',
  khach_da_thanh_ly: 'Khách đã thanh lý',
  khach_tam_ngung_no: 'Khách tạm ngừng do nợ',
  dich_vu_tam_dung: 'Dịch vụ tạm dừng',
  da_co_dong_cung_khoa: 'Đã có dòng cùng khách, dịch vụ, kỳ',
};

export const tuOptions = <T extends string>(m: Record<T, string>) =>
  (Object.keys(m) as T[]).map((ma) => ({ ma, nhan: m[ma] }));

/** Dòng còn nợ thật sự: chưa lưu trữ và còn lại dương. */
export const conNo = (r: Pick<S['Receivable'], 'con_lai' | 'luu_tru'>) =>
  !r.luu_tru && r.con_lai > 0;

/** Khách trả thừa (Q9): tính lại làm phí nhỏ hơn số đã thu. */
export const traThua = (r: Pick<S['Receivable'], 'con_lai'>) => r.con_lai < 0;

/** Số tiền ô thu: để trống nghĩa là thu hết phần còn lại. Trả `undefined` nếu trống, `null` nếu sai. */
export function tienThu(s: string): number | undefined | null {
  const k = phanTichTien(s);
  if (k.loi) return null;
  if (k.gia_tri === null) return undefined;
  return k.gia_tri > 0 ? k.gia_tri : null;
}

export function tongConLai(rows: Pick<S['Receivable'], 'id' | 'con_lai'>[], chon: Set<string>) {
  return rows.filter((r) => chon.has(r.id)).reduce((t, r) => t + Math.max(r.con_lai, 0), 0);
}

/** Số tiền giảm trừ (tổng, ghi đè): số nguyên không âm; 0 = bỏ giảm trừ. */
export function tienGiamTru(s: string): number | null {
  const k = phanTichTien(s);
  return k.loi || k.gia_tri === null ? null : k.gia_tri;
}

export interface TomTatTinhLai {
  so_dong_doi: number;
  /** Tổng (mới − cũ) của `tong_tien` trên các dòng có thay đổi. */
  chenh_tong_tien: number;
}

/** `null` khi người lưu không có CN_XEM (API không trả số): giao diện chỉ báo "đã tính lại". */
export function tomTatTinhLai(r: S['RecalculateResult'] | null | undefined): TomTatTinhLai | null {
  if (!r) return null;
  const doi = r.dong.filter((d) => d.thay_doi);
  return {
    so_dong_doi: r.so_dong_doi,
    chenh_tong_tien: doi.reduce((t, d) => t + (d.moi.tong_tien - d.cu.tong_tien), 0),
  };
}

/** Kỳ tính lại: `YYYY-MM`, `YYYY-Qn` hoặc `YYYY` (Q3). */
export const kyHopLe = (ky: string) => /^\d{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$/.test(ky.trim());

// ── Bậc thang ─────────────────────────────────────────────────────────────────────────────
export interface BacNhap {
  khoa: string;
  tu_so_hd: string;
  den_so_hd: string;
  chi_khi_khong_hd: boolean;
  muc_phi: string;
  moi_them_hd: string;
  phi_them: string;
}

let demBac = 0;
export const bacMoi = (tu = ''): BacNhap => ({
  khoa: `b-${++demBac}`,
  tu_so_hd: tu,
  den_so_hd: '',
  chi_khi_khong_hd: false,
  muc_phi: '',
  moi_them_hd: '',
  phi_them: '',
});

export const bacTuApi = (b: S['FeeTier']): BacNhap => ({
  khoa: `b-${++demBac}`,
  tu_so_hd: String(b.tu_so_hd),
  den_so_hd: b.den_so_hd === null ? '' : String(b.den_so_hd),
  chi_khi_khong_hd: b.chi_khi_khong_hd,
  muc_phi: String(b.muc_phi),
  moi_them_hd: b.moi_them_hd === null ? '' : String(b.moi_them_hd),
  phi_them: b.phi_them === null ? '' : String(b.phi_them),
});

const soNguyen = (s: string): number | null => {
  const t = s.trim();
  return /^\d+$/.test(t) ? Number(t) : null;
};

type BacGui = S['FeeTierGroupPut']['bac'][number];

/** Chuyển ô nhập sang body PUT; trả danh sách lỗi tiếng Việt (rỗng = hợp lệ ở mức kiểu và thứ tự). */
export function bacThanhBody(bac: BacNhap[]): { bac: BacGui[]; loi: string[] } {
  const loi: string[] = [];
  const kq: BacGui[] = [];
  bac.forEach((b, i) => {
    const dong = `Dòng ${i + 1}`;
    const tu = soNguyen(b.tu_so_hd);
    const den = b.den_so_hd.trim() === '' ? null : soNguyen(b.den_so_hd);
    const phi = phanTichTien(b.muc_phi);
    const them = b.moi_them_hd.trim() === '' ? null : soNguyen(b.moi_them_hd);
    const phiThem = phanTichTien(b.phi_them);
    if (tu === null) loi.push(`${dong}: "Từ số hóa đơn" phải là số nguyên không âm.`);
    if (b.den_so_hd.trim() !== '' && den === null)
      loi.push(`${dong}: "Đến số hóa đơn" phải là số nguyên không âm hoặc để trống.`);
    if (tu !== null && den !== null && den < tu)
      loi.push(`${dong}: "Đến" không được nhỏ hơn "Từ".`);
    if (phi.loi || phi.gia_tri === null) loi.push(`${dong}: mức phí phải là số tiền không âm.`);
    if (them !== null && them < 1) loi.push(`${dong}: "Mỗi thêm (hóa đơn)" phải từ 1 trở lên.`);
    if (phiThem.loi) loi.push(`${dong}: phí thêm phải là số tiền không âm.`);
    if ((them === null) !== (phiThem.loi || phiThem.gia_tri === null))
      loi.push(`${dong}: "Mỗi thêm" và "Phí thêm" phải cùng có hoặc cùng để trống.`);
    kq.push({
      tu_so_hd: tu ?? 0,
      den_so_hd: den,
      chi_khi_khong_hd: b.chi_khi_khong_hd,
      muc_phi: phi.loi ? 0 : (phi.gia_tri ?? 0),
      moi_them_hd: them,
      phi_them: phiThem.loi ? null : phiThem.gia_tri,
    });
  });
  if (!bac.length) loi.push('Cần ít nhất một bậc.');
  return { bac: kq, loi };
}

// ── Hóa đơn tháng ─────────────────────────────────────────────────────────────────────────
export interface HoaDonNhap {
  so_hd_dau_vao: string;
  so_hd_dau_ra: string;
  tong_tien_dau_vao: string;
  tong_tien_dau_ra: string;
  thue_gtgt_dau_vao: string;
  thue_gtgt_dau_ra: string;
  to_khai_xnk: string;
  khong_phat_sinh: boolean;
  ghi_chu: string;
}

export const hoaDonRong = (): HoaDonNhap => ({
  so_hd_dau_vao: '0',
  so_hd_dau_ra: '0',
  tong_tien_dau_vao: '',
  tong_tien_dau_ra: '',
  thue_gtgt_dau_vao: '',
  thue_gtgt_dau_ra: '',
  to_khai_xnk: '',
  khong_phat_sinh: false,
  ghi_chu: '',
});

const s = (v: number | null) => (v === null ? '' : String(v));
export const hoaDonTuApi = (h: S['MonthlyInvoice']): HoaDonNhap => ({
  so_hd_dau_vao: String(h.so_hd_dau_vao),
  so_hd_dau_ra: String(h.so_hd_dau_ra),
  tong_tien_dau_vao: s(h.tong_tien_dau_vao),
  tong_tien_dau_ra: s(h.tong_tien_dau_ra),
  thue_gtgt_dau_vao: s(h.thue_gtgt_dau_vao),
  thue_gtgt_dau_ra: s(h.thue_gtgt_dau_ra),
  to_khai_xnk: s(h.to_khai_xnk),
  khong_phat_sinh: h.khong_phat_sinh,
  ghi_chu: h.ghi_chu ?? '',
});

/** `loi` khác rỗng thì không gửi. */
export function hoaDonThanhBody(v: HoaDonNhap): { body: S['MonthlyInvoiceUpdate']; loi: string[] } {
  const loi: string[] = [];
  const dem = (ten: string, x: string) => {
    const n = soNguyen(x);
    if (n === null) loi.push(`${ten} phải là số nguyên không âm.`);
    return n ?? 0;
  };
  const tien = (ten: string, x: string) => {
    const k = phanTichTien(x);
    if (k.loi) {
      loi.push(`${ten} phải là số tiền không âm.`);
      return null;
    }
    return k.gia_tri;
  };
  const body: S['MonthlyInvoiceUpdate'] = {
    so_hd_dau_vao: dem('Số hóa đơn đầu vào', v.so_hd_dau_vao),
    so_hd_dau_ra: dem('Số hóa đơn đầu ra', v.so_hd_dau_ra),
    tong_tien_dau_vao: tien('Tổng tiền đầu vào', v.tong_tien_dau_vao),
    tong_tien_dau_ra: tien('Tổng tiền đầu ra', v.tong_tien_dau_ra),
    thue_gtgt_dau_vao: tien('Thuế GTGT đầu vào', v.thue_gtgt_dau_vao),
    thue_gtgt_dau_ra: tien('Thuế GTGT đầu ra', v.thue_gtgt_dau_ra),
    to_khai_xnk: tien('Tờ khai XNK', v.to_khai_xnk),
    khong_phat_sinh: v.khong_phat_sinh,
    ghi_chu: v.ghi_chu.trim() ? v.ghi_chu.trim() : null,
  };
  return { body, loi };
}

/** "Không phát sinh" là 0 hóa đơn (API ép số hóa đơn về 0); các ô tiền để trống. */
export const hoaDonKhongPhatSinh = (): HoaDonNhap => ({ ...hoaDonRong(), khong_phat_sinh: true });

/** Mã dịch vụ có khung bậc thang, hoặc được chọn từ danh mục dịch vụ (để tạo khung đầu tiên). */
export function maDichVuBac(rows: Pick<S['FeeTier'], 'ma_dv'>[], danhMuc: string[]): string[] {
  return [...new Set([...rows.map((r) => r.ma_dv), ...danhMuc])].sort();
}

/**
 * Đúng một khung chỉnh được trên web: mã dịch vụ + khung chung của công ty (`khach_hang_id` null)
 * + một lĩnh vực (`null` = khung chung không theo lĩnh vực). Dòng của khung khác không lẫn vào.
 */
export function locKhungBac(
  rows: S['FeeTier'][],
  maDv: string,
  linhVuc: string | null,
): S['FeeTier'][] {
  return rows.filter(
    (r) => r.ma_dv === maDv && r.khach_hang_id === null && (r.linh_vuc ?? null) === linhVuc,
  );
}

/** Số bậc riêng theo khách của mã dịch vụ: web chỉ báo, chưa sửa được. */
export const demBacRiengKhach = (rows: S['FeeTier'][], maDv: string) =>
  rows.filter((r) => r.ma_dv === maDv && r.khach_hang_id !== null).length;

/** Gom các dòng còn nợ theo khách, nợ nhiều đứng trước (chọn khách cho đối chiếu hàng loạt). */
export function khachConNo(
  rows: Pick<
    S['Receivable'],
    'khach_hang_id' | 'ten_khach_hang' | 'ma_khach_hang' | 'con_lai' | 'luu_tru'
  >[],
): { id: string; ten: string; con_lai: number }[] {
  const m = new Map<string, { id: string; ten: string; con_lai: number }>();
  for (const r of rows) {
    if (!r.khach_hang_id || r.luu_tru || r.con_lai <= 0) continue;
    const k = m.get(r.khach_hang_id) ?? {
      id: r.khach_hang_id,
      ten: r.ten_khach_hang ?? r.ma_khach_hang ?? '—',
      con_lai: 0,
    };
    k.con_lai += r.con_lai;
    m.set(k.id, k);
  }
  return [...m.values()].sort((a, b) => b.con_lai - a.con_lai || a.ten.localeCompare(b.ten, 'vi'));
}
