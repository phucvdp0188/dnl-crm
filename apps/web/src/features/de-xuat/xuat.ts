/** Sheet Excel của danh sách đề xuất. */
import { ngay, thoiDiem } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import type { TrangTinh } from '../../lib/xlsx';
import { bangPhang } from '../../lib/xuat';
import { TRANG_THAI } from './quy-tac';

export function bangXuatDeXuat(rows: S['InternalRequestSummary'][]): TrangTinh {
  return bangPhang(
    'Đề xuất',
    [
      'Mã',
      'Đề xuất',
      'Loại',
      'Người đề xuất',
      'Ngày gửi',
      'Số tiền',
      'Khách hàng',
      'Từ ngày',
      'Đến ngày',
      'Trạng thái',
      'Đang chờ',
      'Kết thúc',
    ],
    rows.map((r) => [
      r.code,
      r.tieu_de,
      r.ten_loai,
      r.ten_nguoi_tao,
      thoiDiem(r.ngay_gui),
      r.so_tien === null ? null : { v: r.so_tien, tien: true },
      r.ten_khach,
      r.tu_ngay ? ngay(r.tu_ngay) : null,
      r.den_ngay ? ngay(r.den_ngay) : null,
      TRANG_THAI[r.trang_thai].nhan,
      r.ten_nguoi_duyet.join(', ') || null,
      r.ngay_xong ? thoiDiem(r.ngay_xong) : null,
    ]),
  );
}
