/** Bảng Excel của bốn tab PMKT: đúng các dòng đang lọc trên màn hình. */
import { ngay, nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import { bangPhang } from '../../lib/xuat';
import type { TrangTinh } from '../../lib/xlsx';
import { O_THANG, tenKy } from '../bang-viec/quy-tac';
import { CUOI_NAM, demCo, NGUON_HAN, PHAN_QUYEN } from './quy-tac';

const nhanO = (o: S['AccountingCell']) => `${O_THANG[o.st].nhan}${o.tre ? ' (gửi trễ)' : ''}`;

export function bangThang(ky: string, rows: readonly S['AccountingEntryRow'][]): TrangTinh {
  return bangPhang(
    `Tháng ${ky}`,
    [
      'Mã khách',
      'Khách hàng',
      'MST',
      'Phụ trách',
      'Trạng thái',
      'Hạn',
      'Chứng từ',
      'Còn thiếu',
      'HĐ đầu vào',
      'HĐ đầu ra',
      'Tiến độ',
      'Đối chiếu TK',
      'Ngày khóa',
      'Người khóa',
      'Lý do mở khóa',
    ],
    rows.map((r) => [
      r.ma_khach_hang,
      r.ten_khach_hang,
      r.mst ?? '',
      r.ten_nhan_vien ?? '',
      nhanO(r.o),
      r.o.han ? ngay(r.o.han) : '',
      `${r.chung_tu.da_nhan}/${r.chung_tu.tong}`,
      r.chung_tu.thieu.join(', '),
      r.hoa_don?.dau_vao ?? '',
      r.hoa_don?.dau_ra ?? '',
      demCo(r.tien_do),
      demCo(r.doi_chieu),
      r.khoa?.ngay ? ngay(r.khoa.ngay) : '',
      r.khoa?.ten_nguoi_khoa ?? '',
      r.ly_do_mo ?? '',
    ]),
  );
}

const cuoiNam = (x: { st: 'done' | 'over' | 'doing' } | null) => (x ? CUOI_NAM[x.st] : '');

export function bangNam(nam: number, rows: readonly S['AccountingYearRow'][]): TrangTinh {
  return bangPhang(
    `Năm ${nam}`,
    [
      'Mã khách',
      'Khách hàng',
      'Phụ trách',
      ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`),
      'Đúng hạn',
      'Trễ',
      'Trả lại',
      'Tồn',
      'Khóa đến',
      'Kết xuất',
      'BCTC',
      'QT TNDN',
      'QT TNCN',
    ],
    rows.map((r) => [
      r.ma_khach_hang,
      r.ten_khach_hang,
      r.ten_nv_phu_trach ?? '',
      ...r.thang.map((o) => (o.st === 'none' ? '' : nhanO(o))),
      r.tong.dung,
      r.tong.tre,
      r.tong.tra_lai,
      r.tong.ton,
      r.khoa_den ? tenKy(r.khoa_den) : '',
      cuoiNam(r.cuoi_nam.ket_xuat),
      cuoiNam(r.cuoi_nam.bctc),
      cuoiNam(r.cuoi_nam.tndn),
      cuoiNam(r.cuoi_nam.tncn),
    ]),
  );
}

export function bangNhanVien(ky: string, rows: readonly S['AccountingStaffRow'][]): TrangTinh {
  return bangPhang(
    `Nhân viên ${ky}`,
    [
      'Nhân viên',
      'Số khách',
      'Số hóa đơn',
      'Số việc',
      'Đã xong',
      'Đúng hạn',
      'Trễ',
      'Trả lại',
      'Tồn',
      'Chờ khóa',
      'Đã khóa',
      'Tỷ lệ đúng hạn (%)',
    ],
    rows.map((r) => [
      r.ten_nhan_vien ?? '',
      r.so_khach,
      r.so_hoa_don,
      r.so_viec,
      r.xong,
      r.dung,
      r.tre,
      r.tra_lai,
      r.ton,
      r.cho_khoa,
      r.da_khoa,
      r.ty_le ?? '',
    ]),
  );
}

export function bangPhanMem(rows: readonly S['AccountingSoftwareRow'][]): TrangTinh {
  return bangPhang(
    'Phần mềm',
    [
      'Mã khách',
      'Khách hàng',
      'MST',
      'Phụ trách',
      'Phần mềm',
      'Hình thức',
      'CSDL',
      'Hạn bản quyền',
      'Nguồn hạn',
      ...PHAN_QUYEN.map((p) => p.nhan),
      'Ngày sao lưu',
      'Chế độ kế toán',
      'Tài khoản sử dụng',
      'Tài khoản đối chiếu',
      'Cảnh báo',
      'Ghi chú',
    ],
    rows.map((r) => {
      const t = r.thong_tin;
      return [
        r.ma_khach_hang,
        r.ten_khach_hang,
        r.mst ?? '',
        r.ten_nv_phu_trach ?? '',
        t?.phan_mem ? nhan('PHAN_MEM_KT', t.phan_mem) : '',
        t?.hinh_thuc ? nhan('HINH_THUC_PM', t.hinh_thuc) : '',
        t?.ten_csdl ?? '',
        r.han_ban_quyen_hieu_luc ? ngay(r.han_ban_quyen_hieu_luc) : '',
        NGUON_HAN[r.nguon_han_ban_quyen ?? ''] ?? '',
        ...PHAN_QUYEN.map((p) => (t?.[p.cot] ? nhan('TT_PQ', t[p.cot]) : '')),
        t?.ngay_sao_luu ? ngay(t.ngay_sao_luu) : '',
        t?.che_do_kt ? nhan('CHE_DO_KT', t.che_do_kt) : '',
        t?.tai_khoan.join(', ') ?? '',
        t?.tk_doi_chieu.join(', ') ?? '',
        r.canh_bao.join('; '),
        t?.ghi_chu ?? '',
      ];
    }),
  );
}
