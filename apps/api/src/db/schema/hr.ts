import type { DieuChinhLuong, PhieuKpiKeToan, PhieuLuong } from '@dnl/domain';
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cotChuan, enumText, kiemEnum, nguoiDung, phanTram, thoiDiem, tien } from './_chung.js';

/** Lương, thù lao, KPI (K26, menu 20, 21). Dữ liệu nhạy cảm: chỉ đọc qua `apps/api/src/kpi`. */
export const hr = pgSchema('hr');

/** Số tiền hoặc phần trăm lẻ (tham số cấu hình: 10,5%). */
const soCauHinh = (ten: string) => numeric(ten, { precision: 18, scale: 2 });
const soLe = (ten: string) => numeric(ten, { precision: 5, scale: 2 });

/** NV_CheDo. Ô để trống là null (khác số 0): dòng mới chỉ ghi ô đổi. */
export const cheDoLuong = hr.table(
  'che_do_luong',
  {
    ...cotChuan(),
    nhanVienId: nguoiDung('nhan_vien_id'),
    tuThang: text('tu_thang'),
    capBac: text('cap_bac'),
    luongCb: tien('luong_cb'),
    luongHq: tien('luong_hq'),
    dinhMuc: integer('dinh_muc'),
    bhxhPt: phanTram('bhxh_pt'),
    truKhac: tien('tru_khac'),
    quyTetPt: phanTram('quy_tet_pt'),
    phanTramNhom: phanTram('phan_tram_nhom'),
    ngayVaoLam: date('ngay_vao_lam'),
    ghiChu: text('ghi_chu'),
    cheDoLuong: enumText('che_do_luong'),
    bacP2: text('bac_p2'),
    thuViecDen: date('thu_viec_den'),
    dongBhxh: boolean('dong_bhxh'),
    soNpt: integer('so_npt'),
    cachThue: enumText('cach_thue'),
    phuCapRieng: text('phu_cap_rieng'),
  },
  (t) => [
    kiemEnum('che_do_luong', t.cheDoLuong, 'CHE_DO_LUONG'),
    kiemEnum('che_do_luong', t.cachThue, 'CACH_THUE'),
    index('che_do_luong_nv_idx').on(t.nhanVienId),
  ],
);

/** CH_Luong3P. Bảng trống: API dùng `CAU_HINH_3P_MAC_DINH`. */
export const cauHinh3p = hr.table(
  'cau_hinh_3p',
  {
    ...cotChuan(),
    loai: enumText('loai').notNull(),
    ma: text('ma').notNull().default(''),
    ten: text('ten').notNull().default(''),
    soTien: soCauHinh('so_tien'),
    dieuKien: text('dieu_kien').notNull().default(''),
    tinhTheoCong: boolean('tinh_theo_cong'),
    dongBhxh: boolean('dong_bhxh'),
    chiuThue: boolean('chiu_thue'),
    tuThang: text('tu_thang'),
    thuTu: integer('thu_tu'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    ghiChu: text('ghi_chu'),
  },
  (t) => [kiemEnum('cau_hinh_3p', t.loai, 'LOAI_L3P')],
);

/** CH_ThuLaoPL. Bảng trống: API dùng `DON_GIA_CONG_DOAN_MAC_DINH`. */
export const donGiaCongDoan = hr.table(
  'don_gia_cong_doan',
  {
    ...cotChuan(),
    thuTu: integer('thu_tu'),
    nhomHs: text('nhom_hs').notNull(),
    kyHieu: text('ky_hieu').notNull().default(''),
    loaiDa: text('loai_da').notNull().default(''),
    cachTinh: enumText('cach_tinh').notNull(),
    cd1: soCauHinh('cd1'),
    cd2: soCauHinh('cd2'),
    cd3: soCauHinh('cd3'),
    cd4: soCauHinh('cd4'),
    phanTramGiaBan: phanTram('phan_tram_gia_ban'),
    tranPhanTram: phanTram('tran_phan_tram'),
    tuNgay: date('tu_ngay'),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    ghiChu: text('ghi_chu'),
  },
  (t) => [kiemEnum('don_gia_cong_doan', t.cachTinh, 'CACH_TL')],
);

/** L3P_CongThang: một dòng mỗi người mỗi tháng. */
export const congThang = hr.table(
  'cong_thang',
  {
    ...cotChuan(),
    nhanVienId: nguoiDung('nhan_vien_id'),
    ky: text('ky').notNull(),
    ngayCong: soLe('ngay_cong'),
    diTre: soLe('di_tre'),
    soLoi: soLe('so_loi'),
    ghiChu: text('ghi_chu'),
    nguoiNhap: nguoiDung('nguoi_nhap'),
    ngayNhap: thoiDiem('ngay_nhap'),
  },
  (t) => [
    uniqueIndex('cong_thang_nv_ky_uq')
      .on(t.nhanVienId, t.ky)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** KPI_Chot: bản chụp bảng lương và thù lao đã chốt. Mở lại = xóa mềm. */
export const bangLuong = hr.table(
  'bang_luong',
  {
    ...cotChuan(),
    nhanVienId: nguoiDung('nhan_vien_id'),
    ky: text('ky').notNull(),
    trangThai: enumText('trang_thai').notNull(),
    phuongPhap: text('phuong_phap').notNull(),
    phieu: jsonb('phieu').$type<PhieuLuong>().notNull(),
    /** `DuLieu` nguyên văn của hệ cũ (chỉ dòng chuyển sang). */
    duLieuCu: jsonb('du_lieu_cu'),
    dieuChinh: jsonb('dieu_chinh').$type<DieuChinhLuong[]>().notNull().default([]),
    /** Khoản đã tính: chặn trả hai lần ở tháng khác. */
    keys: text('keys').array().notNull().default([]),
    thucLinh: tien('thuc_linh').notNull(),
    dot1: tien('dot1').notNull(),
    dot2: tien('dot2').notNull(),
    quyTet: tien('quy_tet').notNull(),
    nguoiChot: nguoiDung('nguoi_chot'),
    ngayChot: thoiDiem('ngay_chot'),
    ngayXacNhan: thoiDiem('ngay_xac_nhan'),
    /** Mã phiếu chi trong sổ; `—` = đã chi ngoài sổ. */
    maTt1: text('ma_tt1'),
    maTt2: text('ma_tt2'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('bang_luong', t.trangThai, 'TT_KPI'),
    uniqueIndex('bang_luong_nv_ky_uq')
      .on(t.nhanVienId, t.ky)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** KPI_KT: KPI và thù lao kế toán đã chốt. */
export const bangKpiKeToan = hr.table(
  'bang_kpi_ke_toan',
  {
    ...cotChuan(),
    nhanVienId: nguoiDung('nhan_vien_id'),
    ky: text('ky').notNull(),
    trangThai: enumText('trang_thai').notNull(),
    phieu: jsonb('phieu').$type<PhieuKpiKeToan>().notNull(),
    duLieuCu: jsonb('du_lieu_cu'),
    diem: phanTram('diem'),
    xepLoai: text('xep_loai'),
    thuLao: tien('thu_lao').notNull(),
    dieuChinh: tien('dieu_chinh').notNull().default('0'),
    ghiChu: text('ghi_chu'),
    nguoiChot: nguoiDung('nguoi_chot'),
    ngayChot: thoiDiem('ngay_chot'),
  },
  (t) => [
    kiemEnum('bang_kpi_ke_toan', t.trangThai, 'TT_KPI'),
    uniqueIndex('bang_kpi_ke_toan_nv_ky_uq')
      .on(t.nhanVienId, t.ky)
      .where(sql`${t.deletedAt} is null`),
  ],
);
