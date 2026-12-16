import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';

/** Cùng cột với bảng trên màn (`bang.tsx`), thêm cột Mã và Quá hạn. */
export function bangXuatViec(rows: S['TaskListItem'][]) {
  return bangPhang(
    'Công việc',
    ['Mã', 'Việc', 'Khách', 'Người làm', 'Hạn', 'Quá hạn', 'Đầu mục', 'Trạng thái'],
    rows.map((r) => [
      r.code,
      r.tieu_de ?? r.code,
      r.ten_khach_hang ?? '—',
      r.ten_nguoi_thuc_hien ?? '—',
      ngay(r.han_xu_ly),
      r.qua_han ? 'Quá hạn' : '',
      r.checklist_tong ? `${r.checklist_xong}/${r.checklist_tong}` : '',
      nhan('TT_CV', r.trang_thai),
    ]),
    [
      { v: 'Số việc', dam: true },
      { v: rows.length, dam: true },
    ],
  );
}
