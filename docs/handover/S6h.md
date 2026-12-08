# S6h – Mobile: phân trang Cơ hội và đăng ký push token (2026-12-08, model Sonnet 5.5, effort medium)

## Mục tiêu

Dùng hai thay đổi của S6b-api ở mobile: `limit`/`cursor` cho tab Cơ hội, và `POST`/`DELETE /v1/me/push-tokens`.
Chỉ sửa `apps/mobile`, `pnpm-lock.yaml` (thêm `expo-notifications`) và tài liệu. Không đụng contracts, api, web, domain.
Chưa gửi push thật; không ghi dữ liệu, không offline.

## Đã làm

Nhánh `s06h-mobile-phan-trang-push`, PR vào `main` (chủ dự án duyệt và merge).

1. **Tab Cơ hội phân trang** (`app/(tabs)/co-hoi.tsx`): `useDanhSachCursor`, `limit: 30`, `cursor`. Vẫn nhóm theo giai đoạn
   (`nhomTheoGiaiDoan`) trên các dòng đã tải; tiêu đề nhóm dùng `tong` của trang đầu (tính trên toàn tập). `gopTrangCoHoi`
   (`src/lib/co-hoi.ts`) nối trang và bỏ dòng trùng (cursor là offset, cơ hội mới chen vào có thể lệch một dòng). Giữ công tắc
   "chỉ của tôi" và dải lỗi. Không thêm ô tìm kiếm cho Cơ hội (S6a không có; ô tìm kiếm nằm ở tab Khách; chủ dự án chốt không thêm).
2. **`DanhSach` dùng chung** (`src/ui/khung.tsx`, cả tab Khách): tải khi cuộn **và** nút "Tải thêm" kèm "Đã tải X / tổng";
   lỗi khi tải trang kế **không mất dữ liệu đã tải** (TanStack giữ `data`), hiện dải lỗi ở đầu, "Thử lại" chỉ tải lại trang kế
   (`hanhDongThuLai`), và không tự tải lại liên tục khi đang lỗi (`nenTuTaiThem`, trước đó `onEndReached` sẽ lặp). Logic ở
   `src/lib/phan-trang.ts`.
3. **Push token** (`src/lib/push.ts` thuần, `src/lib/push-native.ts` nối `expo-notifications`): sau khi vào tab
   (nhân viên, đã đổi mật khẩu) và mỗi lần mở app có phiên, xin quyền, lấy token Expo, `POST`. Từ chối quyền, thiếu `projectId`,
   Expo Go hay lỗi mạng đều bị bỏ qua im lặng, app dùng bình thường. Nút Đăng xuất gọi `DELETE ?token=` (chờ tối đa 3 giây,
   nuốt mọi lỗi) rồi mới đăng xuất, nên mất mạng không chặn đăng xuất. Token chỉ ở bộ nhớ, không `console.*`, không vào
   thông điệp lỗi hay query key. Plugin `expo-notifications` thêm vào `app.json`.

## Chưa làm / để lại (lý do)

- **Sentry mobile: bỏ khỏi phiên này.** `@sentry/react-native` cần config plugin trong `app.json`, bọc `metro.config.js`
  (`getSentryExpoConfig`, đụng cấu hình Metro của monorepo) và phần native để bắt crash; plugin không chạy trong Expo Go nên
  không chứng minh được nó hoạt động nếu không có dev build. Khi có dev build: dùng lại `SENTRY_DATA_COLLECTION` và
  `an_du_lieu_su_kien` từ `@dnl/domain` cho `beforeSend`/`beforeBreadcrumb`, tắt thu body/header, tắt Session Replay.
- **Push chưa thử được trên Expo Go Android** (từ SDK 53 Expo Go Android không hỗ trợ push từ xa). Cần dev build,
  FCM (`google-services.json`, Firebase) và `extra.eas.projectId` (`eas init`, tài khoản Expo). Ngoài phạm vi và chạm Google
  (CLAUDE.md), nên chủ dự án quyết. Ở Expo Go code rơi vào nhánh "không có token, bỏ qua".
- Chưa chạy Maestro (máy không có `maestro`); chưa thêm kịch bản mới.
- Không gửi push thật; không ghi dữ liệu; không offline (S6b đầy đủ, sau pilot).

## Chưa thử trên thiết bị thật

- Tải thêm Cơ hội trên điện thoại (cuộn, nút "Tải thêm", tắt API giữa chừng rồi "Thử lại", kéo làm mới).
  Cần dữ liệu giả hơn 30 cơ hội trong phạm vi của tài khoản.
- Hộp xin quyền thông báo, đăng ký và hủy token (cần dev build + FCM + projectId).
- Đăng xuất khi mất mạng (kỳ vọng: đăng xuất ngay sau tối đa 3 giây).

## Quyết định phát sinh

Không có ADR mới. Giữ nhóm theo giai đoạn dù API sắp theo ngày hẹn: khi tải thêm, dòng mới chèn vào các nhóm đã hiện
nên nội dung có thể dịch chuyển (chủ dự án chọn phương án này).

## Cách kiểm tra

```powershell
pnpm i
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test
pnpm --filter @dnl/mobile exec expo export --platform android --output-dir $env:TEMP\mobile-export
```

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Câu hỏi cho phiên API (không sửa contracts ở phiên này): hết phiên do 401/403 hoặc gỡ app không gọi được `DELETE`,
  nên token cũ nằm ở `sys.push_token` đến khi bị thay thế hoặc đẩy khỏi giới hạn 20 token. Đề xuất: xóa token của thiết bị
  khi thu hồi refresh token, hoặc job dọn token lâu không `last_seen_at`.
- Câu hỏi cho chủ dự án: có đồng ý tạo Firebase/FCM và `eas init` cho dev build không (cần cho cả push lẫn Sentry native)?
- Mỗi lần mở app mobile gọi `POST` một lần (cập nhật `last_seen_at`); chấp nhận được với số nhân viên pilot.

## Phiên kế tiếp nên bắt đầu bằng

Chủ dự án chạy thử tab Cơ hội trên Expo Go với dữ liệu giả đủ lớn. Khi có dev build: thử đăng ký token, thêm Sentry mobile,
rồi phiên gửi push thật (cần quyết định lịch gửi).
