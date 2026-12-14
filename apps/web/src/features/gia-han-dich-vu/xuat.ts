import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import { chuConLai, LOAI_GIA_HAN } from './quy-tac';

/** Cùng cột với bảng "Sắp đến hạn", thêm thông tin liên hệ khách để gọi. SĐT, MST, serial giữ dạng chuỗi. */
export function bangXuatGiaHan(rows: S['RenewalItem'][]) {
  return bangPhang(
    'Sắp đến hạn',
    [
      'Loại',
      'Mã',
      'Mã khách',
      'Khách',
      'MST',
      'Người liên hệ',
      'Số điện thoại',
      'Email',
      'Dịch vụ',
      'Serial',
      'Hết hạn',
      'Còn lại',
      'Liên hệ',
      'NV phụ trách',
    ],
    rows.map((r) => [
      LOAI_GIA_HAN.find((l) => l.ma === r.loai)?.nhan ?? r.loai,
      r.code,
      r.khach_hang_code ?? '',
      r.ten_khach_hang ?? '',
      r.mst ?? '',
      r.nguoi_lien_he ?? '',
      r.sdt ?? '',
      r.email ?? '',
      r.ten_dv ?? '',
      r.so_serial ?? '',
      ngay(r.den_ngay),
      chuConLai(r.con_lai),
      nhan('TT_LH', r.trang_thai_lh),
      r.ten_nv_phu_trach ?? '',
    ]),
  );
}
