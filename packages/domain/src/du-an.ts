/**
 * Dự án, viết lại `Projects.js:da_genTasks_`, `da_stats_`, `da_view_` (tiến độ), `da_save_`
 * (điều kiện hoàn thành). Mã trạng thái theo `ENUM_NGHIEP_VU.TT_DA`.
 */
import { tach_checklist, cong_viec_da_dong } from './cong-viec.js';
import { cong_ngay } from './ky.js';
import { la_ngay_lam_viec, ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';

export interface BuocMau {
  thu_tu: number | null;
  ten_viec: string | null;
  danh_muc: string | null;
  bat_dau_sau: number | null;
  so_ngay: number | null;
  /** Thứ tự các bước phải xong trước, ví dụ "2,3". */
  sau_buoc: string | null;
  cong_doan_kpi: string | null;
  giao_cho: string | null;
  checklist: readonly string[] | null;
}

export interface BoiCanhSinhViec {
  ngay_bat_dau: string;
  han_hoan_thanh: string | null;
  quan_ly: string;
  thanh_vien: readonly string[];
  /** NV phụ trách của khách, chỉ khi còn hoạt động. */
  nv_ke_toan: string | null;
  nv_phap_ly: string | null;
  ngay_le: ReadonlySet<string>;
}

export interface ViecSinhRa {
  tieu_de: string;
  danh_muc: string;
  bat_dau: string;
  han_xu_ly: string;
  nguoi_thuc_hien: string;
  nguoi_giam_sat: string | null;
  /** Vị trí (trong mảng trả về) của các việc phải xong trước. */
  cho: number[];
  so_ngay_buoc: number;
  cong_doan_kpi: string | null;
  checklist: string[];
}

/** `da_genTasks_`: sinh việc từ các bước mẫu (đã sắp theo thứ tự). */
export function sinh_viec_tu_mau(buoc: readonly BuocMau[], bc: BoiCanhSinhViec): ViecSinhRa[] {
  let luanPhien = bc.thanh_vien.filter((x) => x !== bc.quan_ly);
  if (!luanPhien.length) luanPhien = [bc.quan_ly];
  const theoThuTu = new Map<number, number[]>();
  buoc.forEach((b, i) => {
    const tt = b.thu_tu ?? 0;
    theoThuTu.set(tt, [...(theoThuTu.get(tt) ?? []), i]);
  });
  let k = 0;
  return buoc.map((b) => {
    const nguoi =
      b.giao_cho === 'thanh_vien_lan_luot'
        ? luanPhien[k++ % luanPhien.length]!
        : b.giao_cho === 'nv_ke_toan_phu_trach_khach' && bc.nv_ke_toan
          ? bc.nv_ke_toan
          : b.giao_cho === 'nv_phap_ly_phu_trach_khach' && bc.nv_phap_ly
            ? bc.nv_phap_ly
            : bc.quan_ly;
    const batDau = cong_ngay(bc.ngay_bat_dau, b.bat_dau_sau ?? 0);
    const soNgay = b.so_ngay || 1;
    let han = ngay_lam_viec_ke_tiep(cong_ngay(batDau, Math.max(0, soNgay - 1)), bc.ngay_le);
    if (bc.han_hoan_thanh && han > bc.han_hoan_thanh) han = bc.han_hoan_thanh;
    const cho = (b.sau_buoc ?? '')
      .split(/[,;\s]+/)
      .filter(Boolean)
      .map(Number)
      .filter((t) => t !== (b.thu_tu ?? 0))
      .flatMap((t) => theoThuTu.get(t) ?? []);
    return {
      tieu_de: b.ten_viec ?? '',
      danh_muc: b.danh_muc || 'Khác',
      bat_dau: batDau,
      han_xu_ly: han,
      nguoi_thuc_hien: nguoi,
      nguoi_giam_sat: nguoi === bc.quan_ly ? null : bc.quan_ly,
      cho,
      so_ngay_buoc: soNgay,
      cong_doan_kpi: b.cong_doan_kpi,
      checklist: tach_checklist(b.checklist ?? []),
    };
  });
}

/** Việc đã hủy không tính; không có việc thì 100 nếu dự án Hoàn thành, không thì 0. */
export function tien_do_du_an(
  trang_thai_du_an: string | null,
  trang_thai_viec: readonly (string | null)[],
): number {
  const tinh = trang_thai_viec.filter((t) => t !== 'huy');
  if (!tinh.length) return trang_thai_du_an === 'hoan_thanh' ? 100 : 0;
  return Math.round((tinh.filter((t) => t === 'hoan_thanh').length * 100) / tinh.length);
}

/** `da_save_`: hoàn thành khi còn việc mở phải xác nhận rõ. */
export function kiem_hoan_thanh_du_an(
  trang_thai_viec: readonly (string | null)[],
  bo_qua_viec_mo: boolean,
): void {
  const mo = trang_thai_viec.filter((t) => !cong_viec_da_dong(t)).length;
  if (mo && !bo_qua_viec_mo) {
    throw new LoiNghiepVu(
      'con_viec_mo',
      `Dự án còn ${mo} việc chưa xong. Hoàn thành hoặc hủy các việc đó, hoặc xác nhận đóng dự án.`,
    );
  }
}

/** `DA_CK_SAP`: còn từ 3 ngày làm việc trở xuống là sắp đến hạn cam kết. */
export const CAM_KET_SAP_NGAY = 3;

/** `tg_workLeft_`: số ngày làm việc từ hôm nay đến `han` (âm = đã qua). */
export function so_ngay_lam_viec_con_lai(
  han: string,
  hom_nay: string,
  ngay_le: ReadonlySet<string>,
): number {
  if (han === hom_nay) return 0;
  const dau = han > hom_nay ? 1 : -1;
  let a = dau > 0 ? hom_nay : han;
  const b = dau > 0 ? han : hom_nay;
  let n = 0;
  for (let g = 0; a < b && g < 2000; g++) {
    a = cong_ngay(a, 1);
    if (la_ngay_lam_viec(a, ngay_le)) n++;
  }
  return n ? dau * n : 0;
}

/** `da_view_` (v3.12.7): cảnh báo hạn cam kết; dự án đã đóng hoặc không cam kết thì không cảnh báo. */
export function canh_bao_cam_ket(p: {
  han_cam_ket: string | null;
  trang_thai: string | null;
  hom_nay: string;
  ngay_le: ReadonlySet<string>;
}): { tre_cam_ket: boolean; sap_cam_ket: boolean; ck_con_lai: number | null } {
  if (!p.han_cam_ket || cong_viec_da_dong(p.trang_thai)) {
    return { tre_cam_ket: false, sap_cam_ket: false, ck_con_lai: null };
  }
  const con = so_ngay_lam_viec_con_lai(p.han_cam_ket, p.hom_nay, p.ngay_le);
  const tre = p.han_cam_ket < p.hom_nay;
  return { tre_cam_ket: tre, sap_cam_ket: !tre && con <= CAM_KET_SAP_NGAY, ck_con_lai: con };
}
