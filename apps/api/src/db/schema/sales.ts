import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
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
  soLuong,
  thoiDiem,
  tien,
} from './_chung.js';
import { coHoi, khachHang } from './crm.js';

/** Danh mục dịch vụ, báo giá, hợp đồng, đơn hàng (KE_HOACH 3.2). */
export const sales = pgSchema('sales');

/**
 * CH_DichVu – dịch vụ và giá. `code` là ID cũ (G0001). `ma_dv` không duy nhất: dòng có
 * `khach_hang_id` hoặc `linh_vuc` là giá riêng (`Billing.js:bestMatch_`).
 */
export const dichVu = sales.table(
  'dich_vu',
  {
    ...cotChuan(),
    maDv: text('ma_dv').notNull(),
    tenDv: text('ten_dv'),
    nhomDv: enumText('nhom_dv'),
    cachTinhPhi: enumText('cach_tinh_phi'),
    donGia: tien('don_gia'),
    chuKyThu: enumText('chu_ky_thu'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    linhVuc: enumText('linh_vuc'),
    /** Hệ cũ: trống = đang kích hoạt (`KichHoat !== 'Không'`). */
    kichHoat: boolean('kich_hoat').notNull().default(true),
    donGiaNhap: tien('don_gia_nhap'),
    doiTacCode: text('doi_tac_code'),
    thueVatBan: enumText('thue_vat_ban'),
    loaiSp: enumText('loai_sp'),
    thoiHanThang: integer('thoi_han_thang'),
    goiSoLuong: integer('goi_so_luong'),
    nhaCungCap: text('nha_cung_cap'),
    hoSoCanChuanBi: text('ho_so_can_chuan_bi'),
    dvt: text('dvt'),
    moTa: text('mo_ta'),
    tvDeXuat: text('tv_de_xuat'),
    tvLuuY: text('tv_luu_y'),
    tvCongViec: text('tv_cong_viec'),
    tvNoiNop: text('tv_noi_nop'),
    tvCamKetHoan: enumText('tv_cam_ket_hoan'),
    hdXetRang: text('hd_xet_rang'),
    tgTu: integer('tg_tu'),
    tgDen: integer('tg_den'),
    tgDonVi: enumText('tg_don_vi'),
    tgHienNgay: boolean('tg_hien_ngay'),
    tgGhiChu: text('tg_ghi_chu'),
    cachBan: enumText('cach_ban'),
    /** "10%" hoặc số tiền, giữ nguyên chuỗi. */
    hhGioiThieu: text('hh_gioi_thieu'),
    hoaHongNv: tien('hoa_hong_nv'),
    gioiThieuBg: text('gioi_thieu_bg'),
    /** Thứ tự dòng trên Sheet: `Billing.js:priceFixed_` lấy dòng đầu tiên của nhóm thắng (ADR-007). */
    thuTu: integer('thu_tu'),
  },
  (t) => [
    kiemEnum('dich_vu', t.nhomDv, 'NHOM_DV'),
    kiemEnum('dich_vu', t.cachTinhPhi, 'CACH_TINH'),
    kiemEnum('dich_vu', t.chuKyThu, 'CHU_KY_THU'),
    kiemEnum('dich_vu', t.linhVuc, 'LINH_VUC'),
    kiemEnum('dich_vu', t.thueVatBan, 'VAT'),
    kiemEnum('dich_vu', t.loaiSp, 'LOAI_SP'),
    kiemEnum('dich_vu', t.tvCamKetHoan, 'CAM_KET_HOAN'),
    kiemEnum('dich_vu', t.tgDonVi, 'TG_DONVI'),
    kiemEnum('dich_vu', t.cachBan, 'CACH_BAN'),
    index('dich_vu_ma_dv_idx').on(t.maDv),
  ],
);

/** BaoGia – báo giá. Dòng dịch vụ (cột JSON `ChiTiet`) tách sang `bao_gia_dong`. */
export const baoGia = sales.table(
  'bao_gia',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    tenKhach: text('ten_khach'),
    mst: text('mst'),
    diaChi: text('dia_chi'),
    nguoiLienHe: text('nguoi_lien_he'),
    chucVuNdd: text('chuc_vu_ndd'),
    sdt: text('sdt'),
    email: text('email'),
    linhVuc: enumText('linh_vuc'),
    thueVat: enumText('thue_vat'),
    ngayLap: date('ngay_lap'),
    hieuLucDen: date('hieu_luc_den'),
    tongTruocThue: tien('tong_truoc_thue'),
    tienVat: tien('tien_vat'),
    tongTien: tien('tong_tien'),
    trangThai: enumText('trang_thai'),
    linkFile: text('link_file'),
    nguoiLap: nguoiDung('nguoi_lap'),
    ghiChu: text('ghi_chu'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    giaTriGt: tien('gia_tri_gt'),
    khLuc: thoiDiem('kh_luc'),
    khTen: text('kh_ten'),
    khYKien: text('kh_y_kien'),
    tgCach: enumText('tg_cach'),
    tgHienNgay: enumText('tg_hien_ngay'),
    tgMocNgay: date('tg_moc_ngay'),
    loaiKh: enumText('loai_kh'),
    cccd: text('cccd'),
    ngayCapCccd: date('ngay_cap_cccd'),
    noiCapCccd: text('noi_cap_cccd'),
    tenDnDuKien: text('ten_dn_du_kien'),
    loiMoDau: text('loi_mo_dau'),
    coHoiId: uuid('co_hoi_id').references((): AnyPgColumn => coHoi.id),
    mauVb: enumText('mau_vb'),
    /** Phiên bản báo giá (S55, C8): null = bản gốc của chính nó; bản sau trỏ về bản 1. */
    gocId: uuid('goc_id').references((): AnyPgColumn => baoGia.id),
    phienBan: integer('phien_ban').notNull().default(1),
    tvVv: text('tv_vv'),
    tvHienTrang: text('tv_hien_trang'),
    tvDeXuat: text('tv_de_xuat'),
    tvLuuY: text('tv_luu_y'),
    tvCamKetHoan: enumText('tv_cam_ket_hoan'),
  },
  (t) => [
    kiemEnum('bao_gia', t.linhVuc, 'LINH_VUC'),
    kiemEnum('bao_gia', t.thueVat, 'VAT'),
    kiemEnum('bao_gia', t.trangThai, 'TT_BG'),
    kiemEnum('bao_gia', t.tgCach, 'TG_CACH'),
    kiemEnum('bao_gia', t.tgHienNgay, 'TG_HIEN'),
    kiemEnum('bao_gia', t.loaiKh, 'LOAI_KH'),
    kiemEnum('bao_gia', t.mauVb, 'MAU_VB_BAO_GIA'),
    kiemEnum('bao_gia', t.tvCamKetHoan, 'CAM_KET_HOAN'),
    index('bao_gia_khach_hang_idx').on(t.khachHangId),
    index('bao_gia_nguoi_lap_idx').on(t.nguoiLap),
  ],
);

/** Một phần tử của `BaoGia.ChiTiet` (`Business.js:quote_save_`). */
export const baoGiaDong = sales.table(
  'bao_gia_dong',
  {
    ...cotBangCon(),
    baoGiaId: uuid('bao_gia_id')
      .notNull()
      .references((): AnyPgColumn => baoGia.id, { onDelete: 'cascade' }),
    maDv: text('ma_dv'),
    tenDv: text('ten_dv'),
    cachTinhPhi: enumText('cach_tinh_phi'),
    chuKyThu: enumText('chu_ky_thu'),
    donGia: tien('don_gia'),
    soLuong: soLuong('so_luong'),
    thanhTien: tien('thanh_tien'),
    ghiChu: text('ghi_chu'),
    thueVat: enumText('thue_vat'),
    tienVat: tien('tien_vat'),
    /** Dòng tùy chọn: không cộng vào tổng. */
    tuyChon: boolean('tuy_chon').notNull().default(false),
    khachHangCuoiId: uuid('khach_hang_cuoi_id').references((): AnyPgColumn => khachHang.id),
    nhanKetQua: text('nhan_ket_qua'),
    tgSet: boolean('tg_set').notNull().default(false),
    tgTu: integer('tg_tu'),
    tgDen: integer('tg_den'),
    tgDonVi: enumText('tg_don_vi'),
    tgHienNgay: text('tg_hien_ngay'),
    tgGhiChu: text('tg_ghi_chu'),
    doiTacCode: text('doi_tac_code'),
    hhnccMuc: text('hhncc_muc'),
    giaNcc: tien('gia_ncc'),
    cachBan: enumText('cach_ban'),
    /** Khóa JSON chưa biết, giữ nguyên. */
    extra: jsonb('extra'),
  },
  (t) => [
    unique('bao_gia_dong_bao_gia_stt_uq').on(t.baoGiaId, t.stt),
    kiemEnum('bao_gia_dong', t.cachTinhPhi, 'CACH_TINH'),
    kiemEnum('bao_gia_dong', t.chuKyThu, 'CHU_KY_THU'),
    kiemEnum('bao_gia_dong', t.thueVat, 'VAT'),
    kiemEnum('bao_gia_dong', t.tgDonVi, 'TG_DONVI'),
    kiemEnum('bao_gia_dong', t.cachBan, 'CACH_BAN'),
  ],
);

/** DonHang – đơn hàng. */
export const donHang = sales.table(
  'don_hang',
  {
    ...cotChuan(),
    ngayDangKy: date('ngay_dang_ky'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    nguoiPhuTrach: nguoiDung('nguoi_phu_trach'),
    ngtCode: text('ngt_code'),
    tyLeHh: phanTram('ty_le_hh'),
    ngayGiao: date('ngay_giao'),
    hinhThucGiao: enumText('hinh_thuc_giao'),
    donViVc: text('don_vi_vc'),
    maVanDon: text('ma_van_don'),
    tongTienHang: tien('tong_tien_hang'),
    tienVat: tien('tien_vat'),
    tongTien: tien('tong_tien'),
    tongGiaNhap: tien('tong_gia_nhap'),
    hoaHong: tien('hoa_hong'),
    loiNhuan: tien('loi_nhuan'),
    daThu: tien('da_thu'),
    conLai: tien('con_lai'),
    trangThai: enumText('trang_thai'),
    trangThaiTt: enumText('trang_thai_tt'),
    ghiChu: text('ghi_chu'),
    baoGiaId: uuid('bao_gia_id').references((): AnyPgColumn => baoGia.id),
    hopDongId: uuid('hop_dong_id').references((): AnyPgColumn => hopDong.id),
    giaTriGt: tien('gia_tri_gt'),
    hoaHongNcc: tien('hoa_hong_ncc'),
    hhnccDaXn: tien('hhncc_da_xn'),
    hhnccDaNhan: tien('hhncc_da_nhan'),
    ttHoaHongNcc: enumText('tt_hoa_hong_ncc'),
    hhngtGt: tien('hhngt_gt'),
    hhngtGtTay: text('hhngt_gt_tay'),
    soHdXuat: text('so_hd_xuat'),
    ngayHdXuat: date('ngay_hd_xuat'),
    fileHdXuat: text('file_hd_xuat'),
    benThanhToan: enumText('ben_thanh_toan'),
    cachThanhToan: enumText('cach_thanh_toan'),
    tamUngPt: phanTram('tam_ung_pt'),
  },
  (t) => [
    kiemEnum('don_hang', t.hinhThucGiao, 'HINH_THUC_GIAO'),
    kiemEnum('don_hang', t.trangThai, 'TT_DON'),
    kiemEnum('don_hang', t.trangThaiTt, 'TT_TT_DON'),
    kiemEnum('don_hang', t.ttHoaHongNcc, 'TT_HHNCC'),
    kiemEnum('don_hang', t.benThanhToan, 'BEN_THANH_TOAN'),
    kiemEnum('don_hang', t.cachThanhToan, 'CACH_THANH_TOAN'),
    index('don_hang_khach_hang_idx').on(t.khachHangId),
    index('don_hang_nguoi_phu_trach_idx').on(t.nguoiPhuTrach),
  ],
);

/** ChiTietDon – dòng đơn hàng. */
export const chiTietDon = sales.table(
  'chi_tiet_don',
  {
    ...cotChuan(),
    donHangId: uuid('don_hang_id')
      .notNull()
      .references((): AnyPgColumn => donHang.id),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    maDv: text('ma_dv'),
    tenDv: text('ten_dv'),
    doiTacCode: text('doi_tac_code'),
    soLuong: soLuong('so_luong'),
    donGia: tien('don_gia'),
    thanhTien: tien('thanh_tien'),
    thueVat: enumText('thue_vat'),
    tienVat: tien('tien_vat'),
    donGiaNhap: tien('don_gia_nhap'),
    thanhTienNhap: tien('thanh_tien_nhap'),
    thoiHanThang: integer('thoi_han_thang'),
    ngayBatDau: date('ngay_bat_dau'),
    ngayHetHan: date('ngay_het_han'),
    soSerial: text('so_serial'),
    nhaCungCap: text('nha_cung_cap'),
    giaHanTu: text('gia_han_tu'),
    taiSan: text('tai_san'),
    khoiPhuc: jsonb('khoi_phuc'),
    ghiChu: text('ghi_chu'),
    trangThaiNcc: enumText('trang_thai_ncc'),
    ghiChuNcc: text('ghi_chu_ncc'),
    ngayNccCapNhat: thoiDiem('ngay_ncc_cap_nhat'),
    fileNcc: text('file_ncc'),
    cachBan: enumText('cach_ban'),
    hhnccMuc: text('hhncc_muc'),
    hhncc: tien('hhncc'),
    nccDaThu: date('ncc_da_thu'),
    khachHangCuoiId: uuid('khach_hang_cuoi_id').references((): AnyPgColumn => khachHang.id),
    nhanKetQua: text('nhan_ket_qua'),
    ngayHtdv: date('ngay_htdv'),
  },
  (t) => [
    kiemEnum('chi_tiet_don', t.thueVat, 'VAT'),
    kiemEnum('chi_tiet_don', t.trangThaiNcc, 'TT_NCC'),
    kiemEnum('chi_tiet_don', t.cachBan, 'CACH_BAN'),
    index('chi_tiet_don_don_hang_idx').on(t.donHangId),
  ],
);

/** HopDong – hợp đồng. */
export const hopDong = sales.table(
  'hop_dong',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    baoGiaId: uuid('bao_gia_id').references((): AnyPgColumn => baoGia.id),
    soHd: text('so_hd'),
    loaiHd: enumText('loai_hd'),
    mauVb: enumText('mau_vb'),
    xetRang: text('xet_rang'),
    ngayKy: date('ngay_ky'),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    giaTri: tien('gia_tri'),
    trangThai: enumText('trang_thai'),
    linkFile: text('link_file'),
    linkBanKy: text('link_ban_ky'),
    ghiChu: text('ghi_chu'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    ngayThanhLy: date('ngay_thanh_ly'),
    lyDoThanhLy: text('ly_do_thanh_ly'),
    /** Giá trị ghi trên hợp đồng là trọn gói hay mỗi tháng (S55, tạo trực tiếp). */
    cachTinhGia: text('cach_tinh_gia').notNull().default('tron_goi'),
  },
  (t) => [
    check('hop_dong_cach_tinh_gia_chk', sql`${t.cachTinhGia} in ('tron_goi', 'theo_thang')`),
    kiemEnum('hop_dong', t.loaiHd, 'LOAI_HD'),
    kiemEnum('hop_dong', t.mauVb, 'MAU_VB_HOP_DONG'),
    kiemEnum('hop_dong', t.trangThai, 'TT_HD'),
    index('hop_dong_khach_hang_idx').on(t.khachHangId),
  ],
);

/**
 * CH_BacThang – khung phí bậc thang theo số hóa đơn tháng (`Billing.js:priceTier_`, ADR-007 mục 3.1).
 * Đặt cạnh `dich_vu` vì là cấu hình giá. `ma_dv` không có khóa ngoại: `MaDV` không duy nhất
 * trong `dich_vu` (`bestMatch_` chọn theo khách, lĩnh vực, rồi khung chung).
 */
export const bacThang = sales.table(
  'bac_thang',
  {
    ...cotChuan(),
    maDv: text('ma_dv').notNull(),
    /** Khung riêng của một khách; null = khung chung. */
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    /** Khung riêng của một lĩnh vực; null = mọi lĩnh vực. */
    linhVuc: enumText('linh_vuc'),
    tuSoHd: integer('tu_so_hd').notNull().default(0),
    /** null = "trở lên" (hệ cũ ghi 0 hoặc trống). */
    denSoHd: integer('den_so_hd'),
    /**
     * Bậc "không có hóa đơn" (dòng `0–0` của hệ cũ khi còn bậc khác có `TuSoHD > 0`):
     * chỉ khớp khi số hóa đơn bằng 0. ETL tính sẵn để không phải suy lúc chạy.
     */
    chiKhiKhongHd: boolean('chi_khi_khong_hd').notNull().default(false),
    mucPhi: tien('muc_phi').notNull().default('0'),
    /** Vượt mức: cộng `phi_them` cho mỗi `moi_them_hd` hóa đơn. */
    moiThemHd: integer('moi_them_hd'),
    phiThem: tien('phi_them'),
    /** Thứ tự dòng trên Sheet: hệ cũ lấy bậc khớp đầu tiên. */
    thuTu: integer('thu_tu'),
  },
  (t) => [
    kiemEnum('bac_thang', t.linhVuc, 'LINH_VUC'),
    check('bac_thang_tu_so_hd_chk', sql`${t.tuSoHd} >= 0`),
    check('bac_thang_den_so_hd_chk', sql`${t.denSoHd} is null or ${t.denSoHd} >= ${t.tuSoHd}`),
    check(
      'bac_thang_vuot_muc_chk',
      sql`(${t.moiThemHd} is null) = (${t.phiThem} is null) and (${t.moiThemHd} is null or ${t.moiThemHd} > 0)`,
    ),
    index('bac_thang_ma_dv_idx').on(t.maDv),
    index('bac_thang_khach_hang_idx').on(t.khachHangId),
  ],
);

/**
 * CH_MauVanBan – mẫu văn bản (báo giá, xác nhận đơn, hợp đồng, phụ lục…). `noi_dung` theo cú pháp
 * `@dnl/domain` `mau-van-ban.ts`; đổi mẫu là sửa dữ liệu, không sửa mã. Mẫu đã dùng không bị sửa ngược
 * văn bản cũ vì `van_ban` chụp nội dung mẫu lúc sinh.
 */
export const mauVanBan = sales.table(
  'mau_van_ban',
  {
    ...cotChuan(),
    tenMau: text('ten_mau').notNull(),
    loaiVb: enumText('loai_vb').notNull(),
    /** Nhóm dịch vụ áp dụng, cách nhau bằng dấu phẩy; trống = mọi nhóm. */
    apDung: text('ap_dung'),
    macDinh: boolean('mac_dinh').notNull().default(false),
    kichHoat: boolean('kich_hoat').notNull().default(true),
    maGoc: text('ma_goc'),
    noiDung: text('noi_dung').notNull(),
    capNhat: text('cap_nhat'),
  },
  (t) => [kiemEnum('mau_van_ban', t.loaiVb, 'LOAI_VB'), index('mau_van_ban_loai_idx').on(t.loaiVb)],
);

/**
 * Văn bản đã sinh từ mẫu. Chụp nội dung mẫu và dữ liệu điền lúc sinh nên dựng lại PDF luôn đúng bản
 * đã gửi. Nháp sửa tại chỗ; Đã gửi muốn sửa thì tạo phiên bản mới (`goc_id`, `phien_ban`); Đã ký khóa.
 */
export const vanBan = sales.table(
  'van_ban',
  {
    ...cotChuan(),
    loaiVb: enumText('loai_vb').notNull(),
    tieuDe: text('tieu_de'),
    /** Null khi văn bản lập cho báo giá của khách chưa có hồ sơ. */
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    baoGiaId: uuid('bao_gia_id').references((): AnyPgColumn => baoGia.id),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    hopDongId: uuid('hop_dong_id').references((): AnyPgColumn => hopDong.id),
    phuLucId: uuid('phu_luc_id'),
    mauId: uuid('mau_id').references((): AnyPgColumn => mauVanBan.id),
    mauCode: text('mau_code'),
    mauTen: text('mau_ten'),
    mauNoiDung: text('mau_noi_dung').notNull(),
    /** Biến đã điền ({ TenBien: giá trị }) và dữ liệu cho các khối (bảng dịch vụ, bên ký…). */
    duLieu: jsonb('du_lieu').notNull(),
    gocId: uuid('goc_id').references((): AnyPgColumn => vanBan.id),
    phienBan: integer('phien_ban').notNull().default(1),
    trangThai: enumText('trang_thai').notNull().default('nhap'),
    ngayGui: date('ngay_gui'),
    ngayKy: date('ngay_ky'),
    linkBanKy: text('link_ban_ky'),
  },
  (t) => [
    kiemEnum('van_ban', t.loaiVb, 'LOAI_VB'),
    kiemEnum('van_ban', t.trangThai, 'TT_VB'),
    unique('van_ban_goc_phien_ban_uq').on(t.gocId, t.phienBan),
    index('van_ban_khach_hang_idx').on(t.khachHangId),
    index('van_ban_hop_dong_idx').on(t.hopDongId),
    index('van_ban_bao_gia_idx').on(t.baoGiaId),
    index('van_ban_don_hang_idx').on(t.donHangId),
  ],
);

/** HopDong_PhuLuc – phụ lục: đường duy nhất để đổi hợp đồng đã ký (C8). */
export const hopDongPhuLuc = sales.table(
  'hop_dong_phu_luc',
  {
    ...cotChuan(),
    hopDongId: uuid('hop_dong_id')
      .notNull()
      .references((): AnyPgColumn => hopDong.id),
    soPl: text('so_pl').notNull(),
    tieuDe: text('tieu_de').notNull(),
    noiDung: text('noi_dung'),
    hieuLucTu: date('hieu_luc_tu'),
    /** Gia hạn: đến ngày mới của hợp đồng khi phụ lục được ký. */
    denNgayMoi: date('den_ngay_moi'),
    /** Giá trị bổ sung cộng vào hợp đồng khi phụ lục được ký. */
    giaTriThem: tien('gia_tri_them'),
    vanBanId: uuid('van_ban_id').references((): AnyPgColumn => vanBan.id),
    trangThai: text('trang_thai').notNull().default('nhap'),
    ngayKy: date('ngay_ky'),
    linkBanKy: text('link_ban_ky'),
  },
  (t) => [
    check('hop_dong_phu_luc_trang_thai_chk', sql`${t.trangThai} in ('nhap', 'da_ky')`),
    unique('hop_dong_phu_luc_so_uq').on(t.hopDongId, t.soPl),
    index('hop_dong_phu_luc_hop_dong_idx').on(t.hopDongId),
  ],
);

/** GioiThieuDT – lượt gửi hồ sơ khách cho đối tác (K18). Bản này chỉ xem và cập nhật kết quả. */
export const gioiThieuDt = sales.table(
  'gioi_thieu_dt',
  {
    ...cotChuan(),
    ngayGui: thoiDiem('ngay_gui'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    doiTacCode: text('doi_tac_code'),
    dichVu: text('dich_vu'),
    kenh: text('kenh'),
    nguoiGui: nguoiDung('nguoi_gui'),
    tieuDe: text('tieu_de'),
    noiDung: text('noi_dung'),
    taiLieu: text('tai_lieu'),
    dongYChiaSe: boolean('dong_y_chia_se').notNull().default(false),
    trangThai: enumText('trang_thai'),
    ghiChuDt: text('ghi_chu_dt'),
    ngayCapNhat: thoiDiem('ngay_cap_nhat'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
  },
  (t) => [
    kiemEnum('gioi_thieu_dt', t.trangThai, 'TT_GTD'),
    index('gioi_thieu_dt_khach_hang_idx').on(t.khachHangId),
  ],
);
