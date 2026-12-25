import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { BuocDuyet, CapDuyet, GiaTriBieuMau, TruongDeXuat } from '@dnl/domain';
import { cotChuan, enumText, kiemEnum, nguoiDung, thoiDiem, tien } from './_chung.js';
import { khachHang } from './crm.js';
import { congNo, thanhToan } from './fin.js';
import { ops } from './ops.js';

/** CH_LoaiDeXuat – loại đề xuất: biểu mẫu, cấp duyệt, chi hộ, cần chi. */
export const loaiDeXuat = ops.table(
  'loai_de_xuat',
  {
    ...cotChuan(),
    tenLoai: text('ten_loai').notNull(),
    nhom: enumText('nhom').notNull(),
    icon: text('icon'),
    moTa: text('mo_ta'),
    truong: jsonb('truong').$type<TruongDeXuat[]>().notNull(),
    luongDuyet: jsonb('luong_duyet').$type<CapDuyet[]>().notNull(),
    cheDo: enumText('che_do').notNull(),
    chiHo: boolean('chi_ho').notNull().default(false),
    canChi: boolean('can_chi').notNull().default(false),
    /** `tam_ung` | `hoan_ung`: cặp nối nhau khi quyết toán. */
    vaiTamUng: text('vai_tam_ung'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    thuTu: integer('thu_tu'),
  },
  (t) => [
    kiemEnum('loai_de_xuat', t.nhom, 'NHOM_DX'),
    kiemEnum('loai_de_xuat', t.cheDo, 'CHE_DO_DX'),
    check('loai_de_xuat_vai_tam_ung_chk', sql`${t.vaiTamUng} in ('tam_ung', 'hoan_ung')`),
  ],
);

/** DeXuat – đề xuất nội bộ. Cấu hình của loại (`chi_ho`, `can_chi`…) chụp lại lúc gửi. */
export const deXuat = ops.table(
  'de_xuat',
  {
    ...cotChuan(),
    loaiId: uuid('loai_id')
      .notNull()
      .references((): AnyPgColumn => loaiDeXuat.id),
    tenLoai: text('ten_loai').notNull(),
    tieuDe: text('tieu_de').notNull(),
    nguoiTao: nguoiDung('nguoi_tao'),
    ngayGui: thoiDiem('ngay_gui'),
    duLieu: jsonb('du_lieu').$type<Record<string, GiaTriBieuMau>>().notNull(),
    soTien: tien('so_tien'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    cheDo: enumText('che_do').notNull(),
    chiHo: boolean('chi_ho').notNull().default(false),
    canChi: boolean('can_chi').notNull().default(false),
    vaiTamUng: text('vai_tam_ung'),
    buoc: jsonb('buoc').$type<BuocDuyet[]>().notNull(),
    /** Người đang chờ duyệt (sys.users.id). */
    nguoiDuyet: uuid('nguoi_duyet')
      .array()
      .notNull()
      .default(sql`'{}'`),
    trangThai: enumText('trang_thai').notNull(),
    ngayXong: thoiDiem('ngay_xong'),
    /** Khoản nợ chi hộ đang hiệu lực. */
    congNoId: uuid('cong_no_id').references((): AnyPgColumn => congNo.id),
    phieuChiId: uuid('phieu_chi_id').references((): AnyPgColumn => thanhToan.id),
    /** Phiếu thu phần tạm ứng thừa (đề xuất hoàn ứng). */
    phieuThuId: uuid('phieu_thu_id').references((): AnyPgColumn => thanhToan.id),
    /** Hoàn ứng trừ vào phiếu tạm ứng nào. */
    tamUngId: uuid('tam_ung_id').references((): AnyPgColumn => deXuat.id),
    soTruTamUng: tien('so_tru_tam_ung'),
    soThuTamUng: tien('so_thu_tam_ung'),
    fileDinhKem: text('file_dinh_kem'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('de_xuat', t.trangThai, 'TT_DX'),
    kiemEnum('de_xuat', t.cheDo, 'CHE_DO_DX'),
    check('de_xuat_vai_tam_ung_chk', sql`${t.vaiTamUng} in ('tam_ung', 'hoan_ung')`),
    uniqueIndex('de_xuat_cong_no_uq').on(t.congNoId),
    uniqueIndex('de_xuat_phieu_chi_uq').on(t.phieuChiId),
    index('de_xuat_nguoi_tao_idx').on(t.nguoiTao),
    index('de_xuat_trang_thai_idx').on(t.trangThai),
    index('de_xuat_khach_hang_idx').on(t.khachHangId),
    index('de_xuat_tam_ung_idx').on(t.tamUngId),
    index('de_xuat_nguoi_duyet_idx').using('gin', t.nguoiDuyet),
  ],
);

/** TraoDoiNB (`Loai` = DX) – trao đổi trên đề xuất, gồm cả dòng hệ thống ghi khi duyệt, chi. */
export const deXuatBinhLuan = ops.table(
  'de_xuat_binh_luan',
  {
    ...cotChuan(),
    deXuatId: uuid('de_xuat_id')
      .notNull()
      .references((): AnyPgColumn => deXuat.id),
    luc: thoiDiem('luc'),
    /** Null = hệ thống. */
    nguoi: nguoiDung('nguoi'),
    noiDung: text('noi_dung'),
    fileDinhKem: text('file_dinh_kem'),
    nhacTen: uuid('nhac_ten').array(),
  },
  (t) => [index('de_xuat_binh_luan_de_xuat_idx').on(t.deXuatId)],
);
