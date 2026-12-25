import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  text,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { DongHoSo, SoLieuBanGiao, SoLieuNhanVien } from '@dnl/domain';
import { cotChuan, enumText, kiemEnum, nguoiDung, thoiDiem } from './_chung.js';
import { khachHang } from './crm.js';
import { ops } from './ops.js';

/** Kết quả chuyển giao của một biên bản bàn giao nhân viên. */
export interface KetQuaChuyenGiao {
  cong_viec: number;
  khach_hang: number;
  bao_cao: number;
  phoi_hop: number;
  giam_sat: number;
  /** Chỗ còn gắn với người nghỉ, quản lý phải sửa tay. */
  con_gan: { loai: 'nv_phap_ly' | 'truong_nhom' | 'du_an'; ma: string; ten: string | null }[];
}

/** BaoCaoNV – báo cáo công việc định kỳ. `so_lieu` chụp lại, gửi rồi không tính nữa. */
export const baoCaoNv = ops.table(
  'bao_cao_nv',
  {
    ...cotChuan(),
    nhanVienId: nguoiDung('nhan_vien_id'),
    loaiKy: enumText('loai_ky').notNull(),
    ky: text('ky').notNull(),
    tuNgay: date('tu_ngay').notNull(),
    denNgay: date('den_ngay').notNull(),
    soLieu: jsonb('so_lieu').$type<SoLieuNhanVien>().notNull(),
    ketQua: text('ket_qua'),
    khoKhan: text('kho_khan'),
    keHoach: text('ke_hoach'),
    deXuat: text('de_xuat'),
    trangThai: enumText('trang_thai').notNull(),
    nguoiNhan: nguoiDung('nguoi_nhan'),
    ngayGui: thoiDiem('ngay_gui'),
    nhanXet: text('nhan_xet'),
    nguoiXem: nguoiDung('nguoi_xem'),
    ngayXem: thoiDiem('ngay_xem'),
  },
  (t) => [
    kiemEnum('bao_cao_nv', t.loaiKy, 'LOAI_KY_NV'),
    kiemEnum('bao_cao_nv', t.trangThai, 'TT_BCNV'),
    uniqueIndex('bao_cao_nv_ky_uq')
      .on(t.nhanVienId, t.loaiKy, t.ky)
      .where(sql`${t.deletedAt} is null`),
    index('bao_cao_nv_nguoi_nhan_idx').on(t.nguoiNhan),
  ],
);

/** BanGiaoNV – bàn giao công việc khi nhân viên nghỉ. `so_lieu` đóng băng khi chốt. */
export const banGiaoNv = ops.table(
  'ban_giao_nv',
  {
    ...cotChuan(),
    nguoiGiao: nguoiDung('nguoi_giao'),
    nguoiNhan: nguoiDung('nguoi_nhan'),
    nguoiXacNhan: nguoiDung('nguoi_xac_nhan'),
    lyDo: text('ly_do'),
    ngayBanGiao: date('ngay_ban_giao'),
    tuNgay: date('tu_ngay').notNull(),
    tinhDenNgay: date('tinh_den_ngay').notNull(),
    soLieu: jsonb('so_lieu').$type<SoLieuBanGiao>().notNull(),
    noiDungKhac: text('noi_dung_khac'),
    trangThai: enumText('trang_thai').notNull(),
    ngayChuyenGiao: thoiDiem('ngay_chuyen_giao'),
    khoaTaiKhoan: boolean('khoa_tai_khoan').notNull().default(false),
    ketQua: jsonb('ket_qua').$type<KetQuaChuyenGiao>(),
    fileKy: text('file_ky'),
    nguoiLap: nguoiDung('nguoi_lap'),
    ngayLap: thoiDiem('ngay_lap'),
  },
  (t) => [
    kiemEnum('ban_giao_nv', t.trangThai, 'TT_BGNV'),
    index('ban_giao_nv_nguoi_giao_idx').on(t.nguoiGiao),
    index('ban_giao_nv_nguoi_nhan_idx').on(t.nguoiNhan),
  ],
);

/** BanGiaoKH – bàn giao hồ sơ cho khách. Không đụng việc nội bộ. */
export const banGiaoKh = ops.table(
  'ban_giao_kh',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    lyDo: enumText('ly_do').notNull(),
    ngayBanGiao: date('ngay_ban_giao').notNull(),
    tuKy: text('tu_ky'),
    denKy: text('den_ky'),
    nguoiGiao: nguoiDung('nguoi_giao'),
    benNhan: text('ben_nhan'),
    chucVuNhan: text('chuc_vu_nhan'),
    sdtNhan: text('sdt_nhan'),
    chiTiet: jsonb('chi_tiet').$type<DongHoSo[]>().notNull(),
    camKet: text('cam_ket'),
    trangThai: enumText('trang_thai').notNull(),
    fileKy: text('file_ky'),
    nguoiLap: nguoiDung('nguoi_lap'),
    ngayLap: thoiDiem('ngay_lap'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('ban_giao_kh', t.lyDo, 'LY_DO_BGKH'),
    kiemEnum('ban_giao_kh', t.trangThai, 'TT_BGKH'),
    index('ban_giao_kh_khach_hang_idx').on(t.khachHangId),
  ],
);

/** CH_MauBanGiao – mẫu danh mục bàn giao hồ sơ. Bảng trống thì dùng mẫu mặc định. */
export const mauBanGiao = ops.table(
  'mau_ban_giao',
  {
    ...cotChuan(),
    thuTu: integer('thu_tu').notNull(),
    nhom: text('nhom').notNull(),
    tenHoSo: text('ten_ho_so').notNull(),
    donVi: text('don_vi'),
    hinhThuc: enumText('hinh_thuc').notNull(),
    nguon: enumText('nguon'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
  },
  (t) => [
    kiemEnum('mau_ban_giao', t.hinhThuc, 'HINH_THUC_HS'),
    kiemEnum('mau_ban_giao', t.nguon, 'NGUON_BG'),
  ],
);
