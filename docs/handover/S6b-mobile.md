# S6b-mobile – Ghi dữ liệu, hàng đợi offline, cache đọc (2026-12-09, model Sonnet 5.5, effort high)

## Mục tiêu

Cho mobile ghi dữ liệu theo quyền nhân viên, chịu mất mạng mà không mất và không trùng bản ghi, đọc được dữ liệu cũ
khi offline. Chỉ sửa `apps/mobile`, `pnpm-lock.yaml` (thêm `expo-file-system`, đã có sẵn trong lockfile qua `expo`) và tài liệu.
Không đụng api, contracts, domain, web. Theo plan đã duyệt, **lát 4 (push phía thiết bị) và lát 5 (Sentry mobile) chưa làm**
(xem "Chưa làm").

## Đã làm

Nhánh `claude/s06b-mobile-ghi-a2721c`, PR vào `main` (chủ dự án duyệt và merge).

1. **Ghi trực tuyến** (endpoint đã có sẵn trong contracts, không cần API mới): đánh dấu đã đọc thông báo và "đọc tất cả";
   đổi trạng thái việc (`:move-status`, If-Match = `version` của bản đang xem); tick checklist; ghi hoạt động cơ hội;
   đổi giai đoạn (thua bắt buộc lý do). Nút chỉ hiện khi có `CV_SUA` / `CO_HOI`. Lỗi máy chủ hiện nguyên câu tiếng Việt.
2. **Hàng đợi ghi bền** (`src/lib/hang-doi.ts`, thuần, kho và hàm gửi được tiêm vào):
   - Mọi thao tác ghi được lưu xuống file (`dnl-hang-doi.json`) **trước** khi gửi.
   - `Idempotency-Key` sinh một lần lúc xếp hàng, giữ qua mọi lần gửi lại và qua khởi động lại app.
   - Gửi tuần tự. Mất mạng, 5xx, 408, 429, hay 401 còn lại sau khi làm mới (hết phiên) → giữ mục, dừng, thử lại
     (5s, 15s, 45s … tối đa 5 phút, và khi app về foreground, và khi có phiên). Không gửi mục sau khi mục trước chưa tới.
   - Lần gửi **đầu** bị từ chối ngay khi người dùng đang xem (422, 409…) → báo tại chỗ, không giữ lại, làm mới dữ liệu.
   - Bị từ chối khi gửi nền → giữ ở trạng thái `loi` / `xung_dot` (409, 428), xem ở màn "Chờ đồng bộ" (`app/dong-bo.tsx`):
     "Áp lại" (gửi lại cùng key, lấy `version` mới nhất) hoặc "Bỏ" (có hỏi lại). Không tự ghi đè, không xóa im lặng.
   - Mục thành công trả `version` mới → các mục chờ sau đó trên cùng việc dùng số mới, nên "tick rồi đổi trạng thái" khi
     offline không tự gây 409.
   - Không lưu được xuống máy thì **từ chối** thao tác, không giả vờ đã nhận. Mục của người khác trên cùng máy nằm yên, không gửi.
   - Hiển thị: dải "N thay đổi chờ đồng bộ" ở đầu mọi danh sách, chi tiết và tab Tôi; trên màn việc, tick và trạng thái chờ
     được áp trước (`cho-dong-bo.ts`); thông báo chờ đọc hiện là đã đọc.
   - Đăng xuất khi còn mục chờ: hỏi xác nhận, đồng ý thì xóa mục của người đó.
3. **Cache đọc offline** (`cache-offline.ts`, thuần): lưu truy vấn thành công của nhóm `viec`, `co-hoi`, `khach`, `thong-bao`
   xuống `dnl-cache.json`, gắn với `user_id`, hết hạn 7 ngày, xóa khi về khách (đăng xuất hay hết phiên). Không lưu thao tác ghi.
   Chi tiết có dữ liệu cũ mà làm mới lỗi thì vẫn hiện dữ liệu kèm dải "Không cập nhật được, dữ liệu lúc …" (trước đây thay cả màn hình bằng lỗi).
4. **Mở app khi mất mạng** (`phien.ts`, `KhoMe`): hồ sơ người dùng lưu ở `dnl-me.json`; mở app mất mạng/5xx mà còn hồ sơ nhân viên
   (không bị buộc đổi mật khẩu) thì vào app không có access token, yêu cầu đầu bị 401 sẽ tự làm mới phiên khi có mạng. Không có hồ sơ thì vẫn
   là màn "Thử lại" như S6a. 401/403 khi làm mới xóa cả hồ sơ.
5. **Test**: 94 test Vitest (phần mới: hàng đợi gồm replay cùng key, khởi động lại giữa chừng, 409/428, áp lại, nhiều người dùng; cache; phân loại
   trả lời máy chủ; phiên offline). Kịch bản Maestro `.maestro/ghi-offline.yaml` (tắt mạng → ghi → bật mạng).

## Chưa làm / để lại (lý do)

- **Lát 4, push phía thiết bị** (nhận, chạm điều hướng, kênh Android): **API chưa gửi push** (`apps/api/src/notifications` chỉ lưu thông báo),
  và cần dev build + FCM + `extra.eas.projectId` (câu hỏi S6h chưa có trả lời). Không kiểm được trên Expo Go.
- **Lát 5, Sentry mobile**: cần config plugin + `metro.config.js` (`getSentryExpoConfig`) và dev build để chứng minh chạy. Khi làm: dùng
  `an_du_lieu_su_kien` và `SENTRY_DATA_COLLECTION` từ `@dnl/domain`, tắt body/header/Session Replay, tắt khi không có DSN.
- Thu tiền và chụp ảnh chứng từ (presigned URL): cần endpoint mới ở API, ngoài S6b mobile.
- `GET /v1/sync?since=`: không có; cache đọc chỉ là bản chụp các truy vấn đã mở, không đồng bộ chủ động.
- Không phát hiện mạng bằng NetInfo (tránh thêm phụ thuộc): dựa vào lỗi gửi, hẹn giờ thử lại và sự kiện foreground. Sau khi bật lại mạng có thể
  chờ tới vài chục giây (hoặc bấm "Gửi lại ngay" ở màn Chờ đồng bộ).

## Phần cần phiên API (không sửa ở đây)

1. Gửi push thật từ `sys.push_token` khi tạo thông báo; xử lý `DeviceNotRegistered`; payload không chứa dữ liệu khách; cần quyết định lịch gửi.
2. Dọn token chết (xóa khi thu hồi refresh token, hoặc job theo `last_seen_at`) — đã nêu ở S6h.

## Đã chạy

`pnpm lint`, `pnpm format:check`, `pnpm --filter @dnl/mobile typecheck`, `pnpm --filter @dnl/mobile test` (94/94) xanh;
`expo export --platform android` tạo bundle `.hbc`. **Chưa chạy**: `pnpm test:int`, `pnpm e2e` (không đụng api/web), Maestro (máy không có), Expo Go / emulator / thiết bị thật.

## Cách kiểm tra tay (chủ dự án, dữ liệu giả, Expo Go)

```powershell
pnpm i
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test
pnpm db:up
pnpm --filter @dnl/api db:migrate; pnpm --filter @dnl/api db:seed
pnpm dev
pnpm --filter @dnl/mobile dev:mobile
```

Cần tài khoản nhân viên có `CV_SUA` và `CO_HOI` (Admin dữ liệu giả có), có việc giao cho tài khoản đó và vài cơ hội.

1. Trực tuyến: tick checklist, đổi trạng thái việc, ghi hoạt động, đổi giai đoạn (thử Thua không lý do → bị chặn), chạm thông báo chưa đọc.
2. Mất mạng: tắt API (hoặc chế độ máy bay), ghi 3 thao tác → dải "3 thay đổi chờ đồng bộ", tick hiện ngay. Bật lại, bấm "Gửi lại ngay" (hoặc chờ) → đúng 3 bản ghi trên web, không trùng.
3. Đóng hẳn app khi còn mục chờ, mở lại (vẫn offline rồi bật mạng) → mục vẫn còn và được gửi.
4. Xung đột: mở việc trên mobile, đổi trạng thái việc đó trên web, rồi đổi trên mobile → báo xung đột, dữ liệu tải lại, không bị ghi đè. Offline rồi gây xung đột → mục ở màn Chờ đồng bộ, thử "Áp lại" và "Bỏ".
5. Mở app khi API tắt (đã từng đăng nhập) → vào được, thấy dữ liệu cũ kèm dải "Không cập nhật được".
6. Đăng xuất khi còn mục chờ → hỏi xác nhận; sau đăng xuất, đăng nhập người khác không thấy dữ liệu người trước.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- **Chưa thử trên thiết bị thật**; cách gọi `File` của `expo-file-system` (API mới SDK 58) chỉ được typecheck và bundle xác nhận, chưa chạy.
- Dữ liệu khách nằm trong `dnl-cache.json` và `dnl-hang-doi.json` ở thư mục tài liệu của app (không mã hóa ngoài sandbox của hệ điều hành). Chấp nhận cho pilot 5 người? Nếu cần mã hóa, phải đổi kho.
- Mục của người dùng khác (phiên hết hạn rồi người khác đăng nhập cùng máy) nằm yên trong file cho tới khi chính người đó đăng nhập lại hoặc đăng xuất có xác nhận.
- Idempotency-Key ở máy chủ dọn sau 24 giờ: mục kẹt hơn 24 giờ rồi gửi lại có thể tạo bản ghi nếu lần trước thực ra đã thành công mà mất phản hồi. Hiếm; cân nhắc ghi chú hạn này cho người dùng.
- Câu hỏi: đồng ý chia PR (lát 1–3 này, lát 4–5 sau khi có dev build/FCM/`eas init`)? Mở phiên API riêng cho gửi push và dọn token?

## Phiên kế tiếp nên bắt đầu bằng

Chủ dự án chạy các kịch bản trên và báo lỗi. Rồi (a) phiên API: gửi push thật + dọn token; (b) khi có dev build, FCM, `eas init`: lát 4 (nhận push) và lát 5 (Sentry mobile).
