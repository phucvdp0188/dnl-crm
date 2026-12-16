import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import { coNhanCamKet } from './quy-tac';

/** Cùng cột với bảng trên màn, tiến độ tách cột; dòng cuối đếm số dự án và cộng doanh thu. */
export function bangXuatDuAn(rows: S['ProjectListItem'][]) {
  return bangPhang(
    'Dự án',
    [
      'Mã',
      'Dự án',
      'Khách',
      'Quản lý',
      'Hạn',
      'Hạn cam kết',
      'Cảnh báo cam kết',
      'Doanh thu',
      'Trạng thái',
      'Việc xong',
      'Số việc',
      'Việc quá hạn',
    ],
    rows.map((r) => [
      r.code,
      r.ten_da ?? r.code,
      r.ten_khach_hang ?? '—',
      r.ten_quan_ly ?? '—',
      ngay(r.han_hoan_thanh),
      ngay(r.han_cam_ket),
      coNhanCamKet(r)?.nhan ?? '',
      r.gia_tri ?? '',
      nhan('TT_DA', r.trang_thai),
      r.viec_xong,
      r.so_viec,
      r.viec_qua_han,
    ]),
    [
      { v: 'Số dự án', dam: true },
      { v: rows.length, dam: true },
      '',
      '',
      '',
      '',
      '',
      { v: rows.reduce((s, r) => s + (r.gia_tri ?? 0), 0), dam: true },
    ],
  );
}
