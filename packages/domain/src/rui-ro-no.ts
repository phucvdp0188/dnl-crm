/**
 * Gia hạn thanh toán và khách rủi ro nợ phí (G16, G17 của `docs/golden-test-cong-no.md`;
 * bản đồ mục 9, 10).
 *
 * Nguồn: `Finance.js:gh_request_`, `rr_lead_`, `rr_scan_`, `rr_months_`, `rr_workdays_`.
 * Quyết định: Q16 (giữ 3 mức, nhưng mặc định **tắt** trên hệ mới tới khi chuyển hẳn),
 * Q18 (đếm lỡ hẹn như hệ cũ: không xét khách có trả đúng hẹn hay không),
 * Q13 (quyền duyệt theo mã quyền `CN_DUYET`, không viết cứng tên vai trò như `rr_isMgr_`).
 *
 * Hàm thuần: không gửi thông báo, không tạo việc, không ghi hồ sơ.
 */
import { la_ngay_lam_viec } from './lich-lam-viec.js';
import { cong_ngay, so_ngay_giua } from './ky.js';
import { LoiNghiepVu } from './loi.js';
import { han_hieu_luc, type CongNoQuaHan } from './nhac-no.js';
import { lam_tron_dong } from './tien.js';

export interface CauHinhRuiRo {
  /** Tự quét và làm việc hằng ngày. Mặc định **tắt** trên hệ mới (Q16). */
  readonly bat: boolean;
  /** Mốc số tháng của mức 1, 2, 3. */
  readonly m1: number;
  readonly m2: number;
  readonly m3: number;
  /** Tổng nợ quá hạn tối thiểu để vào diện rủi ro (đồng). */
  readonly nguong: number;
  /** Hạn bước của mức 1, 2, 3 (ngày làm việc). */
  readonly han1: number;
  readonly han2: number;
  readonly han3: number;
  /** Hạn trả ghi trong thông báo lần 2 (ngày làm việc). */
  readonly han_tb2: number;
  readonly gui_tb: boolean;
  readonly tao_viec: boolean;
  /** Số lần lỡ hẹn để mức 1 lên mức 2. */
  readonly lo_hen: number;
  /** Ngưỡng tiền cần cấp Giám đốc duyệt gia hạn (đồng). */
  readonly nguong_gd: number;
  /** Số ngày kéo tối đa còn ở cấp Trưởng nhóm. */
  readonly ngay_gd: number;
  /** Số lần gia hạn tối đa còn ở cấp Trưởng nhóm. */
  readonly toi_da_lan: number;
}

export const CAU_HINH_RUI_RO_MAC_DINH: CauHinhRuiRo = {
  bat: false,
  m1: 3,
  m2: 6,
  m3: 12,
  nguong: 500_000,
  han1: 7,
  han2: 15,
  han3: 7,
  han_tb2: 15,
  gui_tb: true,
  tao_viec: true,
  lo_hen: 2,
  nguong_gd: 10_000_000,
  ngay_gd: 60,
  toi_da_lan: 2,
};

function so_nguyen(gia_tri: unknown, mac_dinh: number): number {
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

/** Đọc cấu hình `RuiRoNo_CauHinh` (JSON chuỗi hoặc object); khóa thiếu → mặc định ở trên. */
export function doc_cau_hinh_rui_ro(gia_tri: unknown): CauHinhRuiRo {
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
  const d = CAU_HINH_RUI_RO_MAC_DINH;
  return {
    bat: co_khong(o['bat'], d.bat),
    m1: so_nguyen(o['m1'], d.m1),
    m2: so_nguyen(o['m2'], d.m2),
    m3: so_nguyen(o['m3'], d.m3),
    nguong: so_nguyen(o['nguong'], d.nguong),
    han1: so_nguyen(o['han1'], d.han1),
    han2: so_nguyen(o['han2'], d.han2),
    han3: so_nguyen(o['han3'], d.han3),
    han_tb2: so_nguyen(o['hanTB2'] ?? o['han_tb2'], d.han_tb2),
    gui_tb: co_khong(o['guiTB'] ?? o['gui_tb'], d.gui_tb),
    tao_viec: co_khong(o['taoViec'] ?? o['tao_viec'], d.tao_viec),
    lo_hen: so_nguyen(o['loHen'] ?? o['lo_hen'], d.lo_hen),
    nguong_gd: so_nguyen(o['nguongGD'] ?? o['nguong_gd'], d.nguong_gd),
    ngay_gd: so_nguyen(o['ngayGD'] ?? o['ngay_gd'], d.ngay_gd),
    toi_da_lan: so_nguyen(o['toiDaLan'] ?? o['toi_da_lan'], d.toi_da_lan),
  };
}

/**
 * `Finance.js:rr_months_(tu, den)`: số tháng tròn giữa hai ngày, trừ 1 nếu ngày của `den` nhỏ hơn
 * ngày của `tu` (hạn 15/01, hôm nay 14/07 → 5; 15/07 → 6; hạn 31/01, hôm nay 28/02 → 0).
 * Khoảng âm → 0.
 */
export function so_thang_tron(tu: string, den: string): number {
  const [n1, t1, d1] = tu.split('-').map(Number) as [number, number, number];
  const [n2, t2, d2] = den.split('-').map(Number) as [number, number, number];
  let thang = (n2 - n1) * 12 + (t2 - t1);
  if (d2 < d1) thang -= 1;
  return Math.max(0, thang);
}

/**
 * `Finance.js:rr_workdays_(ngay, so_ngay)`: cộng `so_ngay` **ngày làm việc** (bỏ thứ Bảy, Chủ nhật
 * và ngày lễ). `so_ngay ≤ 0` → chính `ngay`.
 */
export function cong_ngay_lam_viec(
  ngay: string,
  so_ngay: number,
  ngay_le: ReadonlySet<string>,
): string {
  let d = ngay;
  let con = Math.trunc(so_ngay);
  while (con > 0) {
    d = cong_ngay(d, 1);
    if (la_ngay_lam_viec(d, ngay_le)) con -= 1;
  }
  return d;
}

/** Hạn bước của một mức rủi ro, tính bằng ngày làm việc từ hôm nay. */
export function han_buoc_rui_ro(
  muc: 1 | 2 | 3,
  hom_nay: string,
  ngay_le: ReadonlySet<string>,
  cau_hinh: CauHinhRuiRo = CAU_HINH_RUI_RO_MAC_DINH,
): string {
  const so = muc === 1 ? cau_hinh.han1 : muc === 2 ? cau_hinh.han2 : cau_hinh.han3;
  return cong_ngay_lam_viec(hom_nay, so, ngay_le);
}

/** Hẹn trả đã ghi trong nhật ký nhắc nợ, dùng để đếm lỡ hẹn. */
export interface HenTraDaGhi {
  readonly khach_hang_id: string;
  readonly hen_tra?: string | null;
}

export interface HoSoRuiRo {
  readonly khach_hang_id: string;
  readonly tong_no: number;
  readonly no_som_nhat: string;
  readonly so_thang: number;
  readonly so_khoan: number;
  readonly lo_hen: number;
  readonly muc: 0 | 1 | 2 | 3;
}

/**
 * `Finance.js:rr_scan_`: quét khách rủi ro nợ phí. **Chỉ công nợ**, không gồm đơn hàng:
 * `con_lai > 0`, không `cho_so_lieu`, hạn hiệu lực < hôm nay. Tổng nợ < `nguong` → bỏ khách đó.
 *
 * Mức: `≥ m3` → 3, `≥ m2` → 2, `≥ m1` → 1, còn lại 0. Mức 1 mà lỡ hẹn ≥ `lo_hen` lần thì lên 2.
 * Lỡ hẹn = số ngày `hen_tra` **khác nhau** trong nhật ký của khách, trước hôm nay và từ hạn sớm nhất
 * trở đi (Q18: không xét khách có trả đúng hẹn hay không — giữ 🐞 của hệ cũ).
 */
export function quet_rui_ro(p: {
  cong_no: readonly CongNoQuaHan[];
  hen_tra?: readonly HenTraDaGhi[];
  hom_nay: string;
  cau_hinh?: CauHinhRuiRo;
}): Map<string, HoSoRuiRo> {
  const cau_hinh = p.cau_hinh ?? CAU_HINH_RUI_RO_MAC_DINH;
  const gom = new Map<string, { tong: number; som_nhat: string; so: number }>();

  for (const c of p.cong_no) {
    if (lam_tron_dong(c.con_lai) <= 0 || c.trang_thai === 'cho_so_lieu') continue;
    const han = han_hieu_luc(c);
    if (!han || han >= p.hom_nay) continue;
    const g = gom.get(c.khach_hang_id) ?? { tong: 0, som_nhat: han, so: 0 };
    g.tong += lam_tron_dong(c.con_lai);
    g.so += 1;
    if (han < g.som_nhat) g.som_nhat = han;
    gom.set(c.khach_hang_id, g);
  }

  const ra = new Map<string, HoSoRuiRo>();
  for (const [khach_hang_id, g] of gom) {
    if (g.tong < cau_hinh.nguong) continue;
    const so_thang = so_thang_tron(g.som_nhat, p.hom_nay);
    const lo_hen = new Set(
      (p.hen_tra ?? [])
        .filter(
          (h) =>
            h.khach_hang_id === khach_hang_id &&
            h.hen_tra &&
            h.hen_tra < p.hom_nay &&
            h.hen_tra >= g.som_nhat,
        )
        .map((h) => h.hen_tra as string),
    ).size;
    let muc: 0 | 1 | 2 | 3 =
      so_thang >= cau_hinh.m3 ? 3 : so_thang >= cau_hinh.m2 ? 2 : so_thang >= cau_hinh.m1 ? 1 : 0;
    if (muc === 1 && lo_hen >= cau_hinh.lo_hen) muc = 2;
    ra.set(khach_hang_id, {
      khach_hang_id,
      tong_no: g.tong,
      no_som_nhat: g.som_nhat,
      so_thang,
      so_khoan: g.so,
      lo_hen,
      muc,
    });
  }
  return ra;
}

/* ===================== Gia hạn thanh toán (G16) ===================== */

export type CapDuyetGiaHan = 'truong_nhom' | 'giam_doc';

export interface KhachGiaHan {
  readonly id: string;
  /** `KhachHang.TruongNhom`. */
  readonly truong_nhom_id?: string | null;
  /** `KhachHang.NV_PhuTrach`. */
  readonly nv_phu_trach_id?: string | null;
}

export interface NguoiDungCay {
  readonly id: string;
  /** Quản lý trực tiếp. */
  readonly quan_ly_id?: string | null;
}

/**
 * `Finance.js:rr_lead_`: người duyệt dự kiến cấp Trưởng nhóm —
 * `khach.truong_nhom_id` → quản lý trực tiếp của NV phụ trách → NV phụ trách; nếu đó chính là
 * người đề nghị thì lên quản lý trực tiếp của người đề nghị; không có ai thì `null` (lên Giám đốc).
 */
export function truong_nhom_phu_trach(
  khach: KhachGiaHan,
  nguoi_de_nghi_id: string,
  nguoi_dung: readonly NguoiDungCay[],
): string | null {
  const quan_ly_cua = (id: string | null | undefined): string | null =>
    (id ? nguoi_dung.find((n) => n.id === id)?.quan_ly_id : null) ?? null;
  let ung_vien =
    khach.truong_nhom_id || quan_ly_cua(khach.nv_phu_trach_id) || khach.nv_phu_trach_id || null;
  if (ung_vien && ung_vien === nguoi_de_nghi_id) ung_vien = quan_ly_cua(nguoi_de_nghi_id);
  return ung_vien ?? null;
}

export interface KhoanGiaHan {
  readonly id: string;
  readonly ma: string;
  readonly khach_hang_id: string;
  readonly con_lai: number;
  readonly han_tt?: string | null;
  readonly han_gia_han?: string | null;
  readonly gia_han_lan?: number | null;
}

export interface KetQuaDeNghiGiaHan {
  readonly khach_hang_id: string;
  readonly cong_no_id: readonly string[];
  readonly so_tien: number;
  readonly han_cu: string;
  readonly han_moi: string;
  readonly so_ngay_keo: number;
  readonly lan: number;
  readonly cap_duyet: CapDuyetGiaHan;
  readonly nguoi_duyet_du_kien: string | null;
}

/**
 * `Finance.js:gh_request_`: kiểm và dựng đề nghị gia hạn thanh toán.
 *
 * Từ chối khi: không chọn khoản nào; khoản khác khách; khoản đã thu đủ; khoản đang chờ duyệt ở đề
 * nghị khác; thỏa thuận dưới 10 ký tự; hạn mới không sau hôm nay hoặc không sau hạn hiệu lực sớm nhất.
 *
 * `so_tien` = tổng `con_lai`; `lan` = max `gia_han_lan` + 1; `so_ngay_keo` = hạn mới − max(hạn cũ, hôm nay).
 * **Cấp Giám đốc** khi `so_tien > nguong_gd`, `so_ngay_keo > ngay_gd` hoặc `lan > toi_da_lan`.
 */
export function de_nghi_gia_han(p: {
  khach: KhachGiaHan;
  khoan: readonly KhoanGiaHan[];
  han_moi: string;
  thoa_thuan: string;
  nguoi_de_nghi_id: string;
  hom_nay: string;
  dang_cho_duyet?: ReadonlySet<string>;
  nguoi_dung?: readonly NguoiDungCay[];
  cau_hinh?: CauHinhRuiRo;
}): KetQuaDeNghiGiaHan {
  const cau_hinh = p.cau_hinh ?? CAU_HINH_RUI_RO_MAC_DINH;
  if (!p.khoan.length) {
    throw new LoiNghiepVu('chua_chon_cong_no', 'Chưa chọn khoản công nợ cần gia hạn.');
  }
  if (p.khoan.some((k) => k.khach_hang_id !== p.khach.id)) {
    throw new LoiNghiepVu('khac_khach_hang', 'Chỉ gia hạn các khoản của cùng một khách hàng.');
  }
  if (p.khoan.some((k) => lam_tron_dong(k.con_lai) <= 0)) {
    throw new LoiNghiepVu('khoan_da_thu_du', 'Có khoản đã thu đủ, không cần gia hạn.');
  }
  const cho = p.dang_cho_duyet;
  if (cho && p.khoan.some((k) => cho.has(k.id))) {
    throw new LoiNghiepVu('dang_cho_duyet', 'Có khoản đang chờ duyệt ở một đề nghị gia hạn khác.');
  }
  const thoa_thuan = String(p.thoa_thuan ?? '').trim();
  if (thoa_thuan.length < 10) {
    throw new LoiNghiepVu(
      'thieu_thoa_thuan',
      'Nhập nội dung thỏa thuận với khách (tối thiểu 10 ký tự).',
    );
  }
  const han_cu = p.khoan
    .map((k) => han_hieu_luc(k))
    .filter((h) => h)
    .reduce((a, h) => (a && a <= h ? a : h), '');
  if (p.han_moi <= p.hom_nay || (han_cu && p.han_moi <= han_cu)) {
    throw new LoiNghiepVu(
      'han_moi_khong_hop_le',
      'Hạn mới phải sau hôm nay và sau hạn thanh toán hiện tại.',
    );
  }

  const so_tien = p.khoan.reduce((a, k) => a + lam_tron_dong(k.con_lai), 0);
  const lan = Math.max(0, ...p.khoan.map((k) => Math.trunc(Number(k.gia_han_lan)) || 0)) + 1;
  const goc = han_cu && han_cu > p.hom_nay ? han_cu : p.hom_nay;
  const so_ngay_keo = so_ngay_giua(p.han_moi, goc);
  const cap_duyet: CapDuyetGiaHan =
    so_tien > cau_hinh.nguong_gd || so_ngay_keo > cau_hinh.ngay_gd || lan > cau_hinh.toi_da_lan
      ? 'giam_doc'
      : 'truong_nhom';
  const nguoi_duyet_du_kien =
    cap_duyet === 'truong_nhom'
      ? truong_nhom_phu_trach(p.khach, p.nguoi_de_nghi_id, p.nguoi_dung ?? [])
      : null;

  return {
    khach_hang_id: p.khach.id,
    cong_no_id: p.khoan.map((k) => k.id),
    so_tien,
    han_cu,
    han_moi: p.han_moi,
    so_ngay_keo,
    lan,
    // Không có trưởng nhóm nào thì lên cấp Giám đốc (rr_lead_ trả rỗng).
    cap_duyet: cap_duyet === 'truong_nhom' && !nguoi_duyet_du_kien ? 'giam_doc' : cap_duyet,
    nguoi_duyet_du_kien,
  };
}
