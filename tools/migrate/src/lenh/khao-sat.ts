/**
 * Cột dẫn xuất của `crm.khao_sat` (sheet `KhaoSat`, K28). Token cũ "chuỗi|hạn" chỉ giữ hạn; link đã gửi
 * không còn dùng được. Phiếu "HỆ THỐNG" là phiếu tự gửi (`tu_dong`), là thứ chặn hệ mới gửi lại.
 */
import type { Dong } from '../io.js';
import { chuan_ngay } from '../chuan-hoa.js';
import type { BanGhi } from './cong-no.js';

export function chuyen_khao_sat(ban_ghi: BanGhi, dong: Dong, da_tu_dong: Set<string>): void {
  const han =
    String(dong.Token ?? '')
      .split('|')[1]
      ?.trim() ?? '';
  const h = han ? chuan_ngay(han) : null;
  ban_ghi.het_han = h?.gia_tri ?? null;
  const trong = (v: unknown, tu: number, den: number) => {
    const n = v === null || v === undefined || v === '' ? NaN : Number(v);
    return Number.isInteger(n) && n >= tu && n <= den ? n : null;
  };
  ban_ghi.diem = trong(ban_ghi.diem, 1, 5);
  ban_ghi.nps = trong(ban_ghi.nps, 0, 10);
  ban_ghi.tieu_chi ??= {};
  ban_ghi.trang_thai ??= ban_ghi.diem === null ? 'cho_tra_loi' : 'da_tra_loi';
  // Một phiếu tự động cho mỗi (khách, loại, nguồn): dòng trùng của hệ cũ giữ lại như phiếu thường.
  const khoa = [ban_ghi.khach_hang_id, ban_ghi.loai, ban_ghi.nguon ?? ''].join('|');
  const he_thong =
    String(dong.NguoiGui ?? '')
      .normalize('NFC')
      .trim() === 'HỆ THỐNG';
  ban_ghi.tu_dong = he_thong && !da_tu_dong.has(khoa);
  if (ban_ghi.tu_dong) da_tu_dong.add(khoa);
  // Chỉ mục duy nhất so `nguon` đúng giá trị: phiếu không nguồn ghi chuỗi rỗng như hệ mới.
  ban_ghi.nguon ??= '';
}
