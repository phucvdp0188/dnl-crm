# Trạng thái xác minh V1–V13

> Cập nhật: S0, 2026-11-27. Nguồn gốc: `KE_HOACH_DNL_CRM.md` mục 2.
> Ký hiệu: ✓ đã xác minh · ◐ xác minh một phần · ⚠ chưa xác minh · ✗ có sai khác.

| # | Hạng mục | Trạng thái | Kết quả / bằng chứng | Việc còn lại · Ai | Chặn giai đoạn |
|---|---|---|---|---|---|
| V1 | Bản deploy đang chạy có trùng bản local không | ◐ | Tên file Sheet là "DNL-CRM-v3.16.26", trùng `APP_VERSION` của bản local (`Config.js:12`). Chưa xem trang Deployments | Chủ dự án mở Apps Script → Deploy → Manage deployments, ghi lại deployment ID và version vào `docs/input/runtime.md` | P8 |
| V2 | Trigger đang cài | ⚠ | Theo code: `chayHangNgay` 06:00, `khiSheetThayDoi` onChange, `saoLuuTuDong`, `zaloDongBo` (tùy chọn) | Chủ dự án mở Apps Script → Triggers (chỉ xem), ghi handler, lịch và chủ sở hữu | P7, P8 |
| V3 | Tên khóa Script Properties | ⚠ | Danh sách khóa theo code nằm trong legacy-map | Chủ dự án mở Project Settings → Script properties, **chỉ ghi tên khóa** và số lượng `ss_*`, `seq_*` | P2 (cần giá trị `seq_*`) |
| V4 | Tiêu đề sheet so với SCHEMA | ✓ | 78/78 tab, cột khớp 100%; 7 bảng khác thứ tự (`input/headers-diff.md`) | — | — |
| V5 | Số dòng mỗi bảng | ✓ | Khoảng 12.303 dòng; chi tiết trong `input/headers.csv` | Lưu ý: đếm theo cột A | — |
| V6 | Ma trận CH_PhanQuyen thật | ✓ | Trùng 100% với `Config.js:PERMISSIONS` (42 mã), bản xuất: `input/CH_PhanQuyen.csv`; có 6 dòng trùng lặp, cùng giá trị (DX_TAO, DX_XEM, DX_CHI, HQ_XEM, KPI_XEM, KPI_CHOT) | Khi chuyển dữ liệu thì loại bản trùng | — |
| V7 | Nội dung bảng cấu hình CH_* khác (CH_DichVu, CH_BacThang, CH_MauCongViec, CH_MauDuAn, CH_LoaiDeXuat, CH_LienKetQT, CH_MauVanBan, CH_ThuLaoPL, CH_Luong3P, CH_DanhMuc) | ◐ | Mới có số dòng. **CH_DanhMuc chứa bí mật** (ví dụ `WebKhoa`, cấu hình Zalo); CH_DichVu và CH_BacThang có cột `MaKH` (giá riêng theo khách) | S3: xuất qua bản sao. ETL đã lọc nhóm CaiDat theo danh sách cho phép (S14); còn: ẩn danh `MaKH` | P2/P3 |
| V8 | Workspace hay Gmail cá nhân | ⚠ | — | Chủ dự án trả lời (câu hỏi mở số 1) | P7 (SSO), quota email |
| V9 | "Web nhanh" và plugin WordPress có đang dùng | ◐ | Code hỗ trợ cả hai (`Web.js:doPost`, `Bosung.js:wn_shell_`). S33 (2026-12-15, đọc website qua MCP): plugin "DNL Connector" 1.2.0 đang bật, ô "Địa chỉ app" sửa được, gọi từ máy chủ qua `admin-ajax.php`; không trang hay UX Block nào nhúng iframe tới Apps Script (không thấy dấu vết "web nhanh"). Hai UX Block "Dự toán" gọi thẳng Apps Script riêng; ba chỗ nhúng Google Form | Chủ dự án: plugin còn gửi lead thật không (số cơ hội `NguonKhach='Website'` 30 ngày); hai URL của block "Dự toán" ghi vào Sheet nào (Q23) | P7 (tích hợp) |
| V10 | Cấu hình Zalo OA, ZNS | ⚠ | ZaloLog 667 dòng, NV_Zalo 0 dòng (nhân viên chưa liên kết Zalo) | Chủ dự án xem trên Zalo Developers | P7 |
| V11 | Đã sao lưu `SECRET_KEY` | ⚠ | TaiKhoanKH chỉ 3 dòng | Chủ dự án xác nhận (D12) | P7 |
| V12 | Drive: dung lượng, số file, `ChiaSeFile` | ⚠ | HoSoChungTu 1.538 dòng có link | Admin chạy "Sức khỏe hệ thống" trong app (`Health.js:hl_check_`) và ghi kết quả | P7 (chuyển file) |
| V13 | Thói quen sử dụng | ◐ | 18 người dùng; KH_ThuGop, NV_Zalo, KPI_KT, HopDong_PhuLuc, BanGiaoNV/KH có 0 dòng (chưa dùng) | Chủ dự án xác nhận ai dùng điện thoại, khách có đăng nhập cổng không | P6 |
| — | Sheet lưu trữ `*_LT` | ⚠ | Không thấy trên thanh tab | Chủ dự án kiểm tra tab ẩn (chuột phải thanh tab → xem sheet ẩn) | P2 |

## Gợi ý từ dữ liệu cho thứ tự P7
Các module có 0 hoặc rất ít dòng là ứng viên **để sau hoặc bỏ**:
- KPI_KT 0, KH_ThuGop 0, NV_Zalo 0, ZaloHangDoi 0, IO_Lo 0, CH_HuongDan 0;
- HopDong_PhuLuc 0, BanGiaoNV 0, BanGiaoKH 0;
- HoaHong 1, KPI_Chot 1, L3P_CongThang 1, GiaHanTT 1, PMKT_KhoaSo 1.

Các module dùng nhiều, nên ưu tiên sau pilot:
- công việc và hồ sơ chứng từ: CongViec 1.075, HoSoChungTu 1.538;
- thu chi và công nợ: ThanhToan 747, CongNo 500;
- đơn hàng: DonHang 409, ChiTietDon 536;
- chữ ký số và dịch vụ có hạn: ChuKySo 241, DichVuCoHan 139.
