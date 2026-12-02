/** Màu huy hiệu theo trạng thái. Thuần, nhận mã enum đã đổi nhãn tiếng Việt từ API. */
type Mau = 'ok' | 'warn' | 'bad' | 'pri';

export function mauCongViec(trang_thai: string | null, qua_han?: boolean | null): Mau {
  if (trang_thai === 'hoan_thanh') return 'ok';
  if (trang_thai === 'huy') return 'bad';
  if (qua_han) return 'bad';
  if (trang_thai === 'cho_khach_bo_sung' || trang_thai === 'cho_duyet') return 'warn';
  return 'pri';
}
