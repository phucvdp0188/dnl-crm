/**
 * Phí định kỳ: bậc thang, giá cố định, tính phí một dịch vụ cho một kỳ, phụ thu XNK,
 * giảm giá khi khách thu theo quý, hạn thanh toán (G1–G6 của `docs/golden-test-cong-no.md`).
 *
 * Nguồn: `Billing.js:bestMatch_`, `priceFixed_`, `priceTier_`, `tierMonth_`, `invoiceCount_`,
 * `xnkApplies_`, `quyDiscount_`, `calcFee_`, `quyDue_`, `debt_generate_` (phần hạn), `Db.js:money_`.
 * Quy tắc đã chốt: Q1 (làm tròn từng bước), Q2 (bậc thang giữ hành vi cũ, thêm kiểm tra cấu hình),
 * Q4 (giữ "Bằng phí tháng 12"), Q5 (chặn cấu hình bậc thang chu kỳ không tính được khi lưu), Q7 (phụ thu 0 = miễn),
 * Q8 (VAT theo khách).
 *
 * Hàm thuần: mọi dữ liệu cấu hình và dữ liệu khách truyền vào qua `boi_canh`.
 */
import { ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { type Ky, type KyThu, la_ky, nam_cua_ky, ngay_trong_thang, thang_cua_ky } from './ky.js';
import { lam_tron_dong, tien_theo_phan_tram, ty_le_vat } from './tien.js';

/** Nhóm dịch vụ được tính phụ thu XNK (`Billing.js:calcFee_`, mã enum `NHOM_DV`). */
export const NHOM_DV_KE_TOAN = 'ke_toan';

/** Dòng `sales.dich_vu` (← `CH_DichVu`) cần cho việc tính phí. */
export interface DongGiaDichVu {
  readonly ma_dv: string;
  readonly ten_dv?: string | null;
  /** Khung riêng khách; null = dòng chung. */
  readonly khach_hang_id?: string | null;
  /** Mã enum `LINH_VUC`; null = mọi lĩnh vực. */
  readonly linh_vuc?: string | null;
  /** Mã enum `CACH_TINH`: `co_dinh`, `bac_thang`, `bang_phi_thang_12`. */
  readonly cach_tinh_phi?: string | null;
  /** Mã enum `NHOM_DV`. */
  readonly nhom_dv?: string | null;
  /** Mã enum `CHU_KY_THU`. */
  readonly chu_ky_thu?: string | null;
  readonly don_gia?: number | null;
  /** `false` = dòng bị tắt (`CH_DichVu.KichHoat = 'Không'`). */
  readonly kich_hoat?: boolean;
  /** Thứ tự dòng trên sheet cũ: giữ "dòng đầu tiên của nhóm thắng" (ADR-007 mục 3.1). */
  readonly thu_tu?: number;
}

/** Dòng `sales.bac_thang` (← `CH_BacThang`). */
export interface DongBacThang {
  readonly ma_dv: string;
  readonly khach_hang_id?: string | null;
  readonly linh_vuc?: string | null;
  readonly tu_so_hd: number;
  /** null = "trở lên". */
  readonly den_so_hd: number | null;
  /** Bậc "không có hóa đơn" (dòng `0–0` của hệ cũ): chỉ khớp khi số hóa đơn = 0. */
  readonly chi_khi_khong_hd?: boolean;
  readonly muc_phi: number;
  readonly moi_them_hd?: number | null;
  readonly phi_them?: number | null;
  readonly thu_tu?: number;
}

/** Khách hàng, phần dùng để tính phí. */
export interface KhachTinhPhi {
  readonly id: string;
  /** Mã enum `LINH_VUC`. */
  readonly linh_vuc?: string | null;
  /** Mã enum `VAT`. */
  readonly thue_vat?: string | null;
  readonly co_xnk?: boolean;
  /**
   * Phụ thu XNK riêng của khách, phần trăm × 100 (1,1% = 110).
   * **null = chưa nhập** → lấy mặc định; **0 = miễn phụ thu** (Q7, khác hệ cũ).
   */
  readonly phu_thu_xnk?: number | null;
}

/** Dòng `crm.kh_dich_vu` (← `KH_DichVu`). */
export interface DichVuKhach {
  readonly id: string;
  readonly khach_hang_id: string;
  readonly ma_dv: string;
  /** Mã enum `TT_DV`: `dang_dung`, `tam_dung`, `ket_thuc`. */
  readonly trang_thai?: string | null;
  readonly tu_ngay?: string | null;
  readonly den_ngay?: string | null;
  /** Phí riêng theo hợp đồng; > 0 thì bỏ qua cách tính phí. */
  readonly muc_phi_rieng?: number | null;
  /** Mã enum `KY_THU_KH`: `quy` = khách trả gộp theo quý. */
  readonly ky_thu_phi?: string | null;
  /** Giảm giá khi thu theo quý: `{ loai: 'phan_tram', gia_tri }` (×100) hoặc `{ loai: 'tien', gia_tri }`. */
  readonly giam_gia?: GiamGiaQuy | null;
  /** Ngày hạn thu quý riêng của dòng dịch vụ; null = theo cài đặt. */
  readonly han_thu_ngay?: number | null;
}

export type GiamGiaQuy =
  | { readonly loai: 'phan_tram'; readonly gia_tri: number }
  | { readonly loai: 'tien'; readonly gia_tri: number };

/** Dòng `fin.hoa_don_thang` (← `HoaDonThang`). */
export interface HoaDonThang {
  readonly khach_hang_id: string;
  readonly ky: Ky;
  readonly so_hd_dau_vao: number;
  readonly so_hd_dau_ra: number;
  /** null = chưa nhập (theo hồ sơ khách); 0 = có nhập và bằng 0. */
  readonly to_khai_xnk?: number | null;
}

export interface CauHinhPhi {
  /** `PhuThuXNK_MacDinh`, phần trăm × 100. */
  readonly phu_thu_xnk_mac_dinh?: number | null;
  /** `HanThanhToanNgay`, mặc định 10. */
  readonly han_thanh_toan_ngay?: number | null;
  /** `HanThuQuyNgay`, mặc định 10. */
  readonly han_thu_quy_ngay?: number | null;
}

export interface BoiCanhTinhPhi {
  readonly gia_dich_vu: readonly DongGiaDichVu[];
  readonly bac_thang: readonly DongBacThang[];
  readonly hoa_don_thang: readonly HoaDonThang[];
  /** Mọi dòng dịch vụ của khách: cần cho nhánh "Bằng phí tháng 12". */
  readonly dich_vu_khach: readonly DichVuKhach[];
  readonly cau_hinh?: CauHinhPhi;
}

export interface KetQuaPhi {
  /** Số hóa đơn dùng để tính (chỉ nhánh bậc thang); null khi không áp dụng. */
  readonly so_luong_hd: number | null;
  readonly don_gia: number;
  readonly phu_thu: number;
  readonly giam_gia: number;
  readonly so_tien: number;
  /** Mã enum `VAT` của khách. */
  readonly thue_vat: string | null;
  readonly tien_vat: number;
  readonly tong_tien: number;
  readonly cho_so_lieu: boolean;
  /** Tên dịch vụ lấy từ dòng danh mục (để dựng `dien_giai` ở tầng trên). */
  readonly ten_dv: string;
  /** Lý do chờ số liệu hoặc nhãn bậc, dùng dựng `dien_giai`; mã, không phải câu tiếng Việt. */
  readonly chi_tiet: ChiTietPhi;
}

export type ChiTietPhi =
  | { readonly kieu: 'phi_rieng' }
  | { readonly kieu: 'co_dinh' }
  | { readonly kieu: 'bac_thang'; readonly bac: readonly NhanBac[] }
  | { readonly kieu: 'bang_phi_thang_12'; readonly so_dich_vu: number }
  | { readonly kieu: 'bang_phi_thang_12_khong_co_dich_vu' }
  | { readonly kieu: 'cho_so_lieu'; readonly thang_thieu: readonly Ky[] }
  | { readonly kieu: 'cho_so_lieu_ky_khong_ho_tro'; readonly ky: KyThu }
  | { readonly kieu: 'cho_so_lieu_thang_12'; readonly nam: number }
  | { readonly kieu: 'chua_cai_bac_thang' };

export interface NhanBac {
  readonly ky: Ky;
  readonly so_hd: number;
  readonly tu_so_hd: number;
  readonly den_so_hd: number | null;
  readonly chi_khi_khong_hd: boolean;
  /** Số bước vượt mức đã cộng (0 khi không vượt). */
  readonly so_buoc_vuot: number;
  readonly phi: number;
  readonly phu_thu: number;
}

/* ===================== G2: chọn khung giá ===================== */

/**
 * `Billing.js:bestMatch_`: ưu tiên dòng riêng khách > dòng theo lĩnh vực > dòng chung.
 * Trả về **cả nhóm thắng**, giữ thứ tự `thu_tu` rồi thứ tự mảng (hệ cũ lấy dòng đầu của nhóm).
 */
export function chon_khung<T extends { khach_hang_id?: string | null; linh_vuc?: string | null }>(
  dong: readonly T[],
  khach: Pick<KhachTinhPhi, 'id' | 'linh_vuc'>,
): T[] {
  const rieng = dong.filter((r) => r.khach_hang_id && r.khach_hang_id === khach.id);
  if (rieng.length) return rieng;
  const theo_linh_vuc = dong.filter(
    (r) => !r.khach_hang_id && r.linh_vuc && r.linh_vuc === khach.linh_vuc,
  );
  if (theo_linh_vuc.length) return theo_linh_vuc;
  return dong.filter((r) => !r.khach_hang_id && !r.linh_vuc);
}

/**
 * Sắp theo `thu_tu` (ADR-007: thứ tự dòng trên Sheet, để giữ "dòng đầu tiên thắng" của hệ cũ),
 * rồi theo thứ tự mảng. Dòng **không có** `thu_tu` là dòng tạo trên hệ mới, xếp sau mọi dòng
 * đã chuyển từ Sheet — không trộn `thu_tu` với chỉ số mảng, vì hai thang số khác nhau.
 */
function theo_thu_tu<T extends { thu_tu?: number }>(dong: readonly T[]): T[] {
  return dong
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r.thu_tu ?? Infinity) - (b.r.thu_tu ?? Infinity) || a.i - b.i)
    .map((x) => x.r);
}

/**
 * `Billing.js:dv_catalog_`: dòng danh mục **mặc định** của mã dịch vụ (không khách, không lĩnh vực);
 * không có thì dòng đầu tiên cùng mã. **Không lọc `kich_hoat`**: cách tính phí, nhóm, chu kỳ thu
 * luôn lấy từ dòng này kể cả khi khách có giá riêng ở dòng khác.
 */
export function danh_muc_dich_vu(
  gia_dich_vu: readonly DongGiaDichVu[],
  ma_dv: string,
): DongGiaDichVu | null {
  const cung_ma = theo_thu_tu(gia_dich_vu.filter((r) => r.ma_dv === ma_dv));
  return cung_ma.find((r) => !r.khach_hang_id && !r.linh_vuc) ?? cung_ma[0] ?? null;
}

/** `Billing.js:priceFixed_`: đơn giá cố định; không có dòng nào → 0 đồng. */
export function gia_co_dinh_dich_vu(
  gia_dich_vu: readonly DongGiaDichVu[],
  ma_dv: string,
  khach: Pick<KhachTinhPhi, 'id' | 'linh_vuc'>,
): number {
  const dong = theo_thu_tu(gia_dich_vu.filter((r) => r.ma_dv === ma_dv && r.kich_hoat !== false));
  const thang = chon_khung(dong, khach)[0];
  return thang ? lam_tron_dong(thang.don_gia) : 0;
}

/* ===================== G1: bậc thang ===================== */

export interface KetQuaBac {
  readonly phi: number;
  readonly tu_so_hd: number;
  readonly den_so_hd: number | null;
  readonly chi_khi_khong_hd: boolean;
  readonly so_buoc_vuot: number;
  /** Không có dòng bậc thang nào cho mã dịch vụ. */
  readonly chua_cai: boolean;
}

/**
 * `Billing.js:priceTier_` (Q2 giữ nguyên hành vi cũ):
 * 1. chọn khung theo `chon_khung`, sắp theo `tu_so_hd` rồi `den_so_hd` (null coi như 0, như hệ cũ);
 * 2. `den_so_hd` null = "trở lên";
 * 3. bậc `chi_khi_khong_hd` chỉ khớp khi `so_hd = 0`;
 * 4. bậc khớp = dòng đầu tiên có `so_hd ≥ tu_so_hd` và (`den_so_hd` null hoặc `so_hd ≤ den_so_hd`);
 * 5. không bậc nào khớp: `so_hd` nhỏ hơn `tu_so_hd` của bậc đầu → bậc đầu, còn lại → **bậc cuối** (🐞 khung có lỗ hổng);
 * 6. vượt mức: `so_buoc = ceil((so_hd − max(tu_so_hd − 1, 0)) / moi_them_hd)`, nên **hóa đơn đầu tiên của bậc đã tính 1 bước**.
 */
export function phi_bac_thang(
  bac_thang: readonly DongBacThang[],
  ma_dv: string,
  khach: Pick<KhachTinhPhi, 'id' | 'linh_vuc'>,
  so_hd: number,
): KetQuaBac {
  const khung = chon_khung(theo_thu_tu(bac_thang.filter((r) => r.ma_dv === ma_dv)), khach).slice();
  khung.sort(
    (a, b) => (a.tu_so_hd || 0) - (b.tu_so_hd || 0) || (a.den_so_hd ?? 0) - (b.den_so_hd ?? 0),
  );
  if (!khung.length) {
    return { phi: 0, tu_so_hd: 0, den_so_hd: null, chi_khi_khong_hd: false, so_buoc_vuot: 0, chua_cai: true }; // prettier-ignore
  }
  const n = Math.max(0, Math.trunc(so_hd) || 0);
  const co_bac_duong = khung.some((r) => r.tu_so_hd > 0);
  const chi_khong_hd = (r: DongBacThang) =>
    (r.chi_khi_khong_hd ?? (!(r.tu_so_hd > 0) && !((r.den_so_hd ?? 0) > 0))) && co_bac_duong;

  let bac =
    khung.find(
      (r) =>
      chi_khong_hd(r) ? n === 0 : n >= (r.tu_so_hd || 0) && (r.den_so_hd === null || n <= r.den_so_hd), // prettier-ignore
    ) ?? null;
  if (!bac) bac = n < (khung[0]!.tu_so_hd || 0) ? khung[0]! : khung[khung.length - 1]!;

  let phi = lam_tron_dong(bac.muc_phi);
  const tu0 = Math.max((bac.tu_so_hd || 0) - 1, 0);
  const buoc = bac.moi_them_hd ?? 0;
  const them = lam_tron_dong(bac.phi_them);
  let so_buoc_vuot = 0;
  if (buoc > 0 && them > 0 && n > tu0) {
    so_buoc_vuot = Math.ceil((n - tu0) / buoc);
    phi += so_buoc_vuot * them;
  }
  return {
    phi,
    tu_so_hd: bac.tu_so_hd || 0,
    den_so_hd: bac.den_so_hd ?? null,
    chi_khi_khong_hd: chi_khong_hd(bac),
    so_buoc_vuot,
    chua_cai: false,
  };
}

/**
 * Kiểm tra cấu hình bậc thang khi lưu (Q2, Q5 đã chốt). Trả danh sách mã lỗi, rỗng = hợp lệ.
 * Hệ cũ không kiểm gì nên dữ liệu có thể có lỗ hổng hoặc chồng lấn; hàm này **chỉ chặn khi lưu**,
 * không đổi cách tính của dòng đã có (xem `khac-co-chu-dich.md`).
 */
export type LoiCauHinhBac =
  | { readonly ma: 'chong_lan'; readonly tu_so_hd: number }
  | { readonly ma: 'lo_hong'; readonly tu_so_hd: number }
  | { readonly ma: 'khong_phu_tu_0' }
  | { readonly ma: 'den_nho_hon_tu'; readonly tu_so_hd: number }
  | { readonly ma: 'phi_them_thieu_buoc'; readonly tu_so_hd: number }
  | { readonly ma: 'nhieu_bac_tro_len' }
  | { readonly ma: 'chu_ky_khong_tinh_duoc' };

/**
 * Chu kỳ thu tính được bậc thang: kỳ lập ra là tháng hoặc quý. `nam` ra kỳ năm mà
 * `thang_cua_ky` trả rỗng; `goi`, `hai_lan`… không được lập phí định kỳ.
 */
const CHU_KY_TINH_BAC_THANG: readonly string[] = ['thang', 'quy', 'mot_lan'];

export function kiem_cau_hinh_bac_thang(
  khung: readonly DongBacThang[],
  chu_ky_thu?: string | null,
): LoiCauHinhBac[] {
  const loi: LoiCauHinhBac[] = [];
  // Q5 (mở rộng ở S23): chặn mọi chu kỳ không bao giờ tính được, không chỉ `nam`.
  if (chu_ky_thu && !CHU_KY_TINH_BAC_THANG.includes(chu_ky_thu)) {
    loi.push({ ma: 'chu_ky_khong_tinh_duoc' });
  }
  if (!khung.length) return loi;

  const ds = khung
    .filter((r) => !r.chi_khi_khong_hd)
    .slice()
    .sort((a, b) => a.tu_so_hd - b.tu_so_hd || (a.den_so_hd ?? Infinity) - (b.den_so_hd ?? Infinity)); // prettier-ignore
  for (const r of khung) {
    if (r.den_so_hd !== null && r.den_so_hd < r.tu_so_hd) {
      loi.push({ ma: 'den_nho_hon_tu', tu_so_hd: r.tu_so_hd });
    }
    if ((r.phi_them ?? 0) > 0 !== (r.moi_them_hd ?? 0) > 0) {
      loi.push({ ma: 'phi_them_thieu_buoc', tu_so_hd: r.tu_so_hd });
    }
  }
  if (ds.filter((r) => r.den_so_hd === null).length > 1) loi.push({ ma: 'nhieu_bac_tro_len' });
  const co_bac_khong_hd = khung.some((r) => r.chi_khi_khong_hd);
  if (ds.length && ds[0]!.tu_so_hd > (co_bac_khong_hd ? 1 : 0)) loi.push({ ma: 'khong_phu_tu_0' });
  for (let i = 1; i < ds.length; i += 1) {
    const truoc = ds[i - 1]!;
    const nay = ds[i]!;
    if (truoc.den_so_hd === null) continue;
    if (nay.tu_so_hd <= truoc.den_so_hd) loi.push({ ma: 'chong_lan', tu_so_hd: nay.tu_so_hd });
    else if (nay.tu_so_hd > truoc.den_so_hd + 1)
      loi.push({ ma: 'lo_hong', tu_so_hd: nay.tu_so_hd });
  }
  return loi;
}

/* ===================== G4: hóa đơn tháng, phụ thu XNK ===================== */

function dong_hoa_don(boi_canh: BoiCanhTinhPhi, khach_hang_id: string, ky: string) {
  return boi_canh.hoa_don_thang.find((h) => h.khach_hang_id === khach_hang_id && h.ky === ky) ?? null; // prettier-ignore
}

/** `Billing.js:invoiceCount_`: số hóa đơn vào + ra của tháng; **null = chưa có dòng** (chờ số liệu). */
export function so_hoa_don_thang(
  boi_canh: BoiCanhTinhPhi,
  khach_hang_id: string,
  ky: Ky,
): number | null {
  const h = dong_hoa_don(boi_canh, khach_hang_id, ky);
  return h ? (h.so_hd_dau_vao || 0) + (h.so_hd_dau_ra || 0) : null;
}

/**
 * `Billing.js:xnkApplies_`: kỳ tháng có dòng hóa đơn và `to_khai_xnk` **có nhập** (kể cả 0) thì áp
 * khi `to_khai_xnk > 0`; còn lại (kể cả kỳ quý, năm) theo hồ sơ khách `co_xnk`.
 */
export function ap_phu_thu_xnk(boi_canh: BoiCanhTinhPhi, khach: KhachTinhPhi, ky: KyThu): boolean {
  const h = la_ky(ky) ? dong_hoa_don(boi_canh, khach.id, ky) : null;
  if (h && h.to_khai_xnk !== null && h.to_khai_xnk !== undefined) return h.to_khai_xnk > 0;
  return khach.co_xnk === true;
}

/**
 * Tỷ lệ phụ thu XNK (× 100) áp cho khách: phí riêng của khách, `null` thì lấy mặc định.
 * **Q7: `0` nghĩa là miễn phụ thu** (hệ cũ dùng `Number(kh.PhuThuXNK) || mặc định` nên 0 rơi về mặc định 🐞).
 */
export function ty_le_phu_thu_xnk(khach: KhachTinhPhi, cau_hinh?: CauHinhPhi): number {
  const rieng = khach.phu_thu_xnk;
  if (rieng !== null && rieng !== undefined) return Math.max(0, rieng);
  return Math.max(0, cau_hinh?.phu_thu_xnk_mac_dinh ?? 0);
}

/** Tiền phụ thu XNK trên một số phí (`money_(phí × tỷ lệ / 100)`). */
export function phu_thu_xnk(phi: number, ty_le_x100: number): number {
  return tien_theo_phan_tram(phi, ty_le_x100);
}

/* ===================== G4: giảm giá khi khách thu theo quý ===================== */

/**
 * Đọc ô `KH_DichVu.GiamGia` của hệ cũ (`Billing.js:quyDiscount_` phần đọc chuỗi).
 * `"5,5%"` → phần trăm 550; `"250.000 đ"` → tiền 250000; chuỗi lạ chỉ còn chữ số
 * (`"1,5tr"` → 15 đồng, giữ 🐞 của hệ cũ); trống hoặc 0 → null.
 */
export function doc_giam_gia_quy(gia_tri: unknown): GiamGiaQuy | null {
  const s = String(gia_tri ?? '').trim();
  if (!s) return null;
  const pm = /^([\d.,]+)\s*%$/.exec(s);
  if (pm) {
    const phan_tram = Number(pm[1]!.replace(',', '.'));
    if (!Number.isFinite(phan_tram) || !phan_tram) return null;
    return { loai: 'phan_tram', gia_tri: Math.round(phan_tram * 100) };
  }
  const tien = Number(s.replace(/[^\d]/g, '')) || 0;
  return tien ? { loai: 'tien', gia_tri: tien } : null;
}

/**
 * `Billing.js:quyDiscount_`: chỉ khi `ky_thu_phi = 'quy'` và kỳ là **tháng**.
 * Dạng phần trăm: `min(co_so, money_(co_so × p / 100))`.
 * Dạng số tiền mỗi quý: `moi_thang = round(tien / 3)`; tháng 3, 6, 9, 12 nhận `tien − 2 × moi_thang`,
 * tháng khác nhận `moi_thang`; rồi kẹp `min(co_so, …)`.
 */
export function giam_gia_thu_quy(
  dich_vu: Pick<DichVuKhach, 'ky_thu_phi' | 'giam_gia'>,
  ky: KyThu,
  co_so: number,
): number {
  if (dich_vu.ky_thu_phi !== 'quy' || !la_ky(ky)) return 0;
  const g = dich_vu.giam_gia;
  if (!g || !g.gia_tri) return 0;
  if (g.loai === 'phan_tram') return Math.min(co_so, tien_theo_phan_tram(co_so, g.gia_tri));
  const tien = lam_tron_dong(g.gia_tri);
  const thang = Number(ky.slice(5, 7));
  const moi_thang = Math.round(tien / 3);
  return Math.min(co_so, thang % 3 === 0 ? tien - 2 * moi_thang : moi_thang);
}

/* ===================== G3: tính phí một dịch vụ cho một kỳ ===================== */

function phi_bac_thang_mot_thang(
  boi_canh: BoiCanhTinhPhi,
  khach: KhachTinhPhi,
  dich_vu: DichVuKhach,
  danh_muc: DongGiaDichVu,
  ky: Ky,
): NhanBac | null {
  const n = so_hoa_don_thang(boi_canh, khach.id, ky);
  if (n === null) return null;
  const bac = phi_bac_thang(boi_canh.bac_thang, dich_vu.ma_dv, khach, n);
  let phu = 0;
  if (danh_muc.nhom_dv === NHOM_DV_KE_TOAN && ap_phu_thu_xnk(boi_canh, khach, ky)) {
    phu = phu_thu_xnk(bac.phi, ty_le_phu_thu_xnk(khach, boi_canh.cau_hinh));
  }
  return {
    ky,
    so_hd: n,
    tu_so_hd: bac.tu_so_hd,
    den_so_hd: bac.den_so_hd,
    chi_khi_khong_hd: bac.chi_khi_khong_hd,
    so_buoc_vuot: bac.so_buoc_vuot,
    phi: bac.phi,
    phu_thu: phu,
  };
}

/**
 * `Billing.js:calcFee_`: tính phí một dòng dịch vụ khách cho một kỳ. Bốn nhánh theo thứ tự ưu tiên:
 * phí riêng theo hợp đồng → bậc thang → bằng phí tháng 12 → cố định.
 * Phí cố định và phí riêng là giá **của một kỳ thu** (thu theo quý không nhân 3).
 */
export function tinh_phi(
  boi_canh: BoiCanhTinhPhi,
  khach: KhachTinhPhi,
  dich_vu: DichVuKhach,
  ky: KyThu,
): KetQuaPhi {
  const danh_muc =
    danh_muc_dich_vu(boi_canh.gia_dich_vu, dich_vu.ma_dv) ??
    ({ ma_dv: dich_vu.ma_dv, ten_dv: dich_vu.ma_dv, cach_tinh_phi: 'co_dinh', nhom_dv: null, chu_ky_thu: 'thang' } as DongGiaDichVu); // prettier-ignore
  const ten_dv = danh_muc.ten_dv ?? dich_vu.ma_dv;

  let so_luong_hd: number | null = null;
  let don_gia = 0;
  let phu_thu = 0;
  let cho_so_lieu = false;
  // Không gán sẵn: mọi nhánh dưới đây đều đặt `chi_tiet` (eslint `no-useless-assignment`).
  let chi_tiet: ChiTietPhi;
  let da_tinh_xnk = false;

  const phi_rieng = lam_tron_dong(dich_vu.muc_phi_rieng);
  if (phi_rieng > 0) {
    don_gia = phi_rieng;
    chi_tiet = { kieu: 'phi_rieng' };
  } else if (danh_muc.cach_tinh_phi === 'bac_thang') {
    const thang = thang_cua_ky(ky);
    if (!thang.length) {
      cho_so_lieu = true;
      chi_tiet = { kieu: 'cho_so_lieu_ky_khong_ho_tro', ky };
    } else {
      const phan = thang.map((mk) => ({
        ky: mk,
        bac: phi_bac_thang_mot_thang(boi_canh, khach, dich_vu, danh_muc, mk),
      }));
      const thieu = phan.filter((x) => !x.bac).map((x) => x.ky);
      if (thieu.length) {
        cho_so_lieu = true;
        chi_tiet = { kieu: 'cho_so_lieu', thang_thieu: thieu };
      } else {
        const bac = phan.map((x) => x.bac!);
        so_luong_hd = bac.reduce((a, x) => a + x.so_hd, 0);
        don_gia = bac.reduce((a, x) => a + x.phi, 0);
        phu_thu = bac.reduce((a, x) => a + x.phu_thu, 0);
        da_tinh_xnk = true;
        chi_tiet = { kieu: 'bac_thang', bac };
      }
    }
  } else if (danh_muc.cach_tinh_phi === 'bang_phi_thang_12') {
    const nam = nam_cua_ky(ky) ?? Number(String(ky).slice(0, 4));
    const thang_12 = `${nam}-12` as Ky;
    const khac = boi_canh.dich_vu_khach.filter((s) => {
      if (s.khach_hang_id !== khach.id || s.id === dich_vu.id || s.trang_thai === 'tam_dung') {
        return false;
      }
      const c = danh_muc_dich_vu(boi_canh.gia_dich_vu, s.ma_dv);
      if (
        !c ||
        c.nhom_dv !== danh_muc.nhom_dv ||
        c.cach_tinh_phi === 'bang_phi_thang_12' ||
        (c.chu_ky_thu && c.chu_ky_thu !== 'thang')
      ) {
        return false;
      }
      return (
        (!s.tu_ngay || s.tu_ngay <= `${nam}-12-31`) && (!s.den_ngay || s.den_ngay >= `${nam}-12-01`)
      );
    });
    let tong = 0;
    let doi = false;
    for (const s of khac) {
      const f = tinh_phi(boi_canh, khach, s, thang_12);
      if (f.cho_so_lieu) doi = true;
      tong += f.don_gia + f.phu_thu;
    }
    if (doi) {
      cho_so_lieu = true;
      chi_tiet = { kieu: 'cho_so_lieu_thang_12', nam };
    } else if (!khac.length) {
      don_gia = gia_co_dinh_dich_vu(boi_canh.gia_dich_vu, dich_vu.ma_dv, khach);
      chi_tiet = { kieu: 'bang_phi_thang_12_khong_co_dich_vu' };
    } else {
      don_gia = tong;
      chi_tiet = { kieu: 'bang_phi_thang_12', so_dich_vu: khac.length };
    }
    da_tinh_xnk = true;
  } else {
    don_gia = gia_co_dinh_dich_vu(boi_canh.gia_dich_vu, dich_vu.ma_dv, khach);
    chi_tiet = { kieu: 'co_dinh' };
  }

  if (!da_tinh_xnk && danh_muc.nhom_dv === NHOM_DV_KE_TOAN && !cho_so_lieu) {
    if (ap_phu_thu_xnk(boi_canh, khach, ky)) {
      phu_thu = phu_thu_xnk(don_gia, ty_le_phu_thu_xnk(khach, boi_canh.cau_hinh));
    }
  }

  // Khi chờ số liệu: `don_gia`, `phu_thu` vẫn là 0 (chưa nhánh nào đặt) và không tính giảm giá,
  // nên `tong_tien` = 0 — hoặc bằng phí riêng nếu dòng có `muc_phi_rieng` (như hệ cũ).
  const giam_gia = cho_so_lieu
    ? 0
    : giam_gia_thu_quy(dich_vu, ky, lam_tron_dong(don_gia + phu_thu));

  const so_tien = Math.max(0, lam_tron_dong(don_gia + phu_thu - giam_gia));
  const tien_vat = tien_theo_phan_tram(so_tien, ty_le_vat(khach.thue_vat));
  return {
    so_luong_hd,
    don_gia,
    phu_thu,
    giam_gia,
    so_tien,
    thue_vat: khach.thue_vat ?? null,
    tien_vat,
    tong_tien: so_tien + tien_vat,
    cho_so_lieu,
    ten_dv,
    chi_tiet,
  };
}

/* ===================== G6: hạn thanh toán ===================== */

/**
 * Hạn thường (trong `Billing.js:debt_generate_`): ngày `han_thanh_toan_ngay` của **tháng sau tháng chạy**,
 * đẩy sang ngày làm việc kế tiếp. Dòng kỳ quý, kỳ năm cũng lấy tháng sau tháng chạy.
 */
export function han_thanh_toan(
  thang_chay: Ky,
  ngay_le: ReadonlySet<string>,
  cau_hinh?: CauHinhPhi,
): string {
  if (!la_ky(thang_chay)) throw new RangeError(`Kỳ tháng không đúng dạng YYYY-MM: ${thang_chay}`);
  const y = Number(thang_chay.slice(0, 4));
  const m = Number(thang_chay.slice(5, 7));
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
  // `??`, không phải `||`: hệ cũ đọc `Number(setting_('HanThanhToanNgay', 10))`, và `setting_`
  // chỉ rơi về mặc định khi thiếu dòng hoặc giá trị trống — số 0 đã lưu vẫn là 0.
  // `han_thu_quy` thì dùng `||` vì `quyDue_` của hệ cũ là chuỗi `||` (0 rơi về mặc định).
  const ngay = cau_hinh?.han_thanh_toan_ngay ?? 10;
  return ngay_lam_viec_ke_tiep(ngay_trong_thang(ny, nm, ngay), ngay_le);
}

/**
 * `Billing.js:quyDue_`: hạn của khách thu theo quý = ngày N của **tháng đầu quý sau**,
 * N = `han_thu_ngay` của dòng dịch vụ, không có thì cài đặt `han_thu_quy_ngay`, mặc định 10, kẹp `[1, 28]`.
 * Ba tháng của một quý có cùng hạn.
 */
export function han_thu_quy(
  dich_vu: Pick<DichVuKhach, 'han_thu_ngay'>,
  ky: Ky,
  ngay_le: ReadonlySet<string>,
  cau_hinh?: CauHinhPhi,
): string {
  if (!la_ky(ky)) throw new RangeError(`Kỳ tháng không đúng dạng YYYY-MM: ${ky}`);
  const y = Number(ky.slice(0, 4));
  const m = Number(ky.slice(5, 7));
  const cuoi_quy = Math.ceil(m / 3) * 3;
  const [ny, nm] = cuoi_quy === 12 ? [y + 1, 1] : [y, cuoi_quy + 1];
  // `||` theo đúng `quyDue_`: `Number(svc.HanThuNgay) || Number(setting_('HanThuQuyNgay', 10)) || 10`,
  // nên `han_thu_ngay = 0` rơi về cài đặt rồi về 10. Khác `han_thanh_toan` ở trên, có chủ đích.
  const ngay = dich_vu.han_thu_ngay || cau_hinh?.han_thu_quy_ngay || 10;
  return ngay_lam_viec_ke_tiep(ngay_trong_thang(ny, nm, Math.min(28, Math.max(1, ngay))), ngay_le);
}
