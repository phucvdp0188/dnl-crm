import type { S } from '../../lib/kieu';
import type { O, TrangTinh } from '../../lib/xlsx';
import { chiTietO, diemSo, LOAI_KHACH, locMaTran, nhanO, tenKy, type LocMaTran } from './quy-tac';

type BangThang = S['WorkBoard'];

/**
 * Hai sheet của Bảng việc đang xem. "Ma trận" là đúng các khách qua bộ lọc đang chọn
 * (`locMaTran`, cùng hàm với màn hình) và đúng các cột hiện trên màn; dòng 2 là số xong/tổng của cả bảng
 * như trên đầu cột. Dữ liệu là dữ liệu API đã trả cho người đang xem, không gọi thêm.
 */
export function bangXuatBangViec(d: BangThang, loc: LocMaTran): TrangTinh[] {
  const hang = locMaTran(d.hang, loc);
  const cot = d.nhom.flatMap((g) => d.cot.filter((c) => c.nhom === g.id).map((c) => ({ g, c })));
  const dam = (v: string): O => ({ v, dam: true });
  const ma_tran: O[][] = [
    [
      dam('Khách hàng'),
      dam('Mã khách'),
      dam('Xong/Tổng'),
      ...cot.map(({ g, c }) => dam(`${g.ten} · ${c.ten}`)),
    ],
    [
      dam('Cả bảng (xong/tổng)'),
      '',
      '',
      ...cot.map(({ c }) => `${d.tong_cot[c.id]?.xong ?? 0}/${d.tong_cot[c.id]?.tong ?? 0}`),
    ],
    ...hang.map((h): O[] => [
      h.ten_khach_hang,
      h.ma_khach_hang ?? '',
      `${h.xong}/${h.tong}`,
      ...cot.map(({ c }) => {
        const o = h.o[c.id];
        if (!o || o.st === 'na') return '—';
        return [nhanO(o), ...chiTietO(o)].join(' · ');
      }),
    ]),
  ];
  const dangLoc = !!(loc.q || loc.st || loc.loai);
  const t = d.tong;
  const diem = d.diem;
  const tong_hop: O[][] = [
    [dam('Tháng'), tenKy(d.ky)],
    [dam('Nhân viên'), d.ten_nhan_vien ?? ''],
    [dam('Số khách trong file'), dangLoc ? `${hang.length}/${d.hang.length}` : d.hang.length],
    ...(dangLoc
      ? [
          [
            dam('Bộ lọc ma trận'),
            [
              loc.q ? `Tìm "${loc.q}"` : '',
              loc.st ? `Trạng thái ô: ${loc.st}` : '',
              loc.loai
                ? `Loại khách: ${LOAI_KHACH[loc.loai as keyof typeof LOAI_KHACH] ?? loc.loai}`
                : '',
            ]
              .filter(Boolean)
              .join('; '),
          ] as O[],
        ]
      : []),
    [],
    [dam('Đầu việc'), t.viec],
    [dam('Đã xong'), t.xong],
    [dam('Xong đúng hạn'), t.dung_han],
    [dam('Đang làm'), t.dang_lam],
    [dam('Quá hạn'), t.qua_han],
    [dam('Tỷ lệ đúng hạn'), t.ty_le === null ? '—' : `${t.ty_le}%`],
    [],
    [dam('Điểm tháng'), diemSo(diem.diem)],
    [dam('Xếp loại'), diem.xep_loai ?? '—'],
    [dam('Tình trạng điểm'), diem.tam_tinh ? 'Tạm tính' : 'Đã chốt'],
    [],
    [dam('Nhóm việc'), dam('Trọng số'), dam('Xong'), dam('Tổng'), dam('Trễ'), dam('Điểm')],
    ...diem.nhom.map((g): O[] => [g.ten, diemSo(g.w_thuc), g.xong, g.tong, g.fail, diemSo(g.diem)]),
  ];
  return [
    { ten: `Ma trận ${tenKy(d.ky).replace('/', '-')}`, hang: ma_tran, coDinhHang: 2, coDinhCot: 1 },
    { ten: 'Tổng hợp', hang: tong_hop },
  ];
}
