/** Sheet Excel của màn đối tác, hoa hồng. */
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import type { TrangTinh } from '../../lib/xlsx';

export function bangXuatDoiTac(d: S['PartnerList']): TrangTinh {
  return bangPhang(
    'Đối tác',
    ['Mã', 'Tên', 'MST', 'SĐT', 'Đầu kỳ', 'Phát sinh', 'Đã trả', 'Còn phải trả', 'HH còn thu'],
    d.rows.map((r) => [
      r.code,
      r.ten_dt,
      r.mst,
      r.sdt,
      r.dau_ky,
      r.phat_sinh,
      r.da_tra,
      r.con_lai,
      r.hh_con_lai,
    ]),
    [
      'Tổng',
      null,
      null,
      null,
      d.tong.dau_ky,
      d.tong.phat_sinh,
      d.tong.da_tra,
      d.tong.con_lai,
      d.tong.hh_con_lai,
    ],
  );
}

/** Bảng đối chiếu gửi đối tác: số dư, dòng đơn và phiếu chi trả trong kỳ đang xem. */
export function trangXuatDoiChieu(d: S['PartnerDetail']): TrangTinh[] {
  const c = d.cong_no;
  return [
    bangPhang(
      'Số dư',
      ['Đầu kỳ', 'Phát sinh', 'Đã trả', 'Còn phải trả'],
      [[c.dau_ky, c.phat_sinh, c.da_tra, c.con_lai]],
    ),
    bangPhang(
      'Dòng đơn',
      ['Đơn', 'Ngày', 'Khách', 'Dịch vụ', 'Số lượng', 'Đơn giá nhập', 'Tiền nhập'],
      d.dong.map((l) => [
        l.don,
        ngay(l.ngay),
        l.ten_khach,
        l.ten_dv,
        l.so_luong,
        l.don_gia_nhap,
        l.thanh_tien_nhap,
      ]),
    ),
    bangPhang(
      'Phiếu',
      ['Mã', 'Loại', 'Ngày', 'Số tiền', 'Ghi chú'],
      d.phieu.map((p) => [p.code, nhan('LOAI_TC', p.loai), ngay(p.ngay), p.so_tien, p.ghi_chu]),
    ),
  ];
}
