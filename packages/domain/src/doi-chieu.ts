/**
 * Sổ chi tiết công nợ và số liệu đối chiếu (G13 của `docs/golden-test-cong-no.md`).
 *
 * Nguồn: `Finance.js:fin_ledger_`, `fin_reconcile_` (bản đồ mục 7.1, 7.2).
 * Quyết định Q10 (đã duyệt): **giảm trừ vào sổ** như một dòng phía thanh toán, nên số cuối kỳ của
 * biên bản khớp tổng `con_lai`. Hệ cũ bỏ `GiamTru` khỏi sổ (🐞) — đây là chỗ khác có chủ đích,
 * ghi ở `docs/input/golden/cong-no/khac-co-chu-dich.md`.
 *
 * Hàm thuần: diễn giải cho người đọc do tầng trình bày sinh từ `nhan`, không nằm trong domain.
 */
import { ngay_dau_ky } from './ky.js';
import { lam_tron_dong } from './tien.js';
import type { LoaiGiamTru, TrangThaiCongNo } from './cong-no.js';

/** Nhãn có cấu trúc của một dòng sổ: tầng web/API dựng câu tiếng Việt từ đây. */
export type NhanDongSo =
  | { readonly kieu: 'phi_dinh_ky'; readonly ten_dv: string; readonly ky: string }
  | { readonly kieu: 'no_cu'; readonly dien_giai: string }
  | { readonly kieu: 'nhap_tay'; readonly dien_giai: string }
  | { readonly kieu: 'don_hang'; readonly don_hang_id: string }
  | { readonly kieu: 'thu_phi'; readonly hinh_thuc: string }
  | { readonly kieu: 'thu_don'; readonly don_hang_id: string; readonly hinh_thuc: string }
  | { readonly kieu: 'hoan_don'; readonly don_hang_id: string; readonly hinh_thuc: string }
  | { readonly kieu: 'da_thu_khi_lap'; readonly cong_no_id: string }
  | { readonly kieu: 'da_thu_khi_lap_don'; readonly don_hang_id: string }
  | {
      readonly kieu: 'giam_tru';
      readonly cong_no_id: string;
      readonly loai_giam_tru: LoaiGiamTru | null;
    };

export interface DongSo {
  readonly ngay: string;
  /** `ps` = phát sinh (khách nợ thêm), `tt` = thanh toán (giảm nợ). */
  readonly loai: 'ps' | 'tt';
  readonly ma: string;
  readonly tien: number;
  readonly ky?: string;
  readonly so_hd?: string;
  readonly nhan: NhanDongSo;
}

export interface CongNoSo {
  readonly id: string;
  readonly ma: string;
  readonly nguon: 'phi_dinh_ky' | 'no_cu' | 'nhap_tay';
  readonly ky: string;
  readonly tong_tien: number;
  readonly da_thu: number;
  readonly giam_tru?: number | null;
  readonly loai_giam_tru?: LoaiGiamTru | null;
  readonly han_tt?: string | null;
  readonly trang_thai?: TrangThaiCongNo;
  readonly ten_dv?: string | null;
  readonly dien_giai?: string | null;
  readonly so_hd_xuat?: string | null;
}

export interface PhieuThanhToanSo {
  readonly ma: string;
  readonly ngay: string;
  readonly loai: 'thu' | 'chi';
  readonly so_tien: number;
  readonly hinh_thuc?: string | null;
  readonly doi_tuong?: string | null;
  readonly don_hang_id?: string | null;
  /** Phân bổ cho từng dòng công nợ (`ThanhToan.DanhSachCN`). */
  readonly phan_bo?: readonly { readonly cong_no_ma: string; readonly so_tien: number }[];
}

export interface DonHangSo {
  readonly ma: string;
  readonly ngay: string;
  readonly tong_tien: number;
  readonly da_thu: number;
  readonly da_huy?: boolean;
}

/**
 * `Finance.js:fin_ledger_`: dựng sổ chi tiết của một khách.
 * Thứ tự: theo ngày tăng dần, cùng ngày thì `ps` trước `tt`, sau đó theo thứ tự hệ cũ đẩy vào
 * (phiếu thanh toán → công nợ → đơn hàng).
 * Dòng `tong_tien = 0` không vào sổ. Phiếu của đối tác / hoa hồng / phiếu không gắn đơn và
 * không gắn công nợ bị bỏ; đơn đã hủy và phiếu của nó cũng bị bỏ. Phiếu `chi` gắn đơn (hoàn tiền) nằm phía `ps`.
 */
export function so_chi_tiet(p: {
  cong_no: readonly CongNoSo[];
  phieu: readonly PhieuThanhToanSo[];
  don_hang?: readonly DonHangSo[];
  hom_nay: string;
}): DongSo[] {
  const dong: DongSo[] = [];
  // Phiếu của đối tác (kể cả hoa hồng NCC, có gắn đơn và khách) không phải tiền của khách.
  const phieu = p.phieu.filter((t) => t.doi_tuong !== 'doi_tac');
  /** Tổng đã phân bổ từ phiếu cho từng mã công nợ, để tìm phần "đã thu khi lập". */
  const da_phan_bo = new Map<string, number>();
  for (const t of phieu) {
    for (const pb of t.phan_bo ?? []) {
      da_phan_bo.set(
        pb.cong_no_ma,
        (da_phan_bo.get(pb.cong_no_ma) ?? 0) + lam_tron_dong(pb.so_tien),
      );
    }
  }

  const don_da_huy = new Set((p.don_hang ?? []).filter((d) => d.da_huy).map((d) => d.ma));
  for (const t of phieu) {
    const tien = lam_tron_dong(t.so_tien);
    if (!tien) continue;
    // Phiếu của đơn đã hủy không vào sổ (như hệ cũ).
    if (t.don_hang_id && don_da_huy.has(t.don_hang_id)) continue;
    const co_phan_bo = (t.phan_bo ?? []).length > 0;
    if (t.loai === 'thu' && co_phan_bo) {
      dong.push({
        ngay: t.ngay,
        loai: 'tt',
        ma: t.ma,
        tien,
        nhan: { kieu: 'thu_phi', hinh_thuc: t.hinh_thuc ?? '' },
      });
      continue;
    }
    if (t.don_hang_id) {
      dong.push({
        ngay: t.ngay,
        loai: t.loai === 'thu' ? 'tt' : 'ps',
        ma: t.ma,
        tien,
        nhan:
          t.loai === 'thu'
            ? { kieu: 'thu_don', don_hang_id: t.don_hang_id, hinh_thuc: t.hinh_thuc ?? '' }
            : { kieu: 'hoan_don', don_hang_id: t.don_hang_id, hinh_thuc: t.hinh_thuc ?? '' },
      });
    }
    // Phiếu không gắn đơn và không gắn công nợ (đối tác, hoa hồng): bỏ.
  }

  for (const c of p.cong_no) {
    const tong = lam_tron_dong(c.tong_tien);
    const ngay = ngay_dau_ky(c.ky) || c.han_tt || p.hom_nay;
    if (tong !== 0) {
      const nhan: NhanDongSo =
        c.nguon === 'phi_dinh_ky'
          ? { kieu: 'phi_dinh_ky', ten_dv: c.ten_dv ?? '', ky: c.ky }
          : c.nguon === 'no_cu'
            ? { kieu: 'no_cu', dien_giai: c.dien_giai ?? '' }
            : { kieu: 'nhap_tay', dien_giai: c.dien_giai ?? '' };
      dong.push({
        ngay,
        loai: 'ps',
        ma: c.ma,
        tien: tong,
        ky: c.ky,
        so_hd: c.so_hd_xuat ?? '',
        nhan,
      });
    }
    const chenh = lam_tron_dong(c.da_thu) - (da_phan_bo.get(c.ma) ?? 0);
    if (chenh > 0) {
      dong.push({
        ngay,
        loai: 'tt',
        ma: c.ma,
        tien: chenh,
        nhan: { kieu: 'da_thu_khi_lap', cong_no_id: c.id },
      });
    }
    // Q10: giảm trừ là một dòng phía thanh toán (hệ cũ không có dòng này).
    const giam_tru = lam_tron_dong(c.giam_tru);
    if (giam_tru > 0) {
      dong.push({
        ngay,
        loai: 'tt',
        ma: c.ma,
        tien: giam_tru,
        nhan: {
          kieu: 'giam_tru',
          cong_no_id: c.id,
          loai_giam_tru: c.loai_giam_tru ?? null,
        },
      });
    }
  }

  for (const d of p.don_hang ?? []) {
    if (d.da_huy) continue;
    const tong = lam_tron_dong(d.tong_tien);
    if (tong <= 0) continue;
    dong.push({
      ngay: d.ngay,
      loai: 'ps',
      ma: d.ma,
      tien: tong,
      nhan: { kieu: 'don_hang', don_hang_id: d.ma },
    });
    // Hệ cũ trừ cả phiếu hoàn tiền (`chi`) khi so với `da_thu` của đơn.
    const co_phieu = phieu
      .filter((t) => t.don_hang_id === d.ma)
      .reduce((a, t) => a + (t.loai === 'thu' ? 1 : -1) * lam_tron_dong(t.so_tien), 0);
    const chenh = lam_tron_dong(d.da_thu) - co_phieu;
    if (chenh > 0) {
      dong.push({
        ngay: d.ngay,
        loai: 'tt',
        ma: d.ma,
        tien: chenh,
        nhan: { kieu: 'da_thu_khi_lap_don', don_hang_id: d.ma },
      });
    }
  }

  return sap_so(dong);
}

/** Theo ngày tăng dần, cùng ngày `ps` trước `tt`; ổn định (giữ thứ tự đưa vào). */
export function sap_so(dong: readonly DongSo[]): DongSo[] {
  return dong
    .map((d, i) => ({ d, i }))
    .sort((a, b) => {
      if (a.d.ngay !== b.d.ngay) return a.d.ngay < b.d.ngay ? -1 : 1;
      if (a.d.loai !== b.d.loai) return a.d.loai === 'ps' ? -1 : 1;
      return a.i - b.i;
    })
    .map((x) => x.d);
}

export interface KetQuaDoiChieu {
  readonly tu: string;
  readonly den: string;
  readonly dau_ky: number;
  readonly phat_sinh: number;
  readonly da_thu: number;
  readonly cuoi_ky: number;
  readonly ps: DongSo[];
  readonly tt: DongSo[];
  /** Có dòng bị cắt vì vượt `TOI_DA_DONG` mỗi phía. */
  readonly bi_cat: boolean;
}

/** Hệ cũ giữ tối đa 400 dòng mỗi phía trong biên bản. */
export const TOI_DA_DONG_DOI_CHIEU = 400;

/**
 * `Finance.js:fin_reconcile_`: gộp sổ thành số liệu đối chiếu một khoảng.
 * `den` trống → hôm nay; `tu > den` → đổi chỗ. Dòng sau `den` bỏ; dòng trước `tu` cộng vào đầu kỳ
 * (`ps` cộng, `tt` trừ). `cuoi_ky = dau_ky + phat_sinh − da_thu`. Số âm = công ty còn giữ tiền trả trước.
 */
export function doi_chieu(p: {
  dong: readonly DongSo[];
  tu?: string | null;
  den?: string | null;
  hom_nay: string;
}): KetQuaDoiChieu {
  let tu = p.tu ?? '';
  let den = p.den ?? p.hom_nay;
  if (tu && den && tu > den) [tu, den] = [den, tu];

  let dau_ky = 0;
  let phat_sinh = 0;
  let da_thu = 0;
  const ps: DongSo[] = [];
  const tt: DongSo[] = [];
  let bi_cat = false;

  for (const d of sap_so(p.dong)) {
    if (den && d.ngay > den) continue;
    if (tu && d.ngay < tu) {
      dau_ky += d.loai === 'ps' ? d.tien : -d.tien;
      continue;
    }
    if (d.loai === 'ps') {
      phat_sinh += d.tien;
      if (ps.length < TOI_DA_DONG_DOI_CHIEU) ps.push(d);
      else bi_cat = true;
    } else {
      da_thu += d.tien;
      if (tt.length < TOI_DA_DONG_DOI_CHIEU) tt.push(d);
      else bi_cat = true;
    }
  }

  dau_ky = lam_tron_dong(dau_ky);
  phat_sinh = lam_tron_dong(phat_sinh);
  da_thu = lam_tron_dong(da_thu);
  return {
    tu,
    den,
    dau_ky,
    phat_sinh,
    da_thu,
    cuoi_ky: lam_tron_dong(dau_ky + phat_sinh - da_thu),
    ps,
    tt,
    bi_cat,
  };
}
