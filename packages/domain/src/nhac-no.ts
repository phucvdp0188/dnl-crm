/**
 * Nhắc nợ: hạn hiệu lực, khoản quá hạn, quyết định gửi thư tự động
 * (G14, G15 của `docs/golden-test-cong-no.md`; bản đồ mục 8).
 *
 * Nguồn: `Finance.js:fin_due_`, `fin_overdue_`, `fin_nnDaily_`.
 * Quyết định Q14 (đã duyệt): mặc định **tắt** như hệ cũ, vẫn gồm đơn hàng quá hạn; kênh Zalo chờ adapter.
 *
 * Hàm thuần: không gửi thư, không ghi nhật ký. `chon_moc_nhac` chỉ trả **quyết định**; tầng API gửi và ghi.
 */
import { so_ngay_giua, cong_ngay } from './ky.js';
import { lam_tron_dong } from './tien.js';
import type { TrangThaiCongNo } from './cong-no.js';

export interface CauHinhNhacNo {
  /** Tự gửi hằng ngày. Mặc định **tắt** (Q14, như hệ cũ). */
  readonly bat: boolean;
  /** Mốc số ngày quá hạn, tăng dần, đã bỏ trùng. */
  readonly moc: readonly number[];
  /** Đơn hàng quá hạn sau ngày giao (hoặc ngày đăng ký) + `han_don` ngày. */
  readonly han_don: number;
  readonly kem_qr: boolean;
  /** Tối đa thư tự động mỗi khách mỗi tháng. */
  readonly toi_da_thang: number;
}

export const CAU_HINH_NHAC_NO_MAC_DINH: CauHinhNhacNo = {
  bat: false,
  moc: [7, 15, 30],
  han_don: 15,
  kem_qr: true,
  toi_da_thang: 3,
};

function so_nguyen_duong(gia_tri: unknown, mac_dinh: number): number {
  const n = Math.trunc(Number(gia_tri));
  return Number.isFinite(n) && n > 0 ? n : mac_dinh;
}

function co_khong(gia_tri: unknown, mac_dinh: boolean): boolean {
  if (gia_tri === true || gia_tri === false) return gia_tri;
  const s = String(gia_tri ?? '')
    .trim()
    .toLowerCase();
  if (s === 'có' || s === 'co' || s === 'true' || s === '1') return true;
  if (s === 'không' || s === 'khong' || s === 'false' || s === '0') return false;
  return mac_dinh;
}

/**
 * Đọc cấu hình `NhacNo_CauHinh` (JSON chuỗi hoặc object). Khóa lạ, JSON sai, trống → mặc định.
 * Danh sách mốc nhận `"7,15,30"` hoặc mảng số; lọc số dương, sắp tăng, bỏ trùng.
 */
export function doc_cau_hinh_nhac_no(gia_tri: unknown): CauHinhNhacNo {
  let o: Record<string, unknown> = {};
  if (typeof gia_tri === 'string' && gia_tri.trim()) {
    try {
      const j: unknown = JSON.parse(gia_tri);
      if (j && typeof j === 'object') o = j as Record<string, unknown>;
    } catch {
      o = {};
    }
  } else if (gia_tri && typeof gia_tri === 'object') {
    o = gia_tri as Record<string, unknown>;
  }
  const tho = o['moc'];
  const ds = Array.isArray(tho) ? tho : String(tho ?? '').split(',');
  const moc = [
    ...new Set(
      ds
        .map((x) => Math.trunc(Number(String(x).trim())))
        .filter((n) => Number.isFinite(n) && n > 0),
    ),
  ].sort((a, b) => a - b);
  return {
    bat: co_khong(o['bat'], CAU_HINH_NHAC_NO_MAC_DINH.bat),
    moc: moc.length ? moc : CAU_HINH_NHAC_NO_MAC_DINH.moc,
    han_don: so_nguyen_duong(o['hanDon'] ?? o['han_don'], CAU_HINH_NHAC_NO_MAC_DINH.han_don),
    kem_qr: co_khong(o['kemQR'] ?? o['kem_qr'], CAU_HINH_NHAC_NO_MAC_DINH.kem_qr),
    toi_da_thang: so_nguyen_duong(
      o['toiDaThang'] ?? o['toi_da_thang'],
      CAU_HINH_NHAC_NO_MAC_DINH.toi_da_thang,
    ),
  };
}

export interface CongNoQuaHan {
  readonly id: string;
  readonly ma: string;
  readonly khach_hang_id: string;
  readonly ky?: string;
  readonly con_lai: number;
  readonly han_tt?: string | null;
  readonly han_gia_han?: string | null;
  readonly trang_thai: TrangThaiCongNo;
  readonly ten_dv?: string | null;
}

export interface DonHangQuaHan {
  readonly id: string;
  readonly ma: string;
  readonly khach_hang_id: string;
  readonly ngay_giao?: string | null;
  readonly ngay_dang_ky?: string | null;
  readonly con_lai: number;
  readonly da_huy?: boolean;
}

/**
 * `Finance.js:fin_due_`: hạn hiệu lực = `han_gia_han` nếu **muộn hơn** `han_tt`, không thì `han_tt`.
 * Cả hai trống → chuỗi rỗng (không có hạn, không bao giờ quá hạn).
 */
export function han_hieu_luc(c: { han_tt?: string | null; han_gia_han?: string | null }): string {
  const han = c.han_tt ?? '';
  const gh = c.han_gia_han ?? '';
  return gh && (!han || gh > han) ? gh : han;
}

export interface KhoanQuaHan {
  readonly loai: 'cong_no' | 'don_hang';
  readonly id: string;
  readonly ma: string;
  readonly khach_hang_id: string;
  readonly han: string;
  readonly con_lai: number;
  readonly so_ngay_tre: number;
  readonly ky?: string;
  readonly ten_dv?: string | null;
  readonly da_gia_han: boolean;
}

/**
 * `Finance.js:fin_overdue_`: các khoản quá hạn, sắp theo số ngày trễ giảm dần (cùng số ngày thì
 * theo mã để ổn định). Công nợ: `con_lai > 0`, không `cho_so_lieu`, hạn hiệu lực < hôm nay.
 * Đơn hàng: không hủy, `con_lai > 0`, hạn = `(ngay_giao || ngay_dang_ky) + han_don` ngày.
 */
export function khoan_qua_han(p: {
  cong_no: readonly CongNoQuaHan[];
  don_hang?: readonly DonHangQuaHan[];
  hom_nay: string;
  cau_hinh?: CauHinhNhacNo;
  khach_hang_id?: string | null;
}): KhoanQuaHan[] {
  const han_don = (p.cau_hinh ?? CAU_HINH_NHAC_NO_MAC_DINH).han_don;
  const ra: KhoanQuaHan[] = [];

  for (const c of p.cong_no) {
    if (p.khach_hang_id && c.khach_hang_id !== p.khach_hang_id) continue;
    if (lam_tron_dong(c.con_lai) <= 0 || c.trang_thai === 'cho_so_lieu') continue;
    const han = han_hieu_luc(c);
    if (!han || han >= p.hom_nay) continue;
    ra.push({
      loai: 'cong_no',
      id: c.id,
      ma: c.ma,
      khach_hang_id: c.khach_hang_id,
      han,
      con_lai: lam_tron_dong(c.con_lai),
      so_ngay_tre: so_ngay_giua(p.hom_nay, han),
      ...(c.ky === undefined ? {} : { ky: c.ky }),
      ten_dv: c.ten_dv ?? null,
      da_gia_han: Boolean(c.han_gia_han && c.han_gia_han === han),
    });
  }

  for (const d of p.don_hang ?? []) {
    if (p.khach_hang_id && d.khach_hang_id !== p.khach_hang_id) continue;
    if (d.da_huy || lam_tron_dong(d.con_lai) <= 0) continue;
    const goc = d.ngay_giao || d.ngay_dang_ky || '';
    if (!goc) continue;
    const han = cong_ngay(goc, han_don);
    if (han >= p.hom_nay) continue;
    ra.push({
      loai: 'don_hang',
      id: d.id,
      ma: d.ma,
      khach_hang_id: d.khach_hang_id,
      han,
      con_lai: lam_tron_dong(d.con_lai),
      so_ngay_tre: so_ngay_giua(p.hom_nay, han),
      ten_dv: null,
      da_gia_han: false,
    });
  }

  return ra.sort((a, b) =>
    b.so_ngay_tre !== a.so_ngay_tre
      ? b.so_ngay_tre - a.so_ngay_tre
      : a.ma.localeCompare(b.ma, 'en'),
  );
}

export interface KhachNhacNo {
  readonly id: string;
  readonly email?: string | null;
  /** Mã enum `TT_KH`. */
  readonly trang_thai?: string | null;
}

/** Thư nhắc nợ đã gửi (`NhacNo`), phần cần cho quyết định gửi tiếp. */
export interface ThuNhacDaGui {
  readonly khach_hang_id: string;
  readonly tu_dong: boolean;
  readonly moc?: number | null;
  /** `yyyy-MM-dd` (phần ngày của `NgayGio`). */
  readonly ngay: string;
}

export type LyDoBoQuaNhac =
  | 'tat_cau_hinh'
  | 'khach_ngung'
  | 'khong_co_email'
  | 'khong_co_khoan_qua_han'
  | 'chua_toi_moc'
  | 'da_gui_moc_nay'
  | 'vuot_toi_da_thang'
  | 'het_quota_email';

export interface QuyetDinhNhac {
  readonly khach_hang_id: string;
  readonly moc: number;
  readonly so_ngay_tre: number;
  readonly tong_no: number;
  readonly so_khoan: number;
  readonly han_som_nhat: string;
}

export interface KetQuaChonMoc {
  readonly gui: QuyetDinhNhac[];
  readonly bo_qua: { readonly khach_hang_id: string; readonly ly_do: LyDoBoQuaNhac }[];
}

/** Hệ cũ dừng gửi khi quota email còn dưới mức dự trữ này. */
export const EMAIL_DU_TRU = 30;

/**
 * `Finance.js:fin_nnDaily_` (phần quyết định): khách nào được gửi thư nhắc nào hôm nay.
 *
 * Mỗi khách: `tre` = số ngày trễ lớn nhất; `moc` = mốc lớn nhất ≤ `tre`. Bỏ qua khi khách `ngung`,
 * không có email, chưa tới mốc nào, **đã có thư tự động mốc ≥ `moc` gửi từ ngày hạn của khoản trễ
 * nhất trở đi** (mỗi mốc một lần cho mỗi đợt nợ), đã đủ `toi_da_thang` thư tự động trong tháng,
 * hoặc quota email còn ≤ `EMAIL_DU_TRU`.
 */
export function chon_moc_nhac(p: {
  khach: readonly KhachNhacNo[];
  khoan: readonly KhoanQuaHan[];
  da_gui: readonly ThuNhacDaGui[];
  hom_nay: string;
  cau_hinh?: CauHinhNhacNo;
  /** Số email còn gửi được hôm nay; bỏ trống = không giới hạn. */
  quota_email?: number | null;
}): KetQuaChonMoc {
  const cau_hinh = p.cau_hinh ?? CAU_HINH_NHAC_NO_MAC_DINH;
  const gui: QuyetDinhNhac[] = [];
  const bo_qua: { khach_hang_id: string; ly_do: LyDoBoQuaNhac }[] = [];
  if (!cau_hinh.bat) {
    return { gui, bo_qua: p.khach.map((k) => ({ khach_hang_id: k.id, ly_do: 'tat_cau_hinh' })) };
  }
  const het_quota =
    p.quota_email !== undefined && p.quota_email !== null && p.quota_email <= EMAIL_DU_TRU;
  const thang = p.hom_nay.slice(0, 7);

  for (const k of p.khach) {
    const bo = (ly_do: LyDoBoQuaNhac) => bo_qua.push({ khach_hang_id: k.id, ly_do });
    const khoan = p.khoan.filter((x) => x.khach_hang_id === k.id);
    if (!khoan.length) {
      bo('khong_co_khoan_qua_han');
      continue;
    }
    if (k.trang_thai === 'ngung') {
      bo('khach_ngung');
      continue;
    }
    if (!k.email) {
      bo('khong_co_email');
      continue;
    }
    const tre = Math.max(...khoan.map((x) => x.so_ngay_tre));
    const moc = cau_hinh.moc.filter((m) => m <= tre).at(-1);
    if (moc === undefined) {
      bo('chua_toi_moc');
      continue;
    }
    const han_som_nhat = khoan.reduce((a, x) => (a && a <= x.han ? a : x.han), '');
    const da_gui_moc_nay = p.da_gui.some(
      (t) => t.khach_hang_id === k.id && t.tu_dong && (t.moc ?? 0) >= moc && t.ngay >= han_som_nhat,
    );
    if (da_gui_moc_nay) {
      bo('da_gui_moc_nay');
      continue;
    }
    const trong_thang = p.da_gui.filter(
      (t) => t.khach_hang_id === k.id && t.tu_dong && t.ngay.slice(0, 7) === thang,
    ).length;
    if (trong_thang >= cau_hinh.toi_da_thang) {
      bo('vuot_toi_da_thang');
      continue;
    }
    if (het_quota) {
      bo('het_quota_email');
      continue;
    }
    gui.push({
      khach_hang_id: k.id,
      moc,
      so_ngay_tre: tre,
      tong_no: khoan.reduce((a, x) => a + x.con_lai, 0),
      so_khoan: khoan.length,
      han_som_nhat,
    });
  }

  return { gui, bo_qua };
}
