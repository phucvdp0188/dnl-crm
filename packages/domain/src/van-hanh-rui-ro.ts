/**
 * Vận hành gia hạn thanh toán và hồ sơ rủi ro nợ (S7-CN lát e; bản đồ mục 9, 10).
 *
 * Nguồn: `Finance.js:gh_canDecide_`, `rr_sync_`, `rr_act_`, `rr_result_`; `Docs.js:numToVi_`.
 * Quyền duyệt theo mã quyền `CN_DUYET` thay cho tên vai trò (Q13). Hàm thuần: chỉ trả quyết định,
 * tầng API ghi, gửi thông báo, tạo việc.
 */
import { LoiNghiepVu } from './loi.js';
import { cong_ngay_lam_viec, type CauHinhRuiRo, type HoSoRuiRo } from './rui-ro-no.js';
import { lam_tron_dong } from './tien.js';

/* ===================== Quyền duyệt gia hạn ===================== */

export interface DeNghiGiaHanQuyen {
  readonly trang_thai: string;
  readonly cap_duyet: 'truong_nhom' | 'giam_doc';
  readonly nguoi_de_nghi_id: string | null;
  readonly nguoi_duyet_du_kien_id: string | null;
}

/**
 * `Finance.js:gh_canDecide_`. Không duyệt đề nghị đã quyết định, không tự duyệt đề nghị của mình.
 * Cấp Giám đốc: cần `CN_DUYET`. Cấp Trưởng nhóm: `CN_DUYET`, hoặc là người duyệt dự kiến, trưởng nhóm của
 * khách, hoặc người đề nghị nằm trong cây quản lý của mình.
 */
export function co_the_quyet_dinh_gia_han(p: {
  nguoi_id: string;
  co_cn_duyet: boolean;
  de_nghi: DeNghiGiaHanQuyen;
  truong_nhom_khach_id: string | null;
  nguoi_de_nghi_trong_cay: boolean;
}): boolean {
  const g = p.de_nghi;
  if (g.trang_thai !== 'cho_duyet' || g.nguoi_de_nghi_id === p.nguoi_id) return false;
  if (g.cap_duyet === 'giam_doc') return p.co_cn_duyet;
  if (p.co_cn_duyet) return true;
  return (
    g.nguoi_duyet_du_kien_id === p.nguoi_id ||
    p.truong_nhom_khach_id === p.nguoi_id ||
    p.nguoi_de_nghi_trong_cay
  );
}

/* ===================== Đồng bộ hồ sơ rủi ro (rr_sync_) ===================== */

export type TrangThaiRuiRo =
  'dang_xu_ly' | 'cho_gd_duyet_tam_ngung' | 'da_tam_ngung' | 'da_giai_quyet';

/** Giá trị `buoc_tiep` đánh dấu hồ sơ tạm ngừng đã hết nợ, chờ khôi phục (`rr_sync_`). */
export const BUOC_CHO_KHOI_PHUC = 'Khôi phục dịch vụ (khách đã trả)';

export interface HoSoRuiRoMo {
  readonly trang_thai: TrangThaiRuiRo;
  readonly muc: number;
  readonly tong_no: number;
  readonly buoc_tiep?: string | null;
}

export type KetQuaDongBo =
  | { readonly kieu: 'khong_doi' }
  /** Hết nợ quá hạn (hoặc còn dưới mốc theo dõi) → đóng hồ sơ. */
  | { readonly kieu: 'dong'; readonly tra: number; readonly rut_de_xuat: boolean }
  /** Đã tạm ngừng mà hết nợ → chờ khôi phục thủ công. */
  | { readonly kieu: 'cho_khoi_phuc'; readonly tra: number }
  | {
      readonly kieu: 'ha_muc';
      readonly muc: 1 | 2;
      readonly tra: number;
      readonly rut_de_xuat: boolean;
    }
  | { readonly kieu: 'tra_mot_phan'; readonly tra: number };

/**
 * `Finance.js:rr_sync_`: tính lại một hồ sơ đang mở theo tình trạng nợ hiện tại `s` (kết quả
 * `quet_rui_ro` của khách; `undefined` hoặc mức 0 = không còn diện rủi ro).
 */
export function dong_bo_rui_ro(p: {
  ho_so: HoSoRuiRoMo;
  tinh_trang?: HoSoRuiRo | undefined;
}): KetQuaDongBo {
  const { ho_so: cs, tinh_trang: s } = p;
  if (cs.trang_thai === 'da_giai_quyet') return { kieu: 'khong_doi' };
  const tra = Math.max(0, lam_tron_dong(cs.tong_no) - (s ? lam_tron_dong(s.tong_no) : 0));
  if (!s || !s.muc) {
    if (cs.trang_thai === 'da_tam_ngung') {
      return cs.buoc_tiep === BUOC_CHO_KHOI_PHUC
        ? { kieu: 'khong_doi' }
        : { kieu: 'cho_khoi_phuc', tra };
    }
    return { kieu: 'dong', tra, rut_de_xuat: cs.trang_thai === 'cho_gd_duyet_tam_ngung' };
  }
  const dang_mo = cs.trang_thai === 'dang_xu_ly' || cs.trang_thai === 'cho_gd_duyet_tam_ngung';
  if (tra > 0 && s.muc < cs.muc && dang_mo) {
    return {
      kieu: 'ha_muc',
      muc: s.muc as 1 | 2,
      tra,
      rut_de_xuat: cs.trang_thai === 'cho_gd_duyet_tam_ngung',
    };
  }
  if (tra > 0) return { kieu: 'tra_mot_phan', tra };
  return { kieu: 'khong_doi' };
}

/* ===================== Việc của từng mức (rr_act_) ===================== */

/** Tiêu đề việc hệ thống tạo; dùng để tìm và hủy khi khách trả (`RR_VIEC`). */
export const VIEC_RUI_RO: Readonly<Record<1 | 2, string>> = {
  1: 'Gọi khách xác nhận công nợ phí, hẹn lịch trả',
  2: 'Hẹn gặp khách trao đổi công nợ phí (mức 2)',
};

export interface ViecCuaMuc {
  /** Thông báo nợ gửi khách: 1, 2 hoặc không gửi. */
  readonly thong_bao_khach: 1 | 2 | null;
  readonly tao_viec: {
    readonly tieu_de: string;
    readonly nguoi_thuc_hien_id: string | null;
    readonly phoi_hop_id: string | null;
    readonly han: string;
    readonly ghi_chu: string;
  } | null;
  /** Báo Giám đốc (người có `CN_DUYET`): mức 3. */
  readonly bao_giam_doc: boolean;
  /** Phần cập nhật hồ sơ. */
  readonly ho_so: {
    readonly trang_thai?: 'cho_gd_duyet_tam_ngung';
    readonly buoc_tiep: string;
    readonly han_buoc: string;
    readonly nguoi_xu_ly_id: string | null;
  };
}

/**
 * `Finance.js:rr_act_`: mức 1 gọi khách (thông báo lần 1 + việc cho NV phụ trách); mức 2 hẹn gặp
 * (thông báo lần 2 + việc cho trưởng nhóm); mức 3 trình Giám đốc duyệt tạm ngừng.
 */
export function viec_cua_muc(p: {
  muc: 1 | 2 | 3;
  hom_nay: string;
  ngay_le: ReadonlySet<string>;
  cau_hinh: CauHinhRuiRo;
  nv_phu_trach_id: string | null;
  truong_nhom_id: string | null;
}): ViecCuaMuc {
  const { cau_hinh: c } = p;
  if (p.muc === 1) {
    const han = cong_ngay_lam_viec(p.hom_nay, c.han1, p.ngay_le);
    return {
      thong_bao_khach: c.gui_tb ? 1 : null,
      tao_viec: c.tao_viec
        ? {
            tieu_de: VIEC_RUI_RO[1],
            nguoi_thuc_hien_id: p.nv_phu_trach_id,
            phoi_hop_id: null,
            han,
            ghi_chu: 'Khách rủi ro nợ mức 1. Ghi kết quả ở Công nợ → Khách rủi ro nợ.',
          }
        : null,
      bao_giam_doc: false,
      ho_so: {
        buoc_tiep: 'Gọi khách xác nhận nợ, hẹn lịch trả',
        han_buoc: han,
        nguoi_xu_ly_id: p.nv_phu_trach_id,
      },
    };
  }
  if (p.muc === 2) {
    const han = cong_ngay_lam_viec(p.hom_nay, c.han2, p.ngay_le);
    return {
      thong_bao_khach: c.gui_tb ? 2 : null,
      tao_viec: c.tao_viec
        ? {
            tieu_de: VIEC_RUI_RO[2],
            nguoi_thuc_hien_id: p.truong_nhom_id,
            phoi_hop_id:
              p.nv_phu_trach_id && p.nv_phu_trach_id !== p.truong_nhom_id
                ? p.nv_phu_trach_id
                : null,
            han,
            ghi_chu:
              'Kết quả: biên bản cam kết trả (đề nghị gia hạn có duyệt) hoặc ghi "Không đạt" để trình tạm ngừng.',
          }
        : null,
      bao_giam_doc: false,
      ho_so: {
        buoc_tiep: 'Gặp khách: cam kết trả (gia hạn có duyệt) hoặc ghi Không đạt',
        han_buoc: han,
        nguoi_xu_ly_id: p.truong_nhom_id,
      },
    };
  }
  const han = cong_ngay_lam_viec(p.hom_nay, c.han3, p.ngay_le);
  return {
    thong_bao_khach: null,
    tao_viec: null,
    bao_giam_doc: true,
    ho_so: {
      trang_thai: 'cho_gd_duyet_tam_ngung',
      buoc_tiep: 'Giám đốc quyết định tạm ngừng cung cấp dịch vụ',
      han_buoc: han,
      nguoi_xu_ly_id: null,
    },
  };
}

/* ===================== Ghi kết quả xử lý (rr_result_) ===================== */

export const KET_QUA_RUI_RO = ['hen_tra', 'cam_ket_tra', 'khong_dat', 'ghi_chu'] as const;
export type KetQuaRuiRo = (typeof KET_QUA_RUI_RO)[number];

export interface QuyetDinhKetQua {
  readonly ghi_chu: string;
  readonly hen_tra: string | null;
  /** Cập nhật `buoc_tiep`, `han_buoc` của hồ sơ (chỉ khi hẹn/cam kết trả). */
  readonly buoc_tiep: string | null;
  readonly han_buoc: string | null;
  /** "Không đạt" ở mức ≥ 2 đang xử lý → lên mức 3. */
  readonly len_muc_3: boolean;
}

/** `Finance.js:rr_result_`: kiểm đầu vào và quyết định hệ quả lên hồ sơ. */
export function ket_qua_rui_ro(p: {
  ket_qua: KetQuaRuiRo;
  ghi_chu: string;
  hen_tra?: string | null;
  muc: number;
  trang_thai: TrangThaiRuiRo;
}): QuyetDinhKetQua {
  const ghi_chu = String(p.ghi_chu ?? '').trim();
  if (!ghi_chu) throw new LoiNghiepVu('thieu_ghi_chu', 'Ghi nội dung trao đổi với khách.');
  const co_hen = p.ket_qua === 'hen_tra' || p.ket_qua === 'cam_ket_tra';
  if (co_hen && !/^\d{4}-\d{2}-\d{2}$/.test(p.hen_tra ?? '')) {
    throw new LoiNghiepVu('thieu_ngay_hen', 'Chọn ngày khách hẹn / cam kết trả.');
  }
  const hen_tra = p.hen_tra || null;
  const dmy = (hen_tra ?? '').split('-').reverse().join('/');
  return {
    ghi_chu: ghi_chu.slice(0, 1000),
    hen_tra,
    buoc_tiep: co_hen
      ? `Theo dõi khách trả ngày ${dmy}${p.ket_qua === 'cam_ket_tra' ? ' (nên lập đề nghị gia hạn có duyệt)' : ''}`
      : null,
    han_buoc: co_hen ? hen_tra : null,
    len_muc_3: p.ket_qua === 'khong_dat' && p.muc >= 2 && p.trang_thai === 'dang_xu_ly',
  };
}

/* ===================== Số tiền bằng chữ (numToVi_) ===================== */

const CHU_SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const HANG = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

function doc_ba_so(n: number, day_du: boolean): string {
  const tram = Math.floor(n / 100);
  const chuc = Math.floor((n % 100) / 10);
  const don = n % 10;
  const ra: string[] = [];
  if (tram > 0 || day_du) ra.push(`${CHU_SO[tram]} trăm`);
  if (chuc > 1) ra.push(`${CHU_SO[chuc]} mươi`);
  else if (chuc === 1) ra.push('mười');
  else if ((tram > 0 || day_du) && don > 0) ra.push('lẻ');
  if (don > 0) {
    if (don === 1 && chuc > 1) ra.push('mốt');
    else if (don === 5 && chuc > 0) ra.push('lăm');
    else ra.push(CHU_SO[don]!);
  }
  return ra.join(' ');
}

/**
 * `Docs.js:numToVi_`: đọc số nguyên đồng thành chữ ("Một triệu hai trăm nghìn đồng").
 * Số âm có tiền tố "Âm"; 0 → "Không đồng".
 */
export function so_tien_bang_chu(so: number): string {
  let n = Math.abs(lam_tron_dong(so));
  if (n === 0) return 'Không đồng';
  const nhom: number[] = [];
  while (n > 0) {
    nhom.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const phan: string[] = [];
  for (let i = nhom.length - 1; i >= 0; i--) {
    const g = nhom[i]!;
    if (g === 0) continue;
    const day_du = i < nhom.length - 1;
    const chu = doc_ba_so(g, day_du);
    phan.push(HANG[i] ? `${chu} ${HANG[i]}` : chu);
  }
  const s = `${phan.join(' ')} đồng`.replace(/\s+/g, ' ').trim();
  const hoa = s.charAt(0).toUpperCase() + s.slice(1);
  return so < 0 ? `Âm ${hoa.charAt(0).toLowerCase()}${hoa.slice(1)}` : hoa;
}
