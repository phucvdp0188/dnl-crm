# S6i-push – API gửi push Expo và dọn token chết (2026-12-09, model Sonnet 5.5, effort medium)

## Mục tiêu

Gửi push Expo thật khi có thông báo cho nhân viên, và dọn token push chết. Chỉ sửa `apps/api` và tài liệu; `packages/contracts` không đổi
(không có endpoint mới, `pnpm generate` không diff). Mặc định tắt.

## Đã làm

Nhánh `s06i-api-push-expo`, PR vào `main` (chủ dự án duyệt và merge).

1. **Hàng đợi trên `sys.thong_bao`**: cột `push_trang_thai` (`cho` → `da_gui` | `bo_qua` | `loi`), `push_so_lan`, `push_lan_cuoi`; migration
   `0010_married_jetstream.sql` (đặt mọi dòng cũ là `bo_qua` để bật push không bắn lại thông báo cũ; chỉ mục từng phần cho `cho`).
   Tạo thông báo (`guiThongBao`) không đổi nên không bao giờ hỏng vì Expo.
2. **Gửi nền** (`notifications/push-sender.service.ts`, `expo-client.ts`): `setInterval` 15 giây trong API khi `PUSH_EXPO_ENABLED=true` (tắt ở
   `NODE_ENV=test`). Mỗi vòng gồm 3 giai đoạn: (1) giao dịch ngắn chọn tối đa 200 thông báo `for update skip locked`, tăng `push_so_lan` và đặt `push_lan_cuoi` ngay (tính là đã thử, nên tiến trình chết giữa chừng không gửi lặp vô hạn); (2) gọi Expo ngoài giao dịch, lô ≤ 100, `fetch` Node 22 timeout 10 giây; (3) giao dịch ngắn ghi kết quả và xóa token chết. 429, 5xx, lỗi mạng: thử lại sau 30 giây, 2 phút, tối đa 3 lần rồi `loi`. 4xx hoặc phản hồi sai: `loi` ngay. Người không có token: `bo_qua`. `DeviceNotRegistered` xóa đúng token; mọi token chết thì `bo_qua`.
   phải dạng `loại/uuid`. Log chỉ có số đếm và mã ngắn (`http_503`, `mang`), không token, không nội dung phản hồi. Không gọi Sentry riêng.
4. **Cấu hình** (`config/env.ts`, `.env.example`, `.env.staging.example`): `PUSH_EXPO_ENABLED` (mặc định false), `PUSH_EXPO_URL`,
   `PUSH_EXPO_ACCESS_TOKEN`, `PUSH_LOAI` (mặc định `cv,buoc,ch`), `PUSH_YEN_LANG` (mặc định `21:00-07:00` giờ Việt Nam, rỗng = tắt). Runbook mục 15.
5. **Dọn token**: `revokeAllForUser` (đổi/đặt lại mật khẩu, khóa tài khoản), thu hồi `user_inactive` ở `rotate` và CLI `reset-password` xóa mọi
   push token của người đó. `jobs:daily` xóa token `last_seen_at` quá 90 ngày và đóng thông báo `cho` quá 24 giờ (kết quả thêm
   `push_token_het_han`, `push_dong_qua_han`).

Test: `src/notifications/expo-client.test.ts`, `test/push-sender.int.test.ts` (Expo giả, không ra mạng), ca mới ở `src/config/env.test.ts`,
sửa kỳ vọng ở `test/ops.int.test.ts`.

## Chưa làm / để lại (lý do)

- **Receipt Expo** (`getReceipts`): `DeviceNotRegistered` của FCM thường chỉ xuất hiện ở receipt, chưa xử lý. Job dọn theo `last_seen_at` che phần này.
  Làm khi có dev build để thử thật.
- Tắt push theo từng người, đếm badge.
- Chưa thử với Expo thật hay thiết bị thật (cần dev build, FCM, `eas init`, ngoài phạm vi và chạm Google).
- Đăng xuất thường vẫn dựa vào `DELETE /v1/me/push-tokens` của mobile (refresh token không gắn với thiết bị).

## Quyết định phát sinh (→ ADR nào)

Chủ dự án chọn: nhóm push tối thiểu giao việc + đến lượt + nhắc hẹn; gửi ngay, giờ yên lặng 21:00–07:00. Không cần ADR mới.

## Cách kiểm tra

```powershell
pnpm db:up
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int
pnpm generate   # không diff
```

Kết quả phiên này: lint, format, typecheck sạch; `@dnl/api` test 148 qua; `test:int` 485 qua; `generate` không diff; `db:generate` báo không còn thay đổi.
Bật thật: xem `docs/runbook-staging.md` mục 15.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Gửi là at-least-once: nếu Expo đã nhận mà tiến trình chết trước giai đoạn 3 thì tin có thể gửi lại (tối đa 3 lần thử).
- Một thông báo có nhiều token: nếu một token gửi được và token kia lỗi tạm thời thì token lỗi không được thử lại (thông báo đã `da_gui`).
- Đổi mật khẩu, khóa tài khoản xóa token mọi thiết bị của người đó; mobile đăng ký lại ở lần mở app sau.
- Dọn push trong `jobs:daily` bọc try/catch: lỗi chỉ ghi stderr, không làm job thất bại.
- Nhắc hẹn 06:00 của `jobs:daily` đến lúc 07:00 do giờ yên lặng; đổi `PUSH_YEN_LANG` nếu muốn khác.
- Khi nào bật `PUSH_EXPO_ENABLED` trên staging? Cần dev build, FCM, `eas init` (xem S6h).
- Cài `pnpm i` trong worktree mất khoảng 29 phút trên máy này; không liên quan mã.

## Phiên kế tiếp nên bắt đầu bằng

Khi có dev build: bật push trên staging với dữ liệu giả, thử đăng ký token và nhận tin; làm kiểm tra receipt; mobile điều hướng theo `data.link`.
