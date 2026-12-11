/**
 * Báo cáo thuế và luồng duyệt, viết lại `Reports.js`: `bc_rule_`, `bc_submit_`, `bc_approve_`, `bc_reject_`,
 * `bc_resolve_`, `bc_customerDecide_`, `bc_afterOK_`, `bc_filed_`, `bc_accepted_`, `bc_confirm_`,
 * `bc_checklist_`, `bc_complete_`, `bc_reminders_`, `bc_actions_`, `bc_approver1_`.
 * Quyền và phạm vi do người gọi kiểm rồi truyền vào bằng cờ (ADR-004); không so tên vai trò.
 */
import { cong_viec_da_dong } from './cong-viec.js';
import { cong_ngay, so_ngay_giua } from './ky.js';
import { LoiNghiepVu } from './loi.js';

export type TrangThaiBaoCao =
  | 'nhap'
  | 'cho_tn_duyet'
  | 'cho_gd_duyet'
  | 'cho_kh_duyet'
  | 'tra_ve'
  | 'da_duyet'
  | 'da_nop_cho_chap_nhan'
  | 'cho_ql_xac_nhan'
  | 'hoan_tat';

/* ======================= Quy trình theo loại báo cáo (G18, Q7) ======================= */

/** 7 cờ của `sys.quy_trinh_duyet`. Cấp trưởng nhóm luôn có trong luồng. */
export interface QuyTrinhDuyet {
  duyet_tn: boolean;
  duyet_gd: boolean;
  duyet_kh: boolean;
  xac_nhan_sau_nop: boolean;
  nop_cq: boolean;
  cho_chap_nhan: boolean;
  bat_buoc_file: boolean;
}

/** Các ô `CH_QuyTrinhDuyet` dạng chữ như trong Sheet cũ. */
export interface DongQuyTrinhCu {
  DuyetGD?: string | null;
  DuyetKH?: string | null;
  XacNhanSauNop?: string | null;
  NopCQ?: string | null;
  ChoChapNhan?: string | null;
  BatBuocFile?: string | null;
}

/**
 * `bc_rule_` phần đọc ô: chỉ GĐ cần ghi "Có" mới bật; các cờ còn lại bật trừ khi ghi "Không". ETL dùng hàm
 * này để chuyển mỗi dòng cũ thành dòng tường minh, và gọi với `{}` để sinh dòng cho loại báo cáo đang có
 * dữ liệu mà chưa cấu hình (Q7).
 */
export function doc_quy_trinh_cu(o: DongQuyTrinhCu): QuyTrinhDuyet {
  const nop = o.NopCQ !== 'Không';
  return {
    duyet_tn: true,
    duyet_gd: o.DuyetGD === 'Có',
    duyet_kh: o.DuyetKH !== 'Không',
    xac_nhan_sau_nop: o.XacNhanSauNop !== 'Không',
    nop_cq: nop,
    cho_chap_nhan: nop && o.ChoChapNhan !== 'Không',
    bat_buoc_file: o.BatBuocFile !== 'Không',
  };
}

/** Q7 (chốt tạm): loại báo cáo không có dòng cấu hình chỉ qua trưởng nhóm duyệt. */
export const QUY_TRINH_MAC_DINH: Readonly<QuyTrinhDuyet> = {
  duyet_tn: true,
  duyet_gd: false,
  duyet_kh: false,
  xac_nhan_sau_nop: false,
  nop_cq: false,
  cho_chap_nhan: false,
  bat_buoc_file: false,
};

/** Ràng buộc khi lưu một dòng quy trình, khớp với kết quả của `doc_quy_trinh_cu`. */
export function kiem_quy_trinh(q: QuyTrinhDuyet): void {
  if (!q.duyet_tn) {
    throw new LoiNghiepVu('thieu_cap_truong_nhom', 'Cấp Trưởng nhóm duyệt luôn phải có.');
  }
  if (q.cho_chap_nhan && !q.nop_cq) {
    throw new LoiNghiepVu(
      'cho_chap_nhan_khong_nop',
      'Chỉ chờ cơ quan chấp nhận khi báo cáo phải nộp cơ quan.',
    );
  }
}

/** `bc_rule_`: dòng đúng tình trạng phát sinh, không có thì dòng chung (trống / `tat_ca`), rồi mặc định. */
export function chon_quy_trinh(
  cac_dong: readonly (QuyTrinhDuyet & { loai_bc: string; tinh_trang_ps: string | null })[],
  loai_bc: string,
  tinh_trang_ps: string | null,
): Readonly<QuyTrinhDuyet> {
  const ds = cac_dong.filter((r) => r.loai_bc === loai_bc);
  return (
    ds.find((r) => r.tinh_trang_ps === tinh_trang_ps) ??
    ds.find((r) => !r.tinh_trang_ps || r.tinh_trang_ps === 'tat_ca') ??
    QUY_TRINH_MAC_DINH
  );
}

/** Cờ quy trình chốt trên phiếu lúc gửi duyệt. */
export interface CoQuyTrinh {
  can_duyet_gd: boolean;
  can_duyet_kh: boolean;
  can_xac_nhan: boolean;
  can_nop_cq: boolean;
  can_chap_nhan: boolean;
}

export function chot_co_quy_trinh(q: Readonly<QuyTrinhDuyet>): CoQuyTrinh {
  return {
    can_duyet_gd: q.duyet_gd,
    can_duyet_kh: q.duyet_kh,
    can_xac_nhan: q.xac_nhan_sau_nop,
    can_nop_cq: q.nop_cq,
    can_chap_nhan: q.cho_chap_nhan,
  };
}

/* ======================= Chuyển trạng thái (G19, G20) ======================= */

export interface ChuyenBaoCao {
  trang_thai: TrangThaiBaoCao;
  /** Thay đổi đồng thời trên công việc gắn phiếu (nếu có). */
  cong_viec?: {
    trang_thai: 'dang_lam' | 'cho_duyet' | 'hoan_thanh';
    tien_do?: number;
    ngay_hoan_thanh?: string;
  };
}

const loi = (ma: string, message: string) => new LoiNghiepVu(ma, message);

function can(dieu_kien: boolean, ma: string, message: string): void {
  if (!dieu_kien) throw loi(ma, message);
}

const can_quyen = (co: boolean) =>
  can(co, 'khong_co_quyen', 'Bạn không có quyền thực hiện thao tác này.');

/** `bc_complete_`: phiếu hoàn tất thì đóng luôn công việc. */
function hoan_tat(hom_nay: string): ChuyenBaoCao {
  return {
    trang_thai: 'hoan_tat',
    cong_viec: { trang_thai: 'hoan_thanh', tien_do: 100, ngay_hoan_thanh: hom_nay },
  };
}

const cho_xac_nhan = (): ChuyenBaoCao => ({
  trang_thai: 'cho_ql_xac_nhan',
  cong_viec: { trang_thai: 'cho_duyet', tien_do: 90 },
});

/** `bc_afterOK_`: phiếu vừa duyệt đủ cấp mà không nộp cơ quan thì sang xác nhận hoặc hoàn tất ngay. */
function sau_khi_duyet_du(co: CoQuyTrinh, hom_nay: string): ChuyenBaoCao {
  if (co.can_nop_cq) return { trang_thai: 'da_duyet' };
  return co.can_xac_nhan ? cho_xac_nhan() : hoan_tat(hom_nay);
}

/** `bc_submit_`. Trả thêm bộ cờ để chốt vào phiếu. */
export function gui_duyet_bao_cao(p: {
  /** `BC_LAP`. */
  co_quyen: boolean;
  trang_thai: TrangThaiBaoCao;
  quy_trinh: Readonly<QuyTrinhDuyet>;
  so_yeu_cau_mo: number;
  co_file: boolean;
}): ChuyenBaoCao & { co: CoQuyTrinh; hanh_dong: 'gui_duyet' | 'gui_lai' } {
  can_quyen(p.co_quyen);
  can(
    p.trang_thai === 'nhap' || p.trang_thai === 'tra_ve',
    'sai_trang_thai',
    'Báo cáo không ở trạng thái có thể gửi duyệt.',
  );
  can(
    p.trang_thai !== 'tra_ve' || p.so_yeu_cau_mo === 0,
    'con_yeu_cau_mo',
    `Còn ${p.so_yeu_cau_mo} mục yêu cầu bổ sung chưa xử lý.`,
  );
  can(
    !p.quy_trinh.bat_buoc_file || p.co_file,
    'thieu_file',
    'Cần đính kèm file (tờ khai, báo cáo, bảng kết quả…) trước khi gửi duyệt.',
  );
  return {
    trang_thai: 'cho_tn_duyet',
    cong_viec: { trang_thai: 'cho_duyet' },
    co: chot_co_quy_trinh(p.quy_trinh),
    hanh_dong: p.trang_thai === 'tra_ve' ? 'gui_lai' : 'gui_duyet',
  };
}

function cap_dang_cho(trang_thai: TrangThaiBaoCao): 1 | 2 {
  if (trang_thai === 'cho_tn_duyet') return 1;
  if (trang_thai === 'cho_gd_duyet') return 2;
  throw loi('sai_trang_thai', 'Báo cáo không ở trạng thái chờ duyệt.');
}

/**
 * Điểm kiểm soát 3 (2026-12-10, khác hệ cũ có chủ đích): một người không duyệt cả cấp 1 và cấp 2 của cùng
 * phiếu, kể cả quản trị (`cho_tu_duyet` không miễn). Phiếu chưa có người duyệt cấp 1 thì không chặn.
 */
export function duoc_duyet_cap_2(nguoi_xem: string, nguoi_duyet_c1: string | null): boolean {
  return !nguoi_duyet_c1 || nguoi_duyet_c1 !== nguoi_xem;
}

/**
 * `bc_approve_`. `cho_tu_duyet`: luồng báo cáo cho quản trị hệ thống duyệt cả phiếu mình lập (khác Bảng
 * việc, nơi không ai tự duyệt được). `co_quyen` là quyền của đúng cấp đang chờ. Cấp 2 xét thêm
 * `duoc_duyet_cap_2`.
 */
export function duyet_bao_cao(p: {
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  la_nguoi_lap: boolean;
  cho_tu_duyet: boolean;
  co_quyen: (cap: 1 | 2) => boolean;
  nguoi_xem: string;
  nguoi_duyet_c1: string | null;
  /** Người xem đã gửi duyệt hoặc sửa file của phiếu (chủ dự án chốt 2026-12-11). */
  da_gui_hoac_sua?: boolean;
  hom_nay: string;
}): ChuyenBaoCao & { cap: 1 | 2 } {
  can(!p.la_nguoi_lap || p.cho_tu_duyet, 'tu_duyet', 'Không thể tự duyệt báo cáo do mình lập.');
  can(
    !p.da_gui_hoac_sua,
    'tu_duyet',
    'Bạn đã gửi duyệt hoặc sửa file của báo cáo này – người khác duyệt.',
  );
  const cap = cap_dang_cho(p.trang_thai);
  can_quyen(p.co_quyen(cap));
  can(
    cap === 1 || duoc_duyet_cap_2(p.nguoi_xem, p.nguoi_duyet_c1),
    'hai_cap_mot_nguoi',
    'Bạn đã duyệt cấp 1 của báo cáo này – người khác duyệt cấp 2.',
  );
  if (cap === 1 && p.co.can_duyet_gd) return { cap, trang_thai: 'cho_gd_duyet' };
  if (p.co.can_duyet_kh) return { cap, trang_thai: 'cho_kh_duyet' };
  return { cap, ...sau_khi_duyet_du(p.co, p.hom_nay) };
}

export interface YeuCauBoSung {
  cap: 1 | 2 | 3 | 4;
  noi_dung: string;
  han_xu_ly: string;
}

/** `bc_reject_`: trả về kèm ít nhất một mục; không nhập hạn thì +2 ngày. */
export function tra_ve_bao_cao(p: {
  trang_thai: TrangThaiBaoCao;
  co_quyen: (cap: 1 | 2) => boolean;
  muc: readonly { noi_dung?: string | null; han_xu_ly?: string | null }[];
  hom_nay: string;
}): ChuyenBaoCao & { yeu_cau: YeuCauBoSung[] } {
  const cap = cap_dang_cho(p.trang_thai);
  can_quyen(p.co_quyen(cap));
  const muc = p.muc.filter((x) => (x.noi_dung ?? '').trim());
  can(muc.length > 0, 'thieu_noi_dung', 'Nhập ít nhất 1 mục yêu cầu bổ sung.');
  return {
    trang_thai: 'tra_ve',
    cong_viec: { trang_thai: 'dang_lam' },
    yeu_cau: muc.map((x) => ({
      cap,
      noi_dung: x.noi_dung!,
      han_xu_ly: x.han_xu_ly || cong_ngay(p.hom_nay, 2),
    })),
  };
}

/** `bc_resolve_`. */
export function kiem_xu_ly_yeu_cau(
  co_quyen: boolean,
  trang_thai: TrangThaiBaoCao,
  ghi_chu: string | null,
): void {
  can_quyen(co_quyen);
  can(trang_thai === 'tra_ve', 'sai_trang_thai', 'Báo cáo không ở trạng thái Trả về.');
  can(!!ghi_chu?.trim(), 'thieu_noi_dung', 'Ghi rõ cách đã xử lý.');
}

/** `bc_customerDecide_`. */
export function khach_quyet_bao_cao(p: {
  /** `KH_DUYETBC` đúng khách, hoặc link công khai hợp lệ, hoặc nhân viên ghi nhận hộ có `BC_LAP`. */
  co_quyen: boolean;
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  dong_y: boolean;
  noi_dung?: string | null;
  hom_nay: string;
}): ChuyenBaoCao & { yeu_cau: YeuCauBoSung[] } {
  can_quyen(p.co_quyen);
  can(
    p.trang_thai === 'cho_kh_duyet',
    'sai_trang_thai',
    'Báo cáo này không còn ở bước chờ khách duyệt.',
  );
  if (p.dong_y) return { ...sau_khi_duyet_du(p.co, p.hom_nay), yeu_cau: [] };
  can(!!p.noi_dung?.trim(), 'thieu_noi_dung', 'Vui lòng ghi nội dung cần chỉnh sửa.');
  return {
    trang_thai: 'tra_ve',
    cong_viec: { trang_thai: 'dang_lam' },
    yeu_cau: [
      { cap: 3, noi_dung: `Khách hàng: ${p.noi_dung}`, han_xu_ly: cong_ngay(p.hom_nay, 2) },
    ],
  };
}

/** `bc_filed_`: nộp cơ quan. */
export function nop_co_quan(p: {
  /** `BC_LAP`. */
  co_quyen: boolean;
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  bat_buoc_file: boolean;
  co_file_da_ky: boolean;
  ma_giao_dich?: string | null;
  so_tiep_nhan?: string | null;
  hom_nay: string;
}): ChuyenBaoCao {
  can_quyen(p.co_quyen);
  can(p.trang_thai === 'da_duyet', 'sai_trang_thai', 'Chỉ nộp khi báo cáo đã được duyệt đủ cấp.');
  can(p.co.can_nop_cq, 'khong_nop', 'Loại báo cáo này không cần nộp cơ quan.');
  can(
    p.co_file_da_ky || !p.bat_buoc_file,
    'thieu_file',
    'Cần tải lên báo cáo đã ký số / hồ sơ đã nộp.',
  );
  can(
    !p.co.can_chap_nhan || !!(p.ma_giao_dich || p.so_tiep_nhan || '').trim(),
    'thieu_ma_giao_dich',
    'Nhập mã giao dịch hoặc số thông báo tiếp nhận.',
  );
  if (p.co.can_chap_nhan) {
    return {
      trang_thai: 'da_nop_cho_chap_nhan',
      cong_viec: { trang_thai: 'cho_duyet', tien_do: 90 },
    };
  }
  return p.co.can_xac_nhan ? cho_xac_nhan() : hoan_tat(p.hom_nay);
}

/** `bc_accepted_`: kết quả của cơ quan. */
export function ket_qua_co_quan(p: {
  /** `BC_LAP`. */
  co_quyen: boolean;
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  ket_qua: 'chap_nhan' | 'khong_chap_nhan' | null;
  co_file: boolean;
  ghi_chu?: string | null;
  hom_nay: string;
}): ChuyenBaoCao & { yeu_cau: YeuCauBoSung[] } {
  can_quyen(p.co_quyen);
  can(
    p.trang_thai === 'da_nop_cho_chap_nhan',
    'sai_trang_thai',
    'Báo cáo chưa ở bước chờ thông báo chấp nhận.',
  );
  if (p.ket_qua === 'chap_nhan') {
    can(p.co_file, 'thieu_file', 'Cần tải lên thông báo chấp nhận của cơ quan.');
    // Hệ cũ giữ nguyên trạng thái công việc khi chờ quản lý xác nhận.
    const sau: ChuyenBaoCao = p.co.can_xac_nhan
      ? { trang_thai: 'cho_ql_xac_nhan' }
      : hoan_tat(p.hom_nay);
    return { ...sau, yeu_cau: [] };
  }
  can(p.ket_qua === 'khong_chap_nhan', 'thieu_ket_qua', 'Chọn kết quả của cơ quan.');
  can(!!p.ghi_chu?.trim(), 'thieu_noi_dung', 'Ghi lý do cơ quan không chấp nhận.');
  return {
    trang_thai: 'tra_ve',
    cong_viec: { trang_thai: 'dang_lam', tien_do: 50 },
    yeu_cau: [
      {
        cap: 4,
        noi_dung: `Cơ quan không chấp nhận: ${p.ghi_chu}`,
        han_xu_ly: cong_ngay(p.hom_nay, 1),
      },
    ],
  };
}

export type MucXacNhan = 'ket_qua' | 'ky' | 'mst' | 'ma_gd' | 'chap_nhan' | 'han_nop';

/** `bc_checklist_`: 2, 3 hoặc 5 mục tùy quy trình. */
export function muc_xac_nhan(co: Pick<CoQuyTrinh, 'can_nop_cq' | 'can_chap_nhan'>): MucXacNhan[] {
  if (!co.can_nop_cq) return ['ket_qua', 'ky'];
  if (!co.can_chap_nhan) return ['mst', 'ky', 'han_nop'];
  return ['mst', 'ky', 'ma_gd', 'chap_nhan', 'han_nop'];
}

/** `bc_confirm_`: quản lý xác nhận hoặc yêu cầu kiểm tra lại. */
export function xac_nhan_bao_cao(p: {
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  la_nguoi_lap: boolean;
  cho_tu_duyet: boolean;
  co_quyen: boolean;
  da_danh_dau: readonly string[];
  kiem_tra_lai?: boolean;
  ghi_chu?: string | null;
  /** Người xem đã nộp phiếu cho cơ quan (chủ dự án chốt 2026-12-11). */
  da_nop?: boolean;
  hom_nay: string;
}): ChuyenBaoCao {
  can_quyen(p.co_quyen);
  can(p.trang_thai === 'cho_ql_xac_nhan', 'sai_trang_thai', 'Báo cáo không ở bước chờ xác nhận.');
  can(
    (!p.la_nguoi_lap || p.cho_tu_duyet) && !p.da_nop,
    'tu_duyet',
    'Người nộp không được tự xác nhận.',
  );
  if (p.kiem_tra_lai) {
    can(!!p.ghi_chu?.trim(), 'thieu_noi_dung', 'Ghi rõ nội dung cần kiểm tra lại.');
    return { trang_thai: 'da_nop_cho_chap_nhan' };
  }
  const phai = muc_xac_nhan(p.co);
  can(
    phai.every((m) => p.da_danh_dau.includes(m)),
    'thieu_muc_kiem_tra',
    `Cần đánh dấu đủ ${phai.length} mục kiểm tra trước khi xác nhận.`,
  );
  return hoan_tat(p.hom_nay);
}

/* ======================= Thao tác cho phép, khách thấy (G19, G21) ======================= */

export type ThaoTacBaoCao =
  | 'submit'
  | 'edit'
  | 'approve'
  | 'reject'
  | 'resolve'
  | 'sendKH'
  | 'khManual'
  | 'filed'
  | 'accepted'
  | 'confirm'
  | 'download'
  | 'sendResult'
  | 'khDecide';

export interface QuyenBaoCao {
  lap: boolean;
  duyet_1: boolean;
  duyet_2: boolean;
  xac_nhan: boolean;
  khach_duyet: boolean;
}

/** `bc_actions_`: các nút được bấm trên phiếu. */
export function thao_tac_cho_phep(p: {
  trang_thai: TrangThaiBaoCao;
  can_nop_cq: boolean;
  la_khach: boolean;
  la_nguoi_lap: boolean;
  cho_tu_duyet: boolean;
  /** Người xem là người đã duyệt cấp 1 (`duoc_duyet_cap_2`): ở cấp 2 chỉ còn trả về. */
  da_duyet_cap_1: boolean;
  /** Đã gửi duyệt hoặc sửa file: không còn nút duyệt, vẫn trả về được. */
  da_gui_hoac_sua?: boolean;
  /** Đã nộp cơ quan: không còn nút xác nhận. */
  da_nop?: boolean;
  quyen: QuyenBaoCao;
}): ThaoTacBaoCao[] {
  const tt = p.trang_thai;
  const q = p.quyen;
  if (p.la_khach) {
    if (tt === 'cho_kh_duyet' && q.khach_duyet) return ['khDecide'];
    return tt === 'hoan_tat' ? ['download'] : [];
  }
  const tu_minh = p.la_nguoi_lap && !p.cho_tu_duyet;
  const a: ThaoTacBaoCao[] = [];
  if ((tt === 'nhap' || tt === 'tra_ve') && q.lap) a.push('submit', 'edit');
  if (tt === 'cho_tn_duyet' && q.duyet_1 && !tu_minh) {
    if (!p.da_gui_hoac_sua) a.push('approve');
    a.push('reject');
  }
  if (tt === 'cho_gd_duyet' && q.duyet_2 && !tu_minh) {
    if (!p.da_duyet_cap_1 && !p.da_gui_hoac_sua) a.push('approve');
    a.push('reject');
  }
  if (tt === 'tra_ve' && q.lap) a.push('resolve');
  if (tt === 'cho_kh_duyet' && q.lap) a.push('sendKH', 'khManual');
  if (tt === 'da_duyet' && q.lap) a.push('filed');
  if (tt === 'da_nop_cho_chap_nhan' && q.lap) a.push('accepted');
  if (tt === 'cho_ql_xac_nhan' && q.xac_nhan && !tu_minh && !p.da_nop) a.push('confirm');
  if (tt === 'hoan_tat' && p.can_nop_cq) {
    a.push('download');
    if (q.lap) a.push('sendResult');
  }
  return a;
}

/** `BC_VISIBLE_KH`. */
export const TRANG_THAI_BAO_CAO_KHACH_THAY: readonly TrangThaiBaoCao[] = [
  'cho_kh_duyet',
  'da_duyet',
  'da_nop_cho_chap_nhan',
  'cho_ql_xac_nhan',
  'hoan_tat',
];

export const khach_thay_bao_cao = (trang_thai: TrangThaiBaoCao): boolean =>
  TRANG_THAI_BAO_CAO_KHACH_THAY.includes(trang_thai);

/** `bc_approver1_`: quản lý trực tiếp của người lập, rồi tới trưởng nhóm của khách (ngược Bảng việc). */
export function nguoi_duyet_cap_1(
  quan_ly_truc_tiep_nguoi_lap: string | null,
  truong_nhom_khach: string | null,
): string | null {
  return quan_ly_truc_tiep_nguoi_lap || truong_nhom_khach || null;
}

/* ======================= Q8: đóng phiếu từ Bảng việc ======================= */

/**
 * Q8: xác nhận trên Bảng việc chỉ được kéo phiếu tới Hoàn tất khi phiếu **không** phải nộp cơ quan và
 * **không** cần khách duyệt. Phiếu còn `nhap` chưa chốt cờ nên xét theo quy trình hiện hành.
 */
export function phieu_dong_duoc_qua_bang_viec(p: {
  trang_thai: TrangThaiBaoCao;
  co: CoQuyTrinh;
  quy_trinh: Readonly<QuyTrinhDuyet>;
}): boolean {
  if (p.trang_thai === 'hoan_tat') return true;
  const co = p.trang_thai === 'nhap' ? chot_co_quy_trinh(p.quy_trinh) : p.co;
  return !co.can_nop_cq && !co.can_duyet_kh;
}

/* ======================= Mốc nhắc (G22) ======================= */

export type LoaiNhacBaoCao =
  'cho_chap_nhan' | 'ho_so_treo' | 'khach_chua_duyet' | 'qua_han' | 'sap_den_han';

export interface PhieuNhac {
  code: string;
  trang_thai: TrangThaiBaoCao;
  can_nop_cq: boolean;
  can_chap_nhan: boolean;
  han_nop: string | null;
  ngay_nop_cq: string | null;
  ngay_gui_kh: string | null;
}

export interface NhacBaoCao {
  code: string;
  loai: LoaiNhacBaoCao;
  nguoi_nhan: 'nguoi_lap' | 'nguoi_duyet_cap_1';
  so_ngay?: number;
}

const KHONG_NHAC_HAN: readonly TrangThaiBaoCao[] = [
  'hoan_tat',
  'cho_ql_xac_nhan',
  'da_nop_cho_chap_nhan',
];

/** `bc_reminders_` (phần quyết định, không gửi). */
export function chon_moc_nhac_bao_cao(phieu: readonly PhieuNhac[], hom_nay: string): NhacBaoCao[] {
  const out: NhacBaoCao[] = [];
  for (const b of phieu) {
    const them = (loai: LoaiNhacBaoCao, o: Partial<NhacBaoCao> = {}) =>
      out.push({ code: b.code, loai, nguoi_nhan: 'nguoi_lap', ...o });
    if (
      b.trang_thai === 'da_nop_cho_chap_nhan' &&
      b.ngay_nop_cq &&
      b.can_nop_cq &&
      b.can_chap_nhan
    ) {
      const d = so_ngay_giua(hom_nay, b.ngay_nop_cq);
      if (d >= 1) them('cho_chap_nhan');
      if (d >= 3) them('ho_so_treo', { nguoi_nhan: 'nguoi_duyet_cap_1', so_ngay: d });
    }
    if (
      b.trang_thai === 'cho_kh_duyet' &&
      b.ngay_gui_kh &&
      so_ngay_giua(hom_nay, b.ngay_gui_kh.slice(0, 10)) >= 2
    ) {
      them('khach_chua_duyet');
    }
    if (!KHONG_NHAC_HAN.includes(b.trang_thai) && b.han_nop && b.han_nop <= cong_ngay(hom_nay, 2)) {
      them(b.han_nop < hom_nay ? 'qua_han' : 'sap_den_han');
    }
  }
  return out;
}

/* ======================= Lát e: lịch sử phiếu, đồng bộ công việc ======================= */

/** Thao tác của API báo cáo có ghi `ops.bao_cao_lich_su` (gửi duyệt dùng `hanh_dong` của `gui_duyet_bao_cao`). */
export type ThaoTacGhiLichSu =
  | 'approve'
  | 'reject'
  | 'resolve'
  | 'sendKH'
  | 'khDecide'
  | 'khManual'
  | 'filed'
  | 'accepted'
  | 'confirm'
  | 'sendResult';

/**
 * Mã `HANH_DONG_BC` (Q9) cho một thao tác, theo kết quả chuyển trạng thái. Thêm dòng `hoan_tat` khi phiếu vừa
 * hoàn tất (`bc_complete_` ghi riêng). Các mã `tra_ve`, `kh_yeu_cau_sua`, `cq_tu_choi` vào điểm chất lượng
 * Bảng việc (`HANH_DONG_TRA_VE`), nên chọn đúng mã quan trọng hơn câu chữ.
 */
export function hanh_dong_lich_su(p: {
  thao_tac: ThaoTacGhiLichSu;
  trang_thai_moi: TrangThaiBaoCao;
  /** Cấp vừa duyệt (`duyet_bao_cao`). */
  cap?: 1 | 2;
}): string[] {
  const tra_ve = p.trang_thai_moi === 'tra_ve';
  const ma = ((): string => {
    switch (p.thao_tac) {
      case 'approve':
        return p.cap === 2 ? 'duyet_gd' : 'duyet_tn';
      case 'reject':
        return 'tra_ve';
      case 'resolve':
        return 'khac';
      case 'sendKH':
        return 'gui_kh';
      case 'khDecide':
      case 'khManual':
        return tra_ve ? 'kh_yeu_cau_sua' : 'kh_duyet';
      case 'filed':
        return 'nop_cq';
      case 'accepted':
        return tra_ve ? 'cq_tu_choi' : 'cq_chap_nhan';
      case 'confirm':
        return p.trang_thai_moi === 'da_nop_cho_chap_nhan' ? 'kiem_tra_lai' : 'ql_xac_nhan';
      case 'sendResult':
        return 'gui_ket_qua';
    }
  })();
  const xong = p.trang_thai_moi === 'hoan_tat' && p.thao_tac !== 'sendResult';
  return xong ? [ma, 'hoan_tat'] : [ma];
}

export interface DongBoViec {
  trang_thai: 'dang_lam' | 'cho_duyet' | 'hoan_thanh';
  tien_do?: number;
  ngay_hoan_thanh?: string;
}

/**
 * Thay đổi trên công việc gắn phiếu khi phiếu đổi trạng thái (`bc_submit_`, `bc_reject_`, `bc_complete_`…).
 * Chủ dự án chốt 2026-12-11 (khác hệ cũ có chủ đích): việc **cần quản lý xác nhận trên Bảng việc** chỉ bị
 * kéo về Đang làm (phiếu bị trả về); luồng báo cáo không đưa việc đó vào Chờ duyệt hay Hoàn thành, việc
 * đóng qua Xác nhận trên Bảng việc (điểm kiểm soát 2 không bị đi vòng). Việc khác đồng bộ như hệ cũ.
 * Việc đã đóng (Hoàn thành, Hủy) không mở lại. `null` = không đổi gì.
 */
export function dong_bo_viec_tu_phieu(p: {
  can_xac_nhan: boolean;
  trang_thai_viec: string | null;
  tien_do_viec: number | null;
  cong_viec: ChuyenBaoCao['cong_viec'];
}): DongBoViec | null {
  const cv = p.cong_viec;
  if (!cv || cong_viec_da_dong(p.trang_thai_viec)) return null;
  if (p.can_xac_nhan && cv.trang_thai !== 'dang_lam') return null;
  const doi_tien_do = cv.tien_do !== undefined && cv.tien_do !== p.tien_do_viec;
  if (cv.trang_thai === p.trang_thai_viec && !doi_tien_do) return null;
  return {
    trang_thai: cv.trang_thai,
    ...(cv.tien_do !== undefined ? { tien_do: cv.tien_do } : {}),
    ...(cv.ngay_hoan_thanh ? { ngay_hoan_thanh: cv.ngay_hoan_thanh } : {}),
  };
}
