import { date, index, pgSchema, text, unique, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { cotBangCon, cotChuan, enumText, kiemEnum, nguoiDung, tien } from './_chung.js';
import { khachHang } from './crm.js';
import { donHang } from './sales.js';

/** Thu chi, công nợ (KE_HOACH 3.2). Pilot chỉ có phiếu thu/chi và phân bổ. */
export const fin = pgSchema('fin');

/** ThanhToan – phiếu thu/chi. `DanhSachCN` tách sang `phan_bo_thanh_toan`. */
export const thanhToan = fin.table(
  'thanh_toan',
  {
    ...cotChuan(),
    loai: enumText('loai'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    ngayTt: date('ngay_tt'),
    soTien: tien('so_tien'),
    hinhThuc: enumText('hinh_thuc'),
    nguoiThu: nguoiDung('nguoi_thu'),
    doiTuong: enumText('doi_tuong'),
    /** Mã đối tượng khác khách (đối tác, người giới thiệu, nhân viên), giữ mã cũ. */
    maDoiTuong: text('ma_doi_tuong'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    linkChungTu: text('link_chung_tu'),
    ghiChu: text('ghi_chu'),
    khoanMuc: text('khoan_muc'),
    tenDoiTuong: text('ten_doi_tuong'),
  },
  (t) => [
    kiemEnum('thanh_toan', t.loai, 'LOAI_TC'),
    kiemEnum('thanh_toan', t.hinhThuc, 'HINH_THUC_TT'),
    kiemEnum('thanh_toan', t.doiTuong, 'DOI_TUONG_TC'),
    index('thanh_toan_khach_hang_idx').on(t.khachHangId),
    index('thanh_toan_don_hang_idx').on(t.donHangId),
  ],
);

/**
 * Một cặp "MaCN:số tiền" của `ThanhToan.DanhSachCN` (`Sales.js:tc_cnAlloc_`).
 * Công nợ ngoài pilot nên giữ mã cũ `cong_no_code`, chưa có khóa ngoại.
 */
export const phanBoThanhToan = fin.table(
  'phan_bo_thanh_toan',
  {
    ...cotBangCon(),
    thanhToanId: uuid('thanh_toan_id')
      .notNull()
      .references((): AnyPgColumn => thanhToan.id, { onDelete: 'cascade' }),
    congNoCode: text('cong_no_code').notNull(),
    soTien: tien('so_tien').notNull(),
  },
  (t) => [
    unique('phan_bo_thanh_toan_thanh_toan_stt_uq').on(t.thanhToanId, t.stt),
    index('phan_bo_thanh_toan_cong_no_idx').on(t.congNoCode),
  ],
);
