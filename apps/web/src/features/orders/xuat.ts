import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';

export function tongDon(rows: Pick<S['OrderListItem'], 'tong_tien' | 'con_lai'>[]) {
  return {
    tong_tien: rows.reduce((n, r) => n + (r.tong_tien ?? 0), 0),
    con_lai: rows.reduce((n, r) => n + (r.con_lai ?? 0), 0),
  };
}

/** Cùng cột với bảng trên màn (`index.tsx`), tiền là số thật; dòng cuối là tổng của đúng các dòng xuất. */
export function bangXuatDon(rows: S['OrderListItem'][]) {
  const t = tongDon(rows);
  return bangPhang(
    'Đơn hàng',
    ['Mã', 'Khách', 'Ngày', 'Trạng thái', 'Thanh toán', 'Tổng tiền', 'Còn lại'],
    rows.map((r) => [
      r.code,
      r.ten_khach_hang ?? '—',
      ngay(r.ngay_dang_ky),
      nhan('TT_DON', r.trang_thai),
      nhan('TT_TT_DON', r.trang_thai_tt),
      { v: r.tong_tien, tien: true },
      { v: r.con_lai, tien: true },
    ]),
    [
      { v: `Tổng (${rows.length} đơn)`, dam: true },
      '',
      '',
      '',
      '',
      { v: t.tong_tien, tien: true, dam: true },
      { v: t.con_lai, tien: true, dam: true },
    ],
  );
}
