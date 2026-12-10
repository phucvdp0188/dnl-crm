# S8 – Hướng dẫn tài khoản hạ tầng (2026-12-10, model Sonnet 5.5)

## Mục tiêu

Hướng dẫn chủ dự án tự tạo tài khoản Sentry, Expo EAS, Firebase/FCM và email gửi. Chỉ tài liệu, không sửa mã.

## Đã làm

Nhánh `s08-huong-dan-ha-tang`, PR vào `main` (chủ dự án duyệt và merge).

- `docs/huong-dan-tai-khoan-ha-tang.md`: thứ tự làm, từng bước, biến cần điền, cách kiểm tra, bảo mật, giá và nguồn
  (tra ngày 10/12/2026).

## Chưa làm / để lại (lý do)

- Chưa tạo tài khoản nào, chưa chạy lệnh nào trên VPS hay Expo: việc của chủ dự án. Lệnh gửi tin thử Sentry và thư thử
  `curl` chưa được chạy.
- Việc mã còn thiếu cho mobile push và SMTP: mục 6 của tài liệu.
- Không đọc được trang chính thức của Brevo và giới hạn SMTP Google Workspace nên không so sánh.

## Quyết định phát sinh (→ ADR nào)

Chưa có. Khuyến nghị đang chờ chủ dự án: Sentry vùng EU, Resend cho email, package Android `vn.dnl.crm`.

## Cách kiểm tra

Đọc tài liệu; danh sách đánh dấu ở mục 5. Không có thay đổi mã, contracts hay migration.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Giả định: chỉ Android; gửi thư từ tên miền công ty sửa được DNS; dưới vài nghìn thư mỗi tháng.
- Resend miễn phí giới hạn 100 thư/ngày: cần số khách bị nhắc nợ trong ngày cao điểm.
- `.gitignore` chưa chặn `google-services.json` và khóa service account.

## Phiên kế tiếp nên bắt đầu bằng

Đọc tài liệu trên. Chủ dự án làm mục 0 và 1; sau đó một phiên mobile làm mục 6, một phiên API nối SMTP.
