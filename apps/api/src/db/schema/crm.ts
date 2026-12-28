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
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
  numeric,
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
import { tinDi } from './sys.js';
import { donHang } from './sales.js';
import { duAn } from './ops.js';

/**
 * Khách hàng, liên hệ, cơ hội (KE_HOACH 3.2). Ánh xạ cột: `docs/migration-mapping.md`.
 * Tham chiếu tới bảng ngoài pilot (người giới thiệu, đối tác…) giữ mã cũ ở cột `*_code`.
 */
export const crm = pgSchema('crm');

/** LienHe – người liên hệ. */
export const lienHe = crm.table(
  'lien_he',
  {
    ...cotChuan(),
    hoTen: text('ho_ten'),
    sdt: text('sdt'),
    email: text('email'),
    chucDanh: text('chuc_danh'),
    diaChi: text('dia_chi'),
    ngtCode: text('ngt_code'),
    nguoiPhuTrach: nguoiDung('nguoi_phu_trach'),
    ghiChu: text('ghi_chu'),
    zaloUid: text('zalo_uid'),
    zaloTen: text('zalo_ten'),
    zaloTuongTacCuoi: thoiDiem('zalo_tuong_tac_cuoi'),
    zaloKhongPh: integer('zalo_khong_ph'),
    zaloUuTienEmail: boolean('zalo_uu_tien_email'),
    zaloNhacLuc: thoiDiem('zalo_nhac_luc'),
    zaloMaMoi: text('zalo_ma_moi'),
  },
  (t) => [index('lien_he_nguoi_phu_trach_idx').on(t.nguoiPhuTrach)],
);

/** KhachHang – hồ sơ khách. Ba cột phụ trách dùng cho `ScopeService.customerCondition`. */
export const khachHang = crm.table(
  'khach_hang',
  {
    ...cotChuan(),
    tenDn: text('ten_dn'),
    mst: text('mst'),
    maDinhDanh: text('ma_dinh_danh'),
    diaChi: text('dia_chi'),
    nguoiDaiDien: text('nguoi_dai_dien'),
    chucVuNdd: text('chuc_vu_ndd'),
    sdt: text('sdt'),
    email: text('email'),
    loaiHinh: enumText('loai_hinh'),
    linhVuc: enumText('linh_vuc'),
    coXnk: boolean('co_xnk'),
    phuThuXnk: phanTram('phu_thu_xnk'),
    thueVat: enumText('thue_vat'),
    kyKeKhaiThue: enumText('ky_ke_khai_thue'),
    coLaoDong: boolean('co_lao_dong'),
    ngayBatDau: date('ngay_bat_dau'),
    tinhTrang: enumText('tinh_trang'),
    trangThai: enumText('trang_thai'),
    loaiKh: enumText('loai_kh'),
    nguonKhach: enumText('nguon_khach'),
    ngtCode: text('ngt_code'),
    lienHeId: uuid('lien_he_id').references((): AnyPgColumn => lienHe.id),
    giayPhepKd: text('giay_phep_kd'),
    nvPhuTrach: nguoiDung('nv_phu_trach'),
    truongNhom: nguoiDung('truong_nhom'),
    nvPhapLy: nguoiDung('nv_phap_ly'),
    thuMucDrive: text('thu_muc_drive'),
    ghiChu: text('ghi_chu'),
    zaloUid: text('zalo_uid'),
    zaloTen: text('zalo_ten'),
    zaloTuongTacCuoi: thoiDiem('zalo_tuong_tac_cuoi'),
    zaloNhacGiuLuc: thoiDiem('zalo_nhac_giu_luc'),
    boChungTu: jsonb('bo_chung_tu'),
    kyKetXuat: enumText('ky_ket_xuat'),
    kyKiemKe: enumText('ky_kiem_ke'),
    nhapLieuRieng: jsonb('nhap_lieu_rieng'),
    tamNgungNo: date('tam_ngung_no'),
    /** null = theo mặc định (có khi có lao động). */
    dongKpcd: boolean('dong_kpcd'),
    hanNopBh: enumText('han_nop_bh'),
    cccd: text('cccd'),
    ngayCapCccd: date('ngay_cap_cccd'),
    noiCapCccd: text('noi_cap_cccd'),
    tenDnDuKien: text('ten_dn_du_kien'),
    chuyenTuCaNhan: jsonb('chuyen_tu_ca_nhan'),
    ngayDoiTt: date('ngay_doi_tt'),
    lyDoTt: text('ly_do_tt'),
    laDoiTacGui: boolean('la_doi_tac_gui').notNull().default(false),
    dauMoiDt: text('dau_moi_dt'),
    khGuiId: uuid('kh_gui_id').references((): AnyPgColumn => khachHang.id),
    /** Khách từ chối tin quảng bá ZNS (`KhachHang.ZNS_TuChoi`): chiến dịch không gửi cho khách này. */
    znsTuChoi: boolean('zns_tu_choi').notNull().default(false),
  },
  (t) => [
    kiemEnum('khach_hang', t.loaiHinh, 'LOAI_HINH'),
    kiemEnum('khach_hang', t.linhVuc, 'LINH_VUC'),
    kiemEnum('khach_hang', t.thueVat, 'VAT'),
    kiemEnum('khach_hang', t.kyKeKhaiThue, 'KY_KE_KHAI'),
    kiemEnum('khach_hang', t.tinhTrang, 'TINH_TRANG_DN'),
    kiemEnum('khach_hang', t.trangThai, 'TT_KH'),
    kiemEnum('khach_hang', t.loaiKh, 'LOAI_KH'),
    kiemEnum('khach_hang', t.nguonKhach, 'NGUON_KH'),
    kiemEnum('khach_hang', t.kyKetXuat, 'KY_KET_XUAT'),
    kiemEnum('khach_hang', t.kyKiemKe, 'KY_KIEM_KE'),
    kiemEnum('khach_hang', t.hanNopBh, 'HAN_NOP_BH'),
    index('khach_hang_mst_idx').on(t.mst),
    index('khach_hang_nv_phu_trach_idx').on(t.nvPhuTrach),
    index('khach_hang_truong_nhom_idx').on(t.truongNhom),
    index('khach_hang_nv_phap_ly_idx').on(t.nvPhapLy),
  ],
);

/** KH_LienHe – người liên hệ của doanh nghiệp. */
export const khLienHe = crm.table(
  'kh_lien_he',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    lienHeId: uuid('lien_he_id')
      .notNull()
      .references((): AnyPgColumn => lienHe.id),
    vaiTro: text('vai_tro'),
    nhanTb: boolean('nhan_tb').notNull().default(false),
    ghiChu: text('ghi_chu'),
    /** Khóa loại tin; rỗng = theo vai trò. */
    loaiTin: text('loai_tin').array(),
    kenhTin: text('kenh_tin'),
  },
  (t) => [
    index('kh_lien_he_khach_hang_idx').on(t.khachHangId),
    index('kh_lien_he_lien_he_idx').on(t.lienHeId),
  ],
);

/** KH_DichVu – dịch vụ khách đang dùng. `ma_dv` trỏ `sales.dich_vu.ma_dv` (không duy nhất). */
export const khDichVu = crm.table(
  'kh_dich_vu',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    maDv: text('ma_dv').notNull(),
    mucPhiRieng: tien('muc_phi_rieng'),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    trangThai: enumText('trang_thai'),
    ghiChu: text('ghi_chu'),
    kyThuPhi: enumText('ky_thu_phi'),
    /** "5%" hoặc số tiền mỗi quý, giữ nguyên chuỗi như hệ cũ. */
    giamGia: text('giam_gia'),
    hanThuNgay: integer('han_thu_ngay'),
  },
  (t) => [
    kiemEnum('kh_dich_vu', t.trangThai, 'TT_DV'),
    kiemEnum('kh_dich_vu', t.kyThuPhi, 'KY_THU_KH'),
    index('kh_dich_vu_khach_hang_idx').on(t.khachHangId),
  ],
);

/** CoHoi – cơ hội bán hàng. */
export const coHoi = crm.table(
  'co_hoi',
  {
    ...cotChuan(),
    tenCh: text('ten_ch'),
    lienHeId: uuid('lien_he_id').references((): AnyPgColumn => lienHe.id),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    tenDnMoi: text('ten_dn_moi'),
    /** Danh sách MaDV quan tâm. */
    dichVu: text('dich_vu').array(),
    giaTriDuKien: tien('gia_tri_du_kien'),
    giaiDoan: enumText('giai_doan'),
    nguonKhach: enumText('nguon_khach'),
    ngtCode: text('ngt_code'),
    nguoiPhuTrach: nguoiDung('nguoi_phu_trach'),
    ngayDuKienChot: date('ngay_du_kien_chot'),
    ngayHenTiep: date('ngay_hen_tiep'),
    ngayChot: date('ngay_chot'),
    lyDoThua: text('ly_do_thua'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    duAnId: uuid('du_an_id').references((): AnyPgColumn => duAn.id),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('co_hoi', t.giaiDoan, 'GD_CH'),
    kiemEnum('co_hoi', t.nguonKhach, 'NGUON_KH'),
    index('co_hoi_nguoi_phu_trach_idx').on(t.nguoiPhuTrach),
    index('co_hoi_khach_hang_idx').on(t.khachHangId),
  ],
);

/** CoHoi_HoatDong – hoạt động chăm sóc cơ hội. */
export const coHoiHoatDong = crm.table(
  'co_hoi_hoat_dong',
  {
    ...cotChuan(),
    coHoiId: uuid('co_hoi_id')
      .notNull()
      .references((): AnyPgColumn => coHoi.id),
    thoiGian: thoiDiem('thoi_gian'),
    nguoiThucHien: nguoiDung('nguoi_thuc_hien'),
    loai: enumText('loai'),
    noiDung: text('noi_dung'),
    ngayHenTiep: date('ngay_hen_tiep'),
  },
  (t) => [
    kiemEnum('co_hoi_hoat_dong', t.loai, 'LOAI_HDCH'),
    index('co_hoi_hoat_dong_co_hoi_idx').on(t.coHoiId),
  ],
);

/**
 * ChuKySo – chữ ký số của khách, hạn và nhắc gia hạn (S18, việc 2.2). Ánh xạ: `docs/migration-mapping.md`.
 * `lich_su` là JSON như hệ cũ (tối đa 30 mục). `thay_bang_id` nối bản cũ với bản mới khi cấp chứng thư mới.
 */
export const chuKySo = crm.table(
  'chu_ky_so',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    nhaCungCap: text('nha_cung_cap'),
    tenTrenCks: text('ten_tren_cks'),
    soSerial: text('so_serial'),
    goiNam: enumText('goi_nam'),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    nguoiGiuToken: text('nguoi_giu_token'),
    /** Link Drive dạng chữ khi chuyển từ hệ cũ, hoặc `tep:<id>` (ADR-003). */
    fileChungThu: text('file_chung_thu'),
    ghiChu: text('ghi_chu'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    trangThaiLh: enumText('trang_thai_lh'),
    lanNhacCuoi: thoiDiem('lan_nhac_cuoi'),
    kenhNhacCuoi: text('kenh_nhac_cuoi'),
    trangThaiSd: enumText('trang_thai_sd'),
    ngayNgung: date('ngay_ngung'),
    lyDoNgung: text('ly_do_ngung'),
    thayBangId: uuid('thay_bang_id').references((): AnyPgColumn => chuKySo.id),
    lichSu: jsonb('lich_su'),
  },
  (t) => [
    kiemEnum('chu_ky_so', t.goiNam, 'GOI_CKS'),
    kiemEnum('chu_ky_so', t.trangThaiLh, 'TT_LH'),
    kiemEnum('chu_ky_so', t.trangThaiSd, 'TT_SD_CKS'),
    index('chu_ky_so_khach_hang_idx').on(t.khachHangId),
    index('chu_ky_so_den_ngay_idx').on(t.denNgay),
  ],
);

/** DichVuCoHan – dịch vụ có thời hạn ngoài chữ ký số (S18). `doi_tac_code` giữ mã chữ như `chi_tiet_don`. */
export const dichVuCoHan = crm.table(
  'dich_vu_co_han',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    maDv: text('ma_dv'),
    tenDv: text('ten_dv'),
    doiTacCode: text('doi_tac_code'),
    nhaCungCap: text('nha_cung_cap'),
    soSerial: text('so_serial'),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
    trangThai: enumText('trang_thai'),
    trangThaiLh: enumText('trang_thai_lh'),
    lanNhacCuoi: thoiDiem('lan_nhac_cuoi'),
    kenhNhacCuoi: text('kenh_nhac_cuoi'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('dich_vu_co_han', t.trangThai, 'TT_DVCH'),
    kiemEnum('dich_vu_co_han', t.trangThaiLh, 'TT_LH'),
    index('dich_vu_co_han_khach_hang_idx').on(t.khachHangId),
    index('dich_vu_co_han_den_ngay_idx').on(t.denNgay),
  ],
);

/**
 * Sự kiện Zalo vào (ADR-010 mục 4.3): webhook và đối soát cùng ghi một bảng. `ma_ngoai` duy nhất chống gửi lại.
 * Dòng `chua_lien_ket` là hộp "chưa liên kết" (Z74). Nội dung bị xóa sau 90 ngày (Q20), siêu dữ liệu giữ lại.
 */
export const zaloSuKien = crm.table(
  'zalo_su_kien',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    maNgoai: text('ma_ngoai').notNull(),
    nguon: text('nguon').notNull(),
    uid: text('uid').notNull(),
    tenZalo: text('ten_zalo'),
    loai: text('loai').notNull(),
    noiDung: text('noi_dung'),
    lucGui: timestamp('luc_gui', { withTimezone: true }).notNull(),
    trangThai: text('trang_thai').notNull().default('cho_xu_ly'),
    ketQuaMa: text('ket_qua_ma'),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id, {
      onDelete: 'set null',
    }),
    lienHeId: uuid('lien_he_id').references((): AnyPgColumn => lienHe.id, { onDelete: 'set null' }),
    xoaNoiDungLuc: timestamp('xoa_noi_dung_luc', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Cột chung để @dnl/migrate nạp lại không đổi gì (xóa mềm dòng đã chuyển mà nguồn không còn). */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('zalo_su_kien_ma_ngoai_uq').on(t.maNgoai),
    index('zalo_su_kien_trang_thai_idx').on(t.trangThai, t.lucGui),
    index('zalo_su_kien_uid_idx').on(t.uid),
    check(
      'zalo_su_kien_trang_thai_chk',
      sql`${t.trangThai} in ('cho_xu_ly','da_xu_ly','chua_lien_ket','bo_qua','loi')`,
    ),
    check('zalo_su_kien_nguon_chk', sql`${t.nguon} in ('webhook','doi_soat','chuyen_du_lieu')`),
  ],
);

/** TraoDoi (tối thiểu, Q12): tin trao đổi với khách. Cổng khách (ADR-009) dùng lại bảng này. */
export const traoDoi = crm.table(
  'trao_doi',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    benGui: text('ben_gui').notNull(),
    nguoiGui: nguoiDung('nguoi_gui'),
    kenh: text('kenh').notNull(),
    noiDung: text('noi_dung'),
    /** `z:<msg_id>@<mã khách>` (Z74): chống ghi trùng. */
    maNgoai: text('ma_ngoai'),
    /** Tin nhân viên gửi từ app: nhóm tin trong `sys.tin_di`, để xem trạng thái gửi. */
    nhomTinId: uuid('nhom_tin_id'),
    luc: timestamp('luc', { withTimezone: true }).notNull(),
    /** Nhân viên đã mở luồng (`NV_DaXem` hệ cũ): một người mở là đã xem cho cả công ty. Trống = chưa đọc. */
    nvDaXemLuc: timestamp('nv_da_xem_luc', { withTimezone: true }),
    xoaNoiDungLuc: timestamp('xoa_noi_dung_luc', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Cột chung để @dnl/migrate nạp lại không đổi gì (xóa mềm dòng đã chuyển mà nguồn không còn). */
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    uniqueIndex('trao_doi_ma_ngoai_uq').on(t.maNgoai),
    index('trao_doi_khach_hang_idx').on(t.khachHangId, t.luc),
    index('trao_doi_chua_doc_idx')
      .on(t.khachHangId)
      .where(sql`${t.benGui} = 'khach' and ${t.nvDaXemLuc} is null and ${t.deletedAt} is null`),
    check('trao_doi_ben_gui_chk', sql`${t.benGui} in ('khach','nhan_vien')`),
    check('trao_doi_kenh_chk', sql`${t.kenh} in ('zalo','cong_khach','email')`),
  ],
);

/** HoaDonDienTu – gói hóa đơn điện tử của khách (K08). Số đã dùng tính từ `fin.hoa_don_thang`, không lưu. */
export const goiHddt = crm.table(
  'goi_hddt',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    nhaCungCap: text('nha_cung_cap'),
    /** Mẫu số / ký hiệu. */
    kyHieu: text('ky_hieu'),
    goiSoLuong: integer('goi_so_luong').notNull(),
    ngayMua: date('ngay_mua'),
    soDaDungDauKy: integer('so_da_dung_dau_ky').notNull().default(0),
    trangThai: enumText('trang_thai').notNull().default('dang_dung'),
    /** Link Drive dạng chữ khi chuyển từ hệ cũ, hoặc `tep:<id>` (ADR-003). */
    fileHopDong: text('file_hop_dong'),
    ghiChu: text('ghi_chu'),
    donHangId: uuid('don_hang_id').references((): AnyPgColumn => donHang.id),
  },
  (t) => [
    kiemEnum('goi_hddt', t.trangThai, 'TT_GOI_HDDT'),
    index('goi_hddt_khach_hang_idx').on(t.khachHangId),
  ],
);

/** KH_CoQuan – cơ quan thuế, BHXH… quản lý khách và tài khoản nộp tiền (K08). */
export const coQuanQuanLy = crm.table(
  'co_quan_quan_ly',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    loai: text('loai'),
    tenCoQuan: text('ten_co_quan'),
    maCoQuan: text('ma_co_quan'),
    /** Mã đơn vị tham gia BHXH. */
    maDonVi: text('ma_don_vi'),
    cuPhapNop: text('cu_phap_nop'),
    /** `[{so, nh, ten}]`. */
    taiKhoan: jsonb('tai_khoan'),
    canBo: text('can_bo'),
    sdt: text('sdt'),
    email: text('email'),
    diaChi: text('dia_chi'),
    ghiChu: text('ghi_chu'),
    thuTu: integer('thu_tu').notNull().default(0),
  },
  (t) => [index('co_quan_quan_ly_khach_hang_idx').on(t.khachHangId)],
);

/**
 * Lần gửi form / đơn hàng từ website (ADR-010 mục 5, W21). `ref` chống tạo cơ hội hai lần; thay thẻ `[WEB:ref]`
 * trong ghi chú của hệ cũ. Cũng là nguồn đếm "khách từ website" ở màn cài đặt.
 */
export const webLead = crm.table(
  'web_lead',
  {
    ...cotChuan(),
    ref: text('ref'),
    coHoiId: uuid('co_hoi_id')
      .notNull()
      .references((): AnyPgColumn => coHoi.id),
    lienHeId: uuid('lien_he_id').references((): AnyPgColumn => lienHe.id),
    nguon: text('nguon'),
    trang: text('trang'),
    /** IP của khách do plugin gửi kèm (đã ký). */
    ip: text('ip'),
    luc: thoiDiem('luc'),
  },
  (t) => [
    uniqueIndex('web_lead_ref_uq').on(t.ref),
    index('web_lead_co_hoi_idx').on(t.coHoiId),
    index('web_lead_luc_idx').on(t.luc),
  ],
);

/**
 * DoiTac – đối tác, nhà cung cấp (K18). Cột ở bảng khác giữ mã chữ (`doi_tac_code`), không đặt khóa ngoại.
 * Không lưu mật khẩu hay token của đối tác.
 */
export const doiTac = crm.table(
  'doi_tac',
  {
    ...cotChuan(),
    tenDt: text('ten_dt').notNull(),
    mst: text('mst'),
    diaChi: text('dia_chi'),
    nguoiDaiDien: text('nguoi_dai_dien'),
    sdt: text('sdt'),
    email: text('email'),
    nganHang: text('ngan_hang'),
    soTk: text('so_tk'),
    chuTk: text('chu_tk'),
    /** Nợ phải trả đầu kỳ. */
    congNoDauKy: tien('cong_no_dau_ky'),
    /** Chỉ ghi nhận: công thức công nợ (`Sales.js:dt_debt_`) không dùng. */
    ngayDauKy: date('ngay_dau_ky'),
    trangThai: enumText('trang_thai'),
    ghiChu: text('ghi_chu'),
    /** Hoa hồng NCC trả công ty mặc định: "10%" hoặc số tiền. */
    hhGioiThieu: text('hh_gioi_thieu'),
    zaloUid: text('zalo_uid'),
    zaloTen: text('zalo_ten'),
    zaloTuongTacCuoi: thoiDiem('zalo_tuong_tac_cuoi'),
  },
  (t) => [kiemEnum('doi_tac', t.trangThai, 'TT_DT')],
);

/** NguoiGioiThieu – người giới thiệu (K18). Cột ở bảng khác giữ mã chữ (`ngt_code`). */
export const nguoiGioiThieu = crm.table(
  'nguoi_gioi_thieu',
  {
    ...cotChuan(),
    hoTen: text('ho_ten').notNull(),
    sdt: text('sdt'),
    email: text('email'),
    quanHe: text('quan_he'),
    /** Trống: chưa có tỷ lệ. */
    tyLeHh: phanTram('ty_le_hh'),
    nganHang: text('ngan_hang'),
    soTk: text('so_tk'),
    chuTk: text('chu_tk'),
    ngayTao: date('ngay_tao'),
    trangThai: enumText('trang_thai'),
    ghiChu: text('ghi_chu'),
    /** Cách tính trên phần NCC thu trực tiếp; `hhgt_muc` là % hoặc số tiền mỗi đơn. */
    hhgtKieu: enumText('hhgt_kieu'),
    hhgtMuc: numeric('hhgt_muc', { precision: 18, scale: 2 }),
    /** Tỷ lệ hoa hồng chờ quản lý duyệt (`ChoDuyet`). */
    choDuyet: boolean('cho_duyet').notNull().default(false),
    zaloUid: text('zalo_uid'),
    zaloTen: text('zalo_ten'),
    zaloTuongTacCuoi: thoiDiem('zalo_tuong_tac_cuoi'),
  },
  (t) => [
    kiemEnum('nguoi_gioi_thieu', t.trangThai, 'TT_DT'),
    kiemEnum('nguoi_gioi_thieu', t.hhgtKieu, 'HHGT_KIEU'),
  ],
);

/** KhaoSat – khảo sát mức hài lòng của khách (menu 14). Link trả lời ở `sys.public_link`, không lưu token ở đây. */
export const khaoSat = crm.table(
  'khao_sat',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    loai: enumText('loai').notNull(),
    /** Mã hồ sơ (sau hồ sơ) hoặc tháng `YYYY-MM` (định kỳ), như cột `Nguon` cũ. */
    nguon: text('nguon'),
    /** Phiếu do `jobs:daily` tạo. */
    tuDong: boolean('tu_dong').notNull().default(false),
    kenh: enumText('kenh'),
    ngayGui: thoiDiem('ngay_gui'),
    /** Ngày cuối còn trả lời được (giờ Việt Nam). */
    hetHan: date('het_han'),
    trangThai: enumText('trang_thai').notNull().default('cho_tra_loi'),
    diem: integer('diem'),
    nps: integer('nps'),
    tieuChi: jsonb('tieu_chi'),
    yKien: text('y_kien'),
    lucTraLoi: thoiDiem('luc_tra_loi'),
    nguoiTraLoi: text('nguoi_tra_loi'),
    /** Nhân viên phụ trách lúc tạo phiếu: người được cộng điểm Bảng việc. */
    nvId: nguoiDung('nv_id'),
    xuLy: text('xu_ly'),
    nguoiXuLy: nguoiDung('nguoi_xu_ly'),
    ngayXuLy: thoiDiem('ngay_xu_ly'),
    nguoiGui: nguoiDung('nguoi_gui'),
  },
  (t) => [
    kiemEnum('khao_sat', t.loai, 'LOAI_KS'),
    kiemEnum('khao_sat', t.kenh, 'KENH_KS'),
    kiemEnum('khao_sat', t.trangThai, 'TT_KS'),
    check('khao_sat_diem_chk', sql`${t.diem} between 1 and 5`),
    check('khao_sat_nps_chk', sql`${t.nps} between 0 and 10`),
    index('khao_sat_khach_hang_idx').on(t.khachHangId),
    index('khao_sat_nv_tra_loi_idx').on(t.nvId, t.lucTraLoi),
    /** Job chạy lại hoặc chạy song song không tạo phiếu thứ hai. */
    uniqueIndex('khao_sat_tu_dong_idx')
      .on(t.khachHangId, t.loai, t.nguon)
      .where(sql`${t.tuDong} and ${t.deletedAt} is null`),
  ],
);

/** ZNS_Mau – mẫu ZNS đã đồng bộ từ Zalo, đơn giá và ghép tham số (menu 07, K35). */
export const znsMau = crm.table(
  'zns_mau',
  {
    ...cotChuan(),
    templateId: text('template_id').notNull(),
    ten: text('ten'),
    tag: enumText('tag'),
    /** Đồng/tin; 0 là chưa có giá, không gửi được. */
    donGia: tien('don_gia').notNull().default('0'),
    /** Đơn giá sửa tay: đồng bộ không ghi đè. */
    giaTay: boolean('gia_tay').notNull().default(false),
    /** Tên tham số của mẫu. */
    thamSo: jsonb('tham_so').notNull().default([]),
    /** Tham số → giá trị hoặc trường CRM `{TenKH}`. */
    ghepTruong: jsonb('ghep_truong').notNull().default({}),
    daDuyet: boolean('da_duyet').notNull().default(false),
    chiChienDich: boolean('chi_chien_dich').notNull().default(false),
    dongBoLuc: thoiDiem('dong_bo_luc'),
  },
  (t) => [
    kiemEnum('zns_mau', t.tag, 'TAG_ZNS'),
    check('zns_mau_don_gia_chk', sql`${t.donGia} >= 0`),
    uniqueIndex('zns_mau_template_uq')
      .on(t.templateId)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** ZNS_ChienDich. Số đã gửi, thành công, lỗi, chi phí tính từ `zns_gui`, không lưu ở đây. */
export const znsChienDich = crm.table(
  'zns_chien_dich',
  {
    ...cotChuan(),
    ten: text('ten').notNull(),
    templateId: text('template_id').notNull(),
    /** Giá trị nhập tay cho tham số mẫu. */
    thamSo: jsonb('tham_so').notNull().default({}),
    /** `BoLocZns` của `@dnl/domain`. */
    boLoc: jsonb('bo_loc').notNull().default({}),
    noiDungOa: text('noi_dung_oa'),
    lich: enumText('lich').notNull().default('ngay'),
    henLuc: thoiDiem('hen_luc'),
    moiNgay: integer('moi_ngay').notNull().default(0),
    trangThai: enumText('trang_thai').notNull().default('nhap'),
    nguoiDuyet: nguoiDung('nguoi_duyet'),
    ngayDuyet: thoiDiem('ngay_duyet'),
    lyDo: text('ly_do'),
    uocTinh: integer('uoc_tinh').notNull().default(0),
    uocOa: integer('uoc_oa').notNull().default(0),
    uocChiPhi: tien('uoc_chi_phi').notNull().default('0'),
  },
  (t) => [
    kiemEnum('zns_chien_dich', t.lich, 'LICH_ZNS'),
    kiemEnum('zns_chien_dich', t.trangThai, 'TT_ZNS_CD'),
    index('zns_chien_dich_trang_thai_idx').on(t.trangThai),
  ],
);

/** Danh sách chốt lúc duyệt (`ZNS_ChienDich.DanhSach`): mỗi khách một dòng, `sdt` (ZNS) hoặc `uid` (tin OA). */
export const znsNguoiNhan = crm.table(
  'zns_nguoi_nhan',
  {
    ...cotBangCon(),
    chienDichId: uuid('chien_dich_id')
      .notNull()
      .references((): AnyPgColumn => znsChienDich.id, { onDelete: 'cascade' }),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    sdt: text('sdt'),
    uid: text('uid'),
  },
  (t) => [
    uniqueIndex('zns_nguoi_nhan_khach_uq').on(t.chienDichId, t.khachHangId),
    uniqueIndex('zns_nguoi_nhan_stt_uq').on(t.chienDichId, t.stt),
    check('zns_nguoi_nhan_dich_chk', sql`num_nonnulls(${t.sdt}, ${t.uid}) = 1`),
  ],
);

/** ZNS_Gui – nhật ký gửi, là nguồn tính chi phí và giới hạn số tin. */
export const znsGui = crm.table(
  'zns_gui',
  {
    ...cotChuan(),
    luc: thoiDiem('luc').notNull(),
    nguon: enumText('nguon').notNull(),
    /** Loại tin nghiệp vụ của tin tự động. */
    loaiTin: text('loai_tin'),
    chienDichId: uuid('chien_dich_id').references((): AnyPgColumn => znsChienDich.id),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    sdt: text('sdt'),
    /** Tin OA miễn phí gửi thay ZNS: không tính tiền, không tính vào giới hạn số tin. */
    quaOa: boolean('qua_oa').notNull().default(false),
    templateId: text('template_id'),
    chiPhi: tien('chi_phi').notNull().default('0'),
    trangThai: enumText('trang_thai').notNull(),
    maLoi: text('ma_loi'),
    ghiChu: text('ghi_chu'),
    msgId: text('msg_id'),
    tinDiId: uuid('tin_di_id').references((): AnyPgColumn => tinDi.id, { onDelete: 'set null' }),
  },
  (t) => [
    kiemEnum('zns_gui', t.nguon, 'NGUON_ZNS'),
    kiemEnum('zns_gui', t.trangThai, 'TT_ZNS_GUI'),
    check('zns_gui_chi_phi_chk', sql`${t.chiPhi} >= 0`),
    index('zns_gui_luc_idx').on(t.luc),
    index('zns_gui_khach_idx').on(t.khachHangId, t.luc),
    index('zns_gui_chien_dich_idx').on(t.chienDichId),
    uniqueIndex('zns_gui_tin_di_uq').on(t.tinDiId),
  ],
);
