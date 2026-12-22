import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import { TRANG_THAI_CN, TUOI_NO, traThua } from './quy-tac';

type Dong = S['Receivable'];
type Tong = S['ReceivablePage']['tong'];

export const tongCongNo = (rows: Dong[]): NonNullable<Tong> => ({
  so_dong: rows.length,
  tong_tien: rows.reduce((n, r) => n + r.tong_tien, 0),
  da_thu: rows.reduce((n, r) => n + r.da_thu, 0),
  giam_tru: rows.reduce((n, r) => n + r.giam_tru, 0),
  con_lai: rows.reduce((n, r) => n + r.con_lai, 0),
});

export const LOI_LECH_TONG =
  'Dữ liệu vừa thay đổi trong lúc xuất nên số dòng hoặc tổng không còn khớp màn hình. Bấm Xuất Excel lại.';

/** Số dòng và tổng các dòng đã lấy phải bằng `tong` máy chủ trả cho cùng bộ lọc (số trên màn hình). */
export function khopTong(rows: Dong[], tong: Tong | undefined): boolean {
  if (!tong) return false;
  const t = tongCongNo(rows);
  return (
    t.so_dong === tong.so_dong &&
    t.tong_tien === tong.tong_tien &&
    t.da_thu === tong.da_thu &&
    t.giam_tru === tong.giam_tru &&
    t.con_lai === tong.con_lai
  );
}

/** Cùng cột với bảng trên màn (`index.tsx`); dòng cuối là số tổng của bộ lọc. */
export function bangXuatCongNo(rows: Dong[]) {
  const t = tongCongNo(rows);
  const tien = (v: number, dam = false) => ({ v, tien: true, dam });
  return bangPhang(
    'Công nợ',
    [
      'Mã',
      'Mã khách',
      'Khách',
      'Dịch vụ',
      'Kỳ',
      'Tổng tiền',
      'Đã thu',
      'Giảm trừ',
      'Còn lại',
      'Hạn TT',
      'Tuổi nợ',
      'Trạng thái',
    ],
    rows.map((r) => [
      r.code,
      r.ma_khach_hang ?? '',
      r.ten_khach_hang ?? r.ma_khach_hang ?? '—',
      r.ma_dv ?? '—',
      r.ky,
      tien(r.tong_tien),
      tien(r.da_thu),
      tien(r.giam_tru),
      tien(r.con_lai),
      ngay(r.han_hieu_luc),
      r.tuoi_no && r.con_lai > 0 ? TUOI_NO[r.tuoi_no] : '—',
      `${TRANG_THAI_CN[r.trang_thai]}${traThua(r) ? ' · Khách trả thừa' : ''}`,
    ]),
    [
      { v: `Tổng (${t.so_dong} dòng)`, dam: true },
      '',
      '',
      '',
      '',
      tien(t.tong_tien, true),
      tien(t.da_thu, true),
      tien(t.giam_tru, true),
      tien(t.con_lai, true),
    ],
  );
}

/** Cùng cột với tab Phiếu thu. Người bị giới hạn mảng không có tổng từ máy chủ nên cộng từ các dòng. */
export function bangXuatPhieuThu(rows: S['Receipt'][]) {
  return bangPhang(
    'Phiếu thu',
    [
      'Mã',
      'Ngày thu',
      'Mã khách',
      'Khách',
      'Số tiền',
      'Hình thức',
      'Người thu',
      'Phân bổ',
      'Ghi chú',
    ],
    rows.map((r) => [
      r.code,
      ngay(r.ngay_tt),
      r.ma_khach_hang ?? '',
      r.ten_khach_hang ?? '—',
      { v: r.so_tien, tien: true },
      nhan('HINH_THUC_TT', r.hinh_thuc),
      r.ten_nguoi_thu ?? '—',
      r.phan_bo.map((p) => `${p.code}${p.ky ? ` (${p.ky})` : ''}: ${p.so_tien}`).join('; '),
      r.ghi_chu ?? '',
    ]),
    [
      { v: `Tổng (${rows.length} phiếu)`, dam: true },
      '',
      '',
      '',
      { v: rows.reduce((n, r) => n + r.so_tien, 0), tien: true, dam: true },
    ],
  );
}

export function bangXuatHoaDon(rows: S['OutputInvoiceItem'][]) {
  return bangPhang(
    'Hóa đơn đầu ra',
    [
      'Loại',
      'Mã',
      'Mã khách',
      'Khách',
      'Diễn giải',
      'Kỳ',
      'Tổng tiền',
      'Đã thu',
      'Còn lại',
      'Số hóa đơn',
      'Ngày hóa đơn',
    ],
    rows.map((r) => [
      r.loai === 'CN' ? 'Công nợ' : 'Đơn hàng',
      r.code,
      r.ma_khach_hang ?? '',
      r.ten_khach_hang ?? '—',
      r.dien_giai,
      r.ky ?? '',
      { v: r.tong_tien, tien: true },
      { v: r.da_thu, tien: true },
      { v: r.con_lai, tien: true },
      r.so_hd ?? '',
      r.ngay_hd ? ngay(r.ngay_hd) : '',
    ]),
  );
}
