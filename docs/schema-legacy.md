# Schema hệ thống cũ (Google Sheets) – DNL CRM 3.16.26

> Sinh tự động từ `E:\Home_PC\DNL_CRM_v1\Config.js` (SCHEMA, E, PERMISSIONS, TABLE_ACL, HIDDEN_*) và đối chiếu với `docs/input/headers.csv` (tiêu đề thật + số dòng, đọc 2026-11-27).
> Không chứa dữ liệu khách hàng. Cột "Thứ tự trên Sheet" = vị trí cột thật (1-based); khác SCHEMA ở 7 bảng nhưng không ảnh hưởng vì `Db.js` ánh xạ theo tên.

## Quy ước kiểu cột (`Config.js`, `Db.js:db_norm_`)
`s` chuỗi · `n` số · `d` ngày yyyy-MM-dd · `e` enum · `u` mã người dùng · `k` mã khách hàng · `f` file/link · `t` văn bản dài · `j` JSON · `p` bí mật (ẩn) · các kiểu tham chiếu khác (`dm:<nhóm>`, `dv`, `ky`, `kym`, `lh`, `ngt`, `dt`…) ghi nguyên văn trong ngoặc.

Hằng số: `SESSION_SECONDS` = 21600 · Vai trò (`ROLES`): NV=Nhân viên, TN=Trưởng nhóm, QL=Quản lý, AD=Admin, KH=Khách hàng, NCC=Nhà cung cấp

## Mục lục (78 bảng)
| Bảng | Nhãn | Khóa | Tiền tố mã | Số cột | Số dòng (2026-11-27) | ACL đọc / ghi / phạm vi |
|---|---|---|---|---|---|---|
| [KhachHang](#khachhang) | Khách hàng | MaKH | KH | 50 | 151 | KH_XEM / KH_SUA / kh |
| [KH_DichVu](#kh_dichvu) | Dịch vụ khách dùng | ID | DVK | 11 | 112 | KH_XEM / KH_SUA / kh |
| [CongViec](#congviec) | Công việc | MaCV | CV | 33 | 1075 | KH_XEM / CV_SUA / cv |
| [HoSoChungTu](#hosochungtu) | Hồ sơ chứng từ | ID | CT | 9 | 1538 | KH_XEM / HS_SUA / kh |
| [HoaDonThang](#hoadonthang) | Hóa đơn phát sinh tháng | ID | HD | 11 | 45 | KH_XEM / HS_SUA / kh |
| [NoThue](#nothue) | Nợ thuế | ID | NT | 11 | 3 | KH_XEM / HS_SUA / kh |
| [NoBaoHiem](#nobaohiem) | Nợ BHXH & KPCĐ | ID | NB | 20 | 3 | KH_XEM / HS_SUA / kh |
| [BaoCao](#baocao) | Báo cáo | MaBC | BC | 39 | 150 | KH_XEM / BC_LAP / kh |
| [BaoCao_LichSu](#baocao_lichsu) | Lịch sử báo cáo | ID | LS | 7 | 528 | KH_XEM / – / bc |
| [BaoCao_YeuCau](#baocao_yeucau) | Yêu cầu bổ sung | ID | YC | 9 | 3 | KH_XEM / – / bc |
| [CongNo](#congno) | Công nợ | MaCN | CN | 24 | 500 | CN_XEM / CN_LAP / kh |
| [ThanhToan](#thanhtoan) | Phiếu thu / chi | MaTT | PT | 15 | 747 | CN_XEM / – / kh |
| [BaoGia](#baogia) | Báo giá | MaBG | BG | 43 | 109 | HD_XEM / HD_SUA / bg |
| [HopDong](#hopdong) | Hợp đồng | MaHD | HDG | 18 | 66 | HD_XEM / HD_SUA / kh |
| [HopDong_PhuLuc](#hopdong_phuluc) | Phụ lục hợp đồng | MaPL | PL | 18 | 0 | HD_XEM / – / kh |
| [CH_DichVu](#ch_dichvu) | Cài đặt: Dịch vụ & giá | ID | G | 35 | 89 | – / CAIDAT / all |
| [CH_BacThang](#ch_bacthang) | Cài đặt: Bậc thang | ID | BT | 9 | 52 | – / CAIDAT / all |
| [CH_MauCongViec](#ch_maucongviec) | Cài đặt: Mẫu công việc (định kỳ & sự vụ) | MaMau | M | 20 | 22 | – / CAIDAT / all |
| [CV_EmailKH](#cv_emailkh) | Email gửi khách theo công việc | ID | EK | 12 | 5 | KH_XEM / – / kh |
| [CH_QuyTrinhDuyet](#ch_quytrinhduyet) | Cài đặt: Quy trình kiểm tra & duyệt | ID | QT | 12 | 15 | – / CAIDAT / all |
| [CH_DanhMuc](#ch_danhmuc) | Cài đặt: Danh mục chung | ID | DM | 4 | 191 | – / CAIDAT / all |
| [CH_PhanQuyen](#ch_phanquyen) | Cài đặt: Phân quyền | ChucNang | – | 6 | 48 | – / CAIDAT / all |
| [NguoiDung](#nguoidung) | Người dùng | MaND | ND | 15 | 18 | – / ND_QL / nd |
| [HoaDonDienTu](#hoadondientu) | Gói hóa đơn điện tử | ID | HDDT | 11 | 8 | KH_XEM / TK_SUA / kh |
| [ChuKySo](#chukyso) | Chữ ký số | ID | CKS | 20 | 241 | KH_XEM / TK_SUA / kh |
| [TaiKhoanKH](#taikhoankh) | Tài khoản đăng nhập | ID | TK | 10 | 3 | KH_XEM / TK_SUA / kh |
| [TraoDoi](#traodoi) | Trao đổi với khách hàng | ID | TD | 13 | 9 | TD_GUI / – / kh |
| [NV_Zalo](#nv_zalo) | Zalo OA của nhân viên | ID | NZ | 11 | 0 | CAIDAT / – / all |
| [ZaloHangDoi](#zalohangdoi) | Tin Zalo báo việc nhân viên | ID | ZQ | 10 | 0 | CAIDAT / – / all |
| [KH_ThuGop](#kh_thugop) | Email gộp gửi khách | ID | TG | 9 | 0 | CAIDAT / – / all |
| [ZaloLog](#zalolog) | Nhật ký Zalo OA | ID | ZL | 10 | 667 | CAIDAT / – / all |
| [BaoCaoNV](#baocaonv) | Báo cáo công việc định kỳ | MaBCNV | BN | 18 | 2 | BCNV_LAP / – / nv |
| [BanGiaoNV](#bangiaonv) | Bàn giao công việc (nhân viên nghỉ việc) | MaBG | BGNV | 17 | 0 | BG_NV / – / nv |
| [BanGiaoKH](#bangiaokh) | Bàn giao hồ sơ cho khách | MaBG | BGKH | 18 | 0 | KH_XEM / – / kh |
| [CH_MauBanGiao](#ch_maubangiao) | Cài đặt: Mẫu danh mục bàn giao hồ sơ | ID | MB | 8 | 15 | – / CAIDAT / all |
| [SaoLuu](#saoluu) | Nhật ký sao lưu | ID | SL | 14 | 8 | SAOLUU / – / all |
| [DoiTac](#doitac) | Đối tác / nhà cung cấp | MaDT | DT | 18 | 5 | DT_QL / DT_QL / all |
| [NguoiGioiThieu](#nguoigioithieu) | Người giới thiệu | MaNGT | GT | 18 | 44 | HH_QL / HH_QL / all |
| [DonHang](#donhang) | Đơn hàng | MaDon | DH | 38 | 409 | DH_XEM / – / kh |
| [ChiTietDon](#chitietdon) | Chi tiết đơn hàng | ID | CTD | 33 | 536 | DH_XEM / – / kh |
| [DichVuCoHan](#dichvucohan) | Dịch vụ có thời hạn | ID | DVH | 15 | 139 | KH_XEM / TK_SUA / kh |
| [GioiThieuDT](#gioithieudt) | Giới thiệu khách cho đối tác | MaGTD | GTD | 15 | 7 | DH_XEM / – / kh |
| [DoiChieuCN](#doichieucn) | Đối chiếu công nợ khách hàng | MaDC | DC | 22 | 13 | CN_XEM / – / kh |
| [KhaoSat](#khaosat) | Khảo sát hài lòng | MaKS | KS | 19 | 3 | KH_XEM / – / kh |
| [KPI_KT](#kpi_kt) | KPI kế toán đã chốt | ID | KK | 12 | 0 | KPI_CHOT / – / all |
| [GiaHanTT](#giahantt) | Đề nghị gia hạn thanh toán phí | MaGH | GH | 17 | 1 | CN_XEM / – / kh |
| [RuiRoNo](#ruirono) | Khách rủi ro nợ phí | MaRR | RR | 13 | 45 | CN_XEM / – / kh |
| [NhacNo](#nhacno) | Nhắc nợ khách hàng | ID | NN | 11 | 12 | CN_XEM / – / kh |
| [HoaHong](#hoahong) | Hoa hồng | MaHH | HH | 17 | 1 | HH_QL / – / all |
| [LienHe](#lienhe) | Người liên hệ | MaLH | LH | 17 | 131 | CO_HOI / – / lh |
| [KH_LienHe](#kh_lienhe) | Người liên hệ của doanh nghiệp | ID | KLH | 10 | 20 | KH_XEM / – / kh |
| [CoHoi](#cohoi) | Cơ hội | MaCH | CH | 20 | 86 | CO_HOI / – / ch |
| [CoHoi_HoatDong](#cohoi_hoatdong) | Chăm sóc cơ hội | ID | HCH | 7 | 295 | CO_HOI / – / ch2 |
| [DuAn](#duan) | Dự án | MaDA | DA | 36 | 85 | DA_XEM / – / da |
| [DuAn_TraoDoi](#duan_traodoi) | Trao đổi dự án | ID | DAT | 6 | 219 | DA_XEM / – / da2 |
| [CH_MauDuAn](#ch_mauduan) | Cài đặt: Quy trình mẫu dự án | ID | MDA | 13 | 33 | – / CAIDAT / all |
| [CH_MangNghiepVu](#ch_mangnghiepvu) | Cài đặt: Phân mảng Kế toán / Pháp lý | ID | MNV | 5 | 12 | – / CAIDAT / all |
| [CH_MauVanBan](#ch_mauvanban) | Cài đặt: Mẫu văn bản (báo giá, xác nhận đơn, hợp đồng) | ID | MVB | 9 | 18 | – / CAIDAT / all |
| [KH_CoQuan](#kh_coquan) | Cơ quan quản lý của khách (thuế, BHXH…) | ID | CQ | 16 | 3 | KH_XEM / – / kh |
| [CH_MauEmail](#ch_mauemail) | Cài đặt: Mẫu email gửi chứng từ (đề nghị thanh toán, hợp đồng…) | ID | ME | 10 | 8 | – / CAIDAT / all |
| [ThongBao](#thongbao) | Thông báo trong app | ID | TB | 9 | 655 | – / – / – |
| [TraoDoiNB](#traodoinb) | Trao đổi trên công việc / đề xuất | ID | TD | 8 | 13 | – / – / – |
| [CH_LoaiDeXuat](#ch_loaidexuat) | Cài đặt: Loại đề xuất nội bộ | MaLoai | LDX | 12 | 8 | – / CAIDAT / all |
| [DeXuat](#dexuat) | Đề xuất nội bộ | MaDX | DX | 20 | 3 | – / – / – |
| [CH_LienKetQT](#ch_lienketqt) | Cài đặt: Chuyển giao giữa các quy trình | ID | LK | 10 | 3 | – / CAIDAT / all |
| [CH_HuongDan](#ch_huongdan) | Cài đặt: Hướng dẫn trong app (nội dung Admin sửa) | ID | HDG | 10 | 0 | – / CAIDAT / all |
| [CH_ThuLaoPL](#ch_thulaopl) | Cài đặt: Đơn giá công đoạn hồ sơ pháp lý | ID | TL | 15 | 12 | – / CAIDAT / all |
| [NV_CheDo](#nv_chedo) | Chế độ lương & KPI nhân viên | ID | CD | 20 | 3 | KPI_CHOT / KPI_CHOT / all |
| [KPI_Chot](#kpi_chot) | Bảng chốt KPI & thù lao tháng | ID | KP | 16 | 1 | – / – / – |
| [CH_Luong3P](#ch_luong3p) | Cài đặt: Lương 3P (P1, P2, phụ cấp, đơn giá P3, BHXH, thuế) | ID | L3 | 13 | 51 | – / CAIDAT / all |
| [IO_Lo](#io_lo) | Nhật ký nhập dữ liệu từ file (hoàn tác) | ID | IO | 11 | 0 | – / – / – |
| [CH_HeThongTK](#ch_hethongtk) | Cài đặt: Hệ thống tài khoản kế toán (TT 133 / TT 99) | ID | HT | 10 | 237 | – / CAIDAT / all |
| [CH_MauTK](#ch_mautk) | Cài đặt: Mẫu tài khoản theo lĩnh vực | ID | MT | 6 | 20 | – / CAIDAT / all |
| [PMKT_KhoaSo](#pmkt_khoaso) | Khóa sổ nhập liệu PMKT theo tháng | ID | KS | 11 | 1 | KH_XEM / – / kh |
| [PMKT_ThongTin](#pmkt_thongtin) | Phần mềm kế toán & phân quyền của khách | ID | PM | 19 | 3 | KH_XEM / HS_SUA / kh |
| [CH_LichNam](#ch_lichnam) | Cài đặt: Lịch công việc định kỳ năm | ID | LN | 22 | 33 | – / LICH_SUA / all |
| [L3P_CongThang](#l3p_congthang) | Chấm công & lỗi hồ sơ tháng (lương 3P) | ID | CC | 9 | 1 | KPI_CHOT / KPI_CHOT / all |
| [NhatKy](#nhatky) | Nhật ký thao tác | ID | NK | 8 | 2711 | CAIDAT / – / all |

### KhachHang
Khách hàng · khóa `MaKH` · tiền tố `KH` (đệm 4 số) · 151 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaKH` | Mã KH | s | 1 |  |  |
| 2 | `TenDN` | Tên doanh nghiệp | s | 2 |  |  |
| 3 | `MST` | Mã số thuế | s | 3 |  |  |
| 4 | `MaDinhDanh` | Mã định danh | s | 4 |  |  |
| 5 | `DiaChi` | Địa chỉ | s | 5 |  |  |
| 6 | `NguoiDaiDien` | Người đại diện | s | 6 |  |  |
| 7 | `ChucVuNDD` | Chức vụ người đại diện | dm:ChucVuNDD | 45 |  |  |
| 8 | `SDT` | Điện thoại | s | 7 |  |  |
| 9 | `Email` | Email | s | 8 |  |  |
| 10 | `LoaiHinh` | Loại hình | e (E.LOAI_HINH) | 9 |  |  |
| 11 | `LinhVuc` | Lĩnh vực | e (E.LINH_VUC) | 10 |  |  |
| 12 | `CoXNK` | Có XNK | e (E.CO_KHONG) | 11 |  |  |
| 13 | `PhuThuXNK` | Phụ thu XNK (%) | n | 12 | x |  |
| 14 | `ThueVAT` | Thuế VAT phí DV | e (E.VAT) | 13 |  |  |
| 15 | `KyKeKhaiThue` | Kỳ kê khai | e (E.KY_KE_KHAI) | 14 |  |  |
| 16 | `CoLaoDong` | Có lao động | e (E.CO_KHONG) | 15 |  |  |
| 17 | `NgayBatDau` | Ngày bắt đầu | d | 16 |  |  |
| 18 | `TinhTrang` | Tình trạng DN | e (E.TINH_TRANG_DN) | 17 |  |  |
| 19 | `TrangThai` | Trạng thái hợp tác | e (E.TT_KH) | 18 |  |  |
| 20 | `LoaiKH` | Loại khách | e (E.LOAI_KH) | 19 |  |  |
| 21 | `NguonKhach` | Nguồn khách | e (E.NGUON_KH) | 20 |  |  |
| 22 | `MaNGT` | Người giới thiệu | ngt | 21 |  |  |
| 23 | `MaLH` | Chủ DN / đầu mối liên hệ | lh | 22 |  |  |
| 24 | `GiayPhepKD` | Giấy phép KD & TB CQT | fl (E.LOAI_GPKD) | 23 |  |  |
| 25 | `NV_PhuTrach` | NV phụ trách (kế toán) | u | 24 |  |  |
| 26 | `TruongNhom` | Trưởng nhóm | u | 25 |  |  |
| 27 | `NV_PhapLy` | NV pháp lý phụ trách | u | 26 |  |  |
| 28 | `ThuMucDrive` | Thư mục Drive | f | 27 | x |  |
| 29 | `GhiChu` | Ghi chú | t | 28 | x |  |
| 30 | `ZaloUID` | Zalo user_id (liên kết OA) | s | 29 |  |  |
| 31 | `ZaloTen` | Tên Zalo | s | 30 |  |  |
| 32 | `ZaloTuongTacCuoi` | Zalo tương tác cuối | s | 31 |  |  |
| 33 | `ZaloNhacGiuLuc` | Zalo nhắc giữ kết nối lúc | s | 32 | x |  |
| 34 | `BoChungTu` | Bộ chứng từ riêng của khách | j | 33 | x |  |
| 35 | `KyKetXuat` | Kỳ kết xuất sổ sách | e (enum) | 34 |  |  |
| 36 | `KyKiemKe` | Kỳ kiểm kê kho | e (enum) | 35 |  |  |
| 37 | `NhapLieuRieng` | Bước nhập liệu riêng của khách | j | 36 | x |  |
| 38 | `TamNgungNo` | Tạm ngừng dịch vụ do nợ phí từ | d | 37 | x |  |
| 39 | `DongKPCD` | Đóng kinh phí công đoàn (trống = có khi có lao động) | e (enum) | 38 |  |  |
| 40 | `HanNopBH` | Hạn nộp BHXH & KPCĐ (ngày của tháng sau kỳ) | e (enum) | 39 |  |  |
| 41 | `CCCD` | Số CCCD (khách cá nhân) | s | 40 |  |  |
| 42 | `NgayCapCCCD` | Ngày cấp CCCD | d | 41 |  |  |
| 43 | `NoiCapCCCD` | Nơi cấp CCCD | s | 42 |  |  |
| 44 | `TenDNDuKien` | Tên doanh nghiệp dự kiến thành lập (cá nhân đang thành lập DN) | s | 43 |  |  |
| 45 | `ChuyenTuCaNhan` | Thông tin trước khi thành lập DN | j | 44 | x |  |
| 46 | `NgayDoiTT` | Ngày đổi trạng thái hợp tác | d | 46 |  |  |
| 47 | `LyDoTT` | Lý do đổi trạng thái | s | 47 |  |  |
| 48 | `LaDoiTacGui` | Là đối tác gửi dịch vụ (gửi khách cho DNL thực hiện) | e (enum) | 48 |  |  |
| 49 | `DauMoiDT` | Đầu mối gửi yêu cầu (đối tác): tên – SĐT – email | s | 49 |  |  |
| 50 | `MaDTGui` | Khách do đối tác gửi | k | 50 |  |  |

### KH_DichVu
Dịch vụ khách dùng · khóa `ID` · tiền tố `DVK` (đệm 5 số) · 112 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `MaDV` | Dịch vụ | dv | 3 |  |  |
| 4 | `MucPhiRieng` | Mức phí riêng | n | 4 |  |  |
| 5 | `TuNgay` | Từ ngày | d | 5 |  |  |
| 6 | `DenNgay` | Đến ngày | d | 6 |  |  |
| 7 | `TrangThai` | Trạng thái | e (E.TT_DV) | 7 |  |  |
| 8 | `GhiChu` | Ghi chú | t | 8 |  |  |
| 9 | `KyThuPhi` | Chu kỳ thu phí của khách (trống = theo dịch vụ) | e (E.KY_THU_KH) | 9 |  |  |
| 10 | `GiamGia` | Giảm khi thu theo quý (VD: 5% hoặc 300000 đ/quý) | s | 10 |  |  |
| 11 | `HanThuNgay` | Hạn thu theo quý: ngày … tháng đầu quý sau (trống = theo cài đặt) | n | 11 |  |  |

### CongViec
Công việc · khóa `MaCV` · tiền tố `CV` (đệm 6 số) · 1075 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaCV` | Mã CV | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `TieuDe` | Tiêu đề | s | 3 |  |  |
| 4 | `DanhMuc` | Danh mục | dm:DanhMucCV | 4 |  |  |
| 5 | `Loai` | Loại | e (E.LOAI_CV) | 5 |  |  |
| 6 | `MaMau` | Mẫu | s | 6 | x |  |
| 7 | `Ky` | Kỳ | ky | 7 |  |  |
| 8 | `NgayTao` | Ngày tạo | d | 8 |  |  |
| 9 | `HanXuLy` | Hạn xử lý | d | 9 |  |  |
| 10 | `NguoiThucHien` | Người thực hiện | u | 10 |  |  |
| 11 | `NguoiPhoiHop` | Nhân viên phối hợp | us | 11 | x |  |
| 12 | `NguoiGiamSat` | Người theo dõi / giám sát | u | 12 | x |  |
| 13 | `NguoiGiao` | Người giao | u | 13 | x |  |
| 14 | `UuTien` | Ưu tiên | e (E.UU_TIEN) | 14 |  |  |
| 15 | `TrangThai` | Trạng thái | e (E.TT_CV) | 15 |  |  |
| 16 | `TienDo` | Tiến độ (%) | n | 16 |  |  |
| 17 | `Checklist` | Đầu mục cần làm (checklist) | cl | 17 | x |  |
| 18 | `MaBC` | Phiếu BC | s | 18 |  |  |
| 19 | `FileDinhKem` | File đính kèm | f | 19 |  |  |
| 20 | `NgayHoanThanh` | Ngày hoàn thành | d | 20 |  |  |
| 21 | `GhiChu` | Ghi chú nội bộ | t | 21 | x |  |
| 22 | `MaDA` | Dự án | s | 22 |  |  |
| 23 | `MaNo` | Khoản nợ thuế/BH liên quan | s | 23 |  |  |
| 24 | `BatDau` | Ngày bắt đầu (kế hoạch) | d | 25 |  |  |
| 25 | `ChoViec` | Chờ xong việc (mã, cách nhau dấu phẩy) | s | 26 |  |  |
| 26 | `SoNgayBuoc` | Số ngày thực hiện bước | n | 27 |  |  |
| 27 | `CongDoanKPI` | Công đoạn KPI | s | 24 |  |  |
| 28 | `NgayGuiDuyet` | Gửi QL duyệt lúc | s | 28 |  |  |
| 29 | `NguoiDuyet` | QL duyệt | u | 29 |  |  |
| 30 | `NgayDuyet` | QL duyệt lúc | s | 30 |  |  |
| 31 | `LichSuDuyet` | Lịch sử duyệt | j | 31 |  |  |
| 32 | `SoLanTraLai` | Số lần bị trả lại | n | 32 |  |  |
| 33 | `DoiChieuTK` | Đối chiếu tài khoản (nhập liệu PMKT) | j | 33 |  |  |

### HoSoChungTu
Hồ sơ chứng từ · khóa `ID` · tiền tố `CT` (đệm 6 số) · 1538 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Ky` | Kỳ | ky | 3 |  |  |
| 4 | `LoaiChungTu` | Loại chứng từ | dm:LoaiChungTu | 4 |  |  |
| 5 | `TrangThai` | Trạng thái | e (E.TT_CT) | 5 |  |  |
| 6 | `NgayNhan` | Ngày nhận | d | 6 |  |  |
| 7 | `LinkFile` | File | f | 7 |  |  |
| 8 | `NguoiCapNhat` | Người cập nhật | u | 8 |  |  |
| 9 | `GhiChu` | Ghi chú | t | 9 |  |  |

### HoaDonThang
Hóa đơn phát sinh tháng · khóa `ID` · tiền tố `HD` (đệm 6 số) · 45 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Ky` | Kỳ (tháng) | kym | 3 |  |  |
| 4 | `SoHD_DauVao` | Số HĐ đầu vào | n | 4 |  |  |
| 5 | `SoHD_DauRa` | Số HĐ đầu ra | n | 5 |  |  |
| 6 | `TongTien_DauVao` | Tổng tiền đầu vào | n | 6 |  |  |
| 7 | `TongTien_DauRa` | Tổng tiền đầu ra | n | 7 |  |  |
| 8 | `ThueGTGT_DauVao` | Thuế GTGT đầu vào | n | 8 |  |  |
| 9 | `ThueGTGT_DauRa` | Thuế GTGT đầu ra | n | 9 |  |  |
| 10 | `ToKhaiXNK` | Số tờ khai XNK trong tháng (trống = theo hồ sơ khách) | n | 10 |  |  |
| 11 | `GhiChu` | Ghi chú | t | 11 |  |  |

### NoThue
Nợ thuế · khóa `ID` · tiền tố `NT` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `LoaiThue` | Loại thuế | e (E.LOAI_THUE) | 3 |  |  |
| 4 | `Ky` | Kỳ | ky | 4 |  |  |
| 5 | `SoPhaiNop` | Số phải nộp | n | 5 |  |  |
| 6 | `SoDaNop` | Số đã nộp | n | 6 |  |  |
| 7 | `ConNo` | Còn nợ | n | 7 |  |  |
| 8 | `HanNop` | Hạn nộp | d | 8 |  |  |
| 9 | `TienPhat` | Tiền phạt/chậm nộp | n | 9 |  |  |
| 10 | `TrangThai` | Trạng thái | e (E.TT_NO) | 10 |  |  |
| 11 | `GhiChu` | Ghi chú | t | 11 |  |  |

### NoBaoHiem
Nợ BHXH & KPCĐ · khóa `ID` · tiền tố `NB` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Ky` | Kỳ | ky | 3 |  |  |
| 4 | `SoLaoDong` | Số lao động | n | 4 |  |  |
| 5 | `SoPhaiNop` | Số phải nộp | n | 5 |  |  |
| 6 | `SoDaNop` | Số đã nộp | n | 6 |  |  |
| 7 | `ConNo` | Còn nợ | n | 7 |  |  |
| 8 | `HanNop` | Hạn nộp | d | 8 |  |  |
| 9 | `TrangThai` | Trạng thái | e (E.TT_NO_BH) | 9 |  |  |
| 10 | `GhiChu` | Ghi chú | t | 10 |  |  |
| 11 | `Khoan` | Khoản | e (E.KHOAN_BH) | 11 |  |  |
| 12 | `KyTruocNo` | Kỳ trước mang sang (thiếu − thừa) | n | 12 |  |  |
| 13 | `PhatSinh` | Phải đóng phát sinh trong kỳ | n | 13 |  |  |
| 14 | `TienLai` | Tiền lãi chậm đóng | n | 14 |  |  |
| 15 | `SoThua` | Nộp thừa chuyển kỳ sau | n | 15 |  |  |
| 16 | `QuyLuong` | Quỹ lương đóng BHXH | n | 16 |  |  |
| 17 | `ChiTiet` | Chi tiết thông báo | j | 17 |  |  |
| 18 | `MaDonVi` | Mã đơn vị BHXH | s | 18 |  |  |
| 19 | `NgayThongBao` | Ngày thông báo | d | 19 |  |  |
| 20 | `FileThongBao` | File thông báo | f | 20 |  |  |

### BaoCao
Báo cáo · khóa `MaBC` · tiền tố `BC` (đệm 6 số) · 150 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaBC` | Mã BC | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `LoaiBC` | Loại báo cáo | dm:LoaiBaoCao | 3 |  |  |
| 4 | `Ky` | Kỳ | ky | 4 |  |  |
| 5 | `TinhTrangPS` | Tình trạng | e (E.TINH_TRANG_PS) | 5 |  |  |
| 6 | `NguoiLap` | Người lập | u | 6 |  |  |
| 7 | `NgayLap` | Ngày lập | d | 7 |  |  |
| 8 | `HanNop` | Hạn nộp | d | 8 |  |  |
| 9 | `CanDuyetGD` | Cần GĐ duyệt | e (E.CO_KHONG) | 9 |  |  |
| 10 | `TrangThai` | Trạng thái | e (E.TT_BC) | 10 |  |  |
| 11 | `FileDinhKem` | File báo cáo (bản trình duyệt) | f | 11 |  |  |
| 12 | `NguoiDuyetC1` | TN duyệt | u | 12 | x |  |
| 13 | `NgayDuyetC1` | Ngày TN duyệt | d | 13 |  |  |
| 14 | `NguoiDuyetC2` | GĐ duyệt | u | 14 | x |  |
| 15 | `NgayDuyetC2` | Ngày GĐ duyệt | d | 15 |  |  |
| 16 | `CanDuyetKH` | Cần khách duyệt | e (E.CO_KHONG) | 16 |  |  |
| 17 | `NgayGuiKH` | Ngày gửi khách duyệt | s | 17 |  |  |
| 18 | `KH_Token` | Mã duyệt qua email | p | 18 |  |  |
| 19 | `KH_DuyetLuc` | Khách duyệt lúc | s | 19 |  |  |
| 20 | `KH_DuyetBoi` | Khách duyệt bởi | s | 20 |  |  |
| 21 | `KH_YKien` | Ý kiến khách | t | 21 |  |  |
| 22 | `LanNop` | Lần nộp | n | 22 |  |  |
| 23 | `NgayNopCQ` | Ngày nộp CQ | d | 23 |  |  |
| 24 | `MaGiaoDich` | Mã giao dịch | s | 24 |  |  |
| 25 | `SoTiepNhan` | Số thông báo tiếp nhận | s | 25 |  |  |
| 26 | `FileDaKy` | Báo cáo đã ký số | f | 26 |  |  |
| 27 | `FileTiepNhan` | Thông báo tiếp nhận | f | 27 |  |  |
| 28 | `KetQuaCQ` | Kết quả của cơ quan | e (E.KQ_CQ) | 28 |  |  |
| 29 | `NgayChapNhan` | Ngày chấp nhận | d | 29 |  |  |
| 30 | `FileChapNhan` | Thông báo chấp nhận | f | 30 |  |  |
| 31 | `CanXacNhan` | Cần QL xác nhận | e (E.CO_KHONG) | 31 |  |  |
| 32 | `CanNopCQ` | Cần nộp cơ quan | e (E.CO_KHONG) | 32 |  |  |
| 33 | `CanChapNhan` | Cần TB chấp nhận | e (E.CO_KHONG) | 33 |  |  |
| 34 | `NguoiXacNhan` | QL xác nhận | u | 34 | x |  |
| 35 | `NgayXacNhan` | Ngày xác nhận | d | 35 |  |  |
| 36 | `NgayGuiKetQua` | Đã gửi kết quả cho khách | s | 36 |  |  |
| 37 | `MaCV` | Công việc | s | 37 |  |  |
| 38 | `GhiChu` | Ghi chú | t | 38 | x |  |
| 39 | `BoHoSo` | Bộ hồ sơ (danh sách file) | j | 39 |  |  |

### BaoCao_LichSu
Lịch sử báo cáo · khóa `ID` · tiền tố `LS` (đệm 7 số) · 528 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaBC` | Mã BC | s | 2 |  |  |
| 3 | `ThoiGian` | Thời gian | s | 3 |  |  |
| 4 | `NguoiThaoTac` | Người thao tác | u | 4 |  |  |
| 5 | `HanhDong` | Hành động | s | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `FileDinhKem` | File | f | 7 |  |  |

### BaoCao_YeuCau
Yêu cầu bổ sung · khóa `ID` · tiền tố `YC` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaBC` | Mã BC | s | 2 |  |  |
| 3 | `Cap` | Cấp yêu cầu | n | 3 |  |  |
| 4 | `NoiDung` | Nội dung cần sửa | t | 4 |  |  |
| 5 | `HanXuLy` | Hạn xử lý | d | 5 |  |  |
| 6 | `NguoiYeuCau` | Người yêu cầu | u | 6 |  |  |
| 7 | `TrangThai` | Trạng thái | e (E.TT_YC) | 7 |  |  |
| 8 | `GhiChuXuLy` | Cách đã xử lý | t | 8 |  |  |
| 9 | `NgayXuLy` | Ngày xử lý | d | 9 |  |  |

### CongNo
Công nợ · khóa `MaCN` · tiền tố `CN` (đệm 6 số) · 500 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaCN` | Mã CN | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Ky` | Kỳ | s | 3 |  |  |
| 4 | `MaDV` | Dịch vụ | dv | 4 |  |  |
| 5 | `SoLuongHD` | Số HĐ | n | 5 |  |  |
| 6 | `DonGia` | Đơn giá | n | 6 |  |  |
| 7 | `PhuThu` | Phụ thu | n | 7 |  |  |
| 8 | `GiamGia` | Giảm giá | n | 8 |  |  |
| 9 | `SoTien` | Tiền phí | n | 9 |  |  |
| 10 | `ThueVAT` | VAT | s | 10 |  |  |
| 11 | `TienVAT` | Tiền VAT | n | 11 |  |  |
| 12 | `TongTien` | Tổng tiền | n | 12 |  |  |
| 13 | `DaThu` | Đã thu | n | 13 |  |  |
| 14 | `ConLai` | Còn lại | n | 14 |  |  |
| 15 | `HanTT` | Hạn thanh toán | d | 15 |  |  |
| 16 | `TrangThai` | Trạng thái | e (E.TT_CN) | 16 |  |  |
| 17 | `DienGiai` | Diễn giải | t | 17 |  |  |
| 18 | `SoHDXuat` | Số HĐ GTGT đã xuất | s | 18 |  |  |
| 19 | `NgayHDXuat` | Ngày xuất HĐ | d | 19 |  |  |
| 20 | `HanGiaHan` | Gia hạn thanh toán đến | d | 20 |  |  |
| 21 | `GiaHanLan` | Số lần gia hạn | n | 21 |  |  |
| 22 | `FileHDXuat` | File HĐ đã xuất | f | 22 |  |  |
| 23 | `GiamTru` | Giảm trừ (Admin, có lý do) | n | 23 |  |  |
| 24 | `LyDoGiamTru` | Lý do giảm trừ | t | 24 |  |  |

### ThanhToan
Phiếu thu / chi · khóa `MaTT` · tiền tố `PT` (đệm 6 số) · 747 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaTT` | Mã phiếu | s | 1 |  |  |
| 2 | `Loai` | Thu/Chi | e (E.LOAI_TC) | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `DanhSachCN` | Công nợ | s | 4 |  |  |
| 5 | `NgayTT` | Ngày | d | 5 |  |  |
| 6 | `SoTien` | Số tiền | n | 6 |  |  |
| 7 | `HinhThuc` | Hình thức | e (E.HINH_THUC_TT) | 7 |  |  |
| 8 | `NguoiThu` | Người lập | u | 8 |  |  |
| 9 | `DoiTuong` | Đối tượng | e (E.DOI_TUONG_TC) | 9 |  |  |
| 10 | `MaDoiTuong` | Mã đối tượng | s | 10 |  |  |
| 11 | `MaDon` | Đơn hàng | s | 11 |  |  |
| 12 | `LinkChungTu` | Chứng từ | f | 12 |  |  |
| 13 | `GhiChu` | Nội dung / ghi chú | t | 13 |  |  |
| 14 | `KhoanMuc` | Khoản mục | s | 14 |  |  |
| 15 | `TenDoiTuong` | Tên đối tượng khác | s | 15 |  |  |

### BaoGia
Báo giá · khóa `MaBG` · tiền tố `BG` (đệm 5 số) · 109 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaBG` | Mã BG | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng (nếu đã có) | k | 2 |  |  |
| 3 | `TenKhach` | Tên khách | s | 3 |  |  |
| 4 | `MST` | MST | s | 4 |  |  |
| 5 | `DiaChi` | Địa chỉ | s | 5 |  |  |
| 6 | `NguoiLienHe` | Người liên hệ | s | 6 |  |  |
| 7 | `ChucVuNDD` | Chức vụ người đại diện | dm:ChucVuNDD | 43 |  |  |
| 8 | `SDT` | Điện thoại | s | 7 |  |  |
| 9 | `Email` | Email | s | 8 |  |  |
| 10 | `LinhVuc` | Lĩnh vực | e (E.LINH_VUC) | 9 |  |  |
| 11 | `ThueVAT` | VAT | e (E.VAT) | 10 |  |  |
| 12 | `NgayLap` | Ngày lập | d | 11 |  |  |
| 13 | `HieuLucDen` | Hiệu lực đến | d | 12 |  |  |
| 14 | `ChiTiet` | Chi tiết dịch vụ | j | 13 |  |  |
| 15 | `TongTruocThue` | Tổng trước thuế | n | 14 |  |  |
| 16 | `TienVAT` | Tiền VAT | n | 15 |  |  |
| 17 | `TongTien` | Tổng tiền | n | 16 |  |  |
| 18 | `TrangThai` | Trạng thái | e (E.TT_BG) | 17 |  |  |
| 19 | `LinkFile` | File báo giá | f | 18 |  |  |
| 20 | `NguoiLap` | Người lập | u | 19 | x |  |
| 21 | `GhiChu` | Ghi chú | t | 20 |  |  |
| 22 | `MaDon` | Đơn hàng | s | 21 |  |  |
| 23 | `GiaTriGT` | NCC thu trực tiếp (gồm VAT) | n | 22 |  |  |
| 24 | `KH_Token` | Mã xem báo giá online | p | 23 | x |  |
| 25 | `KH_Luc` | Khách phản hồi lúc | s | 24 |  |  |
| 26 | `KH_Ten` | Người phản hồi | s | 25 |  |  |
| 27 | `KH_YKien` | Ý kiến khách | t | 26 |  |  |
| 28 | `TG_Cach` | Các dịch vụ thực hiện | e (E.TG_CACH) | 27 |  |  |
| 29 | `TG_HienNgay` | Ngày dự kiến hoàn thành | e (E.TG_HIEN) | 28 |  |  |
| 30 | `TG_MocNgay` | Tính từ ngày (nhận đủ hồ sơ & tạm ứng) | d | 29 |  |  |
| 31 | `LoaiKH` | Loại khách | e (E.LOAI_KH) | 30 |  |  |
| 32 | `CCCD` | Số CCCD (khách cá nhân) | s | 31 |  |  |
| 33 | `NgayCapCCCD` | Ngày cấp CCCD | d | 32 |  |  |
| 34 | `NoiCapCCCD` | Nơi cấp CCCD | s | 33 |  |  |
| 35 | `TenDNDuKien` | Tên doanh nghiệp dự kiến thành lập | s | 34 |  |  |
| 36 | `LoiMoDau` | Lời mở đầu (in dưới tiêu đề báo giá; trống = lấy giới thiệu của dịch vụ) | t | 35 |  |  |
| 37 | `MaCH` | Từ cơ hội | s | 36 |  |  |
| 38 | `MauVB` | Kiểu văn bản | e (enum) | 37 |  |  |
| 39 | `TV_VV` | V/v (tiêu đề thư đề xuất) | s | 38 |  |  |
| 40 | `TV_HienTrang` | Tóm tắt yêu cầu của khách (mỗi ý 1 dòng) | t | 39 |  |  |
| 41 | `TV_DeXuat` | Phản hồi & tư vấn của công ty (mỗi ý 1 dòng; trống = lấy theo từng dịch vụ) | t | 41 |  |  |
| 42 | `TV_LuuY` | Lưu ý cho khách | t | 40 |  |  |
| 43 | `TV_CamKetHoan` | Cam kết khi hồ sơ bị từ chối do lỗi công ty | e (enum) | 42 |  |  |

### HopDong
Hợp đồng · khóa `MaHD` · tiền tố `HDG` (đệm 5 số) · 66 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaHD` | Mã HĐ | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `MaBG` | Từ báo giá | s | 3 |  |  |
| 4 | `SoHD` | Số hợp đồng | s | 4 |  |  |
| 5 | `LoaiHD` | Loại HĐ | e (E.LOAI_HD) | 5 |  |  |
| 6 | `MauVB` | Mẫu hợp đồng | e (enum) | 17 |  |  |
| 7 | `XetRang` | Đoạn “Xét rằng” (mẫu kèm điều khoản chung; để trống = tự động, “-” = không in) | t | 18 |  |  |
| 8 | `NgayKy` | Ngày ký | d | 6 |  |  |
| 9 | `TuNgay` | Từ ngày | d | 7 |  |  |
| 10 | `DenNgay` | Đến ngày | d | 8 |  |  |
| 11 | `GiaTri` | Giá trị/tháng hoặc trọn gói | n | 9 |  |  |
| 12 | `TrangThai` | Trạng thái | e (E.TT_HD) | 10 |  |  |
| 13 | `LinkFile` | File hợp đồng | f | 11 |  |  |
| 14 | `LinkBanKy` | Bản đã ký | f | 12 |  |  |
| 15 | `GhiChu` | Ghi chú | t | 13 |  |  |
| 16 | `MaDon` | Đơn hàng | s | 14 |  |  |
| 17 | `NgayThanhLy` | Ngày thanh lý | d | 15 |  |  |
| 18 | `LyDoThanhLy` | Lý do thanh lý | t | 16 |  |  |

### HopDong_PhuLuc
Phụ lục hợp đồng · khóa `MaPL` · tiền tố `PL` (đệm 5 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaPL` | Mã phụ lục | s | 1 |  |  |
| 2 | `MaHD` | Hợp đồng | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `STT` | Thứ tự | n | 4 |  |  |
| 5 | `SoPL` | Số phụ lục | s | 5 |  |  |
| 6 | `NgayLap` | Ngày lập | d | 6 |  |  |
| 7 | `HieuLucTu` | Hiệu lực từ | d | 7 |  |  |
| 8 | `LoaiThayDoi` | Loại thay đổi | e (E.LOAI_PL) | 8 |  |  |
| 9 | `NoiDung` | Nội dung thay đổi | t | 9 |  |  |
| 10 | `MaDon` | Đơn hàng bổ sung | s | 10 |  |  |
| 11 | `GiaTri` | Giá trị | n | 11 |  |  |
| 12 | `DenNgayMoi` | Gia hạn đến | d | 12 |  |  |
| 13 | `TrangThai` | Trạng thái | e (E.TT_PL) | 13 |  |  |
| 14 | `NgayKy` | Ngày ký | d | 14 |  |  |
| 15 | `LinkFile` | File phụ lục | f | 15 |  |  |
| 16 | `LinkBanKy` | Bản đã ký | f | 16 |  |  |
| 17 | `NguoiTao` | Người lập | u | 17 |  |  |
| 18 | `GhiChu` | Ghi chú | t | 18 |  |  |

### CH_DichVu
Cài đặt: Dịch vụ & giá · khóa `ID` · tiền tố `G` (đệm 4 số) · 89 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaDV` | Mã DV | s | 2 |  |  |
| 3 | `TenDV` | Tên dịch vụ | s | 3 |  |  |
| 4 | `NhomDV` | Nhóm | e (E.NHOM_DV) | 4 |  |  |
| 5 | `CachTinhPhi` | Cách tính phí | e (E.CACH_TINH) | 5 |  |  |
| 6 | `DonGia` | Đơn giá cố định | n | 6 |  |  |
| 7 | `ChuKyThu` | Chu kỳ thu | e (E.CHU_KY_THU) | 7 |  |  |
| 8 | `MaKH` | Giá riêng cho KH | k | 8 |  |  |
| 9 | `LinhVuc` | Giá riêng cho lĩnh vực | e (E.LINH_VUC) | 9 |  |  |
| 10 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 10 |  |  |
| 11 | `DonGiaNhap` | Giá nhập (bán lẻ) | n | 11 |  | x |
| 12 | `MaDT` | Đối tác mặc định | dt | 12 |  | x |
| 13 | `ThueVAT_Ban` | VAT khi bán lẻ | e (E.VAT) | 13 |  |  |
| 14 | `LoaiSP` | Sinh dữ liệu theo dõi | e (E.LOAI_SP) | 14 |  |  |
| 15 | `ThoiHanThang` | Thời hạn (tháng) | n | 15 |  |  |
| 16 | `GoiSoLuong` | Số hóa đơn/gói (HĐĐT) | n | 16 |  |  |
| 17 | `NhaCungCap` | Nhà cung cấp (mạng) | dm:NhaCungCap | 17 |  |  |
| 18 | `HoSoCanChuanBi` | Hồ sơ khách cần chuẩn bị (mỗi dòng 1 tài liệu; có thể ghi: Tên tài liệu \| Hình thức \| Số lượng; dòng bắt đầu bằng # là nhóm, VD # Đối với công ty mẹ) | t | 18 |  |  |
| 19 | `DVT` | Đơn vị tính (in trên văn bản) | s | 19 |  |  |
| 20 | `MoTa` | Mô tả dịch vụ (in trên báo giá / hợp đồng) | t | 20 |  |  |
| 21 | `TV_DeXuat` | Thư đề xuất: đoạn đề xuất / lợi ích của dịch vụ | t | 30 |  |  |
| 22 | `TV_LuuY` | Thư đề xuất: lưu ý / rủi ro nếu chưa thực hiện | t | 31 |  |  |
| 23 | `TV_CongViec` | Thư đề xuất: các bước công việc – mỗi dòng: Nội dung \| Thời gian \| Kết quả bàn giao | t | 32 |  |  |
| 24 | `TV_NoiNop` | Thư đề xuất: nơi nộp hồ sơ | s | 33 |  |  |
| 25 | `TV_CamKetHoan` | Thư đề xuất: cam kết mặc định khi hồ sơ bị từ chối do lỗi công ty | e (enum) | 34 |  |  |
| 26 | `HD_XetRang` | Hợp đồng: đoạn “Xét rằng” của dịch vụ (để trống = đoạn soạn sẵn theo nhóm dịch vụ) | t | 35 |  |  |
| 27 | `TG_Tu` | Thời gian thực hiện: từ | n | 24 |  |  |
| 28 | `TG_Den` | Thời gian thực hiện: đến | n | 25 |  |  |
| 29 | `TG_DonVi` | Đơn vị thời gian | e (E.TG_DONVI) | 26 |  |  |
| 30 | `TG_HienNgay` | In ngày dự kiến hoàn thành | e (enum) | 27 |  |  |
| 31 | `TG_GhiChu` | Ghi chú thời gian (in trên văn bản) | s | 28 |  |  |
| 32 | `CachBan` | Cách bán | e (E.CACH_BAN) | 22 |  |  |
| 33 | `HHGioiThieu` | Hoa hồng NCC trả công ty (VD 10% hoặc 150000) | s | 23 |  | x |
| 34 | `HoaHongNV` | Hoa hồng up-sell cho nhân viên (đ / lần bán) | n | 21 |  |  |
| 35 | `GioiThieuBG` | Đoạn giới thiệu (in đầu báo giá) | t | 29 |  |  |

### CH_BacThang
Cài đặt: Bậc thang · khóa `ID` · tiền tố `BT` (đệm 4 số) · 52 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaDV` | Mã DV | dv | 2 |  |  |
| 3 | `MaKH` | Khung riêng cho KH | k | 3 |  |  |
| 4 | `LinhVuc` | Khung riêng cho lĩnh vực | e (E.LINH_VUC) | 4 |  |  |
| 5 | `TuSoHD` | Từ số HĐ | n | 5 |  |  |
| 6 | `DenSoHD` | Đến số HĐ (0 = trở lên; dòng 0–0 = không có hóa đơn) | n | 6 |  |  |
| 7 | `MucPhi` | Mức phí | n | 7 |  |  |
| 8 | `MoiThemHD` | Vượt mức: mỗi … HĐ tăng thêm | n | 8 |  |  |
| 9 | `PhiThem` | Vượt mức: cộng thêm (đ) mỗi bước | n | 9 |  |  |

### CH_MauCongViec
Cài đặt: Mẫu công việc (định kỳ & sự vụ) · khóa `MaMau` · tiền tố `M` (đệm 2 số) · 22 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaMau` | Mã mẫu | s | 1 |  |  |
| 2 | `TenViec` | Tên việc | s | 2 |  |  |
| 3 | `ApDung_DichVu` | Áp dụng DV (mã, cách nhau dấu phẩy) | s | 3 |  |  |
| 4 | `ApDung_KyKeKhai` | Áp dụng kỳ kê khai | e (enum) | 4 |  |  |
| 5 | `ApDung_LinhVuc` | Áp dụng lĩnh vực (để trống = tất cả) | s | 5 |  |  |
| 6 | `ApDung_LaoDong` | Chỉ khách có lao động | e (enum) | 6 |  |  |
| 7 | `ChuKy` | Chu kỳ | e (E.CHU_KY_CV) | 7 |  |  |
| 8 | `ThangSinh` | Tháng sinh việc (chu kỳ Năm) | n | 8 |  |  |
| 9 | `NgaySinh` | Ngày sinh việc | n | 9 |  |  |
| 10 | `HanNgay` | Hạn: ngày (sự vụ: số ngày xử lý) | n | 10 |  |  |
| 11 | `HanCongThang` | Hạn: cộng thêm tháng | n | 11 |  |  |
| 12 | `LoaiBC` | Tạo phiếu báo cáo loại | dm:LoaiBaoCao | 12 |  |  |
| 13 | `UuTien` | Ưu tiên | e (E.UU_TIEN) | 13 |  |  |
| 14 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 14 |  |  |
| 15 | `DanhMuc` | Danh mục công việc | dm:DanhMucCV | 15 |  |  |
| 16 | `Checklist` | Đầu mục checklist (mỗi dòng 1 mục) | t | 16 |  |  |
| 17 | `EmailKH` | Email cho khách | e (E.EMAIL_CV) | 17 |  |  |
| 18 | `EmailNgayGui` | Tự gửi vào ngày (trống = ngày sinh việc) | n | 18 |  |  |
| 19 | `EmailTieuDe` | Tiêu đề email cho khách | s | 19 |  |  |
| 20 | `EmailNoiDung` | Nội dung email cho khách | t | 20 |  |  |

### CV_EmailKH
Email gửi khách theo công việc · khóa `ID` · tiền tố `EK` (đệm 6 số) · 5 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaCV` | Công việc | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `MaMau` | Mẫu việc | s | 4 |  |  |
| 5 | `Thang` | Tháng gửi | s | 5 |  |  |
| 6 | `LanGui` | Lần gửi trong tháng | n | 6 |  |  |
| 7 | `ThoiGian` | Thời gian | s | 7 |  |  |
| 8 | `NguoiGui` | Người gửi | u | 8 |  |  |
| 9 | `Kieu` | Kiểu | s | 9 |  |  |
| 10 | `GuiToi` | Gửi tới | s | 10 |  |  |
| 11 | `TieuDe` | Tiêu đề | s | 11 |  |  |
| 12 | `KetQua` | Kết quả | s | 12 |  |  |

### CH_QuyTrinhDuyet
Cài đặt: Quy trình kiểm tra & duyệt · khóa `ID` · tiền tố `QT` (đệm 3 số) · 15 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `LoaiBC` | Loại báo cáo | dm:LoaiBaoCao | 2 |  |  |
| 3 | `Ky` | Kỳ | e (E.KY_BC) | 3 |  |  |
| 4 | `TinhTrangPS` | Tình trạng | e (E.TINH_TRANG_PS_CH) | 4 |  |  |
| 5 | `DuyetTN` | Trưởng nhóm duyệt | e (E.CO_KHONG) | 5 |  |  |
| 6 | `DuyetGD` | Ban QL/GĐ duyệt | e (E.CO_KHONG) | 6 |  |  |
| 7 | `DuyetKH` | Khách hàng duyệt | e (E.CO_KHONG) | 7 |  |  |
| 8 | `XacNhanSauNop` | QL xác nhận sau cùng | e (E.CO_KHONG) | 8 |  |  |
| 9 | `NopCQ` | Nộp cơ quan (Thuế/BHXH/ĐKKD) | e (E.CO_KHONG) | 9 |  |  |
| 10 | `ChoChapNhan` | Chờ thông báo chấp nhận | e (E.CO_KHONG) | 10 |  |  |
| 11 | `BatBuocFile` | Bắt buộc đính kèm file | e (E.CO_KHONG) | 11 |  |  |
| 12 | `GhiChu` | Ghi chú | t | 12 |  |  |

### CH_DanhMuc
Cài đặt: Danh mục chung · khóa `ID` · tiền tố `DM` (đệm 4 số) · 191 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Nhom` | Nhóm | e (E.NHOM_DM) | 2 |  |  |
| 3 | `GiaTri` | Giá trị | s | 3 |  |  |
| 4 | `MoTa` | Mô tả | s | 4 |  |  |

### CH_PhanQuyen
Cài đặt: Phân quyền · khóa `ChucNang` · tiền tố `` · 48 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ChucNang` | Mã chức năng | s | 1 |  |  |
| 2 | `MoTa` | Chức năng | s | 2 |  |  |
| 3 | `NhanVien` | Nhân viên | e (E.CO_KHONG) | 3 |  |  |
| 4 | `TruongNhom` | Trưởng nhóm | e (E.CO_KHONG) | 4 |  |  |
| 5 | `QuanLy` | Quản lý | e (E.CO_KHONG) | 5 |  |  |
| 6 | `KhachHang` | Khách hàng | e (E.CO_KHONG) | 6 |  |  |

### NguoiDung
Người dùng · khóa `MaND` · tiền tố `ND` (đệm 3 số) · 18 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaND` | Mã ND | s | 1 |  |  |
| 2 | `TenDangNhap` | Tên đăng nhập | s | 2 |  |  |
| 3 | `MatKhauHash` | Mật khẩu | p | 3 |  |  |
| 4 | `Salt` | Salt | p | 4 |  |  |
| 5 | `HoTen` | Họ tên | s | 5 |  |  |
| 6 | `SDT` | Điện thoại | s | 6 |  |  |
| 7 | `Email` | Email | s | 7 |  |  |
| 8 | `VaiTro` | Vai trò | e (E.VAI_TRO) | 8 |  |  |
| 9 | `QuanLyTrucTiep` | Quản lý trực tiếp | u | 9 |  |  |
| 10 | `Mang` | Mảng phụ trách | e (E.MANG) | 10 |  |  |
| 11 | `MaKH` | Doanh nghiệp (TK khách) | k | 11 |  |  |
| 12 | `MaDT` | Nhà cung cấp (TK NCC) | dt | 12 |  |  |
| 13 | `TrangThai` | Trạng thái | e (E.TT_ND) | 13 |  |  |
| 14 | `LanDangNhapCuoi` | Đăng nhập cuối | s | 14 |  |  |
| 15 | `DoiMK` | Phải đổi mật khẩu | s | 15 |  |  |

### HoaDonDienTu
Gói hóa đơn điện tử · khóa `ID` · tiền tố `HDDT` (đệm 5 số) · 8 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `NhaCungCap` | Nhà cung cấp | dm:NhaCungCap | 3 |  |  |
| 4 | `KyHieu` | Mẫu số / ký hiệu | s | 4 |  |  |
| 5 | `GoiSoLuong` | Gói (số hóa đơn) | n | 5 |  |  |
| 6 | `NgayMua` | Ngày ký / bắt đầu dùng | d | 6 |  |  |
| 7 | `SoDaDungDauKy` | Số đã dùng trước khi theo dõi | n | 7 |  |  |
| 8 | `TrangThai` | Trạng thái | e (E.TT_GOI_HDDT) | 8 |  |  |
| 9 | `FileHopDong` | File hợp đồng / biên bản | f | 9 |  |  |
| 10 | `GhiChu` | Ghi chú | t | 10 |  |  |
| 11 | `MaDon` | Đơn hàng | s | 11 |  |  |

### ChuKySo
Chữ ký số · khóa `ID` · tiền tố `CKS` (đệm 5 số) · 241 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `NhaCungCap` | Nhà cung cấp (mạng) | dm:NhaCungCap | 3 |  |  |
| 4 | `TenTrenCKS` | Tên trên chữ ký số | s | 4 |  |  |
| 5 | `SoSerial` | Số serial | s | 5 |  |  |
| 6 | `GoiNam` | Gói | e (E.GOI_CKS) | 6 |  |  |
| 7 | `TuNgay` | Hiệu lực từ | d | 7 |  |  |
| 8 | `DenNgay` | Hiệu lực đến | d | 8 |  |  |
| 9 | `NguoiGiuToken` | Người giữ token | s | 9 |  |  |
| 10 | `FileChungThu` | File chứng thư / hợp đồng | f | 10 |  |  |
| 11 | `GhiChu` | Ghi chú | t | 11 |  |  |
| 12 | `MaDon` | Đơn hàng | s | 12 |  |  |
| 13 | `TrangThaiLH` | Liên hệ gia hạn | e (E.TT_LH) | 13 |  |  |
| 14 | `LanNhacCuoi` | Nhắc gần nhất | s | 14 |  |  |
| 15 | `KenhNhacCuoi` | Kênh nhắc | s | 15 |  |  |
| 16 | `TrangThaiSD` | Trạng thái sử dụng | e (E.TT_SD_CKS) | 16 |  |  |
| 17 | `NgayNgung` | Ngày ngừng / thay thế | d | 17 |  |  |
| 18 | `LyDoNgung` | Lý do ngừng | s | 18 |  |  |
| 19 | `ThayBang` | Thay bằng chữ ký số | s | 19 |  |  |
| 20 | `LichSu` | Lịch sử gia hạn | j | 20 |  |  |

### TaiKhoanKH
Tài khoản đăng nhập · khóa `ID` · tiền tố `TK` (đệm 5 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `LoaiTK` | Loại tài khoản | dm:LoaiTaiKhoan | 3 |  |  |
| 4 | `NhaCungCap` | Nhà cung cấp | dm:NhaCungCap | 4 |  |  |
| 5 | `TenDangNhap` | Tên đăng nhập | s | 5 |  |  |
| 6 | `MatKhau` | Mật khẩu | sec | 6 |  |  |
| 7 | `Link` | Link đăng nhập | s | 7 |  |  |
| 8 | `GhiChu` | Ghi chú | t | 8 |  |  |
| 9 | `CapNhatLuc` | Cập nhật lúc | s | 9 |  |  |
| 10 | `CapNhatBoi` | Cập nhật bởi | u | 10 |  |  |

### TraoDoi
Trao đổi với khách hàng · khóa `ID` · tiền tố `TD` (đệm 7 số) · 9 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `ThoiGian` | Thời gian | s | 3 |  |  |
| 4 | `NguoiGui` | Người gửi | u | 4 |  |  |
| 5 | `BenGui` | Bên gửi | e (E.BEN_GUI) | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `FileDinhKem` | File đính kèm | f | 7 |  |  |
| 8 | `LienQuan` | Liên quan (mã việc/báo cáo) | s | 8 |  |  |
| 9 | `KH_DaXem` | Khách đã xem lúc | s | 9 |  |  |
| 10 | `NV_DaXem` | Công ty đã xem lúc | s | 10 |  |  |
| 11 | `Kenh` | Kênh | s | 11 |  |  |
| 12 | `MaZalo` | Mã tin Zalo | s | 12 |  |  |
| 13 | `GuiQua` | Đã báo khách qua | s | 13 |  |  |

### NV_Zalo
Zalo OA của nhân viên · khóa `ID` · tiền tố `NZ` (đệm 4 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaND` | Nhân viên | u | 2 |  |  |
| 3 | `ZaloUID` | Zalo user_id | s | 3 |  |  |
| 4 | `ZaloTen` | Tên Zalo | s | 4 |  |  |
| 5 | `LienKetLuc` | Liên kết lúc | s | 5 |  |  |
| 6 | `TuongTacCuoi` | Nhắn OA gần nhất | s | 6 |  |  |
| 7 | `NhacSo` | Số lần đã nhắc | n | 7 |  |  |
| 8 | `NhacLuc` | Nhắc gần nhất | s | 8 |  |  |
| 9 | `EmailLuc` | Email cảnh báo lúc | s | 9 |  |  |
| 10 | `MaMoi` | Hệ số mã liên kết | s | 10 |  |  |
| 11 | `TatNhac` | Tắt nhắc giữ kết nối | s | 11 |  |  |

### ZaloHangDoi
Tin Zalo báo việc nhân viên · khóa `ID` · tiền tố `ZQ` (đệm 7 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `TaoLuc` | Tạo lúc | s | 2 |  |  |
| 3 | `MaND` | Nhân viên | u | 3 |  |  |
| 4 | `Loai` | Loại | s | 4 |  |  |
| 5 | `NoiDung` | Nội dung | t | 5 |  |  |
| 6 | `Nut` | Nút | s | 6 |  |  |
| 7 | `Link` | Liên kết | s | 7 |  |  |
| 8 | `TrangThai` | Trạng thái | s | 8 |  |  |
| 9 | `GuiLuc` | Gửi lúc | s | 9 |  |  |
| 10 | `KetQua` | Kết quả | s | 10 |  |  |

### KH_ThuGop
Email gộp gửi khách · khóa `ID` · tiền tố `TG` (đệm 7 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `TaoLuc` | Tạo lúc | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `Email` | Email | s | 4 |  |  |
| 5 | `Loai` | Loại tin | s | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `Link` | Liên kết | s | 7 |  |  |
| 8 | `GuiLuc` | Gửi lúc | s | 8 |  |  |
| 9 | `KetQua` | Kết quả | s | 9 |  |  |

### ZaloLog
Nhật ký Zalo OA · khóa `ID` · tiền tố `ZL` (đệm 7 số) · 667 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `ThoiGian` | Thời gian | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `Kenh` | Kênh / loại | s | 4 |  |  |
| 5 | `ZaloUID` | Zalo user_id | s | 5 |  |  |
| 6 | `TenZalo` | Tên Zalo | s | 6 |  |  |
| 7 | `NoiDung` | Nội dung | t | 7 |  |  |
| 8 | `KetQua` | Kết quả | s | 8 |  |  |
| 9 | `MaLoi` | Mã lỗi | s | 9 |  |  |
| 10 | `NguoiGui` | Người gửi | u | 10 |  |  |

### BaoCaoNV
Báo cáo công việc định kỳ · khóa `MaBCNV` · tiền tố `BN` (đệm 5 số) · 2 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaBCNV` | Mã | s | 1 |  |  |
| 2 | `MaND` | Nhân viên | u | 2 |  |  |
| 3 | `LoaiKy` | Loại kỳ | e (E.LOAI_KY_NV) | 3 |  |  |
| 4 | `Ky` | Kỳ | s | 4 |  |  |
| 5 | `TuNgay` | Từ ngày | d | 5 |  |  |
| 6 | `DenNgay` | Đến ngày | d | 6 |  |  |
| 7 | `SoLieu` | Số liệu tự động | j | 7 |  |  |
| 8 | `KetQua` | Kết quả công việc nổi bật | t | 8 |  |  |
| 9 | `KhoKhan` | Khó khăn, vướng mắc | t | 9 |  |  |
| 10 | `KeHoach` | Kế hoạch kỳ tới | t | 10 |  |  |
| 11 | `DeXuat` | Đề xuất | t | 11 |  |  |
| 12 | `TrangThai` | Trạng thái | e (E.TT_BCNV) | 12 |  |  |
| 13 | `NguoiNhan` | Gửi tới (quản lý) | u | 13 |  |  |
| 14 | `NgayGui` | Ngày gửi | s | 14 |  |  |
| 15 | `NhanXet` | Nhận xét của quản lý | t | 15 |  |  |
| 16 | `NguoiXem` | Người xem | u | 16 |  |  |
| 17 | `NgayXem` | Ngày xem | s | 17 |  |  |
| 18 | `DaGuiEmail` | Đã gửi email | t | 18 |  |  |

### BanGiaoNV
Bàn giao công việc (nhân viên nghỉ việc) · khóa `MaBG` · tiền tố `BGNV` (đệm 4 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaBG` | Số biên bản | s | 1 |  |  |
| 2 | `NguoiGiao` | Người bàn giao | u | 2 |  |  |
| 3 | `NguoiNhan` | Người nhận bàn giao | u | 3 |  |  |
| 4 | `NguoiXacNhan` | Quản lý xác nhận | u | 4 |  |  |
| 5 | `LyDo` | Lý do | s | 5 |  |  |
| 6 | `NgayBanGiao` | Ngày bàn giao | d | 6 |  |  |
| 7 | `TuNgay` | Thống kê từ ngày | d | 7 |  |  |
| 8 | `TinhDenNgay` | Tính đến ngày | d | 8 |  |  |
| 9 | `SoLieu` | Số liệu | j | 9 |  |  |
| 10 | `NoiDungKhac` | Nội dung bàn giao khác | t | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | e (E.TT_BGNV) | 11 |  |  |
| 12 | `NgayChuyenGiao` | Đã chuyển giao lúc | s | 12 |  |  |
| 13 | `KhoaTaiKhoan` | Khóa tài khoản người nghỉ | e (E.CO_KHONG) | 13 |  |  |
| 14 | `FileKy` | Biên bản đã ký | f | 14 |  |  |
| 15 | `NguoiLap` | Người lập | u | 15 |  |  |
| 16 | `NgayLap` | Ngày lập | s | 16 |  |  |
| 17 | `DaGuiEmail` | Đã gửi email | t | 17 |  |  |

### BanGiaoKH
Bàn giao hồ sơ cho khách · khóa `MaBG` · tiền tố `BGKH` (đệm 5 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaBG` | Số biên bản | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `LyDo` | Lý do bàn giao | e (E.LY_DO_BGKH) | 3 |  |  |
| 4 | `NgayBanGiao` | Ngày bàn giao | d | 4 |  |  |
| 5 | `TuKy` | Hồ sơ từ kỳ | ky | 5 |  |  |
| 6 | `DenKy` | Đến kỳ | ky | 6 |  |  |
| 7 | `NguoiGiao` | Người bàn giao (công ty) | u | 7 |  |  |
| 8 | `BenNhan` | Người nhận (bên khách) | s | 8 |  |  |
| 9 | `ChucVuNhan` | Chức vụ người nhận | s | 9 |  |  |
| 10 | `SDTNhan` | Điện thoại người nhận | s | 10 |  |  |
| 11 | `ChiTiet` | Danh mục hồ sơ | j | 11 |  |  |
| 12 | `CamKet` | Điều khoản / cam kết | t | 12 |  |  |
| 13 | `TrangThai` | Trạng thái | e (E.TT_BGKH) | 13 |  |  |
| 14 | `FileKy` | Biên bản đã ký | f | 14 |  |  |
| 15 | `NguoiLap` | Người lập | u | 15 |  |  |
| 16 | `NgayLap` | Ngày lập | s | 16 |  |  |
| 17 | `DaGuiEmail` | Đã gửi email | t | 17 |  |  |
| 18 | `GhiChu` | Ghi chú | t | 18 |  |  |

### CH_MauBanGiao
Cài đặt: Mẫu danh mục bàn giao hồ sơ · khóa `ID` · tiền tố `MB` (đệm 3 số) · 15 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `ThuTu` | Thứ tự | n | 2 |  |  |
| 3 | `Nhom` | Nhóm hồ sơ | s | 3 |  |  |
| 4 | `TenHoSo` | Tên hồ sơ / tài liệu | s | 4 |  |  |
| 5 | `DonVi` | Đơn vị tính | s | 5 |  |  |
| 6 | `HinhThuc` | Hình thức | e (E.HINH_THUC_HS) | 6 |  |  |
| 7 | `NguonDuLieu` | Tự lấy từ dữ liệu | e (E.NGUON_BG) | 7 |  |  |
| 8 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 8 |  |  |

### SaoLuu
Nhật ký sao lưu · khóa `ID` · tiền tố `SL` (đệm 5 số) · 8 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `ThoiGian` | Thời gian | s | 2 |  |  |
| 3 | `Loai` | Loại | e (E.LOAI_SL) | 3 |  |  |
| 4 | `PhamVi` | Phạm vi | s | 4 |  |  |
| 5 | `TuNgay` | Từ ngày | d | 5 |  |  |
| 6 | `DenNgay` | Đến ngày | d | 6 |  |  |
| 7 | `SoBang` | Số bảng | n | 7 |  |  |
| 8 | `SoDong` | Số dòng | n | 8 |  |  |
| 9 | `TenFile` | Tên file | s | 9 |  |  |
| 10 | `FileId` | Mã file | s | 10 |  |  |
| 11 | `Link` | File sao lưu | f | 11 |  |  |
| 12 | `NguoiTao` | Người tạo | u | 12 |  |  |
| 13 | `TrangThai` | Trạng thái | e (E.TT_SL) | 13 |  |  |
| 14 | `GhiChu` | Ghi chú | t | 14 |  |  |

### DoiTac
Đối tác / nhà cung cấp · khóa `MaDT` · tiền tố `DT` (đệm 3 số) · 5 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaDT` | Mã ĐT | s | 1 |  |  |
| 2 | `TenDT` | Tên đối tác | s | 2 |  |  |
| 3 | `MST` | Mã số thuế | s | 3 |  |  |
| 4 | `DiaChi` | Địa chỉ | s | 4 |  |  |
| 5 | `NguoiDaiDien` | Người đại diện / liên hệ | s | 5 |  |  |
| 6 | `SDT` | Điện thoại | s | 6 |  |  |
| 7 | `Email` | Email | s | 7 |  |  |
| 8 | `NganHang` | Ngân hàng | s | 8 |  |  |
| 9 | `SoTK` | Số tài khoản | s | 9 |  |  |
| 10 | `ChuTK` | Chủ tài khoản | s | 10 |  |  |
| 11 | `CongNoDauKy` | Công nợ đầu kỳ (phải trả) | n | 11 |  |  |
| 12 | `NgayDauKy` | Tính đầu kỳ từ ngày | d | 12 |  |  |
| 13 | `TrangThai` | Trạng thái | e (E.TT_DT) | 13 |  |  |
| 14 | `GhiChu` | Ghi chú | t | 14 |  |  |
| 15 | `HHGioiThieu` | Hoa hồng giới thiệu NCC trả công ty (mặc định, VD 10% hoặc 150000) | s | 15 |  |  |
| 16 | `ZaloUID` | Zalo user_id | j | 16 |  |  |
| 17 | `ZaloTen` | Tên Zalo | j | 17 |  |  |
| 18 | `ZaloTuongTacCuoi` | Nhắn OA gần nhất | j | 18 |  |  |

### NguoiGioiThieu
Người giới thiệu · khóa `MaNGT` · tiền tố `GT` (đệm 4 số) · 44 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaNGT` | Mã | s | 1 |  |  |
| 2 | `HoTen` | Họ tên | s | 2 |  |  |
| 3 | `SDT` | Điện thoại | s | 3 |  |  |
| 4 | `Email` | Email | s | 4 |  |  |
| 5 | `QuanHe` | Nghề nghiệp / quan hệ | s | 5 |  |  |
| 6 | `TyLeHH` | Tỷ lệ hoa hồng mặc định (%) | n | 6 |  |  |
| 7 | `NganHang` | Ngân hàng | s | 7 |  |  |
| 8 | `SoTK` | Số tài khoản | s | 8 |  |  |
| 9 | `ChuTK` | Chủ tài khoản | s | 9 |  |  |
| 10 | `NgayTao` | Ngày tạo | d | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | e (E.TT_DT) | 11 |  |  |
| 12 | `GhiChu` | Ghi chú | t | 12 |  |  |
| 13 | `HHGT_Kieu` | Đơn NCC thu trực tiếp: cách tính hoa hồng | e (E.HHGT_KIEU) | 13 |  |  |
| 14 | `HHGT_Muc` | Đơn NCC thu trực tiếp: mức (% hoặc số tiền/đơn) | n | 14 |  |  |
| 15 | `ChoDuyet` | Tỷ lệ hoa hồng chờ quản lý duyệt | e (enum) | 15 |  |  |
| 16 | `ZaloUID` | Zalo user_id | j | 16 |  |  |
| 17 | `ZaloTen` | Tên Zalo | j | 17 |  |  |
| 18 | `ZaloTuongTacCuoi` | Nhắn OA gần nhất | j | 18 |  |  |

### DonHang
Đơn hàng · khóa `MaDon` · tiền tố `DH` (đệm 6 số) · 409 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaDon` | Mã đơn | s | 1 |  |  |
| 2 | `NgayDangKy` | Ngày đăng ký | d | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `NguoiPhuTrach` | NV phụ trách | u | 4 |  |  |
| 5 | `MaNGT` | Người giới thiệu | ngt | 5 |  |  |
| 6 | `TyLeHH` | Tỷ lệ hoa hồng (%) | n | 6 |  | x |
| 7 | `NgayGiao` | Ngày giao | d | 7 |  |  |
| 8 | `HinhThucGiao` | Hình thức giao | e (E.HINH_THUC_GIAO) | 8 |  |  |
| 9 | `DonViVC` | Đơn vị vận chuyển | s | 9 |  |  |
| 10 | `MaVanDon` | Mã vận đơn | s | 10 |  |  |
| 11 | `TongTienHang` | Tiền hàng (chưa VAT) | n | 11 |  |  |
| 12 | `TienVAT` | Tiền VAT | n | 12 |  |  |
| 13 | `TongTien` | Tổng tiền | n | 13 |  |  |
| 14 | `TongGiaNhap` | Tổng giá nhập | n | 14 |  | x |
| 15 | `HoaHong` | Hoa hồng dự kiến | n | 15 |  | x |
| 16 | `LoiNhuan` | Lợi nhuận | n | 16 |  | x |
| 17 | `DaThu` | Đã thu | n | 17 |  |  |
| 18 | `ConLai` | Còn phải thu | n | 18 |  |  |
| 19 | `TrangThai` | Trạng thái đơn | e (E.TT_DON) | 19 |  |  |
| 20 | `TrangThaiTT` | Thanh toán | e (E.TT_TT_DON) | 20 |  |  |
| 21 | `GhiChu` | Ghi chú đơn | t | 21 |  |  |
| 22 | `NguoiTao` | Người tạo | u | 22 |  |  |
| 23 | `NgayTao` | Tạo lúc | s | 23 |  |  |
| 24 | `MaBG` | Từ báo giá | s | 24 |  |  |
| 25 | `MaHD` | Hợp đồng | s | 25 |  |  |
| 26 | `GiaTriGT` | Giá trị NCC thu trực tiếp | n | 26 |  |  |
| 27 | `HoaHongNCC` | Hoa hồng NCC (dự kiến) | n | 27 |  | x |
| 28 | `HHNCCDaXN` | Hoa hồng NCC đã phát sinh | n | 28 |  | x |
| 29 | `HHNCCDaNhan` | Hoa hồng NCC đã nhận | n | 29 |  | x |
| 30 | `TTHoaHongNCC` | Hoa hồng NCC | e (E.TT_HHNCC) | 30 |  | x |
| 31 | `HHNGT_GT` | Hoa hồng NGT – phần giới thiệu NCC | n | 31 |  | x |
| 32 | `HHNGT_GT_Tay` | HH NGT phần giới thiệu sửa tay | s | 32 |  | x |
| 33 | `SoHDXuat` | Số HĐ GTGT đã xuất | s | 33 |  |  |
| 34 | `NgayHDXuat` | Ngày xuất HĐ | d | 34 |  |  |
| 35 | `FileHDXuat` | File HĐ đã xuất | f | 35 |  |  |
| 36 | `BenThanhToan` | Bên thanh toán (đơn của đối tác) | e (enum) | 36 |  |  |
| 37 | `CachThanhToan` | Cách thanh toán (đơn của đối tác) | e (enum) | 37 |  |  |
| 38 | `TamUngPT` | % tạm ứng khi xác nhận | n | 38 |  |  |

### ChiTietDon
Chi tiết đơn hàng · khóa `ID` · tiền tố `CTD` (đệm 7 số) · 536 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaDon` | Mã đơn | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `MaDV` | Dịch vụ | dv | 4 |  |  |
| 5 | `TenDV` | Tên dịch vụ | s | 5 |  |  |
| 6 | `MaDT` | Đối tác | dt | 6 |  | x |
| 7 | `SoLuong` | SL | n | 7 |  |  |
| 8 | `DonGia` | Đơn giá bán | n | 8 |  |  |
| 9 | `ThanhTien` | Thành tiền | n | 9 |  |  |
| 10 | `ThueVAT` | VAT | e (E.VAT) | 10 |  |  |
| 11 | `TienVAT` | Tiền VAT | n | 11 |  |  |
| 12 | `DonGiaNhap` | Đơn giá nhập | n | 12 |  | x |
| 13 | `ThanhTienNhap` | Thành tiền nhập | n | 13 |  | x |
| 14 | `ThoiHanThang` | Thời hạn (tháng) | n | 14 |  |  |
| 15 | `NgayBatDau` | Ngày bắt đầu | d | 15 |  |  |
| 16 | `NgayHetHan` | Ngày hết hạn | d | 16 |  |  |
| 17 | `SoSerial` | Serial / token | s | 17 |  |  |
| 18 | `NhaCungCap` | Nhà cung cấp (mạng) | dm:NhaCungCap | 18 |  |  |
| 19 | `GiaHanTu` | Gia hạn cho | s | 19 |  |  |
| 20 | `TaiSan` | Dữ liệu theo dõi | s | 20 |  |  |
| 21 | `KhoiPhuc` | Dữ liệu trước gia hạn | j | 21 |  |  |
| 22 | `GhiChu` | Ghi chú dòng (nội bộ) | t | 22 |  |  |
| 23 | `TrangThaiNCC` | NCC xử lý | e (E.TT_NCC) | 23 |  |  |
| 24 | `GhiChuNCC` | Trao đổi với NCC | t | 24 |  |  |
| 25 | `NgayNCCCapNhat` | NCC cập nhật lúc | s | 25 |  |  |
| 26 | `FileNCC` | File NCC gửi | f | 26 |  |  |
| 27 | `CachBan` | Cách bán | e (E.CACH_BAN) | 27 |  |  |
| 28 | `HHNCC_Muc` | Hoa hồng NCC (% / số tiền) | s | 28 |  | x |
| 29 | `HHNCC` | Hoa hồng NCC trả | n | 29 |  | x |
| 30 | `NCCDaThu` | NCC đã thu tiền khách ngày | d | 30 |  |  |
| 31 | `MaKHCuoi` | Khách hàng cuối (đơn của đối tác) | k | 31 |  |  |
| 32 | `NhanKetQua` | Bàn giao kết quả cho | s | 32 |  |  |
| 33 | `NgayHTDV` | Ngày hoàn thành dịch vụ (đối soát) | d | 33 |  |  |

### DichVuCoHan
Dịch vụ có thời hạn · khóa `ID` · tiền tố `DVH` (đệm 5 số) · 139 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `MaDV` | Dịch vụ | dv | 3 |  |  |
| 4 | `TenDV` | Tên dịch vụ | s | 4 |  |  |
| 5 | `MaDT` | Đối tác | dt | 5 |  | x |
| 6 | `NhaCungCap` | Nhà cung cấp (mạng) | dm:NhaCungCap | 6 |  |  |
| 7 | `SoSerial` | Serial / mã | s | 7 |  |  |
| 8 | `TuNgay` | Từ ngày | d | 8 |  |  |
| 9 | `DenNgay` | Hết hạn | d | 9 |  |  |
| 10 | `MaDon` | Đơn hàng | s | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | e (E.TT_DVCH) | 11 |  |  |
| 12 | `TrangThaiLH` | Liên hệ gia hạn | e (E.TT_LH) | 12 |  |  |
| 13 | `LanNhacCuoi` | Nhắc gần nhất | s | 13 |  |  |
| 14 | `KenhNhacCuoi` | Kênh nhắc | s | 14 |  |  |
| 15 | `GhiChu` | Ghi chú | t | 15 |  |  |

### GioiThieuDT
Giới thiệu khách cho đối tác · khóa `MaGTD` · tiền tố `GTD` (đệm 5 số) · 7 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaGTD` | Mã | s | 1 |  |  |
| 2 | `NgayGui` | Ngày gửi | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `MaDT` | Đối tác | dt | 4 |  |  |
| 5 | `DichVu` | Dịch vụ giới thiệu | s | 5 |  |  |
| 6 | `Kenh` | Kênh gửi | s | 6 |  |  |
| 7 | `NguoiGui` | Người gửi | u | 7 |  |  |
| 8 | `TieuDe` | Tiêu đề | s | 8 |  |  |
| 9 | `NoiDung` | Nội dung | t | 9 |  |  |
| 10 | `TaiLieu` | Tài liệu gửi kèm | t | 10 |  |  |
| 11 | `DongYChiaSe` | Khách đồng ý chia sẻ | s | 11 |  |  |
| 12 | `TrangThai` | Trạng thái | e (E.TT_GTD) | 12 |  |  |
| 13 | `GhiChuDT` | Phản hồi / ghi chú | t | 13 |  |  |
| 14 | `NgayCapNhat` | Cập nhật lúc | s | 14 |  |  |
| 15 | `MaDon` | Đơn hàng | s | 15 |  |  |

### DoiChieuCN
Đối chiếu công nợ khách hàng · khóa `MaDC` · tiền tố `DC` (đệm 6 số) · 13 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaDC` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `TuNgay` | Từ ngày | d | 3 |  |  |
| 4 | `DenNgay` | Đến ngày | d | 4 |  |  |
| 5 | `DauKy` | Số dư đầu kỳ | n | 5 |  |  |
| 6 | `PhatSinh` | Phát sinh trong kỳ | n | 6 |  |  |
| 7 | `DaThu` | Đã thanh toán trong kỳ | n | 7 |  |  |
| 8 | `CuoiKy` | Số dư cuối kỳ | n | 8 |  |  |
| 9 | `ChiTiet` | Chi tiết (JSON) | j | 9 |  |  |
| 10 | `NgayLap` | Ngày lập | s | 10 |  |  |
| 11 | `NguoiLap` | Người lập | u | 11 |  |  |
| 12 | `TrangThai` | Trạng thái | e (E.TT_DC) | 12 |  |  |
| 13 | `NgayGui` | Ngày gửi | s | 13 |  |  |
| 14 | `Kenh` | Kênh gửi | s | 14 |  |  |
| 15 | `Token` | Mã xác nhận | s | 15 | x |  |
| 16 | `KH_Luc` | Khách phản hồi lúc | s | 16 |  |  |
| 17 | `KH_Ten` | Người xác nhận | s | 17 |  |  |
| 18 | `KH_SoTien` | Số dư khách tính | n | 18 |  |  |
| 19 | `KH_YKien` | Ý kiến khách | t | 19 |  |  |
| 20 | `KH_File` | Chứng từ khách gửi | f | 20 |  |  |
| 21 | `XuLy` | Ghi chú xử lý | t | 21 | x |  |
| 22 | `NhacLan` | Số lần nhắc | n | 22 | x |  |

### KhaoSat
Khảo sát hài lòng · khóa `MaKS` · tiền tố `KS` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaKS` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Loai` | Loại khảo sát | s | 3 |  |  |
| 4 | `Nguon` | Hồ sơ / kỳ | s | 4 |  |  |
| 5 | `NgayGui` | Ngày gửi | s | 5 |  |  |
| 6 | `Kenh` | Kênh | s | 6 |  |  |
| 7 | `Token` | Mã trả lời | s | 7 | x |  |
| 8 | `TrangThai` | Trạng thái | e (E.TT_KS) | 8 |  |  |
| 9 | `Diem` | Điểm hài lòng (1–5) | n | 9 |  |  |
| 10 | `NPS` | Sẵn sàng giới thiệu (0–10) | n | 10 |  |  |
| 11 | `TieuChi` | Điểm theo tiêu chí | j | 11 |  |  |
| 12 | `YKien` | Ý kiến khách | t | 12 |  |  |
| 13 | `LucTraLoi` | Trả lời lúc | s | 13 |  |  |
| 14 | `NguoiTraLoi` | Người trả lời | s | 14 |  |  |
| 15 | `NV` | NV phụ trách | u | 15 |  |  |
| 16 | `XuLy` | Cách xử lý | t | 16 | x |  |
| 17 | `NguoiXuLy` | Người xử lý | u | 17 | x |  |
| 18 | `NgayXuLy` | Ngày xử lý | s | 18 | x |  |
| 19 | `NguoiGui` | Người gửi | u | 19 |  |  |

### KPI_KT
KPI kế toán đã chốt · khóa `ID` · tiền tố `KK` (đệm 6 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Ky` | Tháng | s | 2 |  |  |
| 3 | `MaND` | Nhân viên | u | 3 |  |  |
| 4 | `DuLieu` | Số liệu (JSON) | j | 4 |  |  |
| 5 | `Diem` | Điểm KPI | n | 5 |  |  |
| 6 | `XepLoai` | Xếp loại | s | 6 |  |  |
| 7 | `ThuLao` | Thù lao tính | n | 7 |  |  |
| 8 | `DieuChinh` | Điều chỉnh | n | 8 |  |  |
| 9 | `GhiChu` | Ghi chú | t | 9 |  |  |
| 10 | `TrangThai` | Trạng thái | s | 10 |  |  |
| 11 | `NguoiChot` | Người chốt | u | 11 |  |  |
| 12 | `NgayChot` | Ngày chốt | s | 12 |  |  |

### GiaHanTT
Đề nghị gia hạn thanh toán phí · khóa `MaGH` · tiền tố `GH` (đệm 5 số) · 1 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaGH` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `DsCN` | Các khoản công nợ | s | 3 |  |  |
| 4 | `SoTien` | Số tiền | n | 4 |  |  |
| 5 | `HanCu` | Hạn cũ | d | 5 |  |  |
| 6 | `HanMoi` | Hạn mới | d | 6 |  |  |
| 7 | `ThoaThuan` | Thỏa thuận với khách | t | 7 |  |  |
| 8 | `FileDinhKem` | File kèm (tin nhắn, biên bản) | f | 8 |  |  |
| 9 | `Lan` | Lần gia hạn | n | 9 |  |  |
| 10 | `CapDuyet` | Cấp duyệt | s | 10 |  |  |
| 11 | `NguoiDeNghi` | Người đề nghị | u | 11 |  |  |
| 12 | `NgayDeNghi` | Ngày đề nghị | s | 12 |  |  |
| 13 | `NguoiDuyet` | Người duyệt (dự kiến) | u | 13 |  |  |
| 14 | `TrangThai` | Trạng thái | e (enum) | 14 |  |  |
| 15 | `NguoiQD` | Người quyết định | u | 15 |  |  |
| 16 | `NgayQD` | Ngày quyết định | s | 16 |  |  |
| 17 | `YKien` | Ý kiến người duyệt | t | 17 |  |  |

### RuiRoNo
Khách rủi ro nợ phí · khóa `MaRR` · tiền tố `RR` (đệm 5 số) · 45 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaRR` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Muc` | Mức | n | 3 |  |  |
| 4 | `NgayVao` | Vào danh sách | s | 4 |  |  |
| 5 | `NgayLenMuc` | Lên mức lúc | s | 5 |  |  |
| 6 | `SoThang` | Số tháng nợ | n | 6 |  |  |
| 7 | `TongNo` | Tổng nợ quá hạn | n | 7 |  |  |
| 8 | `BuocTiep` | Bước tiếp theo | s | 8 |  |  |
| 9 | `HanBuoc` | Hạn bước | d | 9 |  |  |
| 10 | `NguoiXuLy` | Người xử lý | u | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | e (enum) | 11 |  |  |
| 12 | `NhatKy` | Nhật ký xử lý | j | 12 |  |  |
| 13 | `NgayDong` | Đóng lúc | s | 13 |  |  |

### NhacNo
Nhắc nợ khách hàng · khóa `ID` · tiền tố `NN` (đệm 7 số) · 12 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `NgayGio` | Thời gian | s | 3 |  |  |
| 4 | `Loai` | Loại | s | 4 |  |  |
| 5 | `Moc` | Mốc quá hạn (ngày) | n | 5 |  |  |
| 6 | `SoTien` | Số tiền quá hạn | n | 6 |  |  |
| 7 | `Kenh` | Kênh | s | 7 |  |  |
| 8 | `NguoiThucHien` | Người thực hiện | u | 8 | x |  |
| 9 | `KetQua` | Kết quả | s | 9 | x |  |
| 10 | `GhiChu` | Ghi chú | t | 10 | x |  |
| 11 | `HenTra` | Hẹn trả ngày | d | 11 | x |  |

### HoaHong
Hoa hồng · khóa `MaHH` · tiền tố `HH` (đệm 5 số) · 1 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaHH` | Mã | s | 1 |  |  |
| 2 | `Ky` | Kỳ | s | 2 |  |  |
| 3 | `TuNgay` | Từ ngày | d | 3 |  |  |
| 4 | `DenNgay` | Đến ngày | d | 4 |  |  |
| 5 | `MaNGT` | Người giới thiệu | ngt | 5 |  |  |
| 6 | `SoDon` | Số đơn | n | 6 |  |  |
| 7 | `DoanhThuDaThu` | Doanh thu đã thu (chưa VAT) | n | 7 |  |  |
| 8 | `SoTienTinh` | Hoa hồng tính | n | 8 |  |  |
| 9 | `DieuChinh` | Điều chỉnh (+/−) | n | 9 |  |  |
| 10 | `SoTien` | Hoa hồng chốt | n | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | e (E.TT_HH) | 11 |  |  |
| 12 | `NgayChi` | Ngày chi | d | 12 |  |  |
| 13 | `MaPhieuChi` | Phiếu chi | s | 13 |  |  |
| 14 | `ChiTiet` | Các khoản thu đã tính | j | 14 |  |  |
| 15 | `NguoiChot` | Người chốt | u | 15 |  |  |
| 16 | `NgayChot` | Chốt lúc | s | 16 |  |  |
| 17 | `GhiChu` | Ghi chú | t | 17 |  |  |

### LienHe
Người liên hệ · khóa `MaLH` · tiền tố `LH` (đệm 5 số) · 131 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaLH` | Mã | s | 1 |  |  |
| 2 | `HoTen` | Họ tên | s | 2 |  |  |
| 3 | `SDT` | Điện thoại / Zalo | s | 3 |  |  |
| 4 | `Email` | Email | s | 4 |  |  |
| 5 | `ChucDanh` | Chức danh / quan hệ | s | 5 |  |  |
| 6 | `DiaChi` | Địa chỉ | s | 6 |  |  |
| 7 | `MaNGT` | Cũng là người giới thiệu | ngt | 7 |  |  |
| 8 | `NguoiPhuTrach` | NV chăm sóc | u | 8 |  |  |
| 9 | `NgayTao` | Ngày tạo | d | 9 |  |  |
| 10 | `GhiChu` | Ghi chú | t | 10 |  |  |
| 11 | `ZaloUID` | Zalo user_id | j | 11 |  |  |
| 12 | `ZaloTen` | Tên Zalo | j | 12 |  |  |
| 13 | `ZaloTuongTacCuoi` | Nhắn OA gần nhất | j | 13 |  |  |
| 14 | `ZaloKhongPH` | Số lần giữ kết nối chưa phản hồi | j | 14 |  |  |
| 15 | `ZaloUuTienEmail` | Ưu tiên email | j | 15 |  |  |
| 16 | `ZaloNhacLuc` | Nhắc giữ kết nối lúc | j | 16 |  |  |
| 17 | `ZaloMaMoi` | Hệ số mã liên kết | j | 17 |  |  |

### KH_LienHe
Người liên hệ của doanh nghiệp · khóa `ID` · tiền tố `KLH` (đệm 5 số) · 20 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `MaLH` | Người liên hệ | lh | 3 |  |  |
| 4 | `VaiTro` | Vai trò | dm:VaiTroLH | 4 |  |  |
| 5 | `NhanTB` | Nhận thông báo (email báo cáo, đề nghị thanh toán…) | e (enum) | 5 |  |  |
| 6 | `GhiChu` | Ghi chú | s | 6 |  |  |
| 7 | `NgayTao` | Ngày tạo | d | 7 |  |  |
| 8 | `NguoiTao` | Người tạo | u | 8 |  |  |
| 9 | `LoaiTin` | Loại tin nhận (để trống = theo vai trò) | j | 9 |  |  |
| 10 | `KenhTin` | Kênh nhận | j | 10 |  |  |

### CoHoi
Cơ hội · khóa `MaCH` · tiền tố `CH` (đệm 5 số) · 86 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaCH` | Mã | s | 1 |  |  |
| 2 | `TenCH` | Tên cơ hội | s | 2 |  |  |
| 3 | `MaLH` | Người liên hệ | lh | 3 |  |  |
| 4 | `MaKH` | Doanh nghiệp (đã có) | k | 4 |  |  |
| 5 | `TenDNMoi` | Doanh nghiệp dự kiến (chưa có hồ sơ) | s | 5 |  |  |
| 6 | `DichVu` | Dịch vụ quan tâm | dvs | 6 |  |  |
| 7 | `GiaTriDuKien` | Giá trị dự kiến | n | 7 |  |  |
| 8 | `GiaiDoan` | Giai đoạn | e (E.GD_CH) | 8 |  |  |
| 9 | `NguonKhach` | Nguồn | e (E.NGUON_KH) | 9 |  |  |
| 10 | `MaNGT` | Người giới thiệu | ngt | 10 |  |  |
| 11 | `NguoiPhuTrach` | Phụ trách | u | 11 |  |  |
| 12 | `NgayTao` | Ngày tạo | d | 12 |  |  |
| 13 | `NgayDuKienChot` | Dự kiến chốt | d | 13 |  |  |
| 14 | `NgayHenTiep` | Hẹn liên hệ tiếp | d | 14 |  |  |
| 15 | `NgayChot` | Ngày thắng/thua | d | 15 |  |  |
| 16 | `LyDoThua` | Lý do thua | t | 16 |  |  |
| 17 | `MaDon` | Đơn hàng | s | 17 |  |  |
| 18 | `MaDA` | Dự án | s | 18 |  |  |
| 19 | `NguoiTao` | Người tạo | u | 19 |  |  |
| 20 | `GhiChu` | Ghi chú / nhu cầu | t | 20 |  |  |

### CoHoi_HoatDong
Chăm sóc cơ hội · khóa `ID` · tiền tố `HCH` (đệm 6 số) · 295 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaCH` | Cơ hội | s | 2 |  |  |
| 3 | `ThoiGian` | Thời gian | s | 3 |  |  |
| 4 | `MaND` | Người thực hiện | u | 4 |  |  |
| 5 | `Loai` | Hình thức | e (E.LOAI_HDCH) | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `NgayHenTiep` | Hẹn tiếp | d | 7 |  |  |

### DuAn
Dự án · khóa `MaDA` · tiền tố `DA` (đệm 4 số) · 85 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaDA` | Mã DA | s | 1 |  |  |
| 2 | `TenDA` | Tên dự án | s | 2 |  |  |
| 3 | `MaKH` | Khách hàng | k | 3 |  |  |
| 4 | `LoaiDA` | Loại dự án | dm:LoaiDuAn | 4 |  |  |
| 5 | `QuanLyDA` | Quản lý dự án | u | 5 |  |  |
| 6 | `ThanhVien` | Thành viên | us | 6 |  |  |
| 7 | `NgayBatDau` | Ngày bắt đầu | d | 7 |  |  |
| 8 | `HanHoanThanh` | Hạn hoàn thành | d | 8 |  |  |
| 9 | `NgayKetThuc` | Ngày kết thúc | d | 9 |  |  |
| 10 | `TrangThai` | Trạng thái | e (E.TT_DA) | 10 |  |  |
| 11 | `GiaTri` | Phí dự án | n | 11 |  |  |
| 12 | `MaDon` | Đơn hàng / thu phí | s | 12 |  |  |
| 13 | `MaCH` | Từ cơ hội | s | 13 |  |  |
| 14 | `ThuMuc` | Thư mục hồ sơ | f | 14 |  |  |
| 15 | `MoTa` | Phạm vi / mô tả | t | 15 |  |  |
| 16 | `KetLuan` | Kết quả / kết luận | t | 16 |  |  |
| 17 | `NguoiTao` | Người tạo | u | 17 |  |  |
| 18 | `NgayTao` | Ngày tạo | d | 18 |  |  |
| 19 | `NhomHS` | Nhóm hồ sơ KPI | s | 19 |  |  |
| 20 | `NgayNhanHS` | Ngày nhận hồ sơ | d | 20 |  |  |
| 21 | `PhuTrachHS` | NV pháp lý phụ trách hồ sơ (KPI) | u | 21 |  |  |
| 22 | `KhongTinhKPI` | Không tính định mức (hủy / khách tự nộp) | e (E.CO_KHONG) | 22 |  |  |
| 23 | `NgayThuDu` | Ngày thu đủ tiền (nhập tay khi không có đơn) | d | 23 |  |  |
| 24 | `CK_So` | Cam kết với khách: số | n | 24 |  |  |
| 25 | `CK_DonVi` | Cam kết: đơn vị | e (E.TG_DONVI) | 25 |  |  |
| 26 | `CK_Nguon` | Cam kết theo (báo giá / đơn) | s | 26 |  |  |
| 27 | `HanCamKet` | Hạn cam kết với khách | d | 27 |  |  |
| 28 | `CK_Nhac` | Đã nhắc cam kết | s | 28 |  |  |
| 29 | `MaBG` | Báo giá | s | 29 |  |  |
| 30 | `DongDon` | Dòng đơn thuộc dự án | j | 30 |  |  |
| 31 | `DT_LyDo` | Lý do tự nhập doanh thu | s | 31 |  |  |
| 32 | `NhomP3` | Nhóm khoán P3 | s | 32 |  |  |
| 33 | `ThanhVienPH` | Thành viên phối hợp (chia P3) | u | 33 |  |  |
| 34 | `SoLoiHS` | Số lần hồ sơ bị trả do lỗi | n | 34 |  |  |
| 35 | `NguoiChot` | Người tư vấn – chốt hồ sơ | u | 35 |  |  |
| 36 | `ChiaP3` | Chia P3 thủ công (Mã NV = %) | s | 36 |  |  |

### DuAn_TraoDoi
Trao đổi dự án · khóa `ID` · tiền tố `DAT` (đệm 6 số) · 219 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaDA` | Dự án | s | 2 |  |  |
| 3 | `ThoiGian` | Thời gian | s | 3 |  |  |
| 4 | `MaND` | Người gửi | u | 4 |  |  |
| 5 | `NoiDung` | Nội dung | t | 5 |  |  |
| 6 | `FileDinhKem` | File | f | 6 |  |  |

### CH_MauDuAn
Cài đặt: Quy trình mẫu dự án · khóa `ID` · tiền tố `MDA` (đệm 4 số) · 33 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `LoaiDA` | Loại dự án | dm:LoaiDuAn | 2 |  |  |
| 3 | `ThuTu` | Thứ tự | n | 3 |  |  |
| 4 | `TenViec` | Bước / công việc | s | 4 |  |  |
| 5 | `DanhMuc` | Danh mục | dm:DanhMucCV | 5 |  |  |
| 6 | `BatDauSau` | Bắt đầu sau (ngày) | n | 6 |  |  |
| 7 | `SoNgay` | Số ngày thực hiện | n | 7 |  |  |
| 8 | `SauBuoc` | Chỉ mở khi xong bước (thứ tự, VD: 2,3) | s | 13 |  |  |
| 9 | `CongDoanKPI` | Công đoạn KPI (1 soạn · 2 nộp & ra GP · 3 bàn giao) | e (E.CONG_DOAN) | 12 |  |  |
| 10 | `GiaoCho` | Giao cho | e (E.GIAO_CHO) | 8 |  |  |
| 11 | `LoaiBC` | Cần kiểm tra/duyệt theo loại | dm:LoaiBaoCao | 9 |  |  |
| 12 | `Checklist` | Đầu mục (mỗi dòng 1 mục) | t | 10 |  |  |
| 13 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 11 |  |  |

### CH_MangNghiepVu
Cài đặt: Phân mảng Kế toán / Pháp lý · khóa `ID` · tiền tố `MNV` (đệm 3 số) · 12 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Mang` | Thuộc mảng | e (E.MANG_RIENG) | 2 |  |  |
| 3 | `LoaiDuLieu` | Loại dữ liệu | e (E.LOAI_DL_MANG) | 3 |  |  |
| 4 | `GiaTri` | Giá trị | s | 4 |  |  |
| 5 | `GhiChu` | Ghi chú | t | 5 |  |  |

### CH_MauVanBan
Cài đặt: Mẫu văn bản (báo giá, xác nhận đơn, hợp đồng) · khóa `ID` · tiền tố `MVB` (đệm 3 số) · 18 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `TenMau` | Tên mẫu | s | 2 |  |  |
| 3 | `LoaiVB` | Loại văn bản | e (E.LOAI_VB) | 3 |  |  |
| 4 | `ApDung` | Áp dụng cho nhóm dịch vụ | s | 4 |  |  |
| 5 | `MacDinh` | Mẫu mặc định | e (E.CO_KHONG) | 5 |  |  |
| 6 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 6 |  |  |
| 7 | `MaGoc` | Mã mẫu gốc | s | 7 |  |  |
| 8 | `NoiDung` | Nội dung mẫu | t | 8 |  |  |
| 9 | `CapNhat` | Cập nhật | s | 9 |  |  |

### KH_CoQuan
Cơ quan quản lý của khách (thuế, BHXH…) · khóa `ID` · tiền tố `CQ` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Loai` | Loại cơ quan | s | 3 |  |  |
| 4 | `TenCoQuan` | Tên cơ quan quản lý | s | 4 |  |  |
| 5 | `MaCoQuan` | Mã cơ quan | s | 5 |  |  |
| 6 | `MaDonVi` | Mã đơn vị tham gia (BHXH) | s | 6 |  |  |
| 7 | `CuPhapNop` | Cú pháp / nội dung nộp tiền | s | 7 |  |  |
| 8 | `TaiKhoan` | Tài khoản nộp tiền | j | 8 |  |  |
| 9 | `CanBo` | Cán bộ quản lý | s | 9 |  |  |
| 10 | `SDT` | Điện thoại | s | 10 |  |  |
| 11 | `Email` | Email | s | 11 |  |  |
| 12 | `DiaChi` | Địa chỉ | s | 12 |  |  |
| 13 | `GhiChu` | Ghi chú | t | 13 |  |  |
| 14 | `ThuTu` | Thứ tự | n | 14 |  |  |
| 15 | `NguoiCapNhat` | Người cập nhật | u | 15 |  |  |
| 16 | `CapNhat` | Cập nhật | s | 16 |  |  |

### CH_MauEmail
Cài đặt: Mẫu email gửi chứng từ (đề nghị thanh toán, hợp đồng…) · khóa `ID` · tiền tố `ME` (đệm 3 số) · 8 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `TenMau` | Tên mẫu | s | 2 |  |  |
| 3 | `LoaiVB` | Dùng cho loại văn bản | e (enum) | 3 |  |  |
| 4 | `TieuDe` | Tiêu đề email | s | 4 |  |  |
| 5 | `NoiDung` | Nội dung email | t | 5 |  |  |
| 6 | `KemNoiDungVB` | Chép toàn văn văn bản vào thư | e (E.CO_KHONG) | 6 |  |  |
| 7 | `MacDinh` | Mẫu mặc định | e (E.CO_KHONG) | 7 |  |  |
| 8 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 8 |  |  |
| 9 | `MaGoc` | Mã mẫu gốc | s | 9 |  |  |
| 10 | `CapNhat` | Cập nhật | s | 10 |  |  |

### ThongBao
Thông báo trong app · khóa `ID` · tiền tố `TB` (đệm 7 số) · 655 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaND` | Người nhận | u | 2 |  |  |
| 3 | `ThoiGian` | Thời gian | s | 3 |  |  |
| 4 | `Loai` | Loại | s | 4 |  |  |
| 5 | `TieuDe` | Tiêu đề | s | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `Link` | Liên kết | s | 7 |  |  |
| 8 | `NguoiGui` | Người gửi | u | 8 |  |  |
| 9 | `DaDoc` | Đã đọc lúc | s | 9 |  |  |

### TraoDoiNB
Trao đổi trên công việc / đề xuất · khóa `ID` · tiền tố `TD` (đệm 7 số) · 13 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Loai` | Loại (CV/DX) | s | 2 |  |  |
| 3 | `MaDT` | Mã công việc / đề xuất | s | 3 |  |  |
| 4 | `ThoiGian` | Thời gian | s | 4 |  |  |
| 5 | `MaND` | Người gửi | u | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `FileDinhKem` | File | f | 7 |  |  |
| 8 | `NhacTen` | Nhắc tên | us | 8 |  |  |

### CH_LoaiDeXuat
Cài đặt: Loại đề xuất nội bộ · khóa `MaLoai` · tiền tố `LDX` (đệm 3 số) · 8 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaLoai` | Mã loại | s | 1 |  |  |
| 2 | `TenLoai` | Tên loại đề xuất | s | 2 |  |  |
| 3 | `Nhom` | Nhóm | e (E.NHOM_DX) | 3 |  |  |
| 4 | `Icon` | Biểu tượng | s | 4 |  |  |
| 5 | `MoTa` | Mô tả | t | 5 |  |  |
| 6 | `Truong` | Các trường của biểu mẫu | j | 6 |  |  |
| 7 | `LuongDuyet` | Các cấp duyệt | j | 7 |  |  |
| 8 | `CheDo` | Duyệt nối tiếp / song song | e (E.CHE_DO_DX) | 8 |  |  |
| 9 | `ChiHo` | Chi hộ khách (ghi công nợ khách) | e (E.CO_KHONG) | 9 |  |  |
| 10 | `CanChi` | Cần xác nhận đã chi tiền | e (E.CO_KHONG) | 10 |  |  |
| 11 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 11 |  |  |
| 12 | `ThuTu` | Thứ tự | n | 12 |  |  |

### DeXuat
Đề xuất nội bộ · khóa `MaDX` · tiền tố `DX` (đệm 6 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `MaDX` | Mã đề xuất | s | 1 |  |  |
| 2 | `MaLoai` | Loại | s | 2 |  |  |
| 3 | `TenLoai` | Tên loại | s | 3 |  |  |
| 4 | `TieuDe` | Tiêu đề | s | 4 |  |  |
| 5 | `NguoiTao` | Người đề xuất | u | 5 |  |  |
| 6 | `NgayTao` | Ngày gửi | s | 6 |  |  |
| 7 | `DuLieu` | Nội dung biểu mẫu | j | 7 |  |  |
| 8 | `SoTien` | Số tiền | n | 8 |  |  |
| 9 | `MaKH` | Khách hàng liên quan | k | 9 |  |  |
| 10 | `TuNgay` | Từ ngày | d | 10 |  |  |
| 11 | `DenNgay` | Đến ngày | d | 11 |  |  |
| 12 | `CheDo` | Chế độ duyệt | s | 12 |  |  |
| 13 | `Buoc` | Các bước duyệt | j | 13 |  |  |
| 14 | `NguoiDuyet` | Đang chờ duyệt | us | 14 |  |  |
| 15 | `TrangThai` | Trạng thái | e (E.TT_DX) | 15 |  |  |
| 16 | `NgayXong` | Ngày kết thúc | s | 16 |  |  |
| 17 | `MaCN` | Công nợ chi hộ | s | 17 |  |  |
| 18 | `MaTT` | Phiếu chi | s | 18 |  |  |
| 19 | `FileDinhKem` | File đính kèm | f | 19 |  |  |
| 20 | `GhiChu` | Ghi chú | t | 20 |  |  |

### CH_LienKetQT
Cài đặt: Chuyển giao giữa các quy trình · khóa `ID` · tiền tố `LK` (đệm 3 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `LoaiNguon` | Khi hoàn thành | e (E.NGUON_LK) | 2 |  |  |
| 3 | `Nguon` | Loại dự án / mã mẫu việc | s | 3 |  |  |
| 4 | `TaoLoai` | Tự tạo | e (E.TAO_LK) | 4 |  |  |
| 5 | `TaoMa` | Mẫu việc sự vụ / loại dự án được tạo | s | 5 |  |  |
| 6 | `TieuDe` | Tiêu đề việc (khi không chọn mẫu) | s | 6 |  |  |
| 7 | `GiaoCho` | Giao cho | e (E.GIAO_LK) | 7 |  |  |
| 8 | `SoNgay` | Hạn xử lý (số ngày) | n | 8 |  |  |
| 9 | `Checklist` | Đầu mục (mỗi dòng 1 mục) | t | 9 |  |  |
| 10 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 10 |  |  |

### CH_HuongDan
Cài đặt: Hướng dẫn trong app (nội dung Admin sửa) · khóa `ID` · tiền tố `HDG` (đệm 4 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Loai` | Loại (Mục / Tin) | s | 2 |  |  |
| 3 | `Ma` | Mã trang | s | 3 |  |  |
| 4 | `TieuDe` | Tiêu đề | s | 4 |  |  |
| 5 | `VaiTro` | Hiển thị cho | s | 5 |  |  |
| 6 | `NoiDung` | Nội dung | t | 6 |  |  |
| 7 | `PhienBan` | Phiên bản (tin) | s | 7 |  |  |
| 8 | `An` | Ẩn | s | 8 |  |  |
| 9 | `NguoiSua` | Người sửa | u | 9 |  |  |
| 10 | `NgaySua` | Ngày sửa | d | 10 |  |  |

### CH_ThuLaoPL
Cài đặt: Đơn giá công đoạn hồ sơ pháp lý · khóa `ID` · tiền tố `TL` (đệm 3 số) · 12 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `NhomHS` | Nhóm hồ sơ | s | 2 |  |  |
| 3 | `KyHieu` | Ký hiệu nhận diện (cách nhau dấu phẩy) | s | 3 |  |  |
| 4 | `LoaiDA` | Loại dự án mặc định (cách nhau dấu phẩy) | s | 4 |  |  |
| 5 | `CachTinh` | Cách tính | e (E.CACH_TL) | 5 |  |  |
| 6 | `CD1` | CĐ 1 Soạn thảo (đ hoặc % thù lao) | n | 6 |  |  |
| 7 | `CD2` | CĐ 2 Nộp & ra GP | n | 7 |  |  |
| 8 | `CD3` | CĐ 3 Bàn giao | n | 8 |  |  |
| 9 | `CD4` | CĐ 4 Thu đủ tiền | n | 9 |  |  |
| 10 | `PhanTramGiaBan` | % thù lao trên giá bán (khi tính theo %) | n | 10 |  |  |
| 11 | `TranPhanTram` | Trần thù lao (% giá bán, cảnh báo) | n | 11 |  |  |
| 12 | `TuNgay` | Áp dụng cho hồ sơ nhận từ ngày | d | 12 |  |  |
| 13 | `ThuTu` | Thứ tự ưu tiên | n | 13 |  |  |
| 14 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 14 |  |  |
| 15 | `GhiChu` | Ghi chú | t | 15 |  |  |

### NV_CheDo
Chế độ lương & KPI nhân viên · khóa `ID` · tiền tố `CD` (đệm 4 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaND` | Nhân viên | u | 2 |  |  |
| 3 | `TuThang` | Áp dụng từ tháng (yyyy-mm) | s | 3 |  |  |
| 4 | `CapBac` | Cấp bậc | e (E.CAP_BAC) | 4 |  |  |
| 5 | `LuongCB` | Lương cơ bản (đóng BHXH) | n | 5 |  |  |
| 6 | `LuongHQ` | Lương hiệu quả (định mức) | n | 6 |  |  |
| 7 | `DinhMuc` | Định mức hồ sơ / tháng | n | 7 |  |  |
| 8 | `BHXH_PT` | % trừ BHXH, BHYT, BHTN | n | 8 |  |  |
| 9 | `TruKhac` | Khoản trừ nội bộ cố định | n | 9 |  |  |
| 10 | `QuyTet_PT` | % trích quỹ gắn bó (Tết) | n | 10 |  |  |
| 11 | `PhanTramNhom` | % doanh số nhóm (trưởng nhóm) | n | 11 |  |  |
| 12 | `NgayVaoLam` | Ngày vào làm | d | 12 |  |  |
| 13 | `GhiChu` | Ghi chú | t | 13 |  |  |
| 14 | `CheDoLuong` | Cách tính lương (trống = tự theo mảng: pháp lý / tư vấn → 3P) | e (E.CHE_DO_LUONG) | 14 |  |  |
| 15 | `BacP2` | Bậc năng lực P2 (trống = tự theo thâm niên) | e (E.BAC_P2) | 15 |  |  |
| 16 | `ThuViecDen` | Thử việc đến ngày | d | 16 |  |  |
| 17 | `DongBHXH` | Đóng BHXH (trống = có, trừ thời gian thử việc) | e (enum) | 17 |  |  |
| 18 | `SoNPT` | Số người phụ thuộc (giảm trừ thuế) | n | 18 |  |  |
| 19 | `CachThue` | Khấu trừ thuế TNCN (trống = lũy tiến; thử việc 10%) | e (E.CACH_THUE) | 19 |  |  |
| 20 | `PhuCapRieng` | Phụ cấp riêng (mỗi dòng Mã = số tiền; trống = theo mức chung) | t | 20 |  |  |

### KPI_Chot
Bảng chốt KPI & thù lao tháng · khóa `ID` · tiền tố `KP` (đệm 6 số) · 1 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Ky` | Tháng | s | 2 |  |  |
| 3 | `MaND` | Nhân viên | u | 3 |  |  |
| 4 | `TrangThai` | Trạng thái | e (E.TT_KPI) | 4 |  |  |
| 5 | `DuLieu` | Số liệu đã chốt | j | 5 |  |  |
| 6 | `DieuChinh` | Điều chỉnh | j | 6 |  |  |
| 7 | `ThucLinh` | Thực lĩnh | n | 7 |  |  |
| 8 | `Dot1` | Chi đợt 1 | n | 8 |  |  |
| 9 | `Dot2` | Chi đợt 2 | n | 9 |  |  |
| 10 | `QuyTet` | Trích quỹ Tết | n | 10 |  |  |
| 11 | `NguoiChot` | Người chốt | u | 11 |  |  |
| 12 | `NgayChot` | Ngày chốt | s | 12 |  |  |
| 13 | `NgayXacNhan` | NV xác nhận lúc | s | 13 |  |  |
| 14 | `MaTT1` | Phiếu chi đợt 1 | s | 14 |  |  |
| 15 | `MaTT2` | Phiếu chi đợt 2 | s | 15 |  |  |
| 16 | `GhiChu` | Ghi chú | t | 16 |  |  |

### CH_Luong3P
Cài đặt: Lương 3P (P1, P2, phụ cấp, đơn giá P3, BHXH, thuế) · khóa `ID` · tiền tố `L3` (đệm 3 số) · 51 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Loai` | Loại | e (E.LOAI_L3P) | 2 |  |  |
| 3 | `Ma` | Mã | s | 3 |  |  |
| 4 | `Ten` | Tên khoản | s | 4 |  |  |
| 5 | `SoTien` | Số tiền / tỷ lệ | n | 5 |  |  |
| 6 | `TinhTheoCong` | Tính theo ngày công | e (E.CO_KHONG) | 6 |  |  |
| 7 | `DongBHXH` | Tính vào lương đóng BHXH | e (E.CO_KHONG) | 7 |  |  |
| 8 | `ChiuThue` | Chịu thuế TNCN | e (E.CO_KHONG) | 8 |  |  |
| 9 | `DieuKien` | Điều kiện (P2: số tháng thâm niên · P3: từ khóa nhận diện · tham số: giá trị chữ) | s | 9 |  |  |
| 10 | `TuThang` | Áp dụng từ tháng (yyyy-mm) | s | 10 |  |  |
| 11 | `ThuTu` | Thứ tự | n | 11 |  |  |
| 12 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 12 |  |  |
| 13 | `GhiChu` | Ghi chú | t | 13 |  |  |

### IO_Lo
Nhật ký nhập dữ liệu từ file (hoàn tác) · khóa `ID` · tiền tố `IO` (đệm 6 số) · 0 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Lo` | Lô nhập | s | 2 |  |  |
| 3 | `Bang` | Bảng | s | 3 |  |  |
| 4 | `Phan` | Phần | n | 4 |  |  |
| 5 | `NguoiNhap` | Người nhập | u | 5 |  |  |
| 6 | `NgayNhap` | Ngày nhập | s | 6 |  |  |
| 7 | `TenFile` | Tên file | s | 7 |  |  |
| 8 | `SoMoi` | Số dòng mới | n | 8 |  |  |
| 9 | `SoCapNhat` | Số dòng cập nhật | n | 9 |  |  |
| 10 | `ChiTiet` | Chi tiết (để hoàn tác) | t | 10 |  |  |
| 11 | `TrangThai` | Trạng thái | s | 11 |  |  |

### CH_HeThongTK
Cài đặt: Hệ thống tài khoản kế toán (TT 133 / TT 99) · khóa `ID` · tiền tố `HT` (đệm 5 số) · 237 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `CheDo` | Chế độ | e (E.HE_THONG_TK) | 2 |  |  |
| 3 | `SoHieu` | Số hiệu TK | s | 3 |  |  |
| 4 | `Cap` | Cấp | n | 4 |  |  |
| 5 | `TKCha` | TK cấp trên | s | 5 |  |  |
| 6 | `Ten` | Tên tài khoản | s | 6 |  |  |
| 7 | `Nhom` | Nhóm | s | 7 |  |  |
| 8 | `ThuTu` | Thứ tự | n | 8 |  |  |
| 9 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 9 |  |  |
| 10 | `GhiChu` | Ghi chú | t | 10 |  |  |

### CH_MauTK
Cài đặt: Mẫu tài khoản theo lĩnh vực · khóa `ID` · tiền tố `MT` (đệm 4 số) · 20 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `CheDo` | Chế độ | e (E.HE_THONG_TK) | 2 |  |  |
| 3 | `LinhVuc` | Lĩnh vực | e (E.LINH_VUC) | 3 |  |  |
| 4 | `DanhSach` | Tài khoản sử dụng (dấu phẩy) | t | 4 |  |  |
| 5 | `DoiChieu` | Tài khoản đối chiếu khi gửi duyệt (dấu phẩy) | t | 5 |  |  |
| 6 | `GhiChu` | Ghi chú | t | 6 |  |  |

### PMKT_KhoaSo
Khóa sổ nhập liệu PMKT theo tháng · khóa `ID` · tiền tố `KS` (đệm 6 số) · 1 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `Ky` | Tháng số liệu | kym | 3 |  |  |
| 4 | `TrangThai` | Trạng thái | e (E.TT_KHOA_SO) | 4 |  |  |
| 5 | `NguoiKhoa` | Người khóa | u | 5 |  |  |
| 6 | `NgayKhoa` | Ngày khóa | s | 6 |  |  |
| 7 | `NguoiMo` | Người mở khóa | u | 7 |  |  |
| 8 | `NgayMo` | Ngày mở khóa | s | 8 |  |  |
| 9 | `LyDoMo` | Lý do mở khóa | t | 9 |  |  |
| 10 | `MaCV` | Việc nhập liệu | s | 10 |  |  |
| 11 | `LichSu` | Lịch sử khóa / mở | j | 11 |  |  |

### PMKT_ThongTin
Phần mềm kế toán & phân quyền của khách · khóa `ID` · tiền tố `PM` (đệm 5 số) · 3 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | Mã | s | 1 |  |  |
| 2 | `MaKH` | Khách hàng | k | 2 |  |  |
| 3 | `PhanMem` | Phần mềm kế toán | e (E.PHAN_MEM_KT) | 3 |  |  |
| 4 | `HinhThuc` | Hình thức | e (E.HINH_THUC_PM) | 4 |  |  |
| 5 | `TenCSDL` | Tên dữ liệu (CSDL) | s | 5 |  |  |
| 6 | `HanBanQuyen` | Hạn bản quyền | d | 6 |  |  |
| 7 | `PQ_TaiKhoanRieng` | NV nhập liệu có tài khoản riêng, chỉ quyền nhập | e (E.TT_PQ) | 7 |  |  |
| 8 | `PQ_QuanLyKhoaSo` | Quản lý giữ quyền khóa / mở khóa sổ | e (E.TT_PQ) | 8 |  |  |
| 9 | `PQ_DoiMKQuanTri` | Tài khoản quản trị đã đổi mật khẩu, không dùng chung | e (E.TT_PQ) | 9 |  |  |
| 10 | `PQ_KhachChiXem` | Khách (nếu dùng) chỉ quyền xem | e (E.TT_PQ) | 10 |  |  |
| 11 | `PQ_KhoaNVNghi` | NV nghỉ việc đã bị khóa tài khoản | e (E.TT_PQ) | 11 |  |  |
| 12 | `NgaySaoLuu` | Sao lưu dữ liệu gần nhất | d | 12 |  |  |
| 13 | `CheDoKT` | Chế độ kế toán | e (E.CHE_DO_KT) | 16 |  |  |
| 14 | `TaiKhoan` | Tài khoản sử dụng (cấp 1 / cấp 2) | t | 17 |  |  |
| 15 | `TKChiTiet` | Tài khoản chi tiết cấp 3 (Số hiệu = Tên, mỗi dòng 1 TK) | t | 18 |  |  |
| 16 | `TKDoiChieu` | Tài khoản đối chiếu khi gửi duyệt | t | 19 |  |  |
| 17 | `CapNhatLuc` | Cập nhật lúc | s | 13 |  |  |
| 18 | `CapNhatBoi` | Cập nhật bởi | u | 14 |  |  |
| 19 | `GhiChu` | Ghi chú | t | 15 |  |  |

### CH_LichNam
Cài đặt: Lịch công việc định kỳ năm · khóa `ID` · tiền tố `LN` (đệm 4 số) · 33 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Loai` | Loại lịch | e (E.LOAI_LICH) | 2 |  |  |
| 3 | `Mang` | Mảng | e (E.MANG_LICH) | 3 |  |  |
| 4 | `TenViec` | Tên công việc | s | 4 |  |  |
| 5 | `ChuKy` | Chu kỳ | e (E.CHU_KY_LICH) | 5 |  |  |
| 6 | `Thang` | Hạn: tháng (VD 1,4,7,10; trống = mọi tháng / theo chu kỳ) | s | 6 |  |  |
| 7 | `Ngay` | Hạn: ngày (số, "cuối"; nhiều tháng khác ngày: 5,10) | s | 7 |  |  |
| 8 | `KhongLui` | Không lùi khi trùng ngày nghỉ | e (enum) | 8 |  |  |
| 9 | `NamTu` | Áp dụng từ năm | n | 9 |  |  |
| 10 | `NamDen` | Đến năm (trống = còn áp dụng) | n | 10 |  |  |
| 11 | `ApDung` | Áp dụng cho | s | 11 |  |  |
| 12 | `CanCu` | Văn bản căn cứ | s | 12 |  |  |
| 13 | `HuongDan` | Hướng dẫn / ghi chú | t | 13 |  |  |
| 14 | `Link` | Link văn bản / biểu mẫu | s | 14 |  |  |
| 15 | `PhuTrach` | Người / bộ phận phụ trách | s | 15 |  |  |
| 16 | `MaMau` | Mẫu công việc app tự giao (mã) | s | 16 |  |  |
| 17 | `NgayRaSoat` | Ngày rà soát căn cứ | s | 17 |  |  |
| 18 | `NguoiRaSoat` | Người rà soát | u | 18 |  |  |
| 19 | `ThuTu` | Thứ tự | n | 19 |  |  |
| 20 | `KichHoat` | Kích hoạt | e (E.CO_KHONG) | 20 |  |  |
| 21 | `NguoiSua` | Người sửa | u | 21 |  |  |
| 22 | `NgaySua` | Ngày sửa | s | 22 |  |  |

### L3P_CongThang
Chấm công & lỗi hồ sơ tháng (lương 3P) · khóa `ID` · tiền tố `CC` (đệm 6 số) · 1 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `Ky` | Tháng | s | 2 |  |  |
| 3 | `MaND` | Nhân viên | u | 3 |  |  |
| 4 | `NgayCong` | Ngày công thực tế | n | 4 |  |  |
| 5 | `DiTre` | Số lần đi trễ | n | 5 |  |  |
| 6 | `SoLoi` | Số hồ sơ bị trả do lỗi (ngoài lỗi đã ghi trên dự án) | n | 6 |  |  |
| 7 | `GhiChu` | Ghi chú | t | 7 |  |  |
| 8 | `NguoiNhap` | Người nhập | u | 8 |  |  |
| 9 | `NgayNhap` | Ngày nhập | s | 9 |  |  |

### NhatKy
Nhật ký thao tác · khóa `ID` · tiền tố `NK` (đệm 8 số) · 2711 dòng

| # | Cột | Nhãn | Kiểu | Thứ tự trên Sheet | Ẩn với KH | Ẩn khi không có GIA_NHAP |
|---|---|---|---|---|---|---|
| 1 | `ID` | ID | s | 1 |  |  |
| 2 | `ThoiGian` | Thời gian | s | 2 |  |  |
| 3 | `MaND` | Người dùng | u | 3 |  |  |
| 4 | `Bang` | Bảng | s | 4 |  |  |
| 5 | `MaBanGhi` | Mã bản ghi | s | 5 |  |  |
| 6 | `HanhDong` | Hành động | s | 6 |  |  |
| 7 | `DuLieuCu` | Dữ liệu cũ | t | 7 |  |  |
| 8 | `DuLieuMoi` | Dữ liệu mới | t | 8 |  |  |

## Enum (`Config.js:E`)
- `E.CO_KHONG`: Có · Không
- `E.LOAI_VB`: Báo giá · Xác nhận đơn hàng · Hợp đồng · Phụ lục hợp đồng · Đề nghị thanh toán · Đề nghị tạm ứng · Biên bản thanh lý hợp đồng · Phiếu yêu cầu dịch vụ · Biên bản đối soát · Giấy ủy quyền
- `E.LOAI_PL`: Bổ sung dịch vụ · Điều chỉnh phí · Gia hạn hợp đồng · Thay đổi thông tin · Doanh nghiệp tiếp nhận hợp đồng · Khác
- `E.TT_PL`: Nháp · Đã gửi · Đã ký · Hủy
- `E.EMAIL_CV`: Không · Nhân viên gửi · Tự động
- `E.LOAI_HINH`: TNHH 1 TV · TNHH 2 TV trở lên · Cổ phần · Doanh nghiệp tư nhân · Hộ kinh doanh · Khác
- `E.LINH_VUC`: Dịch vụ · Thương mại - Không XNK · Thương mại - Có XNK · Xây dựng · Thi công · Gia công · Sản xuất · Vận tải · Ăn uống · Khác
- `E.VAT`: 0% · 5% · 8% · 10% · KCT · KKKNT
- `E.KY_KE_KHAI`: Tháng · Quý
- `E.TT_KH`: Đang hợp tác · Tạm dừng · Hoàn thành dịch vụ · Đã thanh lý · Ngừng
- `E.TINH_TRANG_DN`: Đang hoạt động · Tạm ngừng kinh doanh · Giải thể · Khóa MST · Bỏ ngang
- `E.LOAI_GPKD`: Lần 1 · Lần 2 · Lần 3 · Lần 4 · Lần 5 · Lần 6 · Lần 7 · Lần 8 · Lần 9 · Lần 10 · Thông báo CQT quản lý · Khác
- `E.TT_DV`: Đang dùng · Tạm dừng · Kết thúc
- `E.LOAI_CV`: Định kỳ · Sự vụ
- `E.UU_TIEN`: Thấp · Trung bình · Cao
- `E.TT_CV`: Chưa bắt đầu · Đang làm · Chờ khách bổ sung · Chờ duyệt · Hoàn thành · Hủy
- `E.TT_CT`: Chưa nhận · Đã nhận · Thiếu · Không phát sinh
- `E.LOAI_THUE`: GTGT · TNDN · TNCN · TTĐB · Nhà thầu · Khác
- `E.TT_NO`: Còn nợ · Đã nộp đủ
- `E.TT_NO_BH`: Còn nợ · Đã nộp đủ · Đã chuyển kỳ sau
- `E.KHOAN_BH`: BHXH, BHYT, BHTN · Kinh phí công đoàn
- `E.TG_DONVI`:  · Ngày làm việc · Ngày · Tháng
- `E.TG_CACH`: Song song · Lần lượt
- `E.TG_HIEN`: Theo từng dịch vụ · Hiện ngày cụ thể · Chỉ ghi thời gian
- `E.TINH_TRANG_PS`: Có phát sinh · Không phát sinh
- `E.TINH_TRANG_PS_CH`: Tất cả · Có phát sinh · Không phát sinh
- `E.TT_BC`: Nháp · Chờ TN duyệt · Chờ GĐ duyệt · Chờ KH duyệt · Trả về · Đã duyệt · Đã nộp – chờ chấp nhận · Chờ QL xác nhận · Hoàn tất
- `E.KQ_CQ`: Chấp nhận · Không chấp nhận
- `E.TT_YC`: Chưa xử lý · Đã xử lý
- `E.TT_CN`: Chờ số liệu · Chưa thu · Thu 1 phần · Đã thu
- `E.HINH_THUC_TT`: Chuyển khoản · Tiền mặt
- `E.TT_BG`: Nháp · Đã gửi · Khách đồng ý · Yêu cầu sửa · Chấp nhận · Từ chối · Hết hiệu lực
- `E.TT_KS`: Chờ trả lời · Đã trả lời · Cần xử lý · Đã xử lý · Hết hạn
- `E.LOAI_HD`: Dịch vụ kế toán · Dịch vụ pháp lý - ĐKKD · Khác
- `E.TT_HD`: Nháp · Hiệu lực · Sắp hết hạn · Hết hạn · Thanh lý
- `E.NHOM_DV`: Kế toán · Thuế · Bảo hiểm · Pháp lý · Sản phẩm số · Khác
- `E.CACH_TINH`: Cố định · Bậc thang · Bằng phí tháng 12
- `E.KY_THU_KH`: Tháng · Quý
- `E.CHU_KY_THU`: Tháng · Quý · Năm · 1 lần
- `E.CHU_KY_CV`: Tháng · Quý · Năm · Sự vụ
- `E.LOAI_KY`: Tháng · Quý · Năm
- `E.LOAI_KY_NV`: Tuần · Tháng · Quý · Năm
- `E.BEN_GUI`: Khách hàng · Công ty
- `E.TT_BCNV`: Nháp · Đã gửi · Đã xem
- `E.TT_BGNV`: Nháp · Đã chốt · Đã chuyển giao
- `E.TT_BGKH`: Nháp · Đã bàn giao
- `E.LY_DO_BGKH`: Kết thúc hợp đồng · Khách tự làm kế toán · Chuyển sang đơn vị khác · Bàn giao định kỳ · Khách yêu cầu · Khác
- `E.HINH_THUC_HS`: Bản gốc · Bản sao · File điện tử · Bản gốc + file điện tử · Thiết bị
- `E.NGUON_BG`:  · Báo cáo đã nộp · Chứng từ đã nhận · Chữ ký số · Tài khoản đăng nhập · Hợp đồng · Giấy phép KD · Gói hóa đơn điện tử
- `E.LOAI_SL`: Tự động · Thủ công
- `E.TT_SL`: Thành công · Lỗi · Đã xóa (hết hạn giữ)
- `E.KY_BC`: Tháng · Quý · Tháng/Quý · Năm · Lần phát sinh
- `E.NHOM_DM`: LoaiChungTu · NgayLe · LoaiBaoCao · DanhMucCV · LoaiTaiKhoan · NhaCungCap · LoaiDuAn · TenHoSo · MauHoSo · ToKhaiXML · CaiDat · VaiTroLH · ChucVuNDD
- `E.GOI_CKS`: 1 năm · 2 năm · 3 năm · 4 năm
- `E.TT_SD_CKS`: Đang dùng · Đã thay thế · Ngừng sử dụng
- `E.GOI_HDDT`: 300 · 500 · 1000 · 2000 · 5000 · 10000
- `E.TT_GOI_HDDT`: Đang dùng · Ngừng dùng
- `E.MUC_HDDT`: Còn đủ · Dưới 50 số · Dưới 20 số · Dưới 10 số · Hết số
- `E.TT_CKS`: Còn hạn · Sắp hết hạn · Hết hạn
- `E.VAI_TRO`: Nhân viên · Trưởng nhóm · Quản lý · Admin · Khách hàng · Nhà cung cấp
- `E.TT_ND`: Hoạt động · Khóa
- `E.LOAI_KH`: Doanh nghiệp · Hộ kinh doanh · Cá nhân
- `E.NGUON_KH`: Tự tìm · Giới thiệu · Facebook · Zalo · Website · Khách cũ · Khác
- `E.LOAI_SP`:  · Chữ ký số · Hóa đơn điện tử · Có thời hạn khác
- `E.TT_DON`: Mới · Đang xử lý · Chờ hồ sơ · Đã giao · Hoàn thành · Hủy
- `E.TT_TT_DON`: Chưa thanh toán · Thanh toán một phần · Đã thanh toán · NCC thu trực tiếp
- `E.CACH_BAN`: Công ty bán & xuất HĐ · Giới thiệu – NCC thu trực tiếp
- `E.TT_DC`: Nháp · Đã gửi · Khách đồng ý · Có chênh lệch · Đã xử lý
- `E.TT_HHNCC`: Chờ NCC xác nhận · Chờ nhận hoa hồng · Nhận một phần · Đã nhận đủ
- `E.TT_GTD`: Đã gửi · Đối tác đã liên hệ khách · Khách đồng ý dùng · Khách không dùng
- `E.HHGT_KIEU`: % hoa hồng công ty nhận · % giá NCC bán · Số tiền mỗi đơn · Không tính
- `E.HINH_THUC_GIAO`: Trực tiếp · Chuyển phát · Email · Online · Khác
- `E.LOAI_TC`: Thu · Chi
- `E.DOI_TUONG_TC`: Khách hàng · Đối tác · Người giới thiệu · Nhân viên · Khác
- `E.TT_HH`: Chưa chi · Đã chi
- `E.TT_LH`: Chưa liên hệ · Đã gửi email · Đã nhắn Zalo · Đã gọi · Khách hẹn · Đã gia hạn · Không gia hạn
- `E.TT_DVCH`: Đang dùng · Đã gia hạn · Ngừng
- `E.TT_DT`: Đang hợp tác · Ngừng
- `E.MANG`: Tất cả · Kế toán · Pháp lý
- `E.MANG_RIENG`: Kế toán · Pháp lý
- `E.LOAI_DL_MANG`: DanhMucCV · NhomDV · LoaiBC · LoaiHD · LoaiTK · LoaiDA · Bang
- `E.TT_NCC`: Chờ xử lý · Đang xử lý · Đã hoàn thành · Từ chối
- `E.TT_DA`: Mới · Đang thực hiện · Chờ khách · Tạm dừng · Hoàn thành · Hủy
- `E.GD_CH`: Mới · Tư vấn · Báo giá · Đàm phán · Thắng · Thua
- `E.LOAI_HDCH`: Gọi điện · Zalo · Gặp trực tiếp · Email · Ghi chú · Đổi giai đoạn · Báo giá
- `E.GIAO_CHO`: Quản lý dự án · Thành viên (lần lượt) · NV kế toán phụ trách khách · NV pháp lý phụ trách khách
- `E.TT_DX`: Chờ duyệt · Cần bổ sung · Đã duyệt · Đã chi · Từ chối · Đã hủy
- `E.CHE_DO_DX`: Nối tiếp · Song song
- `E.NHOM_DX`: Nhân sự · Tài chính · Hành chính · Nghiệp vụ · Khác
- `E.NGUON_LK`: Dự án · Mẫu việc
- `E.TAO_LK`: Việc · Dự án
- `E.GIAO_LK`: NV kế toán phụ trách khách · NV pháp lý phụ trách khách · Người hoàn thành · Quản lý dự án / người giao
- `E.CACH_TL`: Cố định · % giá bán
- `E.CONG_DOAN`: 1 · 2 · 3
- `E.CAP_BAC`: Level 1 – Chuyên viên tập sự · Level 2 – Chuyên viên pháp lý · Level 3 – Chuyên viên cao cấp · Level 4 – Trưởng nhóm pháp lý
- `E.TT_KPI`: Đã chốt · NV đã xác nhận · Đã chi đợt 1 · Đã chi đủ
- `E.CHE_DO_LUONG`:  · 3P · Công đoạn · Không áp dụng
- `E.BAC_P2`:  · Bậc 1 · Bậc 2 · Bậc 3 · Bậc 4 · Bậc 5
- `E.CACH_THUE`:  · Lũy tiến · Khấu trừ 10% · Không khấu trừ
- `E.LOAI_L3P`: Tham số · Bậc P2 · Phụ cấp · Nhóm P3 · Thưởng chốt
- `E.PHAN_MEM_KT`: MISA SME · MISA AMIS · Fast Accounting · Smart Pro · Bravo · Effect · Excel · Khác
- `E.CHE_DO_KT`: TT 133 · TT 99 · TT 200 (cũ)
- `E.HE_THONG_TK`: TT 133 · TT 99
- `E.HINH_THUC_PM`: Online · Cài máy
- `E.TT_PQ`: Có · Chưa · Không áp dụng
- `E.TT_KHOA_SO`: Đã khóa · Đã mở khóa
- `E.LOAI_LICH`: Pháp luật · Quản lý DNL
- `E.MANG_LICH`: Thuế · Kế toán – Kiểm toán · Bảo hiểm – Lao động · Đầu tư – Doanh nghiệp · Môi trường – Khác · Nội bộ DNL
- `E.CHU_KY_LICH`: Tháng · Quý · 6 tháng · Năm · Một lần

## Quyền chức năng mặc định (`Config.js:PERMISSIONS`)
> Ma trận thật trong sheet `CH_PhanQuyen` trùng 100% với bảng dưới (V6 ✓ 2026-11-27); sheet có 6 dòng trùng lặp: DX_TAO, DX_XEM, DX_CHI, HQ_XEM, KPI_XEM, KPI_CHOT.

| Mã | Mô tả | NV | TN | QL | KH |
|---|---|---|---|---|---|
| `KH_XEM` | Xem hồ sơ khách hàng | x | x | x | x |
| `KH_SUA` | Thêm/sửa khách hàng, đổi NV phụ trách |  | x | x |  |
| `CV_SUA` | Tạo/cập nhật công việc | x | x | x |  |
| `CV_GIAO` | Giao việc, chuyển giao công việc |  | x | x |  |
| `HS_SUA` | Cập nhật chứng từ, hóa đơn, nợ thuế/BH | x | x | x |  |
| `KH_UPLOAD` | Khách upload chứng từ |  |  |  | x |
| `BC_LAP` | Lập & gửi báo cáo | x | x | x |  |
| `BC_DUYET1` | Duyệt báo cáo cấp 1 (Trưởng nhóm) |  | x | x |  |
| `BC_DUYET2` | Duyệt báo cáo cấp 2 (Ban QL/GĐ) |  |  | x |  |
| `BC_XACNHAN` | Xác nhận báo cáo đã nộp thành công |  |  | x |  |
| `KH_DUYETBC` | Khách duyệt báo cáo trước khi nộp |  |  |  | x |
| `CN_XEM` | Xem công nợ | x | x | x | x |
| `CN_THU` | Ghi nhận thanh toán | x | x | x |  |
| `CN_LAP` | Lập/tính lại công nợ |  | x | x |  |
| `HD_XEM` | Xem báo giá, hợp đồng | x | x | x | x |
| `HD_SUA` | Tạo/sửa báo giá, hợp đồng | x | x | x |  |
| `TK_XEM` | Xem mật khẩu tài khoản của khách | x | x | x | x |
| `TK_SUA` | Thêm/sửa tài khoản đăng nhập, chữ ký số của khách | x | x | x |  |
| `TD_GUI` | Trao đổi (nhắn tin) giữa khách hàng và công ty | x | x | x | x |
| `BCNV_LAP` | Lập & gửi báo cáo công việc định kỳ (tuần/tháng/quý/năm) | x | x | x |  |
| `BCNV_XEM` | Xem, nhận xét báo cáo công việc của cấp dưới |  | x | x |  |
| `BG_NV` | Lập biên bản bàn giao khi nhân viên nghỉ việc |  | x | x |  |
| `BG_KH` | Lập biên bản bàn giao hồ sơ cho khách | x | x | x |  |
| `SAOLUU` | Sao lưu dữ liệu (thủ công, cài đặt lịch) |  |  | x |  |
| `ND_QL` | Quản lý người dùng |  |  |  |  |
| `CAIDAT` | Sửa cài đặt (biểu phí, mẫu việc, quy trình) |  |  |  |  |
| `DH_XEM` | Xem đơn hàng bán lẻ (CKS, HĐĐT, con dấu, pháp lý…) | x | x | x |  |
| `DH_SUA` | Tạo/sửa đơn hàng, thu tiền đơn hàng | x | x | x |  |
| `GIA_NHAP` | Xem giá nhập, lợi nhuận, hoa hồng của đơn hàng |  |  | x |  |
| `DT_QL` | Quản lý đối tác, công nợ phải trả, phiếu chi |  |  | x |  |
| `HH_QL` | Quản lý người giới thiệu, chốt & chi hoa hồng |  |  | x |  |
| `GH_XEM` | Nhắc gia hạn dịch vụ có thời hạn (email, Zalo) | x | x | x |  |
| `CO_HOI` | Cơ hội & người liên hệ (khách đang hỏi dịch vụ) | x | x | x |  |
| `DA_XEM` | Xem dự án mình tham gia / khách mình quản lý | x | x | x |  |
| `DA_TAO` | Tạo dự án, chọn quản lý & thành viên |  | x | x |  |
| `DX_TAO` | Gửi đề xuất nội bộ (nghỉ phép, tạm ứng, chi hộ…) | x | x | x |  |
| `DX_XEM` | Xem mọi đề xuất của nhân viên trong phạm vi quản lý |  | x | x |  |
| `DX_CHI` | Xác nhận đã chi tiền theo đề xuất (ghi phiếu chi) |  |  | x |  |
| `HQ_XEM` | Xem hiệu suất của nhân viên cấp dưới |  | x | x |  |
| `KPI_XEM` | Xem bảng KPI & thù lao của nhân viên trong nhóm |  | x | x |  |
| `KPI_CHOT` | Điều chỉnh, chốt bảng KPI tháng và xác nhận chi lương |  |  | x |  |
| `LICH_SUA` | Thêm / sửa lịch công việc định kỳ năm (pháp luật & quản lý DNL) |  |  | x |  |
