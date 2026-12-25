/** Sheet Excel của sổ thu chi và lãi lỗ. */
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import type { O, TrangTinh } from '../../lib/xlsx';
import { bangKetQua, thangNam, type DongSoSanh } from './quy-tac';

export function bangXuatThuChi(rows: S['CashEntryRow'][]): TrangTinh {
  return bangPhang(
    'Sổ thu chi',
    [
      'Mã',
      'Ngày',
      'Loại',
      'Số tiền',
      'Hình thức',
      'Đối tượng',
      'Tên đối tượng',
      'Khoản mục',
      'Chứng từ gốc',
      'Đơn',
      'Nội dung',
      'Người lập',
    ],
    rows.map((r) => [
      r.code,
      ngay(r.ngay_tt),
      nhan('LOAI_TC', r.loai),
      { v: r.so_tien, tien: true },
      r.hinh_thuc ? nhan('HINH_THUC_TT', r.hinh_thuc) : null,
      nhan('DOI_TUONG_TC', r.doi_tuong),
      r.ten_doi_tuong,
      r.khoan_muc,
      r.nhan_nguon,
      r.ma_don,
      r.ghi_chu,
      r.ten_nguoi_thu,
    ]),
  );
}

const so = (v: number, dam?: boolean): O => ({ v, tien: true, dam });

export function trangXuatLaiLo(d: S['ProfitLoss']): TrangTinh[] {
  const b = bangKetQua(d);
  const dong = (ds: DongSoSanh[]) =>
    ds.map((r): O[] => [
      { v: r.ten, dam: r.dam },
      so(r.ky, r.dam),
      so(r.so_sanh, r.dam),
      so(r.ky - r.so_sanh, r.dam),
    ]);
  const theoThang = (ten: string, khoa: keyof S['ProfitLossTotals']): O[] => [
    { v: ten, dam: true },
    ...d.theo_thang.map((t) => so(t[khoa], true)),
    so(d.tong[khoa], true),
  ];
  const muc = (ds: S['ProfitLossLine'][]) =>
    ds.map((l): O[] => [l.ten, ...l.thang.map((v) => so(v)), so(l.tong)]);
  return [
    bangPhang(
      'Tổng hợp',
      ['Chỉ tiêu', 'Kỳ này', 'Kỳ so sánh', 'Chênh lệch'],
      [
        ...dong(b.doanh_thu.slice(0, -1)),
        ...dong(b.ket_qua.slice(0, 5)),
        ...dong(b.chi_phi.slice(0, -1)),
        ...dong(b.ket_qua.slice(5)),
        ...dong(b.dong_tien),
      ],
    ),
    bangPhang(
      'Theo tháng',
      ['Chỉ tiêu', ...d.thang.map(thangNam), 'Tổng'],
      [
        ...muc(d.doanh_thu),
        theoThang('Doanh thu', 'dt'),
        theoThang('Giảm trừ', 'giam'),
        theoThang('Doanh thu thuần', 'thuan'),
        theoThang('Giá vốn', 'gv'),
        theoThang('Lãi gộp', 'gop'),
        ...muc(d.chi_phi),
        theoThang('Chi phí', 'cp'),
        theoThang('Lãi (lỗ)', 'ln'),
        theoThang('Tiền thu', 'thu'),
        theoThang('Tiền chi', 'chi'),
      ],
    ),
  ];
}
