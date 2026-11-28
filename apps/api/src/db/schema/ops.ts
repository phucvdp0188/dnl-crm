import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgSchema,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  cotBangCon,
  cotChuan,
  enumText,
  kiemEnum,
  nguoiDung,
  phanTram,
  thoiDiem,
  tien,
} from './_chung.js';
import { users } from './sys.js';
import { coHoi, khachHang } from './crm.js';
import { baoGia, chiTietDon, donHang } from './sales.js';

/** Dự án, công việc, mẫu (KE_HOACH 3.2). */
export const ops = pgSchema('ops');

/** DuAn – dự án. `DongDon` tách sang `du_an_dong_don`. */
export const duAn = ops.table(
  'du_an',
  {
    ...cotChuan(),
    tenDa: text('ten_da'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    loaiDa: text('loai_da'),
    quanLyDa: nguoiDung('quan_ly_da'),
    /** Danh sách thành viên (sys.users.id). */
    thanhVien: uuid('thanh_vien').array(),
    ngayBatDau: date('ngay_bat_dau'),
    hanHoanThanh: date('han_hoan_thanh'),
    ngayKetThuc: date('ngay_ket_thuc'),
    trangThai: enumText('trang_thai'),
    giaTri: tien('gia_tri'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    coHoiId: uuid('co_hoi_id').references((): AnyPgColumn => coHoi.id),
    thuMuc: text('thu_muc'),
    moTa: text('mo_ta'),
    ketLuan: text('ket_luan'),
    nhomHs: text('nhom_hs'),
    ngayNhanHs: date('ngay_nhan_hs'),
    phuTrachHs: nguoiDung('phu_trach_hs'),
    khongTinhKpi: boolean('khong_tinh_kpi'),
    ngayThuDu: date('ngay_thu_du'),
    ckSo: integer('ck_so'),
    ckDonVi: enumText('ck_don_vi'),
    ckNguon: text('ck_nguon'),
    hanCamKet: date('han_cam_ket'),
    ckNhac: text('ck_nhac'),
    baoGiaId: uuid('bao_gia_id').references((): AnyPgColumn => baoGia.id),
    dtLyDo: text('dt_ly_do'),
    nhomP3: text('nhom_p3'),
    thanhVienPh: nguoiDung('thanh_vien_ph'),
    soLoiHs: integer('so_loi_hs'),
    nguoiChot: nguoiDung('nguoi_chot'),
    chiaP3: text('chia_p3'),
  },
  (t) => [
    kiemEnum('du_an', t.trangThai, 'TT_DA'),
    kiemEnum('du_an', t.ckDonVi, 'TG_DONVI'),
    index('du_an_khach_hang_idx').on(t.khachHangId),
    index('du_an_quan_ly_da_idx').on(t.quanLyDa),
  ],
);

/** Phần tử của `DuAn.DongDon` (JSON mảng ID ChiTietDon). */
export const duAnDongDon = ops.table(
  'du_an_dong_don',
  {
    ...cotBangCon(),
    duAnId: uuid('du_an_id')
      .notNull()
      .references((): AnyPgColumn => duAn.id, { onDelete: 'cascade' }),
    chiTietDonId: uuid('chi_tiet_don_id')
      .notNull()
      .references((): AnyPgColumn => chiTietDon.id),
  },
  (t) => [
    unique('du_an_dong_don_du_an_stt_uq').on(t.duAnId, t.stt),
    index('du_an_dong_don_chi_tiet_don_idx').on(t.chiTietDonId),
  ],
);

/** CongViec – công việc. `Checklist` tách sang `cong_viec_checklist`. */
export const congViec = ops.table(
  'cong_viec',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    tieuDe: text('tieu_de'),
    danhMuc: text('danh_muc'),
    loai: enumText('loai'),
    mauCongViecCode: text('mau_cong_viec_code'),
    /** Kỳ của hệ cũ (thường `YYYY-MM`), giữ nguyên chuỗi. */
    ky: text('ky'),
    hanXuLy: date('han_xu_ly'),
    nguoiThucHien: nguoiDung('nguoi_thuc_hien'),
    nguoiPhoiHop: uuid('nguoi_phoi_hop').array(),
    nguoiGiamSat: nguoiDung('nguoi_giam_sat'),
    nguoiGiao: nguoiDung('nguoi_giao'),
    uuTien: enumText('uu_tien'),
    trangThai: enumText('trang_thai'),
    tienDo: phanTram('tien_do'),
    baoCaoCode: text('bao_cao_code'),
    fileDinhKem: text('file_dinh_kem'),
    ngayHoanThanh: date('ngay_hoan_thanh'),
    ghiChu: text('ghi_chu'),
    duAnId: uuid('du_an_id').references((): AnyPgColumn => duAn.id),
    noCode: text('no_code'),
    batDau: date('bat_dau'),
    /** Chờ xong các việc này (ops.cong_viec.id). */
    choViec: uuid('cho_viec').array(),
    soNgayBuoc: integer('so_ngay_buoc'),
    congDoanKpi: text('cong_doan_kpi'),
    ngayGuiDuyet: thoiDiem('ngay_gui_duyet'),
    nguoiDuyet: nguoiDung('nguoi_duyet'),
    ngayDuyet: thoiDiem('ngay_duyet'),
    lichSuDuyet: jsonb('lich_su_duyet'),
    soLanTraLai: integer('so_lan_tra_lai'),
    doiChieuTk: jsonb('doi_chieu_tk'),
    /** Dòng đến từ sheet lưu trữ `CongViec_LT` (`Archive.js`). */
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('cong_viec', t.loai, 'LOAI_CV'),
    kiemEnum('cong_viec', t.uuTien, 'UU_TIEN'),
    kiemEnum('cong_viec', t.trangThai, 'TT_CV'),
    index('cong_viec_khach_hang_idx').on(t.khachHangId),
    index('cong_viec_nguoi_thuc_hien_idx').on(t.nguoiThucHien),
    index('cong_viec_du_an_idx').on(t.duAnId),
  ],
);

/** Phần tử của `CongViec.Checklist` `[{t, x, u, at}]` (`Tasks.js:cl_parse_`). */
export const congViecChecklist = ops.table(
  'cong_viec_checklist',
  {
    ...cotBangCon(),
    congViecId: uuid('cong_viec_id')
      .notNull()
      .references((): AnyPgColumn => congViec.id, { onDelete: 'cascade' }),
    noiDung: text('noi_dung').notNull(),
    xong: boolean('xong').notNull().default(false),
    nguoiTick: uuid('nguoi_tick').references((): AnyPgColumn => users.id, {
      onDelete: 'set null',
    }),
    luc: thoiDiem('luc'),
  },
  (t) => [unique('cong_viec_checklist_cong_viec_stt_uq').on(t.congViecId, t.stt)],
);

/** CH_MauDuAn – bước mẫu theo loại dự án. */
export const mauDuAn = ops.table(
  'mau_du_an',
  {
    ...cotChuan(),
    loaiDa: text('loai_da'),
    thuTu: integer('thu_tu'),
    tenViec: text('ten_viec'),
    danhMuc: text('danh_muc'),
    batDauSau: integer('bat_dau_sau'),
    soNgay: integer('so_ngay'),
    /** Thứ tự các bước phải xong trước, VD "2,3". */
    sauBuoc: text('sau_buoc'),
    congDoanKpi: enumText('cong_doan_kpi'),
    giaoCho: enumText('giao_cho'),
    loaiBc: text('loai_bc'),
    /** Mỗi dòng một đầu mục (`Projects.js:da_genTasks_` → `cl_fromLines_`). */
    checklist: text('checklist').array(),
    kichHoat: boolean('kich_hoat').notNull().default(true),
  },
  (t) => [
    kiemEnum('mau_du_an', t.congDoanKpi, 'CONG_DOAN'),
    kiemEnum('mau_du_an', t.giaoCho, 'GIAO_CHO'),
  ],
);
