import {
  ENUM_CONG_NO,
  ENUM_NGHIEP_VU,
  KHOAN_MUC_GOI_Y,
  la_phieu_lien_quan_luong,
} from '@dnl/domain';
import { Faker, base, en, vi } from '@faker-js/faker';
import { createHmac } from 'node:crypto';
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { chuan_chuoi_so, chuan_tien, type LoaiChuoiSo } from '../chuan-hoa.js';
import {
  doc_jsonl,
  doc_manifest,
  doc_thu_muc_csv,
  ghi_csv,
  ghi_jsonl,
  ghi_manifest,
  tao_thu_muc,
  TEN_SEQ,
  type Dong,
  type Manifest,
  type Sheet,
} from '../io.js';
import { SoIssue, type Issue } from '../issue.js';
import { SHEET_LUU_TRU, SHEET_THAM_CHIEU, TIEU_DE_SHEET, sheet_goc } from '../legacy/sheets.js';
import { che_dong_cai_dat } from '../mapping/cai-dat.js';
import { hash_pbkdf2_cu, hash_sha256_cu } from '../mat-khau.js';

/**
 * Ẩn danh (ADR-005 bước 2): thay tên người, tên doanh nghiệp, SĐT, email, MST, CCCD, địa chỉ,
 * link, văn bản tự do bằng giá trị giả.
 * - Tất định theo khóa `ANON_KEY` (HMAC-SHA256): cùng giá trị gốc → cùng giá trị giả ở mọi bảng.
 * - Giữ định dạng (độ dài, số 0 đầu, dấu gạch MST, chữ số kiểm tra MST) và tính duy nhất.
 * - Mật khẩu: thay bằng hash của `ANON_TEST_PASSWORD`, giữ định dạng (pbkdf2 hoặc SHA-256 cũ).
 * - Bảng cấu hình `CH_*` giữ nguyên (D11), trừ giá trị cài đặt không được chuyển (bí mật).
 */

export type LoaiGiaTri =
  | 'ten_nguoi'
  | 'ten_dn'
  | 'dia_chi'
  | 'sdt'
  | 'email'
  | 'mst'
  | 'cccd'
  | 'ten_dang_nhap'
  | 'zalo_uid'
  | 'link'
  /** `ZNS_Gui.SDT`: số dạng 84…, hoặc chữ "OA" (tin miễn phí) giữ nguyên. */
  | 'sdt_zns'
  /** `ZNS_Gui.KetQua`: giữ mã loại tin (và "thu"), thay lời báo lỗi. */
  | 'zns_ket_qua'
  /** Chữ có biến `{TenKH}`: giữ biến, thay phần chữ. */
  | 'van_ban_giu_bien'
  /** `ZNS_*.ThamSo`, `Map` `{tham_so: chữ}`: mỗi giá trị như `van_ban_giu_bien`. */
  | 'json_tham_so'
  /** `ZNS_ChienDich.DanhSach` `[{MaKH, phone | oa}]`. */
  | 'json_nguoi_nhan'
  /** Nhiều link, mỗi dòng một link (cột file của hệ cũ): thay từng link, giữ số dòng. */
  | 'ds_link'
  | 'van_ban'
  /** Số tiền lương, thù lao: thay bằng số giả cùng số chữ số (cùng số gốc → cùng số giả). */
  | 'so_tien'
  /** `NV_CheDo.PhuCapRieng`: mỗi dòng "mã = số tiền". */
  | 'phu_cap_rieng'
  /** Bản chụp bảng lương, KPI: mọi số từ 1.000 trở lên là tiền; tên và chữ tự do thay giả. */
  | 'json_luong'
  /** `CoHoi.GhiChu`: thay chữ, giữ thẻ `[WEB:ref]` (ETL tách sang `crm.web_lead`). */
  | 'van_ban_giu_the_web'
  /** Văn bản tự do, giữ các mã `BC…`, `CV…`, `DA…`, `DH…` nhắc trong câu (ADR-008 mục 7). */
  | 'van_ban_giu_ma'
  /** `PMKT_ThongTin.TKChiTiet`: mỗi dòng "số hiệu = tên"; giữ số hiệu, thay tên. */
  | 'tk_chi_tiet'
  /** `CV_EmailKH.GuiToi`: danh sách email hoặc tên người nhận. */
  | 'ds_nguoi_nhan'
  /** `BaoCao.NgayGuiKetQua`: "yyyy-MM-dd HH:mm:ss → email + kênh"; giữ thời điểm và tên kênh. */
  | 'moc_gui'
  /** `CV_EmailKH.KetQua`: giữ "Đã gửi" / "Lỗi" (hệ cũ lọc theo tiền tố), thay phần còn lại. */
  | 'ket_qua_gui'
  /** Văn bản tự do nhưng giữ tiền tố/hậu tố có nghĩa (`CongNo.DienGiai`, `LyDoGiamTru`). */
  | 'van_ban_giu_tien_to'
  | 'chuoi_cung_dang'
  | 'xoa'
  /** `KhaoSat.Token` "chuỗi|hạn": bỏ chuỗi, giữ hạn (`chuyen_khao_sat` đọc). */
  | 'giu_han_token'
  | 'json_ca_nhan'
  | 'json_lich_su'
  | 'json_chi_tiet'
  /** `KH_CoQuan.TaiKhoan` `[{so, nh, ten}]`: thay số và tên tài khoản, giữ ngân hàng. */
  | 'json_tai_khoan'
  /** JSON dạng bất kỳ: thay mọi chuỗi tự do, giữ số, ngày, kỳ và mã. */
  | 'json_van_ban'
  /** `DeXuat.DuLieu`: giữ lựa chọn của biểu mẫu, ngày, kỳ, mã, số ngắn; thay phần còn lại. */
  | 'json_bieu_mau'
  /** `DeXuat.Buoc`: chỉ thay ghi chú (`gc`) của cấp duyệt và lần chuyển tiếp. */
  | 'json_buoc_duyet'
  /** `BaoCaoNV.SoLieu`: chỉ thay tên khách và tiêu đề việc; giữ số, mã, nhãn trạng thái. */
  | 'json_so_lieu';

/** Cột cần ẩn danh theo sheet. Cột không có ở đây giữ nguyên. */
export const COT_AN_DANH: Readonly<Record<string, Readonly<Record<string, LoaiGiaTri>>>> = {
  ZNS_Mau: { Map: 'json_tham_so' },
  ZNS_Gui: { SDT: 'sdt_zns', KetQua: 'zns_ket_qua', MsgID: 'chuoi_cung_dang' },
  ZNS_ChienDich: {
    Ten: 'van_ban',
    ThamSo: 'json_tham_so',
    NoiDungOA: 'van_ban_giu_bien',
    LyDo: 'van_ban',
    DanhSach: 'json_nguoi_nhan',
  },
  KhaoSat: { Token: 'giu_han_token', YKien: 'van_ban', NguoiTraLoi: 'ten_nguoi', XuLy: 'van_ban' },
  NguoiDung: { TenDangNhap: 'ten_dang_nhap', HoTen: 'ten_nguoi', SDT: 'sdt', Email: 'email' },
  LienHe: {
    HoTen: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    DiaChi: 'dia_chi',
    GhiChu: 'van_ban',
    ZaloUID: 'zalo_uid',
    ZaloTen: 'ten_nguoi',
  },
  KhachHang: {
    TenDN: 'ten_dn',
    MST: 'mst',
    MaDinhDanh: 'chuoi_cung_dang',
    DiaChi: 'dia_chi',
    NguoiDaiDien: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    GiayPhepKD: 'link',
    ThuMucDrive: 'link',
    GhiChu: 'van_ban',
    ZaloUID: 'zalo_uid',
    ZaloTen: 'ten_nguoi',
    CCCD: 'cccd',
    TenDNDuKien: 'ten_dn',
    ChuyenTuCaNhan: 'json_ca_nhan',
    LyDoTT: 'van_ban',
    DauMoiDT: 'van_ban',
  },
  KH_LienHe: { GhiChu: 'van_ban' },
  // Đối tác, người giới thiệu, hoa hồng (K18).
  DoiTac: {
    TenDT: 'ten_dn',
    MST: 'mst',
    DiaChi: 'dia_chi',
    NguoiDaiDien: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    SoTK: 'chuoi_cung_dang',
    ChuTK: 'ten_nguoi',
    GhiChu: 'van_ban',
    ZaloUID: 'zalo_uid',
    ZaloTen: 'ten_nguoi',
  },
  NguoiGioiThieu: {
    HoTen: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    QuanHe: 'van_ban',
    SoTK: 'chuoi_cung_dang',
    ChuTK: 'ten_nguoi',
    GhiChu: 'van_ban',
    ZaloUID: 'zalo_uid',
    ZaloTen: 'ten_nguoi',
  },
  GioiThieuDT: {
    TieuDe: 'van_ban',
    NoiDung: 'van_ban',
    TaiLieu: 'van_ban',
    GhiChuDT: 'van_ban',
  },
  HoaHong: { GhiChu: 'van_ban' },
  KH_DichVu: { GhiChu: 'van_ban' },
  ChuKySo: {
    TenTrenCKS: 'ten_dn',
    SoSerial: 'chuoi_cung_dang',
    NguoiGiuToken: 'van_ban',
    FileChungThu: 'ds_link',
    GhiChu: 'van_ban',
    LyDoNgung: 'van_ban',
    LichSu: 'json_van_ban',
  },
  DichVuCoHan: { SoSerial: 'chuoi_cung_dang', GhiChu: 'van_ban' },
  HoaDonDienTu: { FileHopDong: 'ds_link', GhiChu: 'van_ban' },
  KH_CoQuan: {
    MaDonVi: 'chuoi_cung_dang',
    CuPhapNop: 'van_ban',
    TaiKhoan: 'json_tai_khoan',
    CanBo: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    DiaChi: 'dia_chi',
    GhiChu: 'van_ban',
  },
  CoHoi: {
    TenCH: 'van_ban',
    TenDNMoi: 'ten_dn',
    LyDoThua: 'van_ban',
    GhiChu: 'van_ban_giu_the_web',
  },
  CoHoi_HoatDong: { NoiDung: 'van_ban' },
  BaoGia: {
    TenKhach: 'ten_dn',
    MST: 'mst',
    DiaChi: 'dia_chi',
    NguoiLienHe: 'ten_nguoi',
    SDT: 'sdt',
    Email: 'email',
    ChiTiet: 'json_chi_tiet',
    LinkFile: 'link',
    GhiChu: 'van_ban',
    KH_Token: 'xoa',
    KH_Ten: 'ten_nguoi',
    KH_YKien: 'van_ban',
    CCCD: 'cccd',
    TenDNDuKien: 'ten_dn',
    LoiMoDau: 'van_ban',
    TV_VV: 'van_ban',
    TV_HienTrang: 'van_ban',
    TV_DeXuat: 'van_ban',
    TV_LuuY: 'van_ban',
  },
  HopDong: {
    XetRang: 'van_ban',
    LinkFile: 'link',
    LinkBanKy: 'link',
    GhiChu: 'van_ban',
    LyDoThanhLy: 'van_ban',
  },
  DonHang: { GhiChu: 'van_ban', FileHDXuat: 'link', MaVanDon: 'chuoi_cung_dang' },
  ChiTietDon: {
    SoSerial: 'chuoi_cung_dang',
    TaiSan: 'van_ban',
    KhoiPhuc: 'xoa',
    GhiChu: 'van_ban',
    GhiChuNCC: 'van_ban',
    FileNCC: 'link',
  },
  ThanhToan: { GhiChu: 'van_ban', TenDoiTuong: 'ten_nguoi', LinkChungTu: 'link' },
  DuAn: {
    TenDA: 'van_ban',
    ThuMuc: 'link',
    MoTa: 'van_ban',
    KetLuan: 'van_ban',
    DT_LyDo: 'van_ban',
  },
  TraoDoiNB: { NoiDung: 'van_ban_giu_ma', FileDinhKem: 'link' },
  // Tiêu đề tự dựng chứa tên khách, tên người; biểu mẫu có thể chứa số tài khoản.
  DeXuat: {
    TieuDe: 'van_ban',
    DuLieu: 'json_bieu_mau',
    Buoc: 'json_buoc_duyet',
    FileDinhKem: 'link',
    GhiChu: 'van_ban',
  },
  BaoCaoNV: {
    SoLieu: 'json_so_lieu',
    KetQua: 'van_ban',
    KhoKhan: 'van_ban',
    KeHoach: 'van_ban',
    DeXuat: 'van_ban',
    NhanXet: 'van_ban',
  },
  DuAn_TraoDoi: { NoiDung: 'van_ban_giu_ma', FileDinhKem: 'link' },
  CongViec: {
    TieuDe: 'van_ban',
    FileDinhKem: 'link',
    GhiChu: 'van_ban',
    LichSuDuyet: 'json_lich_su',
  },
  // Lương, thù lao, KPI (K26): số tiền thay bằng số giả. `CH_Luong3P`, `CH_ThuLaoPL` là cấu hình (D11).
  NV_CheDo: {
    LuongCB: 'so_tien',
    LuongHQ: 'so_tien',
    TruKhac: 'so_tien',
    PhuCapRieng: 'phu_cap_rieng',
    GhiChu: 'van_ban',
  },
  L3P_CongThang: { GhiChu: 'van_ban' },
  KPI_Chot: {
    DuLieu: 'json_luong',
    DieuChinh: 'json_luong',
    ThucLinh: 'so_tien',
    Dot1: 'so_tien',
    Dot2: 'so_tien',
    QuyTet: 'so_tien',
    GhiChu: 'van_ban',
  },
  KPI_KT: { DuLieu: 'json_luong', ThuLao: 'so_tien', DieuChinh: 'so_tien', GhiChu: 'van_ban' },
  // Phí định kỳ và công nợ (S7-CN). `CH_BacThang` là bảng cấu hình nên giữ nguyên (D11).
  HoaDonThang: { GhiChu: 'van_ban' },
  CongNo: {
    DienGiai: 'van_ban_giu_tien_to',
    LyDoGiamTru: 'van_ban_giu_tien_to',
    SoHDXuat: 'chuoi_cung_dang',
    FileHDXuat: 'link',
  },
  DoiChieuCN: {
    ChiTiet: 'json_van_ban',
    // Q12: token xác nhận cũ không chuyển sang hệ mới.
    Token: 'xoa',
    KH_Ten: 'ten_nguoi',
    KH_YKien: 'van_ban',
    KH_File: 'link',
    XuLy: 'van_ban',
  },
  NhacNo: { KetQua: 'van_ban', GhiChu: 'van_ban' },
  GiaHanTT: { ThoaThuan: 'van_ban', FileDinhKem: 'link', YKien: 'van_ban' },
  RuiRoNo: { BuocTiep: 'van_ban', NhatKy: 'json_van_ban' },
  // Việc định kỳ, Bảng việc, báo cáo thuế (S7-M2). Bảng `CH_*` giữ nguyên (D11).
  HoSoChungTu: { LinkFile: 'ds_link', GhiChu: 'van_ban' },
  BaoCao: {
    FileDinhKem: 'ds_link',
    // Token duyệt qua email còn hiệu lực trên hệ cũ; hệ mới không chuyển (ADR-008 mục 7).
    KH_Token: 'xoa',
    KH_DuyetBoi: 'ten_nguoi',
    KH_YKien: 'van_ban',
    MaGiaoDich: 'chuoi_cung_dang',
    SoTiepNhan: 'chuoi_cung_dang',
    FileDaKy: 'ds_link',
    FileTiepNhan: 'ds_link',
    FileChapNhan: 'ds_link',
    NgayGuiKetQua: 'moc_gui',
    GhiChu: 'van_ban',
    BoHoSo: 'json_van_ban',
  },
  BaoCao_LichSu: { NoiDung: 'van_ban_giu_ma', FileDinhKem: 'ds_link' },
  BaoCao_YeuCau: { NoiDung: 'van_ban_giu_ma', GhiChuXuLy: 'van_ban' },
  PMKT_KhoaSo: { LyDoMo: 'van_ban', LichSu: 'json_lich_su' },
  PMKT_ThongTin: { TenCSDL: 'van_ban', GhiChu: 'van_ban', TKChiTiet: 'tk_chi_tiet' },
  NoThue: { GhiChu: 'van_ban' },
  NoBaoHiem: {
    GhiChu: 'van_ban',
    ChiTiet: 'json_van_ban',
    MaDonVi: 'chuoi_cung_dang',
    FileThongBao: 'ds_link',
  },
  CV_EmailKH: { GuiToi: 'ds_nguoi_nhan', TieuDe: 'van_ban', KetQua: 'ket_qua_gui' },
  // Zalo (S7-M3 lát d): uid và tên Zalo là dữ liệu cá nhân; mã tin Zalo có `@<mã khách>` nên thay cả chuỗi.
  ZaloLog: { ZaloUID: 'zalo_uid', TenZalo: 'ten_nguoi', NoiDung: 'van_ban', KetQua: 'ket_qua_gui' },
  // `GuiQua` của hệ cũ có thể kèm nguyên văn lỗi gửi (email, SĐT).
  TraoDoi: {
    NoiDung: 'van_ban',
    FileDinhKem: 'ds_link',
    MaZalo: 'chuoi_cung_dang',
    GuiQua: 'van_ban',
  },
};

/**
 * Cột của các sheet dữ liệu S7-M2 được **cố ý giữ nguyên** (mã, ngày, số, enum). Test bắt mỗi cột
 * phải nằm ở đây hoặc ở `COT_AN_DANH`, để cột mới không lọt qua ẩn danh vì quên khai.
 */
export const COT_GIU_NGUYEN: Readonly<Record<string, readonly string[]>> = {
  ZNS_Mau: [
    'ID',
    'TemplateID',
    'Ten',
    'Tag',
    'DonGia',
    'GiaTay',
    'ThamSo',
    'TrangThai',
    'ChiChienDich',
    'DongBoLuc',
  ],
  ZNS_Gui: [
    'ID',
    'ThoiGian',
    'Nguon',
    'MaCD',
    'MaKH',
    'TemplateID',
    'DonGia',
    'TrangThai',
    'MaLoi',
  ],
  ZNS_ChienDich: [
    'MaCD',
    'TemplateID',
    'BoLoc',
    'Lich',
    'HenLuc',
    'MoiNgay',
    'TrangThai',
    'NguoiTao',
    'NgayTao',
    'NguoiDuyet',
    'NgayDuyet',
    'UocTinh',
    'UocOA',
    'UocChiPhi',
    'DaGui',
    'ThanhCong',
    'Loi',
    'ChiPhi',
  ],
  HoSoChungTu: ['ID', 'MaKH', 'Ky', 'LoaiChungTu', 'TrangThai', 'NgayNhan', 'NguoiCapNhat'],
  BaoCao: [
    'MaBC',
    'MaKH',
    'LoaiBC',
    'Ky',
    'TinhTrangPS',
    'NguoiLap',
    'NgayLap',
    'HanNop',
    'CanDuyetGD',
    'TrangThai',
    'NguoiDuyetC1',
    'NgayDuyetC1',
    'NguoiDuyetC2',
    'NgayDuyetC2',
    'CanDuyetKH',
    'NgayGuiKH',
    'KH_DuyetLuc',
    'LanNop',
    'NgayNopCQ',
    'KetQuaCQ',
    'NgayChapNhan',
    'CanXacNhan',
    'CanNopCQ',
    'CanChapNhan',
    'NguoiXacNhan',
    'NgayXacNhan',
    'MaCV',
  ],
  // `HanhDong` là chuỗi cố định do mã cũ ghi (`Reports.js`, `Hoso.js`), ETL cần để ánh xạ enum.
  BaoCao_LichSu: ['ID', 'MaBC', 'ThoiGian', 'NguoiThaoTac', 'HanhDong'],
  BaoCao_YeuCau: ['ID', 'MaBC', 'Cap', 'HanXuLy', 'NguoiYeuCau', 'TrangThai', 'NgayXuLy'],
  PMKT_KhoaSo: [
    'ID',
    'MaKH',
    'Ky',
    'TrangThai',
    'NguoiKhoa',
    'NgayKhoa',
    'NguoiMo',
    'NgayMo',
    'MaCV',
  ],
  PMKT_ThongTin: [
    'ID',
    'MaKH',
    'PhanMem',
    'HinhThuc',
    'HanBanQuyen',
    'PQ_TaiKhoanRieng',
    'PQ_QuanLyKhoaSo',
    'PQ_DoiMKQuanTri',
    'PQ_KhachChiXem',
    'PQ_KhoaNVNghi',
    'NgaySaoLuu',
    'CapNhatLuc',
    'CapNhatBoi',
    'CheDoKT',
    'TaiKhoan',
    'TKDoiChieu',
  ],
  HoaDonDienTu: [
    'ID',
    'MaKH',
    'NhaCungCap',
    'KyHieu',
    'GoiSoLuong',
    'NgayMua',
    'SoDaDungDauKy',
    'TrangThai',
    'MaDon',
  ],
  // Tên và mã cơ quan nhà nước không phải dữ liệu cá nhân.
  KH_CoQuan: ['ID', 'MaKH', 'Loai', 'TenCoQuan', 'MaCoQuan', 'ThuTu', 'NguoiCapNhat', 'CapNhat'],
  NoThue: [
    'ID',
    'MaKH',
    'LoaiThue',
    'Ky',
    'SoPhaiNop',
    'SoDaNop',
    'ConNo',
    'HanNop',
    'TienPhat',
    'TrangThai',
  ],
  NoBaoHiem: [
    'ID',
    'MaKH',
    'Ky',
    'SoLaoDong',
    'SoPhaiNop',
    'SoDaNop',
    'ConNo',
    'HanNop',
    'TrangThai',
    'Khoan',
    'KyTruocNo',
    'PhatSinh',
    'TienLai',
    'SoThua',
    'QuyLuong',
    'NgayThongBao',
  ],
  CV_EmailKH: ['ID', 'MaCV', 'MaKH', 'MaMau', 'Thang', 'LanGui', 'ThoiGian', 'NguoiGui', 'Kieu'],
  ZaloLog: ['ID', 'ThoiGian', 'MaKH', 'Kenh', 'MaLoi', 'NguoiGui'],
  DeXuat: [
    'MaDX',
    'MaLoai',
    'TenLoai',
    'NguoiTao',
    'NgayTao',
    'SoTien',
    'MaKH',
    'TuNgay',
    'DenNgay',
    'CheDo',
    'NguoiDuyet',
    'TrangThai',
    'NgayXong',
    'MaCN',
    'MaTT',
  ],
  TraoDoi: [
    'ID',
    'MaKH',
    'ThoiGian',
    'NguoiGui',
    'BenGui',
    'LienQuan',
    'KH_DaXem',
    'NV_DaXem',
    'Kenh',
  ],
  NV_CheDo: [
    'ID',
    'MaND',
    'TuThang',
    'CapBac',
    'DinhMuc',
    'BHXH_PT',
    'QuyTet_PT',
    'PhanTramNhom',
    'NgayVaoLam',
    'CheDoLuong',
    'BacP2',
    'ThuViecDen',
    'DongBHXH',
    'SoNPT',
    'CachThue',
  ],
  L3P_CongThang: ['ID', 'Ky', 'MaND', 'NgayCong', 'DiTre', 'SoLoi', 'NguoiNhap', 'NgayNhap'],
  KPI_Chot: [
    'ID',
    'Ky',
    'MaND',
    'TrangThai',
    'NguoiChot',
    'NgayChot',
    'NgayXacNhan',
    'MaTT1',
    'MaTT2',
  ],
  KPI_KT: ['ID', 'Ky', 'MaND', 'Diem', 'XepLoai', 'TrangThai', 'NguoiChot', 'NgayChot'],
};
// Sheet lưu trữ dùng cùng quy tắc với sheet chính.
const QUY_TAC: Record<string, Readonly<Record<string, LoaiGiaTri>>> = { ...COT_AN_DANH };
for (const [chinh, lt] of Object.entries(SHEET_LUU_TRU)) {
  const q = COT_AN_DANH[chinh];
  if (q) QUY_TAC[lt] = q;
}

/** Loại giá trị phải duy nhất (khác gốc → khác giả). */
const CAN_DUY_NHAT = new Set<LoaiGiaTri>([
  'ten_nguoi',
  'ten_dn',
  'sdt',
  'email',
  'mst',
  'cccd',
  'ten_dang_nhap',
  'zalo_uid',
  'chuoi_cung_dang',
]);

/** Trọng số chữ số kiểm tra MST 10 số (chữ số thứ 10). */
const TRONG_SO_MST = [31, 29, 23, 19, 17, 13, 7, 5, 3];
export function chu_so_kiem_tra_mst(chin_so: string): number | null {
  const tong = [...chin_so].reduce((s, c, i) => s + Number(c) * TRONG_SO_MST[i]!, 0);
  const k = 10 - (tong % 11);
  return k === 10 ? null : k === 11 ? 0 : k;
}

/** Số lần sinh lại khi giá trị giả bị trùng. */
const SO_LAN_THU = 50;

export class BoAnDanh {
  private readonly f = new Faker({ locale: [vi, en, base] });
  private readonly nho = new Map<LoaiGiaTri, Map<string, string>>();
  private readonly da_dung = new Map<LoaiGiaTri, Set<string>>();

  constructor(private readonly khoa: string) {
    if (khoa.length < 32) throw new Error('ANON_KEY phải dài ít nhất 32 ký tự');
  }

  private hmac(loai: string, s: string, lan: number): Buffer {
    return createHmac('sha256', this.khoa).update(`${loai}\u0000${lan}\u0000${s}`).digest();
  }

  /** Chữ số giả lấy từ HMAC. */
  private chu_so(h: Buffer, n: number, tu = 0): string {
    let s = '';
    for (let i = 0; s.length < n; i++) s += String(h[(tu + i) % h.length]! % 10);
    return s;
  }

  private gieo(loai: string, s: string, lan: number): Faker {
    this.f.seed(this.hmac(loai, s, lan).readUInt32BE(0));
    return this.f;
  }

  /** Sinh giá trị giả cho giá trị chuẩn hóa `s`, lần thử `lan` (để tránh trùng). */
  private sinh(loai: LoaiGiaTri, s: string, lan: number): string {
    const h = this.hmac(loai, s, lan);
    switch (loai) {
      case 'ten_nguoi':
        return this.gieo(loai, s, lan).person.fullName();
      case 'ten_dn': {
        const f = this.gieo(loai, s, lan);
        const tien_to = s.match(
          /^(Công ty (TNHH MTV|TNHH|CP|Cổ phần)|Hộ kinh doanh|Doanh nghiệp tư nhân)/i,
        );
        // Không dùng company.name(): faker chỉ có ~156 tên, dữ liệu nhiều hơn thì không còn tên chưa trùng.
        return tien_to ? `${tien_to[0]} ${f.person.fullName()}` : f.person.fullName();
      }
      case 'dia_chi':
        return this.gieo(loai, s, lan).location.streetAddress({ useFullAddress: true });
      case 'sdt':
        // giữ 0 + 2 số đầu (nhà mạng), đổi 7 số cuối
        return /^0\d{9}$/.test(s) ? s.slice(0, 3) + this.chu_so(h, 7) : this.chuoi_cung_dang(s, h);
      case 'cccd':
        // giữ 3 số mã tỉnh
        return /^\d{12}$/.test(s) ? s.slice(0, 3) + this.chu_so(h, 9) : this.chuoi_cung_dang(s, h);
      case 'mst': {
        const m = s.match(/^(\d{10})(-\d{3})?$/);
        if (!m) return this.chuoi_cung_dang(s, h);
        for (let i = 0; ; i++) {
          const chin = s.slice(0, 2) + this.chu_so(h, 7, i);
          const k = chu_so_kiem_tra_mst(chin);
          if (k !== null) return chin + k + (m[2] ? '-' + this.chu_so(h, 3, 20) : '');
        }
      }
      case 'email': {
        const f = this.gieo(loai, s, lan);
        return `${f.internet
          .username()
          .toLowerCase()
          .replace(/[^a-z0-9._]/g, '')}.${h.readUInt16BE(4) % 1000}@example.com`;
      }
      case 'so_tien': {
        // `s` là số nguyên không dấu từ 4 chữ số: giữ số chữ số, làm tròn nghìn.
        const goc = 10n ** BigInt(s.length - 1);
        const x = goc + (h.readBigUInt64BE(0) % (9n * goc));
        return String(x - (x % 1000n));
      }
      case 'ten_dang_nhap':
        return s === 'admin' ? 'admin' : `user${this.chu_so(h, 4)}`;
      case 'zalo_uid':
      case 'chuoi_cung_dang':
        return this.chuoi_cung_dang(s, h);
      case 'link':
        return `https://drive.google.com/drive/folders/anon-${h.toString('hex').slice(0, 24)}`;
      case 'van_ban': {
        const f = this.gieo(loai, s, lan);
        const dich = Math.min(Math.max(s.length, 8), 500);
        let kq = '';
        while (kq.length < dich * 0.8) kq += (kq ? ' ' : '') + f.lorem.sentence();
        return kq.slice(0, dich + 40);
      }
      default:
        return '';
    }
  }

  /** Giữ dạng: chữ số → chữ số, chữ → chữ (cùng hoa/thường), ký tự khác giữ nguyên. */
  private chuoi_cung_dang(s: string, h: Buffer): string {
    let i = 0;
    return [...s]
      .map((c) => {
        const b = h[i++ % h.length]! + i;
        if (/\d/.test(c)) return String(b % 10);
        if (/[a-z]/.test(c)) return String.fromCharCode(97 + (b % 26));
        if (/[A-Z]/.test(c)) return String.fromCharCode(65 + (b % 26));
        return c;
      })
      .join('');
  }

  /** Dạng chuẩn để so trùng: MST/SĐT/CCCD bị Sheets làm mất số 0 vẫn trùng với bản đầy đủ. */
  private chuan(loai: LoaiGiaTri, s: string): string {
    const t = s.trim().normalize('NFC');
    if (loai === 'mst' || loai === 'sdt' || loai === 'cccd') {
      return chuan_chuoi_so(t, loai as LoaiChuoiSo).gia_tri ?? t;
    }
    if (loai === 'email' || loai === 'ten_dang_nhap') return t.toLowerCase();
    return t;
  }

  /** Giá trị giả cho `s`. Ô trống giữ trống. */
  thay(loai: LoaiGiaTri, s: string): string {
    if (s.trim() === '') return s;
    if (loai === 'xoa') return '';
    if (loai === 'giu_han_token') {
      const han = /\|\s*(\d{4}-\d{2}-\d{2})\s*$/.exec(s);
      return han ? `|${han[1]}` : '';
    }
    const k = this.chuan(loai, s);
    const nho = this.nho.get(loai) ?? new Map<string, string>();
    this.nho.set(loai, nho);
    let gia = nho.get(k);
    if (gia === undefined) {
      const dung = this.da_dung.get(loai) ?? new Set<string>();
      this.da_dung.set(loai, dung);
      for (let lan = 0; ; lan++) {
        gia = this.sinh(loai, k, lan);
        if (!CAN_DUY_NHAT.has(loai) || !dung.has(gia)) break;
        if (lan >= SO_LAN_THU) {
          // Hết giá trị chưa trùng: thêm số đuôi thay vì lặp vô hạn.
          const goc = gia;
          for (let n = 2; dung.has(gia); n++) gia = `${goc} ${n}`;
          break;
        }
      }
      dung.add(gia);
      nho.set(k, gia);
    }
    // Gốc bị mất số 0 đầu thì bản giả cũng bỏ số 0 đầu, để lỗi định dạng vẫn còn cho transform thấy.
    if (
      (loai === 'mst' || loai === 'sdt' || loai === 'cccd') &&
      !s.trim().startsWith('0') &&
      gia.startsWith('0')
    ) {
      return gia.slice(1);
    }
    return gia;
  }

  /** Thứ tự xử lý: nạp trước mọi giá trị đã sắp, để kết quả tránh trùng không phụ thuộc thứ tự dòng. */
  nap_truoc(loai: LoaiGiaTri, ds: Iterable<string>): void {
    const k = [
      ...new Set([...ds].filter((s) => s.trim() !== '').map((s) => this.chuan(loai, s))),
    ].sort();
    for (const s of k) this.thay(loai, s);
  }

  salt(s: string): string {
    return this.hmac('salt', s, 0).toString('hex').slice(0, 16);
  }
}

const KHOA_JSON_CA_NHAN: Record<string, LoaiGiaTri> = {
  TenDN: 'ten_dn',
  MST: 'mst',
  DiaChi: 'dia_chi',
  SDT: 'sdt',
  Email: 'email',
  NguoiDaiDien: 'ten_nguoi',
  CCCD: 'cccd',
  TenDNDuKien: 'ten_dn',
};

/** Nhãn loại giảm trừ ở đầu `CongNo.LyDoGiamTru` ("<loại>: <lý do> (<họ tên>, dd/MM/yyyy)"). */
const NHAN_GIU_DAU = Object.values(ENUM_CONG_NO.LOAI_GIAM_TRU.nhan_cua_ma).filter((x) => x !== '');
/** Tiền tố `[DVK00012]`, `[NOCU]` ở đầu `CongNo.DienGiai`. */
const MAU_TIEN_TO_CN = /^\s*\[[A-Za-z]+[0-9]*\]\s*/;
/** Hậu tố " · Thu theo Quý 2/2026". */
const MAU_HAU_TO_CN = /\s*·?\s*Thu theo Qu[ýy]\s*[1-4]\s*\/\s*\d{4}\s*$/u;

/**
 * Thay phần chữ nhưng giữ tiền tố `[DVK…]`/`[NOCU]`, nhãn loại giảm trừ và nhãn thu theo quý:
 * ETL đọc các phần này để suy `nguon`, `kh_dich_vu_id`, `quy_thu`, `loai_giam_tru` (ADR-007 mục 3.3),
 * nên bộ ẩn danh phải còn đủ để chạy ETL như dữ liệu thật.
 */
export function an_van_ban_giu_tien_to(bo: BoAnDanh, s: string): string {
  if (s.trim() === '') return s;
  const hau = MAU_HAU_TO_CN.exec(s);
  const than_0 = hau ? s.slice(0, hau.index) : s;
  let dau = MAU_TIEN_TO_CN.exec(than_0)?.[0] ?? '';
  let than = than_0.slice(dau.length);
  const nhan = NHAN_GIU_DAU.find((n) => than.trimStart().startsWith(`${n}:`));
  if (nhan !== undefined) {
    const i = than.indexOf(':');
    dau += than.slice(0, i + 1) + ' ';
    than = than.slice(i + 1);
  }
  return dau + bo.thay('van_ban', than) + (hau?.[0] ?? '');
}

/** Giá trị trong JSON không phải chữ tự do: số, phần trăm, ngày, kỳ, mã. */
const GIU_NGUYEN_JSON =
  /^(-?\d+([.,]\d+)?%?|\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?|\d{4}-(\d{2}|Q[1-4])|\d{4}|[A-Za-z]{1,5}\d{1,8}|true|false)$/;

function an_json_van_ban(bo: BoAnDanh, v: unknown): unknown {
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '' || GIU_NGUYEN_JSON.test(t)) return v;
    return bo.thay(/^https?:\/\//i.test(t) ? 'link' : 'van_ban', v);
  }
  if (Array.isArray(v)) return v.map((x) => an_json_van_ban(bo, x));
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    for (const k of Object.keys(o)) o[k] = an_json_van_ban(bo, o[k]);
    return o;
  }
  return v;
}

function an_gia_tri_bieu_mau(bo: BoAnDanh, v: unknown, lua_chon: ReadonlySet<string>): unknown {
  if (typeof v !== 'string') return an_json_van_ban(bo, v);
  const t = v.trim();
  if (lua_chon.has(t)) return v;
  // Dãy số dài trong ô chữ là số tài khoản, số điện thoại, giấy tờ.
  if (/^\d{6,}$/.test(t)) return bo.thay('chuoi_cung_dang', t);
  return an_json_van_ban(bo, v);
}

function an_buoc(bo: BoAnDanh, v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => an_buoc(bo, x));
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      k === 'gc' && typeof x === 'string' && x ? bo.thay('van_ban', x) : an_buoc(bo, x),
    ]),
  );
}

function an_so_lieu(bo: BoAnDanh, v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => an_so_lieu(bo, x));
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (typeof x !== 'string' || !x) return [k, an_so_lieu(bo, x)];
      if (k === 'TenKH') return [k, bo.thay('ten_dn', x)];
      return [k, k === 'TieuDe' ? bo.thay('van_ban', x) : x];
    }),
  );
}

/** Mọi lựa chọn `select` của các loại đề xuất: là cấu hình, không phải dữ liệu cá nhân. */
function lua_chon_de_xuat(sheets: ReadonlyMap<string, Sheet>): Set<string> {
  const kq = new Set<string>();
  for (const d of sheets.get('CH_LoaiDeXuat')?.dong ?? []) {
    try {
      for (const f of JSON.parse(d.Truong ?? '') as { opts?: unknown }[]) {
        for (const o of String(f.opts ?? '').split(/\r?\n|;/)) if (o.trim()) kq.add(o.trim());
      }
    } catch {
      // Biểu mẫu hỏng: không giữ lựa chọn nào.
    }
  }
  return kq;
}

function an_json(
  bo: BoAnDanh,
  loai: LoaiGiaTri,
  s: string,
  bao_loi: (thong_diep: string) => void,
  lua_chon: ReadonlySet<string> = new Set(),
): string {
  if (s.trim() === '') return s;
  let v: unknown;
  try {
    v = JSON.parse(s);
  } catch {
    bao_loi('JSON hỏng, đã xóa nội dung khi ẩn danh');
    return '';
  }
  if (loai === 'json_ca_nhan' && v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    for (const [k, l] of Object.entries(KHOA_JSON_CA_NHAN)) {
      if (typeof o[k] === 'string') o[k] = bo.thay(l, o[k]);
    }
    return JSON.stringify(o);
  }
  if (loai === 'json_lich_su' && Array.isArray(v)) {
    for (const x of v as Array<Record<string, unknown>>) {
      if (x && typeof x.ly === 'string') x.ly = bo.thay('van_ban', x.ly);
    }
    return JSON.stringify(v);
  }
  if (loai === 'json_van_ban') return JSON.stringify(an_json_van_ban(bo, v));
  if (loai === 'json_tham_so') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return '';
    return JSON.stringify(
      Object.fromEntries(Object.entries(v).map(([k, x]) => [k, an_giu_bien(bo, String(x ?? ''))])),
    );
  }
  if (loai === 'json_nguoi_nhan') {
    // Chỉ giữ ba khóa ETL đọc; khóa khác có thể mang tên, số điện thoại.
    const ds = Array.isArray(v) ? v : [];
    return JSON.stringify(
      ds.flatMap((x: unknown) => {
        if (!x || typeof x !== 'object') return [];
        const o = x as Record<string, unknown>;
        return [
          {
            MaKH: o.MaKH,
            ...(o.phone ? { phone: an_sdt_zns(bo, String(o.phone)) } : {}),
            ...(o.oa ? { oa: bo.thay('zalo_uid', String(o.oa)) } : {}),
          },
        ];
      }),
    );
  }
  if (loai === 'json_luong') return JSON.stringify(an_luong(bo, v));
  if (loai === 'json_so_lieu') return JSON.stringify(an_so_lieu(bo, v));
  if (loai === 'json_buoc_duyet') return JSON.stringify(an_buoc(bo, v));
  if (loai === 'json_bieu_mau') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return '';
    return JSON.stringify(
      Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, an_gia_tri_bieu_mau(bo, x, lua_chon)]),
      ),
    );
  }
  if (loai === 'json_tai_khoan') {
    // Chỉ giữ mảng object; hình dạng khác bị bỏ, để số tài khoản không lọt qua.
    const ds = Array.isArray(v) ? v : [];
    return JSON.stringify(
      ds.flatMap((x: unknown) => {
        if (!x || typeof x !== 'object') return [];
        const o = x as Record<string, unknown>;
        const so = typeof o.so === 'string' || typeof o.so === 'number' ? String(o.so) : '';
        const nh = typeof o.nh === 'string' ? o.nh : '';
        const ten = typeof o.ten === 'string' && o.ten ? bo.thay('ten_dn', o.ten) : '';
        return [{ so: so && bo.thay('chuoi_cung_dang', so), nh, ten }];
      }),
    );
  }
  if (loai === 'json_chi_tiet' && Array.isArray(v)) {
    for (const x of v as Array<Record<string, unknown>>) {
      if (x && typeof x.GhiChu === 'string') x.GhiChu = bo.thay('van_ban', x.GhiChu);
    }
    return JSON.stringify(v);
  }
  return s;
}

/** Số dưới 1.000 là hệ số, phần trăm, số đếm: giữ nguyên. */
function tien_gia(bo: BoAnDanh, v: number): number {
  const a = Math.trunc(Math.abs(v));
  if (!Number.isFinite(v) || a < 1000) return v;
  return Math.sign(v) * Number(bo.thay('so_tien', String(a)));
}

/** Số tiền viết trong chữ ("3 lần × 100.000"); không đụng mã như `DH000012`, ngày, kỳ. */
const SO_TRONG_CHU = /(?<![A-Za-z0-9-])(\d{1,3}(?:[.,]\d{3})+|\d{5,})(?![A-Za-z0-9-])/g;
const SO_TRONG_PHU_CAP = /(?<![A-Za-z0-9-])(\d{1,3}(?:[.,]\d{3})+|\d{4,})(?![A-Za-z0-9-])/g;
const an_so_trong_chu = (bo: BoAnDanh, s: string, mau = SO_TRONG_CHU) =>
  s.replace(mau, (m) => String(tien_gia(bo, Number(m.replace(/[.,]/g, '')))));

const KHOA_TEN_NGUOI = new Set(['HoTen', 'tenNV', 'NguoiKhac']);
const KHOA_TEN_DN = new Set(['TenKH', 'TenDN']);
const KHOA_VAN_BAN = new Set(['TenDA', 'GhiChu', 'lyDo', 'ten', 'Ten', 'dsTre', 'ds']);
/** Phụ cấp: `Ten` là tên khoản trong cấu hình, không phải tên dự án. */
const KHOA_CAU_HINH = new Set(['phuCap', 'pcAll']);

function an_luong(bo: BoAnDanh, v: unknown, khoa = '', cau_hinh = false): unknown {
  if (typeof v === 'number') return tien_gia(bo, v);
  if (typeof v === 'string') {
    const t = v.trim();
    if (t === '') return v;
    if (/^-?\d{4,}(\.\d+)?$/.test(t)) return String(tien_gia(bo, Number(t)));
    if (KHOA_TEN_NGUOI.has(khoa)) {
      return t
        .split(', ')
        .map((x) => bo.thay('ten_nguoi', x))
        .join(', ');
    }
    if (KHOA_TEN_DN.has(khoa)) return bo.thay('ten_dn', v);
    if (KHOA_VAN_BAN.has(khoa) && !(cau_hinh && khoa === 'Ten')) return bo.thay('van_ban', v);
    return an_so_trong_chu(bo, v);
  }
  if (Array.isArray(v)) return v.map((x) => an_luong(bo, x, khoa, cau_hinh));
  if (v === null || typeof v !== 'object') return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => [k, an_luong(bo, x, k, cau_hinh || KHOA_CAU_HINH.has(k))]),
  );
}

/** Mức thưởng riêng nằm trong `CH_DanhMuc` (`KPIKT_MucThuong={…}`). */
function an_muc_thuong(bo: BoAnDanh, dong: Dong): Dong {
  const tien_to = 'KPIKT_MucThuong=';
  const s = dong.GiaTri ?? '';
  if (!s.startsWith(tien_to) || s === tien_to) return dong;
  try {
    const v = an_luong(bo, JSON.parse(s.slice(tien_to.length)) as unknown);
    return { ...dong, GiaTri: tien_to + JSON.stringify(v) };
  } catch {
    return { ...dong, GiaTri: tien_to };
  }
}

const MAU_THE_WEB = /\[WEB:[^\]\n]+\]/g;
/** Mã nghiệp vụ nhắc trong văn bản, giữ lại để còn lần theo được. */
const MAU_MA_TRONG_CAU = /\b(?:BC|CV|DA|DH)\d{3,}\b/g;
const MAU_EMAIL = /[^\s,;+→]+@[^\s,;+→]+/g;

/** Ẩn danh một ô không phải JSON. */
/** Số `84…` thay cùng số giả với dạng `0…` ở bảng khác. */
function an_sdt_zns(bo: BoAnDanh, s: string): string {
  const t = s.trim();
  if (t === '' || t === 'OA') return s;
  const m = /^84(\d{9})$/.exec(t);
  return m ? `84${bo.thay('sdt', `0${m[1]!}`).slice(1)}` : bo.thay('sdt', s);
}

const MAU_BIEN = /\{\w+\}/g;
function an_giu_bien(bo: BoAnDanh, s: string): string {
  const bien = s.match(MAU_BIEN) ?? [];
  const con = s.replace(MAU_BIEN, '');
  if (!/[\p{L}\p{N}]/u.test(con)) return s;
  return [bo.thay('van_ban', con.trim()), ...bien].join(' ');
}

export function an_o(bo: BoAnDanh, loai: LoaiGiaTri, s: string): string {
  if (s.trim() === '') return s;
  switch (loai) {
    case 'so_tien': {
      // Số không đọc được thì xóa, để không lọt số thật.
      const n = chuan_tien(s).gia_tri;
      return n == null ? '' : String(tien_gia(bo, Number(n)));
    }
    case 'phu_cap_rieng':
      return an_so_trong_chu(bo, s, SO_TRONG_PHU_CAP);
    case 'van_ban_giu_the_web': {
      const the = s.match(MAU_THE_WEB) ?? [];
      const con = s.replace(MAU_THE_WEB, '').trim();
      return [con ? bo.thay('van_ban', con) : '', ...the].filter(Boolean).join('\n');
    }
    case 'van_ban_giu_tien_to':
      return an_van_ban_giu_tien_to(bo, s);
    case 'ds_link':
      return s
        .split('\n')
        .map((x) => bo.thay('link', x))
        .join('\n');
    case 'van_ban_giu_ma': {
      const ma = s.match(MAU_MA_TRONG_CAU);
      return bo.thay('van_ban', s) + (ma ? ` ${ma.join(' ')}` : '');
    }
    case 'sdt_zns':
      return an_sdt_zns(bo, s);
    case 'zns_ket_qua':
      return /^\w+$/.test(s.trim()) ? s : bo.thay('van_ban', s);
    case 'van_ban_giu_bien':
      return an_giu_bien(bo, s);
    case 'tk_chi_tiet':
      return s
        .split('\n')
        .map((dong) => {
          // Số hiệu như quy tắc ETL (`quy-tac.ts`), nhưng phải có chữ số để không giữ lại tên người.
          const m = /^(\s*(?:\d+\s*[–-]|(?=[A-Za-z.]*\d)[0-9A-Za-z.]+\s*[=:])\s*)(.*)$/.exec(dong);
          return m ? m[1] + bo.thay('van_ban', m[2]!) : bo.thay('van_ban', dong);
        })
        .join('\n');
    case 'ds_nguoi_nhan':
      return s
        .split(/[,;]/)
        .map((x) => x.trim())
        .filter((x) => x !== '')
        .map((x) => bo.thay(x.includes('@') ? 'email' : 'ten_nguoi', x))
        .join(', ');
    case 'moc_gui': {
      const m = /^(\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}(?::\d{2})?)?)(?:\s*→\s*(.*))?$/.exec(s.trim());
      if (!m) return bo.thay('van_ban', s);
      if (!m[2]) return m[1]!;
      const toi = m[2]
        .split(' + ')
        .map((x) =>
          x.includes('@')
            ? x.replace(MAU_EMAIL, (e) => bo.thay('email', e))
            : /^(?:Zalo(?: tư vấn| lỗi)?|ZNS|Email)$/.test(x.trim())
              ? x
              : bo.thay('van_ban', x),
        )
        .join(' + ');
      return `${m[1]!} → ${toi}`;
    }
    case 'ket_qua_gui': {
      const m = /^(Đã gửi|Lỗi)(.*)$/s.exec(s);
      if (!m) return bo.thay('van_ban', s);
      return m[2]!.trim() === '' ? s : `${m[1]!}: ${bo.thay('van_ban', m[2]!)}`;
    }
    default:
      return bo.thay(loai, s);
  }
}

/** Ẩn danh toàn bộ sheet. Trả sheet mới (không sửa đầu vào). */
export function an_danh(
  sheets: Map<string, Sheet>,
  khoa: string,
  mat_khau_thu: string,
  issues: SoIssue,
): Map<string, Sheet> {
  const bo = new BoAnDanh(khoa);
  // Nạp trước theo thứ tự sắp xếp → kết quả tất định.
  const theo_loai = new Map<LoaiGiaTri, string[]>();
  for (const [ten, s] of sheets) {
    for (const [cot, loai] of Object.entries(QUY_TAC[ten] ?? {})) {
      if (!CAN_DUY_NHAT.has(loai)) continue;
      const ds = theo_loai.get(loai) ?? [];
      for (const d of s.dong) ds.push(d[cot] ?? '');
      theo_loai.set(loai, ds);
    }
  }
  for (const [loai, ds] of [...theo_loai].sort(([a], [b]) => a.localeCompare(b))) {
    bo.nap_truoc(loai, ds);
  }

  const lua_chon = lua_chon_de_xuat(sheets);
  // Phiếu chi lương: số tiền cũng là số lương.
  const cot_cua = (goc: string, ds_cot: readonly string[]) =>
    new Set(
      [...sheets]
        .filter(([ten]) => sheet_goc(ten) === goc)
        .flatMap(([, s]) => s.dong.flatMap((d) => ds_cot.map((c) => (d[c] ?? '').trim())))
        .filter((x) => x !== ''),
    );
  const phieu_luong = cot_cua('KPI_Chot', ['MaTT1', 'MaTT2']);
  // Phiếu của đề xuất, hoa hồng: số tiền phải khớp chứng từ gốc nên giữ nguyên.
  const phieu_chung_tu = new Set([
    ...cot_cua('DeXuat', ['MaTT']),
    ...cot_cua('HoaHong', ['MaPhieuChi']),
  ]);
  const kq = new Map<string, Sheet>();
  for (const [ten, s] of sheets) {
    const tham_chieu = SHEET_THAM_CHIEU[ten];
    if (tham_chieu) {
      // Chỉ cột mã; bỏ mọi cột khác nếu thư mục vào không do `extract` tạo.
      const cot = s.cot.filter((c) => tham_chieu.includes(c));
      const chi_ma = s.dong.map((d) => Object.fromEntries(cot.map((c) => [c, d[c] ?? ''])));
      kq.set(ten, { ...s, cot, dong: chi_ma });
      continue;
    }
    const quy_tac = QUY_TAC[ten] ?? {};
    // Cột ngoài SCHEMA đã port không có quy tắc ẩn danh: bỏ, vì có thể mang chữ thật.
    const mong_doi = TIEU_DE_SHEET[sheet_goc(ten)];
    const cot_la = mong_doi ? s.cot.filter((c) => !mong_doi.includes(c)) : [];
    for (const c of cot_la) {
      issues.them({
        muc_do: 'canh_bao',
        bang: ten,
        cot: c,
        ma_loi: 'bo_cot_la',
        thong_diep: 'Cột không có trong SCHEMA, bỏ khỏi bộ ẩn danh',
      });
    }
    const dong: Dong[] = s.dong.map((d, i) => {
      const moi: Dong = {
        ...(ten === 'CH_DanhMuc' ? an_muc_thuong(bo, che_dong_cai_dat(d)) : d),
      };
      for (const [cot, loai] of Object.entries(quy_tac)) {
        const v = d[cot];
        if (v === undefined) continue;
        if (loai.startsWith('json_')) {
          moi[cot] = an_json(
            bo,
            loai,
            v,
            (thong_diep) =>
              issues.them({
                muc_do: 'canh_bao',
                bang: ten,
                code: d[s.cot[0]!] || `#${i + 2}`,
                cot,
                ma_loi: 'json_loi',
                thong_diep,
              }),
            lua_chon,
          );
        } else moi[cot] = an_o(bo, loai, v);
      }
      if (sheet_goc(ten) === 'ThanhToan') {
        const ma = (d.MaTT ?? '').trim();
        // Phiếu chi lương nhập tay ở sổ, không gắn bảng chốt.
        const nhap_tay = la_phieu_lien_quan_luong({
          co_chung_tu:
            phieu_chung_tu.has(ma) || !!(d.MaDon ?? '').trim() || !!(d.DanhSachCN ?? '').trim(),
          la_nhan_vien:
            (d.DoiTuong ?? '').trim() === ENUM_NGHIEP_VU.DOI_TUONG_TC.nhan_cua_ma.nhan_vien,
          khoan_muc: d.KhoanMuc ?? '',
          ghi_chu: d.GhiChu ?? '',
        });
        if (nhap_tay || phieu_luong.has(ma)) {
          moi.SoTien = an_o(bo, 'so_tien', d.SoTien ?? '');
        }
        const km = (d.KhoanMuc ?? '').trim();
        // Khoản mục gõ tự do có thể chứa tên người; khoản mục gợi ý giữ nguyên.
        if (nhap_tay && km && !(KHOAN_MUC_GOI_Y as readonly string[]).includes(km)) {
          moi.KhoanMuc = an_o(bo, 'van_ban', km);
        }
      }
      if (ten === 'NguoiDung') {
        const hash = (d.MatKhauHash ?? '').trim();
        if (hash !== '') {
          const salt = bo.salt(d.MaND ?? String(i));
          moi.Salt = salt;
          moi.MatKhauHash = /^[0-9a-f]{64}$/i.test(hash)
            ? hash_sha256_cu(salt, mat_khau_thu)
            : hash_pbkdf2_cu(salt, mat_khau_thu);
          // Salt hỏng ở bản gốc thì giữ dạng hỏng để transform vẫn báo lỗi như với dữ liệu thật.
          if (!/^[0-9a-f]{16}$/i.test((d.Salt ?? '').trim())) moi.Salt = d.Salt ?? '';
        }
      }
      for (const c of cot_la) delete moi[c];
      return moi;
    });
    kq.set(ten, { ten, cot: s.cot.filter((c) => !cot_la.includes(c)), dong });
  }
  return kq;
}

export interface TuyChonAnonymize {
  vao: string;
  ra: string;
  khoa: string;
  mat_khau_thu: string;
}

/** Lệnh `anonymize --in <thư mục extract> --out <thư mục>` (env `ANON_KEY`, `ANON_TEST_PASSWORD`). */
export function lenh_anonymize(tc: TuyChonAnonymize) {
  if (tc.mat_khau_thu.length < 8) throw new Error('ANON_TEST_PASSWORD phải dài ít nhất 8 ký tự');
  const m = doc_manifest(tc.vao);
  const issues = new SoIssue('anonymize');
  // Issue của extract mang giá trị gốc chưa ẩn danh: không chép giá trị sang thư mục ẩn danh.
  const truoc = doc_jsonl<Issue>(path.join(tc.vao, 'issues.jsonl')).map((i) => ({
    ...i,
    gia_tri: null,
  }));
  const kq = an_danh(doc_thu_muc_csv(tc.vao), tc.khoa, tc.mat_khau_thu, issues);
  tao_thu_muc(tc.ra);
  const manifest: Manifest = {
    phien_ban: 1,
    buoc: 'anonymize',
    nguon: m.nguon === 'raw' ? 'anon' : m.nguon,
    tao_luc: new Date().toISOString(),
    sheet: {},
  };
  for (const [ten, s] of kq) {
    const sha = ghi_csv(path.join(tc.ra, `${ten}.csv`), s.cot, s.dong);
    manifest.sheet[ten] = { so_dong: s.dong.length, sha256: sha };
  }
  if (existsSync(path.join(tc.vao, TEN_SEQ))) {
    copyFileSync(path.join(tc.vao, TEN_SEQ), path.join(tc.ra, TEN_SEQ));
  }
  ghi_jsonl(path.join(tc.ra, 'issues.jsonl'), [...truoc, ...issues.ds]);
  ghi_manifest(tc.ra, manifest);
  return { manifest, issues };
}
