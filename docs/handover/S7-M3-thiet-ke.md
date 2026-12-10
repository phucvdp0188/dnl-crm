# S7-M3 – Thiết kế tích hợp email, Zalo OA, WordPress (2026-12-10, model Opus 5.5, effort medium)

## Mục tiêu

Thiết kế module 3 của P7 (`KE_HOACH_DNL_CRM.md` mục 4): email (SMTP), Zalo adapter, WordPress (giữ giao thức HMAC của `Web.js`).
Chỉ viết tài liệu: không sửa mã, không cài thư viện, không chạy build, test hay Docker (hai phiên khác đang chạy test nặng trên cùng máy).
Mã cũ `E:\Home_PC\DNL_CRM_v1` chỉ đọc; không chạy `clasp`; không mở dữ liệu khách.

## Đã làm (kèm đường dẫn file / PR)

| File                                                                         | Nội dung                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`docs/legacy-map-tich-hop.md`](../legacy-map-tich-hop.md)                   | Bản đồ quy tắc cũ có mã (W1–W52 website, E1–E39 email, Z1–Z86 Zalo), nguồn `File.js:hàm`, số dòng các bảng, rủi ro R1–R12, câu hỏi còn mở. Không chép khóa, token, App ID, OA ID hay địa chỉ nào                                   |
| [`docs/adr/ADR-010-tich-hop-email-zalo-web.md`](../adr/ADR-010-tich-hop-email-zalo-web.md) | **Đề xuất**: outbox chung `sys.tin_di` + vòng nền trong API (thử lại có lùi, "nhiều nhất một lần", dự trữ hạn mức), cổng `EmailSender`/`ZaloClient`, bộ chọn kênh thuần trong `@dnl/domain`, token Zalo AES-256-GCM + làm mới đơn luồng bằng advisory lock, OAuth PKCE, webhook + đối soát, WordPress giữ nguyên giao thức và thông điệp, hộp thư giả và hàng rào theo môi trường, tên biến môi trường, route và quyền |
| [`docs/s07-m3-ke-hoach.md`](../s07-m3-ke-hoach.md)                           | 22 quyết định cần chốt kèm khuyến nghị (Q1–Q22), 9 lát (a, x, b–h) với package, model, phụ thuộc, đường găng; phần chạm bảo mật; song song với S7-M2/S7-CN; thứ tự chuyển hẳn từng phần và rollback; nghiệm thu; rủi ro; ngoài phạm vi |
| `docs/legacy-map.md` mục 6                                                   | Thêm một dòng trỏ sang `legacy-map-tich-hop.md`                                                                                                                                                                                  |

Kiểm tra trích dẫn: 26 trích dẫn dạng `File.js:hàm` và mọi tên hàm cũ trong `legacy-map-tich-hop.md` đã đối chiếu bằng script với định
nghĩa `function …` trong mã cũ: **không thiếu hàm nào**. Số dòng trích (ví dụ `Tasks.js` 423–432) lấy từ `grep` cùng ngày.

PR: chỉ gồm tài liệu, nhánh `s07-m3-thiet-ke`, **không merge** (chủ dự án duyệt).

## Chưa làm / để lại (lý do)

- Không viết golden test riêng: module này không có công thức tiền; quy tắc thuần (chọn kênh, đoán dịch vụ, mẫu email) được kiểm bằng vector
  viết tay từ mã cũ ở lát x (kế hoạch mục 3).
- Chưa cập nhật `api-mapping.md`, `migration-mapping.md`: tên route và bảng mới chỉ là đề xuất trong ADR-010; lát b–f cập nhật khi làm.
- Chưa sửa `verification-status.md`: V9, V10 vẫn ⚠ (cần chủ dự án trả lời, xem câu hỏi dưới).
- Công thức chữ ký webhook Zalo **cố ý không ghi** trong ADR: phải đọc tài liệu chính thức của Zalo ở lát d.

## Quyết định phát sinh (→ ADR nào)

- ADR-010 (đề xuất, chờ duyệt). Các điểm cần chốt: `s07-m3-ke-hoach.md` mục 1, **Q1 (SMTP) và Q4 (hộp thư giả) chốt trước** để làm lát a.
- Tách **lát a (SMTP)** khỏi hàng đợi: `SmtpEmailSender` + hàng rào + đếm hạn mức bằng Redis, không đổi schema hay contracts, để module
  công nợ bật nhắc nợ sớm. Hàng đợi `sys.tin_di` đến ở lát b và thay đường "gửi sau commit" của `nhac-no`.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

Chỉ tài liệu; `docs/` nằm trong `.prettierignore`. Đọc lại ba file mới; kiểm liên kết tương đối mở được trên GitHub.
Kiểm lại trích dẫn (Git Bash, chỉ đọc mã cũ):

```bash
L=/e/Home_PC/DNL_CRM_v1
for c in $(grep -ohE "[A-Z][A-Za-z]+\.js:[a-z][A-Za-z0-9_]+" docs/legacy-map-tich-hop.md docs/adr/ADR-010-tich-hop-email-zalo-web.md docs/s07-m3-ke-hoach.md | sort -u); do
  grep -qE "^function ${c##*:}\b|^var ${c##*:}\b" "$L/${c%%:*}" || echo "THIEU $c"; done
```

Mong đợi: không in dòng nào.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **V9**: plugin "DNL Connector" có đang chạy không, website ở đâu, ai quản trị WordPress, **plugin có ô đổi URL đích không**? Nếu không đổi
   được URL thì "plugin không phải đổi" không giữ được – cần biết trước lát c.
2. **V10**: mẫu ZNS đã được Zalo duyệt chưa, giá mỗi tin; ai giữ quyền quản trị OA và App (cần ở lát d và lúc chuyển hẳn); có tạo được **OA thử
   nghiệm** cho staging không.
3. Số email gửi khách ở ngày cao điểm (để chọn gói Resend miễn phí hay Pro).
4. Rủi ro lớn nhất khi chuyển hẳn: hai hệ cùng làm mới **một** refresh token Zalo → một bên mất kết nối. Đã ghi thứ tự bắt buộc ở kế hoạch
   mục 2.4. Staging **không bao giờ** nối OA thật khi hệ cũ còn chạy.
5. Nghị định 13/2023 (Q22): email đi qua nhà cung cấp nước ngoài – cần ý kiến pháp lý trước khi gửi khách thật (không chặn việc làm mã).
6. Nợ có chủ đích ở lát a: tiến trình chết sau commit và trước khi gửi → `nhac_no` kẹt "Đang gửi" (không gửi đôi). Lát b xóa nợ này.

## Phiên kế tiếp nên bắt đầu bằng

1. Chủ dự án chốt Q1, Q4 (có thể chốt hết mục 1 một lần) và duyệt ADR-010.
2. **S7-M3 lát a – SMTP** (Sonnet 5.5 high, review Opus phần hàng rào), ngay khi phiên API đang mở của S7-M2 đã merge: đọc ADR-010 mục 3.2,
   6, 7 và `huong-dan-tai-khoan-ha-tang.md` mục 4; cài `nodemailer`; viết `SmtpEmailSender`, biến môi trường, hàng rào, Mailpit, lệnh
   `email:thu`; truyền cổng vào `jobs:daily`. Song song được (khác package): **lát x – domain thuần** nếu không phiên nào đang sửa
   `packages/domain`.
3. Chủ dự án làm song song: tài khoản Resend + DNS tên miền con (`huong-dan-tai-khoan-ha-tang.md` mục 4), trả lời V9, V10.
