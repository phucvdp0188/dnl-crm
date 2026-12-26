/**
 * Quyền trên thẻ KPI, P3 của dự án (chủ dự án chốt 2026-12-26, ADR-004 bổ sung S107; hệ cũ không có):
 * số tiền theo người chỉ cho người xem được lương người đó; người có phần trên dự án không tự sửa đầu vào
 * lương của mình. Ai nhận khoản nào theo `tinh_thu_lao_cong_doan` và `du_an_3p`.
 */
import { duoc_xem_phieu, type NguoiThaoTacKpi } from './kpi-chot.js';
import { du_an_3p, type DongCauHinh3P } from './luong-3p.js';
import {
  cong_doan_viec,
  ho_so_kpi,
  type DonGiaCongDoan,
  type DuLieuThuLao,
  type HoSoKpi,
} from './thu-lao-cong-doan.js';

/** Người nhận tiền của một hồ sơ công đoạn: bốn công đoạn, và up-sell. */
export function nguoi_nhan_ho_so(f: Pick<HoSoKpi, 'chu' | 'cong_doan' | 'nguoi_lap_don'>): {
  cong_doan: [string, string, string, string];
  up_sell: string;
} {
  const lam = (i: number) => f.cong_doan[i]?.nguoi || f.chu;
  return { cong_doan: [lam(0), lam(1), lam(2), f.chu], up_sell: f.nguoi_lap_don || f.chu };
}

/** Số tiền của `nguoi`, hoặc `null` khi người gọi không xem được lương người đó. */
export const tien_duoc_xem = (u: NguoiThaoTacKpi, nguoi: string, tien: number): number | null =>
  duoc_xem_phieu(u, nguoi) ? tien : null;

/** Người này được hưởng (hoặc đang được ghi để hưởng) khoản nào trên dự án không. */
export function co_phan_luong(
  dl: DuLieuThuLao,
  don_gia: readonly DonGiaCongDoan[],
  rows: readonly DongCauHinh3P[],
  ma_da: string,
  nguoi: string,
): boolean {
  const d = dl.du_an.find((x) => x.code === ma_da);
  if (!d) return false;
  if ([d.phu_trach_hs, d.thanh_vien_ph, d.nguoi_chot].includes(nguoi)) return true;
  if ((d.chia_p3 ?? '').split(/[;,\n]/).some((x) => x.split('=')[0]!.trim() === nguoi)) return true;

  const p3 = du_an_3p(dl, rows).du_an.find((x) => x.ma_da === ma_da);
  if (p3 && (p3.chinh === nguoi || p3.chot === nguoi || Object.hasOwn(p3.chia, nguoi))) return true;

  const f = ho_so_kpi(dl, don_gia).find((x) => x.ma_da === ma_da);
  if (!f) return false;
  const nhan = nguoi_nhan_ho_so(f);
  // Người được giao bước công đoạn chưa xong cũng sẽ nhận tiền bước đó.
  const duoc_giao = dl.viec.some(
    (c) =>
      c.ma_du_an === ma_da &&
      c.trang_thai !== 'huy' &&
      c.nguoi_thuc_hien === nguoi &&
      cong_doan_viec(c) > 0,
  );
  return (
    duoc_giao ||
    f.chu === nguoi ||
    nhan.cong_doan.includes(nguoi) ||
    (f.up_sell.length > 0 && nhan.up_sell === nguoi)
  );
}
