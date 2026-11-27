# Quyết định trước khi build (D1–D15)

> Trạng thái: **ĐÃ DUYỆT** – chủ dự án duyệt toàn bộ theo đề xuất ngày 2026-11-27 ("Duyệt hết theo đề xuất"). Ghi chú riêng của chủ dự án giữ nguyên trong cột Trạng thái.
> Cách dùng: với mỗi dòng, đổi "Trạng thái" thành `Duyệt`, `Sửa: …` hoặc `Từ chối`. Phiên S0 chỉ viết ADR cho các mục đã `Duyệt` hoặc `Sửa`.
> Các mục đánh dấu ★ cần thông tin chỉ bạn biết; Claude không tự quyết thay được.

Bối cảnh dữ liệu đã xác minh (xem `headers-diff.md`): 78 bảng, khoảng 12.300 dòng, 151 khách hàng, 18 người dùng, cấu trúc khớp `SCHEMA` bản 3.16.26.

| # | Quyết định | Đề xuất | Lý do | Trạng thái |
|---|---|---|---|---|
| D1 | Tech stack | TypeScript toàn bộ: NestJS + PostgreSQL 16 + Next.js + Expo (React Native), monorepo pnpm/Turborepo | Một ngôn ngữ cho backend, web, mobile; dùng chung type và client API; Claude Code làm tốt với stack này | Duyệt |
| D2 ★ | Hosting và nơi lưu dữ liệu | Một VM ở Singapore hoặc VN (Docker Compose: API, Postgres, Redis) + backup sang vùng khác. Dữ liệu nhỏ nên một VM 2 vCPU / 4 GB là đủ cho giai đoạn đầu | Chi phí thấp, dễ vận hành. **Cần bạn xác nhận** công ty có bắt buộc lưu dữ liệu cá nhân trong lãnh thổ VN không (Nghị định 13/2023, hợp đồng với khách) | Duyệt – chưa có quy định bắt buộc lưu tại VN |
| D3 | Lưu file | File cũ giữ trên Google Drive (truy cập qua proxy có kiểm tra quyền). File mới vào object storage S3-compatible | Tránh phải chuyển ngay toàn bộ Drive; giảm rủi ro | Duyệt |
| D4 | Đăng nhập | Giữ username + mật khẩu; mật khẩu cũ vẫn dùng được và tự chuyển sang argon2id. SSO Google Workspace cho nhân viên làm ở P7 (nếu công ty dùng Workspace) | Người dùng không phải đổi thói quen khi pilot | Duyệt |
| D5 | Phạm vi pilot | Lead → Cơ hội → Báo giá → Đơn/Hợp đồng → Dự án/Việc → Thu tiền đơn hàng. Phí định kỳ, công nợ tháng, KPI, báo cáo thuế, Zalo để P7 | Luồng bán hàng khép kín, ít phụ thuộc công thức phức tạp | Duyệt |
| D6 ★ | 5 người pilot | 2 nhân viên sales/pháp lý, 1 Trưởng nhóm, 1 Quản lý, 1 Admin (chỉ ghi vai trò ở đây, không ghi tên) | Đủ để kiểm tra phân quyền theo cây quản lý | Duyệt cơ cấu vai trò – người cụ thể chọn trước P5 |
| D7 ★ | Dữ liệu dùng khi pilot | Staging dùng dữ liệu đã ẩn danh + khách thử do nhóm pilot tự tạo. Không dùng dữ liệu thật cho đến khi có backup và rollback đã diễn tập | Thỏa ràng buộc không dùng dữ liệu khách thật | Duyệt |
| D8 | Chạy song song | Hệ thống cũ là nguồn dữ liệu chính cho đến khi chuyển hẳn từng module; không đồng bộ hai chiều. Với khoảng 12 nghìn dòng, mỗi lần chuyển hẳn = đóng băng ghi + chuyển lại toàn bộ trong vài phút | Đơn giản, ít rủi ro lệch dữ liệu | Duyệt |
| D9 | Mobile cho ai | v1 chỉ cho nhân viên; khách và nhà cung cấp dùng web responsive | Giảm phạm vi; cổng khách hiện dùng ít | Duyệt |
| D10 | Lỗ hổng bảo mật ở hệ thống cũ (mục 1.7) | Không sửa code cũ trong dự án này. Bạn tự kiểm tra ngay: (1) tài khoản `admin` đã đổi mật khẩu mặc định chưa; (2) các file zip đã chia sẻ "bất kỳ ai có link" | Hai điểm này có thể đang lộ dữ liệu | Duyệt |
| D11 | Mức truy cập Sheet cho các phiên sau | **Đã làm**: đọc tên tab, tiêu đề, số dòng (xem headers-diff.md). Tiếp theo: cho phép xuất nội dung các bảng **cấu hình** CH_* (không phải dữ liệu khách) để xác minh V6, V7 | Cần cho phân quyền và quy tắc giá | Duyệt |
| D12 | `SECRET_KEY` và TaiKhoanKH | Chỉ có 3 dòng TaiKhoanKH: chuyển ở P7 trong một phiên riêng; khóa mới lưu trong secret manager. Bạn xác nhận đã có bản sao `SECRET_KEY` (menu "Sao lưu khóa mã hóa") | Mất khóa thì không giải mã được | Duyệt – chờ xác nhận đã sao lưu SECRET_KEY |
| D13 | Zalo | Hệ thống mới dùng webhook thay cho polling. Giữ OA hiện tại; người giữ quyền quản trị OA cần cấp quyền app khi làm P7 | Bớt tải, phản hồi nhanh hơn | Duyệt |
| D14 ★ | Repo và review | GitHub private `dnl-crm`; bạn là người duyệt và merge mọi PR | Kiểm soát thay đổi | Duyệt – đã tạo repo |
| D15 ★ | Tiến độ và ngân sách | Khoảng 10–14 tuần đến hết pilot và mobile v1. Ngân sách gồm: VM + storage (vài chục USD/tháng), Apple Developer (99 USD/năm) và Google Play (25 USD một lần) nếu phát hành mobile, chi phí Claude | Cần để chia sprint | Duyệt |

## Câu hỏi mở cho chủ dự án
1. Công ty dùng Google Workspace hay Gmail cá nhân để chạy app hiện tại? (ảnh hưởng D4, quota email, quyền Drive)
2. Có đang dùng "web nhanh" (`DiaChiAppNhanh`) và plugin WordPress "DNL Connector" không? (V9)
3. Các sheet lưu trữ `*_LT` có bị ẩn không? (xem headers-diff.md)
