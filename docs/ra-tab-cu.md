# Rà tab của hệ cũ so với ETL

> Phiên S11 (2026-12-11). Số dòng lấy từ `docs/input/headers.csv` (đọc 2026-11-27, đếm theo cột A, chỉ tên tab và tiêu đề):
> số hiện tại có thể khác, phải đếm lại trước khi chuyển hẳn. Phạm vi ETL lấy từ `tools/migrate/src/mapping/spec.ts` và
> `tools/migrate/src/legacy/sheets.ts` tại `8660449`. Công dụng tab lấy từ `Config.js:SCHEMA` và nơi gọi trong mã cũ (chỉ đọc).
> Không đọc dòng dữ liệu nào.

## 1. Tổng hợp

| Nhóm | Số tab | Số dòng |
|---|---:|---:|
| Đã chuyển | 41 | 7.810 |
| Chưa chuyển (mục 3) | 29 | 1.119 |
| Không cần chuyển – đề xuất (mục 4) | 8 | 3.374 |
| **Tổng** | **78** | **12.303** |

Con số "khoảng 37/78 chưa chuyển" trong kế hoạch dò theo tên tab. Đúng là **39 tab ETL không đọc** (lúc rà; S18 đã chuyển thêm 2): 31 tab còn phải làm
hoặc quyết, 8 tab đề xuất không chuyển. `CH_PhanQuyen` không có trong `spec.ts` nhưng **đã chuyển** (xử lý riêng ở
`transform.ts`).

## 2. Đã chuyển (41 tab)

| Tab | Số dòng | Đích | Ghi chú |
|---|---:|---|---|
| `BaoCao` | 150 | `ops.bao_cao` | Bỏ `KH_Token`: phiếu chờ khách duyệt phải gửi link mới |
| `BaoCao_LichSu` | 528 | `ops.bao_cao_lich_su` |  |
| `BaoCao_YeuCau` | 3 | `ops.bao_cao_yeu_cau` |  |
| `BaoGia` | 109 | `sales.bao_gia` + `sales.bao_gia_dong` | Bỏ `KH_Token`: link xem báo giá cũ không dùng được trên hệ mới |
| `CH_BacThang` | 52 | `sales.bac_thang` |  |
| `CH_DanhMuc` | 191 | `sys.danh_muc` (dòng `CaiDat` → `sys.cai_dat`) | Cài đặt: chỉ khóa trong danh sách cho phép, công tắc job nạp ở trạng thái tắt (`migration-mapping.md` mục 4.3) |
| `CH_DichVu` | 89 | `sales.dich_vu` | `MaDT` giữ dạng mã chữ |
| `CH_HeThongTK` | 237 | `sys.he_thong_tk` |  |
| `CH_LichNam` | 33 | `ops.lich_nghia_vu` | `MaMau` đổi thành khóa ngoại ở mẫu việc |
| `CH_MauCongViec` | 22 | `ops.mau_cong_viec` | Cột email chỉ chuyển dữ liệu, chưa bật gửi |
| `CH_MauDuAn` | 33 | `ops.mau_du_an` |  |
| `CH_MauTK` | 20 | `sys.mau_tk` |  |
| `CH_PhanQuyen` | 48 | `sys.role_permissions` | 48 dòng = 42 mã + 6 dòng trùng (V6); ETL giữ dòng đầu |
| `CH_QuyTrinhDuyet` | 15 | `sys.quy_trinh_duyet` |  |
| `ChiTietDon` | 536 | `sales.chi_tiet_don` | `MaDT` giữ dạng mã chữ |
| `ChuKySo` | 241 | `crm.chu_ky_so` | S18; `ThayBang` thành khóa ngoại tự tham chiếu, `LichSu` thành jsonb |
| `DichVuCoHan` | 139 | `crm.dich_vu_co_han` | S18; `MaDT` giữ dạng mã chữ (`doi_tac_code`) |
| `CoHoi` | 86 | `crm.co_hoi` | `MaNGT` giữ dạng mã chữ |
| `CoHoi_HoatDong` | 295 | `crm.co_hoi_hoat_dong` |  |
| `CongNo` | 500 | `fin.cong_no` | `ConLai` là cột sinh, chỉ đối soát |
| `CongViec` | 1075 | `ops.cong_viec` + `ops.cong_viec_checklist`, `ops.cong_viec_khoan_no` |  |
| `CV_EmailKH` | 5 | `ops.cong_viec_email_kh` |  |
| `DoiChieuCN` | 13 | `fin.doi_chieu` | Bỏ `Token`: link xác nhận công nợ cũ không dùng được |
| `DonHang` | 409 | `sales.don_hang` | `MaNGT` giữ dạng mã chữ |
| `DuAn` | 85 | `ops.du_an` + `ops.du_an_dong_don` |  |
| `GiaHanTT` | 1 | `fin.gia_han_tt` + `fin.gia_han_tt_cong_no` |  |
| `HoaDonThang` | 45 | `fin.hoa_don_thang` |  |
| `HopDong` | 66 | `sales.hop_dong` |  |
| `HoSoChungTu` | 1538 | `ops.ho_so_chung_tu` | Chỉ link Drive, file không chuyển |
| `KH_DichVu` | 112 | `crm.kh_dich_vu` |  |
| `KH_LienHe` | 20 | `crm.kh_lien_he` |  |
| `KhachHang` | 151 | `crm.khach_hang` | `MaNGT` giữ dạng mã chữ; `ThuMucDrive` chỉ là đường dẫn |
| `LienHe` | 131 | `crm.lien_he` | `MaNGT` giữ dạng mã chữ |
| `NguoiDung` | 18 | `sys.users` | Bỏ `MaDT` (tài khoản nhà cung cấp) |
| `NhacNo` | 12 | `fin.nhac_no` |  |
| `NoBaoHiem` | 3 | `fin.no_bao_hiem` |  |
| `NoThue` | 3 | `fin.no_thue` |  |
| `PMKT_KhoaSo` | 1 | `ops.khoa_so` + `ops.khoa_so_nhat_ky` |  |
| `PMKT_ThongTin` | 3 | `ops.pmkt_thong_tin` |  |
| `RuiRoNo` | 45 | `fin.rui_ro_no` + `fin.rui_ro_no_nhat_ky` |  |
| `ThanhToan` | 747 | `fin.thanh_toan` + `fin.phan_bo_thanh_toan` |  |

"Đã chuyển" nghĩa là dữ liệu vào database, **không** có nghĩa chức năng đã có đủ trên web.

## 3. Chưa chuyển (29 tab)

Cột "Kế hoạch": mục trong `ke-hoach-hoan-thien.md`; **Chưa có** = chưa nằm trong đợt nào.

### 3.1 Có dữ liệu, dùng hằng ngày hoặc ảnh hưởng chức năng đã chuyển

| Tab | Số dòng | Nội dung | Thiếu thì sao | Kế hoạch |
|---|---:|---|---|---|
| `DuAn_TraoDoi` | 219 | Trao đổi và file trên dự án | Dự án đã chuyển mất lịch sử trao đổi | Đã có ETL (S37) |
| `ZaloLog` | 667 | Tin Zalo nhận và gửi | Mất lịch sử Zalo; chưa liên kết được tin cũ | 2.7 (ADR-010 còn Đề xuất, Q21) |
| `TraoDoi` | 9 | Trao đổi với khách | Như trên | 2.7 (Q12 của S7-M3) |
| `TraoDoiNB` | 13 | Bình luận trên công việc, đề xuất | Mất bình luận của việc đã chuyển | ETL dòng việc (S37); dòng đề xuất làm cùng K22 |
| `NguoiGioiThieu` | 44 | Người giới thiệu, tỷ lệ hoa hồng, tài khoản ngân hàng | Bản ghi đã chuyển chỉ giữ mã `ngt_code` | Đợt 3 |
| `DoiTac` | 5 | Đối tác, nhà cung cấp, công nợ đầu kỳ | Chỉ giữ mã `doi_tac_code`; tài khoản NCC mất liên kết | Đợt 3 |
| `CH_MangNghiepVu` | 12 | Gán mảng Kế toán / Pháp lý | Hệ mới dùng bảng mặc định viết trong mã (`packages/domain/src/mang.ts`). Nếu sheet thật đã sửa khác mặc định thì **người dùng thấy sai phạm vi** | **Chưa có** (T2) |
| `CH_MauVanBan` | 18 | Mẫu báo giá, xác nhận đơn, hợp đồng | Hệ mới chỉ có một mẫu PDF báo giá cố định | **Chưa có** (T3) |
| `CH_MauEmail` | 8 | Mẫu email gửi chứng từ | Không gửi được theo mẫu cũ | **Chưa có** (T3) |
| `CH_LienKetQT` | 3 | Tự tạo việc khi một quy trình xong | Mất bước chuyển giao tự động (`wf_onTaskDone_`) | **Chưa có** (T4) |
| `HoaDonDienTu` | 8 | Gói hóa đơn điện tử của khách, nhắc sắp hết (`hddt_reminders_`) | Mất nhắc | **Chưa có** (T5) |
| `TaiKhoanKH` | 3 | Tài khoản đăng nhập (thuế, BHXH…) của khách, mật khẩu mã hóa bằng `SECRET_KEY` | Phải còn hệ cũ để tra mật khẩu | **Chưa có** (D12, V11) |
| `KH_CoQuan` | 3 | Cơ quan thuế, BHXH quản lý khách, cú pháp nộp | Tra tay ở hệ cũ | **Chưa có** (T5) |
| `GioiThieuDT` | 7 | Giới thiệu khách cho đối tác | Tra ở hệ cũ | **Chưa có** (T5) |
| `BaoCaoNV` | 2 | Báo cáo công việc định kỳ của nhân viên | Mất chức năng | **Chưa có** (T5) |
| `KhaoSat` | 3 | Khảo sát hài lòng | **Điểm Bảng việc** không còn phần cộng khảo sát (`migration-mapping.md` mục 7) | Đợt 3 (T6) |

### 3.2 KPI, lương, hoa hồng, đề xuất, bàn giao (đợt 3)

| Tab | Số dòng | Nội dung |
|---|---:|---|
| `CH_Luong3P` | 51 | Cấu hình lương 3P, BHXH, thuế |
| `CH_ThuLaoPL` | 12 | Đơn giá công đoạn hồ sơ pháp lý |
| `NV_CheDo` | 3 | Chế độ lương, KPI từng nhân viên |
| `L3P_CongThang` | 1 | Chấm công, lỗi hồ sơ tháng |
| `KPI_Chot` | 1 | Bảng chốt KPI, thù lao tháng |
| `KPI_KT` | 0 | KPI kế toán đã chốt |
| `HoaHong` | 1 | Chốt hoa hồng người giới thiệu |
| `CH_LoaiDeXuat` | 8 | Loại đề xuất nội bộ và luồng duyệt |
| `DeXuat` | 3 | Đề xuất nội bộ |
| `CH_MauBanGiao` | 15 | Mẫu danh mục bàn giao hồ sơ |
| `BanGiaoKH` | 0 | Bàn giao hồ sơ cho khách |
| `BanGiaoNV` | 0 | Bàn giao khi nhân viên nghỉ |
| `HopDong_PhuLuc` | 0 | Phụ lục hợp đồng (chưa nằm trong đợt nào) |

Tab 0 dòng không cần ETL nếu lúc chuyển vẫn trống, nhưng **chức năng** vẫn chưa có.

## 4. Đề xuất không chuyển (8 tab)

Chủ dự án chốt (T7). Sheet cũ giữ chỉ đọc nên dữ liệu không mất.

| Tab | Số dòng | Lý do đề xuất |
|---|---:|---|
| `NhatKy` | 2.711 | Nhật ký thao tác cũ. Hệ mới ghi `sys.audit_log` từ đầu; ADR-004 chỉ thay chức năng, không yêu cầu chuyển lịch sử |
| `ThongBao` | 655 | Thông báo trong app, hệ cũ tự dọn (`tb_cleanup_`). Hệ mới dùng `sys.thong_bao` |
| `SaoLuu` | 8 | Nhật ký các bản sao file Sheet; hệ mới sao lưu bằng `pg_dump` |
| `IO_Lo` | 0 | Nhật ký hoàn tác nhập file |
| `KH_ThuGop` | 0 | Hàng đợi thư gộp (S7-M3 Q15 đề xuất bỏ, chưa chốt) |
| `NV_Zalo` | 0 | Zalo cho nhân viên (S7-M3 Q13 đề xuất bỏ, push mobile đã thay, chưa chốt) |
| `ZaloHangDoi` | 0 | Như trên |
| `CH_HuongDan` | 0 | Nội dung hướng dẫn Admin tự viết, đang trống |

## 5. Dữ liệu ngoài 78 tab

| Nguồn | Tình trạng |
|---|---|
| Sheet lưu trữ `CongViec_LT`, `CongNo_LT`, `HoSoChungTu_LT`, `BaoCao_LT`, `BaoCao_LichSu_LT`, `BaoCao_YeuCau_LT` | ETL đọc nếu có. **Chưa biết có tồn tại không** (`verification-status.md`). `Archive.js` chạy ngày 2 hằng tháng, nên đến lúc chuyển có thể đã có dù 2026-11-27 chưa thấy |
| `NhatKy_LT` | ETL không đọc (đi cùng `NhatKy`) |
| File trên Drive | Chỉ chuyển link (ADR-003). Hệ mới chưa có proxy đọc file Drive: người dùng cần còn quyền Drive (V12) |
| Script Properties `seq_*` | Cần cho bộ đếm mã; chưa lấy được (V3). Không có `seq.csv` thì bộ đếm = mã lớn nhất + 1, mã của dòng đã xóa ở hệ cũ có thể được cấp lại |
| Script Properties khác (`SECRET_KEY`, token Zalo) | Không chuyển bằng ETL (V11, ADR-010) |

## 6. Câu hỏi cho chủ dự án

- **T1.** Trao đổi trên dự án (`DuAn_TraoDoi`, 219 dòng) và trên công việc (`TraoDoiNB`): có phải chuyển trước khi
  chuyển hẳn module công việc, dự án không, hay tra ở Sheet cũ là đủ?
  **Đã chốt 2026-12-16 (C4): chuyển hết.** ETL làm ở S37.
- **T2.** `CH_MangNghiepVu` thật có khác bảng mặc định không? Nhờ chủ dự án xuất tab cấu hình này (được phép theo D11) để so.
- **T3.** Mẫu văn bản và mẫu email: nhân viên đang in, gửi mẫu nào hằng ngày? Mẫu đó có chặn chuyển hẳn không?
- **T4.** Ba liên kết quy trình ở `CH_LienKetQT` có đang dùng không?
- **T5.** `HoaDonDienTu`, `KH_CoQuan`, `GioiThieuDT`, `BaoCaoNV`: chuyển ở đợt nào, hay bỏ?
- **T6.** Chấp nhận điểm Bảng việc không cộng khảo sát cho tới khi làm khảo sát (đợt 3) không?
- **T7.** Đồng ý không chuyển 8 tab ở mục 4? Riêng `NhatKy`: có yêu cầu pháp lý hay nội bộ phải giữ trong hệ mới không?
