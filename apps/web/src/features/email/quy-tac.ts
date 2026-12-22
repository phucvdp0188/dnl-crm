/** Nhãn và quy tắc hiển thị của màn Cài đặt → Email. */
import type { S } from '../../lib/kieu';

export const CHE_DO: Record<S['EmailStatus']['che_do'], string> = {
  tat: 'Đang tắt',
  gia: 'Hộp thư giả (không gửi ra ngoài)',
  danh_sach: 'Chỉ gửi tới danh sách cho phép',
  that: 'Gửi thật',
};

const LOI_THU: Record<string, string> = {
  dia_chi_sai: 'Địa chỉ không hợp lệ.',
  bo_qua: 'Địa chỉ ngoài danh sách cho phép, hàng rào đã bỏ qua.',
  het_han_muc: 'Đã hết hạn mức gửi hôm nay.',
};

export type KetQuaThu = { tot: true; cau: string } | { tot: false; cau: string };

export function ketQuaThu(r: S['EmailTestResult']): KetQuaThu {
  if (!r.ok) {
    const ma = r.loi ?? 'khong_ro';
    return { tot: false, cau: LOI_THU[ma] ?? `Không gửi được thư thử (mã ${ma}).` };
  }
  if (r.gia) return { tot: true, cau: 'Hộp thư giả đã nhận thư thử, không gửi gì ra ngoài.' };
  if (r.chuyen_huong) {
    return { tot: true, cau: 'Đã gửi thư thử, hàng rào chuyển hướng tới địa chỉ thử.' };
  }
  return { tot: true, cau: 'Đã gửi thư thử.' };
}

/** Ô dự trữ: số nguyên 0–10000 như API; sai thì null. */
export function docDuTru(nhap: string): number | null {
  const s = nhap.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n <= 10_000 ? n : null;
}
