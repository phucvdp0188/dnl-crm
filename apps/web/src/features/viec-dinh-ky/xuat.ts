/** Excel của Lịch nghĩa vụ: cùng dòng với màn hình đang xem. Ngày là chuỗi `dd/MM/yyyy` như trên màn. */
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import type { O, TrangTinh } from '../../lib/xlsx';
import { lyDoHan, ngayThang, type HanViec } from './quy-tac';

type Dong = S['ComplianceCalendar']['rows'][number];

const THANG = Array.from({ length: 12 }, (_, i) => i + 1);

const raSoat = (r: Dong) =>
  r.ngay_ra_soat
    ? `Đã rà ${ngay(r.ngay_ra_soat)}${r.ten_nguoi_ra_soat ? ` · ${r.ten_nguoi_ra_soat}` : ''}`
    : 'Chưa rà soát';

const dongCuoi = (ten: string, so: number): O[] => [
  { v: ten, dam: true },
  { v: so, dam: true },
];

/**
 * Bảng năm: một dòng mỗi việc, cột T1…T12 như bản cũ (`AppBangViec.html:exportX`), theo tháng của hạn đã
 * lùi. Hạn lùi sang năm khác ghi đủ năm để không lẫn với tháng 1 của năm đang xem.
 */
export function bangXuatLichNam(nam: number, rows: Dong[]): TrangTinh {
  return bangPhang(
    `Lịch ${nam}`,
    [
      'Mã',
      'Loại',
      'Mảng',
      'Công việc',
      'Chu kỳ',
      'Áp dụng cho',
      'Văn bản căn cứ',
      ...THANG.map((t) => `T${t}`),
      'Hướng dẫn',
      'Rà soát',
    ],
    rows.map((r) => [
      r.code,
      nhan('LOAI_LICH', r.loai),
      r.mang ? nhan('MANG_LICH', r.mang) : '',
      r.ten_viec,
      nhan('CHU_KY_LICH', r.chu_ky),
      r.ap_dung ?? '',
      r.can_cu ?? '',
      ...THANG.map((t) =>
        r.han
          .filter((h) => Number(h.han.slice(5, 7)) === t)
          .map((h) => (Number(h.han.slice(0, 4)) === nam ? ngayThang(h.han) : ngay(h.han)))
          .join(', '),
      ),
      r.huong_dan ?? '',
      raSoat(r),
    ]),
    dongCuoi('Số việc', rows.length),
  );
}

/** "Theo tháng" và "Sắp đến hạn": một dòng mỗi hạn, đúng thứ tự trên màn. */
export function bangXuatHan(
  ds: HanViec[],
  ngayLe: ReadonlySet<string>,
  tenLe: ReadonlyMap<string, string>,
): TrangTinh {
  return bangPhang(
    'Hạn',
    ['Hạn áp dụng', 'Hạn gốc', 'Lý do', 'Mã', 'Việc', 'Loại', 'Văn bản căn cứ', 'Rà soát'],
    ds.map((x) => [
      ngay(x.han),
      ngay(x.goc),
      lyDoHan(x, ngayLe, tenLe) ?? '',
      x.viec.code,
      x.viec.ten_viec,
      nhan('LOAI_LICH', x.viec.loai),
      x.viec.can_cu ?? '',
      raSoat(x.viec),
    ]),
    dongCuoi('Số hạn', ds.length),
  );
}
