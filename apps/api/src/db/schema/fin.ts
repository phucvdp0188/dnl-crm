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
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  cotBangCon,
  cotChuan,
  enumText,
  kiemEnum,
  nguoiDung,
  thoiDiem,
  tien,
  phanTram,
} from './_chung.js';
import { khachHang, khDichVu } from './crm.js';
import { donHang } from './sales.js';

/** Thu chi, công nợ (KE_HOACH 3.2; công nợ và phí định kỳ theo ADR-007). */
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
    /** Phiếu chi từ đề xuất (`DeXuat.MaTT`) hay chốt KPI (`KPI_Chot`) của hệ cũ: chỉ sửa ghi chú. */
    nguonCu: text('nguon_cu'),
  },
  (t) => [
    kiemEnum('thanh_toan', t.loai, 'LOAI_TC'),
    kiemEnum('thanh_toan', t.hinhThuc, 'HINH_THUC_TT'),
    kiemEnum('thanh_toan', t.doiTuong, 'DOI_TUONG_TC'),
    check('thanh_toan_nguon_cu_chk', sql`${t.nguonCu} in ('de_xuat', 'kpi')`),
    // Sổ thu chi theo ngày (K20).
    index('thanh_toan_ngay_idx').on(t.ngayTt),
    index('thanh_toan_khach_hang_idx').on(t.khachHangId),
    // Danh sách phiếu thu theo ngày (S57).
    index('thanh_toan_loai_ngay_idx').on(t.loai, t.ngayTt),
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
    /** Mã công nợ của hệ cũ, giữ để truy vết sau khi đã có `cong_no_id` (ADR-007 mục 3.4). */
    congNoCode: text('cong_no_code').notNull(),
    /** Null khi mã không tìm thấy lúc chuyển dữ liệu (cảnh báo `phan_bo_mo_coi`). */
    congNoId: uuid('cong_no_id').references((): AnyPgColumn => congNo.id),
    soTien: tien('so_tien').notNull(),
  },
  (t) => [
    unique('phan_bo_thanh_toan_thanh_toan_stt_uq').on(t.thanhToanId, t.stt),
    index('phan_bo_thanh_toan_cong_no_idx').on(t.congNoCode),
    index('phan_bo_thanh_toan_cong_no_id_idx').on(t.congNoId),
  ],
);

/**
 * HoaDonThang – số hóa đơn phát sinh của một khách trong một tháng; đầu vào của phí bậc thang
 * (`Billing.js:invoiceCount_`, ADR-007 mục 3.2). Kỳ ở đây **chỉ** là `YYYY-MM`.
 */
export const hoaDonThang = fin.table(
  'hoa_don_thang',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    ky: text('ky').notNull(),
    soHdDauVao: integer('so_hd_dau_vao').notNull().default(0),
    soHdDauRa: integer('so_hd_dau_ra').notNull().default(0),
    tongTienDauVao: tien('tong_tien_dau_vao'),
    tongTienDauRa: tien('tong_tien_dau_ra'),
    thueGtgtDauVao: tien('thue_gtgt_dau_vao'),
    thueGtgtDauRa: tien('thue_gtgt_dau_ra'),
    /** null (không nhập) khác 0 (`Db.js:NUM_BLANK`): null = áp phụ thu XNK theo hồ sơ khách. */
    toKhaiXnk: integer('to_khai_xnk'),
    /** Thay chuỗi `GhiChu = 'Không phát sinh'` của `Billing.js:hd_khongPS_`. */
    khongPhatSinh: boolean('khong_phat_sinh').notNull().default(false),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    check('hoa_don_thang_ky_chk', sql`${t.ky} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check('hoa_don_thang_so_hd_chk', sql`${t.soHdDauVao} >= 0 and ${t.soHdDauRa} >= 0`),
    check('hoa_don_thang_to_khai_chk', sql`${t.toKhaiXnk} is null or ${t.toKhaiXnk} >= 0`),
    uniqueIndex('hoa_don_thang_khach_ky_uq')
      .on(t.khachHangId, t.ky)
      .where(sql`${t.deletedAt} is null`),
    index('hoa_don_thang_ky_idx').on(t.ky),
  ],
);

/**
 * CongNo – dòng phí phải thu của một khách cho một kỳ (`Billing.js:debt_generate_`, ADR-007 mục 3.3).
 * Khóa nối tới dịch vụ khách nằm trong văn bản `DienGiai` của hệ cũ, nay là `kh_dich_vu_id`.
 * Kỳ giữ đúng ba dạng của hệ cũ (`YYYY-MM`, `YYYY-Qn`, `YYYY`) – ngoại lệ có ghi của quy ước
 * "kỳ `YYYY-MM`" trong CLAUDE.md, chỉ cho cột này (Q3).
 */
export const congNo = fin.table(
  'cong_no',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    /** `phi_dinh_ky` (`[DVK…]`), `no_cu` (`[NOCU]`), `nhap_tay` (còn lại). */
    nguon: enumText('nguon').notNull(),
    /** Bắt buộc khi `nguon = phi_dinh_ky`. */
    khDichVuId: uuid('kh_dich_vu_id').references((): AnyPgColumn => khDichVu.id),
    /** Giữ như hệ cũ: dùng cho khóa chống trùng và lọc mảng nghiệp vụ. */
    maDv: text('ma_dv'),
    ky: text('ky').notNull(),
    loaiKy: enumText('loai_ky').notNull(),
    /** `Finance.js:fin_kyStart_`: dùng để sắp xếp, lọc khoảng, ghi sổ. */
    ngayDauKy: date('ngay_dau_ky').notNull(),
    /** null khi không phải phí bậc thang. */
    soLuongHd: integer('so_luong_hd'),
    donGia: tien('don_gia').notNull().default('0'),
    phuThu: tien('phu_thu').notNull().default('0'),
    giamGia: tien('giam_gia').notNull().default('0'),
    soTien: tien('so_tien').notNull().default('0'),
    /** Lấy theo khách (`KhachHang.ThueVAT`), null với nợ cũ. */
    thueVat: enumText('thue_vat'),
    tienVat: tien('tien_vat').notNull().default('0'),
    tongTien: tien('tong_tien').notNull().default('0'),
    /** Phần đã thu **không có phiếu**: nợ cũ nhập kèm số đã thu, dư lệch khi chuyển dữ liệu. */
    daThuKhiLap: tien('da_thu_khi_lap').notNull().default('0'),
    /** `da_thu_khi_lap` + tổng phân bổ của phiếu thu còn hiệu lực; tính lại trong transaction. */
    daThu: tien('da_thu').notNull().default('0'),
    giamTru: tien('giam_tru').notNull().default('0'),
    loaiGiamTru: enumText('loai_giam_tru'),
    lyDoGiamTru: text('ly_do_giam_tru'),
    giamTruBoi: nguoiDung('giam_tru_boi'),
    giamTruLuc: thoiDiem('giam_tru_luc'),
    /** Cột sinh, có thể âm khi tính lại ra phí nhỏ hơn số đã thu (Q9). */
    conLai: tien('con_lai').generatedAlwaysAs(sql`tong_tien - da_thu - giam_tru`),
    hanTt: date('han_tt'),
    /** Hạn hiệu lực `Finance.js:fin_due_` tính khi đọc, không lưu. */
    hanGiaHan: date('han_gia_han'),
    giaHanLan: integer('gia_han_lan').notNull().default(0),
    trangThai: enumText('trang_thai').notNull(),
    /** `YYYY-Qn` khi khách thu gộp theo quý (thay nhãn "Thu theo Quý" trong `DienGiai`). */
    quyThu: text('quy_thu'),
    /** Chỉ để hiển thị: bỏ tiền tố `[DVK…]`, `[NOCU]` khi chuyển dữ liệu. */
    dienGiai: text('dien_giai'),
    soHdXuat: text('so_hd_xuat'),
    ngayHdXuat: date('ngay_hd_xuat'),
    fileHdXuat: text('file_hd_xuat'),
    /** Từ sheet lưu trữ `CongNo_LT`; dòng lưu trữ vẫn chặn trùng và vào sổ đối chiếu (Q10, Q19). */
    luuTru: boolean('luu_tru').notNull().default(false),
  },
  (t) => [
    kiemEnum('cong_no', t.nguon, 'NGUON_CN'),
    kiemEnum('cong_no', t.loaiKy, 'LOAI_KY'),
    kiemEnum('cong_no', t.thueVat, 'VAT'),
    kiemEnum('cong_no', t.loaiGiamTru, 'LOAI_GIAM_TRU'),
    kiemEnum('cong_no', t.trangThai, 'TT_CN'),
    check('cong_no_ky_chk', sql`${t.ky} ~ '^[0-9]{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$'`),
    check('cong_no_quy_thu_chk', sql`${t.quyThu} is null or ${t.quyThu} ~ '^[0-9]{4}-Q[1-4]$'`),
    check('cong_no_tong_tien_chk', sql`${t.tongTien} = ${t.soTien} + ${t.tienVat}`),
    check(
      'cong_no_kh_dich_vu_chk',
      sql`${t.nguon} <> 'phi_dinh_ky' or ${t.khDichVuId} is not null`,
    ),
    check('cong_no_gia_han_lan_chk', sql`${t.giaHanLan} >= 0`),
    check('cong_no_giam_tru_chk', sql`${t.giamTru} >= 0 and ${t.daThuKhiLap} >= 0`),
    // Chống trùng lập phí như hệ cũ: khách + mã dịch vụ + kỳ (Q6).
    uniqueIndex('cong_no_phi_dinh_ky_uq')
      .on(t.khachHangId, t.maDv, t.ky)
      .where(sql`${t.nguon} = 'phi_dinh_ky' and ${t.deletedAt} is null`),
    // Nhập nợ cũ (S57): cùng khóa chống trùng của `Billing.js:debt_oldAnalyze_` (khách + kỳ + tổng tiền);
    // chạy lại hay chạy song song không nhân đôi.
    uniqueIndex('cong_no_no_cu_uq')
      .on(t.khachHangId, t.ky, t.tongTien)
      .where(sql`${t.nguon} = 'no_cu' and ${t.deletedAt} is null and not ${t.luuTru}`),
    index('cong_no_so_hd_xuat_idx')
      .on(t.soHdXuat)
      .where(sql`${t.soHdXuat} is not null`),
    index('cong_no_khach_ky_idx').on(t.khachHangId, t.ngayDauKy),
    index('cong_no_han_tt_idx').on(t.hanTt),
    index('cong_no_kh_dich_vu_idx').on(t.khDichVuId),
    index('cong_no_con_no_idx')
      .on(t.trangThai)
      .where(sql`${t.conLai} > 0`),
  ],
);

/**
 * DoiChieuCN – biên bản đối chiếu công nợ (`Finance.js` A1, ADR-007 mục 3.5).
 * Link khách xác nhận dùng `sys.public_link` (`muc_dich = 'doi_chieu_cong_no'`), không lưu token.
 */
export const doiChieu = fin.table(
  'doi_chieu',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    /** null = từ đầu. */
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    dauKy: tien('dau_ky').notNull().default('0'),
    phatSinh: tien('phat_sinh').notNull().default('0'),
    daThu: tien('da_thu').notNull().default('0'),
    /** Có thể âm: công ty còn giữ tiền trả trước. */
    cuoiKy: tien('cuoi_ky').notNull().default('0'),
    /** Ảnh chụp các dòng PS, TT lúc lập – bản chụp bất biến nên giữ JSONB. */
    chiTiet: jsonb('chi_tiet'),
    nguoiLap: nguoiDung('nguoi_lap'),
    ngayLap: thoiDiem('ngay_lap'),
    trangThai: enumText('trang_thai').notNull(),
    ngayGui: thoiDiem('ngay_gui'),
    kenh: enumText('kenh'),
    khLuc: thoiDiem('kh_luc'),
    khTen: text('kh_ten'),
    khSoTien: tien('kh_so_tien'),
    khYKien: text('kh_y_kien'),
    khFile: text('kh_file'),
    xuLy: text('xu_ly'),
    nhacLan: integer('nhac_lan').notNull().default(0),
  },
  (t) => [
    kiemEnum('doi_chieu', t.trangThai, 'TT_DC'),
    kiemEnum('doi_chieu', t.kenh, 'KENH_DC'),
    index('doi_chieu_khach_hang_idx').on(t.khachHangId),
  ],
);

/** NhacNo – nhật ký nhắc nợ (`Finance.js` A2, ADR-007 mục 3.6). Chỉ thêm, không sửa. */
export const nhacNo = fin.table(
  'nhac_no',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    luc: thoiDiem('luc'),
    loai: enumText('loai').notNull(),
    /** Chuỗi `Loai` gốc của hệ cũ khi không khớp danh sách (`loai = khac`). */
    loaiGoc: text('loai_goc'),
    /** Mốc số ngày quá hạn. */
    moc: integer('moc'),
    soTien: tien('so_tien'),
    kenh: enumText('kenh'),
    /** null = hệ thống gửi tự động. */
    nguoiThucHien: nguoiDung('nguoi_thuc_hien'),
    ketQua: text('ket_qua'),
    ghiChu: text('ghi_chu'),
    henTra: date('hen_tra'),
  },
  (t) => [
    kiemEnum('nhac_no', t.loai, 'LOAI_NHAC_NO'),
    kiemEnum('nhac_no', t.kenh, 'KENH_NHAC'),
    index('nhac_no_khach_hang_idx').on(t.khachHangId),
    index('nhac_no_luc_idx').on(t.luc),
  ],
);

/** GiaHanTT – đề nghị gia hạn thanh toán, có duyệt (`Finance.js:gh_*`, ADR-007 mục 3.7). */
export const giaHanTt = fin.table(
  'gia_han_tt',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    soTien: tien('so_tien').notNull().default('0'),
    hanCu: date('han_cu'),
    hanMoi: date('han_moi'),
    thoaThuan: text('thoa_thuan'),
    fileDinhKem: text('file_dinh_kem'),
    lan: integer('lan').notNull().default(1),
    capDuyet: enumText('cap_duyet'),
    nguoiDeNghi: nguoiDung('nguoi_de_nghi'),
    ngayDeNghi: thoiDiem('ngay_de_nghi'),
    nguoiDuyetDuKien: nguoiDung('nguoi_duyet_du_kien'),
    trangThai: enumText('trang_thai').notNull(),
    nguoiQuyetDinh: nguoiDung('nguoi_quyet_dinh'),
    ngayQuyetDinh: thoiDiem('ngay_quyet_dinh'),
    yKien: text('y_kien'),
  },
  (t) => [
    kiemEnum('gia_han_tt', t.capDuyet, 'CAP_DUYET_GH'),
    kiemEnum('gia_han_tt', t.trangThai, 'TT_GH'),
    check('gia_han_tt_lan_chk', sql`${t.lan} >= 1`),
    index('gia_han_tt_khach_hang_idx').on(t.khachHangId),
    index('gia_han_tt_trang_thai_idx').on(t.trangThai),
  ],
);

/**
 * Các khoản công nợ của một đề nghị gia hạn (tách chuỗi `GiaHanTT.DsCN`).
 * TODO (lát e): "một khoản chỉ nằm trong một đề nghị đang chờ duyệt" (`gh_request_` kiểm `cho[id]`)
 * phải do service kiểm, vì điều kiện `trang_thai = cho_duyet` nằm ở bảng cha.
 */
export const giaHanTtCongNo = fin.table(
  'gia_han_tt_cong_no',
  {
    ...cotBangCon(),
    giaHanTtId: uuid('gia_han_tt_id')
      .notNull()
      .references((): AnyPgColumn => giaHanTt.id, { onDelete: 'cascade' }),
    congNoId: uuid('cong_no_id')
      .notNull()
      .references((): AnyPgColumn => congNo.id),
  },
  (t) => [
    unique('gia_han_tt_cong_no_cha_stt_uq').on(t.giaHanTtId, t.stt),
    index('gia_han_tt_cong_no_cong_no_idx').on(t.congNoId),
  ],
);

/** RuiRoNo – hồ sơ khách rủi ro nợ phí, 3 mức (`Finance.js:rr_*`, ADR-007 mục 3.8). */
export const ruiRoNo = fin.table(
  'rui_ro_no',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id')
      .notNull()
      .references((): AnyPgColumn => khachHang.id),
    muc: integer('muc').notNull(),
    ngayVao: thoiDiem('ngay_vao'),
    ngayLenMuc: thoiDiem('ngay_len_muc'),
    soThang: integer('so_thang'),
    tongNo: tien('tong_no'),
    buocTiep: text('buoc_tiep'),
    hanBuoc: date('han_buoc'),
    nguoiXuLy: nguoiDung('nguoi_xu_ly'),
    trangThai: enumText('trang_thai').notNull(),
    ngayDong: thoiDiem('ngay_dong'),
  },
  (t) => [
    kiemEnum('rui_ro_no', t.trangThai, 'TT_RR'),
    check('rui_ro_no_muc_chk', sql`${t.muc} between 1 and 3`),
    // Một hồ sơ đang mở cho mỗi khách (`rr_case_`).
    uniqueIndex('rui_ro_no_dang_mo_uq')
      .on(t.khachHangId)
      .where(sql`${t.trangThai} <> 'da_giai_quyet' and ${t.deletedAt} is null`),
    index('rui_ro_no_khach_hang_idx').on(t.khachHangId),
  ],
);

/** Nhật ký xử lý của hồ sơ rủi ro (tách JSON `RuiRoNo.NhatKy`: `{at, u, t}`). */
export const ruiRoNoNhatKy = fin.table(
  'rui_ro_no_nhat_ky',
  {
    ...cotBangCon(),
    ruiRoNoId: uuid('rui_ro_no_id')
      .notNull()
      .references((): AnyPgColumn => ruiRoNo.id, { onDelete: 'cascade' }),
    luc: thoiDiem('luc'),
    nguoi: nguoiDung('nguoi'),
    noiDung: text('noi_dung'),
  },
  (t) => [unique('rui_ro_no_nhat_ky_cha_stt_uq').on(t.ruiRoNoId, t.stt)],
);

/** NoThue – nợ thuế của khách (ADR-008 mục 3.7). Ghi ở `ho-so` (K08). */
export const noThue = fin.table(
  'no_thue',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    loaiThue: enumText('loai_thue'),
    ky: text('ky'),
    soPhaiNop: tien('so_phai_nop'),
    soDaNop: tien('so_da_nop'),
    conNo: tien('con_no'),
    hanNop: date('han_nop'),
    tienPhat: tien('tien_phat'),
    trangThai: enumText('trang_thai'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [
    kiemEnum('no_thue', t.loaiThue, 'LOAI_THUE'),
    kiemEnum('no_thue', t.trangThai, 'TT_NO'),
    index('no_thue_khach_hang_idx').on(t.khachHangId),
  ],
);

/** NoBaoHiem – nợ BHXH, KPCĐ, kèm số liệu thông báo C12-TS. */
export const noBaoHiem = fin.table(
  'no_bao_hiem',
  {
    ...cotChuan(),
    khachHangId: uuid('khach_hang_id').references((): AnyPgColumn => khachHang.id),
    ky: text('ky'),
    soLaoDong: integer('so_lao_dong'),
    soPhaiNop: tien('so_phai_nop'),
    soDaNop: tien('so_da_nop'),
    conNo: tien('con_no'),
    hanNop: date('han_nop'),
    trangThai: enumText('trang_thai'),
    ghiChu: text('ghi_chu'),
    khoan: enumText('khoan'),
    kyTruocNo: tien('ky_truoc_no'),
    phatSinh: tien('phat_sinh'),
    tienLai: tien('tien_lai'),
    soThua: tien('so_thua'),
    quyLuong: tien('quy_luong'),
    chiTiet: jsonb('chi_tiet'),
    maDonVi: text('ma_don_vi'),
    ngayThongBao: date('ngay_thong_bao'),
    fileThongBao: text('file_thong_bao').array(),
  },
  (t) => [
    kiemEnum('no_bao_hiem', t.trangThai, 'TT_NO_BH'),
    kiemEnum('no_bao_hiem', t.khoan, 'KHOAN_BH'),
    index('no_bao_hiem_khach_hang_idx').on(t.khachHangId),
  ],
);

/** HoaHong – bảng hoa hồng người giới thiệu đã chốt (K18, `Sales.js:hh_close_`). */
export const hoaHong = fin.table(
  'hoa_hong',
  {
    ...cotChuan(),
    ky: text('ky'),
    tuNgay: date('tu_ngay'),
    denNgay: date('den_ngay'),
    ngtCode: text('ngt_code').notNull(),
    soDon: integer('so_don'),
    doanhThuDaThu: tien('doanh_thu_da_thu'),
    soTienTinh: tien('so_tien_tinh'),
    dieuChinh: tien('dieu_chinh'),
    soTien: tien('so_tien'),
    trangThai: enumText('trang_thai'),
    ngayChi: date('ngay_chi'),
    phieuChiId: uuid('phieu_chi_id').references((): AnyPgColumn => thanhToan.id),
    nguoiChot: nguoiDung('nguoi_chot'),
    ngayChot: thoiDiem('ngay_chot'),
    ghiChu: text('ghi_chu'),
  },
  (t) => [kiemEnum('hoa_hong', t.trangThai, 'TT_HH'), index('hoa_hong_ngt_idx').on(t.ngtCode)],
);

/**
 * Khoản thu đã tính trong một bảng hoa hồng (`HoaHong.ChiTiet`). `phieu_code` duy nhất: một phiếu chỉ được chốt
 * một lần. Hủy chốt thì xóa hẳn các dòng này (nhật ký giữ lại).
 */
export const hoaHongKhoan = fin.table(
  'hoa_hong_khoan',
  {
    ...cotBangCon(),
    hoaHongId: uuid('hoa_hong_id')
      .notNull()
      .references((): AnyPgColumn => hoaHong.id),
    phieuCode: text('phieu_code').notNull(),
    donCode: text('don_code'),
    coSo: tien('co_so'),
    tyLe: phanTram('ty_le'),
    hoaHong: tien('hoa_hong'),
  },
  (t) => [
    unique('hoa_hong_khoan_hoa_hong_stt_uq').on(t.hoaHongId, t.stt),
    unique('hoa_hong_khoan_phieu_uq').on(t.phieuCode),
  ],
);
