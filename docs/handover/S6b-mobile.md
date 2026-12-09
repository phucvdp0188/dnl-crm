# S6b-mobile – Ghi dữ liệu, hàng đợi offline, cache đọc (2026-12-09, model Sonnet 5.5, effort high)

## Mục tiêu

Cho mobile ghi dữ liệu theo quyền nhân viên, chịu mất mạng mà không mất và không trùng bản ghi, đọc được dữ liệu cũ
khi offline. Chỉ sửa `apps/mobile`, `pnpm-lock.yaml` (thêm `expo-file-system`, đã có sẵn trong lockfile qua `expo`) và tài liệu.
Không đụng api, contracts, domain, web. Theo plan đã duyệt, lát 4 (push phía thiết bị) và lát 5 (Sentry mobile) làm sau, xem mục "Lát 4 và 5".

## Đã làm

Nhánh `claude/s06b-mobile-ghi-a2721c` (PR #32, đã merge); bản sửa sau review ở nhánh `s06b2-mobile-bao-mat-offline`, PR vào `main` (chủ dự án duyệt và merge).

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
   xuống `dnl-cache.json`, gắn với `user_id`, hết hạn **24 giờ** (giảm từ 7 ngày sau review: dữ liệu khách không nên nằm lâu trên máy), xóa khi về khách (đăng xuất hay hết phiên). Ghi và xóa đi qua một chuỗi tuần tự: xóa chờ lần ghi đang bay, ghi xếp hàng sau đăng xuất thấy không còn người dùng nên không ghi. Không lưu thao tác ghi.
   Chi tiết có dữ liệu cũ mà làm mới lỗi thì vẫn hiện dữ liệu kèm dải "Không cập nhật được, dữ liệu lúc …" (trước đây thay cả màn hình bằng lỗi).
4. **Mở app khi mất mạng** (`phien.ts`, `KhoMe`): hồ sơ người dùng lưu ở `dnl-me.json`; mở app mất mạng/5xx mà còn hồ sơ nhân viên
   (không bị buộc đổi mật khẩu) thì vào app không có access token, yêu cầu đầu bị 401 sẽ tự làm mới phiên khi có mạng. Không có hồ sơ thì vẫn
   là màn "Thử lại" như S6a. 401/403 khi làm mới xóa cả hồ sơ.
5. **Test**: 122 test Vitest (phần mới: hàng đợi gồm replay cùng key, khởi động lại giữa chừng, 409/428, áp lại, nhiều người dùng; cache; phân loại
   trả lời máy chủ; phiên offline). Kịch bản Maestro `.maestro/ghi-offline.yaml` (tắt mạng → ghi → bật mạng).

## Bổ sung sau review PR #32 (nhánh s06b2-mobile-bao-mat-offline)

- **Mã hóa file ở máy** (`ma-hoa.ts`, `luu-tru-native.ts`): cả ba file (`dnl-hang-doi.json`, `dnl-cache.json`, `dnl-me.json`) được mã hóa bằng
  XChaCha20-Poly1305 (`@noble/ciphers` 2.4.0, JS thuần, đã có trong lockfile; nonce ngẫu nhiên từ `expo-crypto`), khóa 32 byte sinh ngẫu nhiên một lần
  và giữ trong `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`: Keychain/Keystore, không theo bản sao lưu). Nên file nằm trong iCloud/iTunes/Android backup
  vẫn không đọc được. **Lý do chọn mã hóa thay vì "vùng không sao lưu"**: `expo-file-system` SDK 58 không có API đặt cờ loại khỏi sao lưu iOS
  (`NSURLIsExcludedFromBackupKey`) mà không viết module native; thư mục cache thì hệ điều hành có thể xóa bất kỳ lúc nào (mất hàng đợi chưa gửi, không chấp nhận được).
  Mất khóa (gỡ app, đổi máy) thì file đọc ra như rỗng. File cũ chưa mã hóa cũng đọc ra rỗng (chưa phát hành bản nào).
  Đánh đổi: JS thuần chậm hơn native, đủ cho cache cỡ vài MB; nếu cache lớn lên cần đo lại.
- **Về màn đăng nhập thì xóa hết** (`hang-doi-native.ts`): mọi lần về `khach` (đăng xuất, hết phiên 401/403, mở app không còn phiên) xóa toàn bộ hàng đợi sau khi nạp xong,
  như cache và hồ sơ. Mất mạng khi mở app không phải về `khach`, hàng đợi giữ nguyên. Hệ quả chấp nhận: thay đổi chưa gửi mà phiên hết hạn (30 ngày không dùng) sẽ mất.
- **Hạn nhớ Idempotency-Key** (`hang-doi.ts`): mỗi mục lưu `da_gui_luc` (xuống kho trước lần gửi đầu). Đã gửi mà chưa có phản hồi và quá 23 giờ (máy chủ nhớ key 24 giờ, chừa 1 giờ)
  thì **không tự gửi lại**, chuyển `can_xem` kèm cảnh báo có thể trùng; người dùng chọn "Gửi lại (có thể trùng)" hoặc "Bỏ" ở màn Chờ đồng bộ. Mục chưa từng gửi vẫn đi bình thường.
- **Lỗi lấy khóa ≠ không giải được** (`ma-hoa.ts`, `hang-doi.ts`): lỗi SecureStore khi lấy khóa được **ném ra**, không biến thành "kho trống". `nap()` lỗi thì hàng đợi vào trạng thái
  chưa sẵn sàng: mọi lần ghi bị từ chối (`khong_luu`, kể cả `xoaTatCa`), file không bị đè; native thử nạp lại theo lịch/khi về foreground. Chỉ nội dung thật sự không giải được (sai khóa, hỏng) mới đọc ra rỗng.
- **Khóa không bị sinh lại âm thầm** (`luu-tru-native.ts`): SecureStore ném lỗi → không sinh khóa mới. Không có khóa mà chưa có file mã hóa nào (lần chạy đầu) → sinh. Không có khóa mà vẫn có file mã hóa khác rỗng
  (khôi phục sao lưu sang máy khác, xóa Keystore; "file mã hóa" được nhận bằng định dạng base64 + byte phiên bản, nên file chưa mã hóa của #32 không bị nhầm) → dữ liệu cũ không đọc được nữa, cất các file mã hóa cũ sang `<tên>.mat-khoa` (không để lần ghi sau đè; còn khôi phục thủ công nếu khóa quay lại) rồi sinh khóa mới để app dùng tiếp **kèm cảnh báo** hiện cho người dùng (`DaiCanhBao`), không làm âm thầm.
- **`da_gui_luc` chỉ tính khi yêu cầu có thể đã tới máy chủ**: `fetch` ném tức thì (dưới 1,5 giây, tức đang offline) đánh dấu `chua_ra_may` và xóa `da_gui_luc`; mục tạo lúc offline lâu hơn 23 giờ vẫn tự gửi.
  Lỗi tức thì **không xóa** mốc của một lần gửi trước đã thật sự ra khỏi máy (timeout/5xx): chỉ trả về giá trị cũ, nên đồng hồ 23 giờ tính từ lần đầu có thể đã tới máy chủ. Heuristic dựa thời gian: lỗi ném chậm (hết giờ, ngắt kết nối) coi là có thể đã tới máy chủ. Rủi ro còn lại: kết nối bị ngắt rất nhanh sau khi đã gửi sẽ bị coi là chưa gửi (hiếm).
- **`can_xem` chặn các mục sau cùng đối tượng** (cùng việc, cùng cơ hội, hay nhóm thông báo) cho tới khi người dùng gửi lại hoặc bỏ mục đó, để giữ thứ tự ghi; mục của đối tượng khác vẫn đi.
- **Xóa hết khi hết phiên không còn im lặng**: sau khi xóa, hiện cảnh báo "N thay đổi chưa gửi đã bị xóa vì phiên hết hạn" ở màn đăng nhập và sau khi đăng nhập lại cho tới khi bấm "Đã hiểu" (chỉ ở bộ nhớ).
- **Rủi ro còn lại (làm sau):** đua giữa `nap()` đang chạy và `xepHang` đầu tiên: `luu()` chờ `dangNap` nhưng thao tác xếp hàng trước khi `nap()` được gọi thì chưa bị chặn. Native gọi `nap()` ngay khi mount nên khoảng hở rất ngắn; cần chặn cứng (từ chối ghi tới khi nạp xong) ở một PR sau.
- File dữ liệu của PR #32 (chưa mã hóa) đọc ra rỗng sau thay đổi này: #32 chưa phát hành bản nào nên không có dữ liệu thật bị bỏ.
- Nit: `xepHang` hoàn tác bằng lọc theo id (không khôi phục snapshot cũ); cache ghi/xóa tuần tự.
- Thêm phụ thuộc `@noble/ciphers` (2.4.0, đã có trong lockfile qua gói khác) và `expo-crypto` (~58.0.9).

## Lát 4 và 5 (nhánh s06b-push-sentry, 2026-12-09)

**Lát 4, push phía thiết bị.** Đăng ký/hủy token và kênh Android đã có từ S6h. Thêm:

- `push-dieu-huong.ts` (thuần, có test): `data` của push (`{loai, link}`, API S6i) → đích. Chỉ `tasks/<uuid>` mở `/viec/<id>`; link khác (quotes, orders, projects, contracts: mobile chưa có màn) hoặc sai dạng mở tab Thông báo; `data` không phải của app thì không điều hướng. Danh sách trắng, không ghép chuỗi payload vào đường dẫn.
- Bộ điều hướng giữ đích cho tới khi vào `tabs` (chưa đăng nhập hay đang buộc đổi mật khẩu thì không mở gì), mỗi thông báo xử lý một lần theo id, ra khỏi phiên thì bỏ đích chờ.
- `push-native.ts`: `setNotificationHandler` (banner + âm khi app mở, không badge), nghe nhận/chạm (app nền) và `getLastNotificationResponse` (app tắt hẳn), làm mới nhóm `thong-bao` khi có push. Payload không chứa dữ liệu khách; màn đích lấy dữ liệu qua API.
- Đăng xuất vẫn gọi `push.huy()` trước khi xóa phiên (S6h, tối đa 3 giây). Hết phiên 401 thì không hủy được (không còn xác thực); dựa vào dọn token của API (S6i: 90 ngày, đổi mật khẩu, khóa tài khoản).

**Lát 5, Sentry mobile.** `@sentry/react-native` 8.38.0; `metro.config.js` dùng `getSentryExpoConfig`; `theo-doi.ts` (thuần, có test) dựng cấu hình từ `EXPO_PUBLIC_SENTRY_DSN` (+ `_ENVIRONMENT`, `_RELEASE`): không DSN hợp lệ thì không khởi tạo gì; có thì `SENTRY_DATA_COLLECTION`, `sendDefaultPii=false`, tracing 0, không Session Replay, không ảnh chụp màn hình/view hierarchy, `beforeSend` và `beforeBreadcrumb` qua `an_du_lieu_su_kien`. `app.config.js` chỉ thêm plugin Sentry khi có `SENTRY_AUTH_TOKEN` (upload source map), nên export/CI không gọi mạng ngoài. Không `setUser`, không context/extra.

- Lưu ý: `dataCollection` do `@dnl/domain` định nghĩa theo SDK JS 11; chưa xác nhận SDK React Native 8.38.0 đọc tùy chọn này (cấu hình truyền qua `as never`). Lớp bảo vệ còn lại là `sendDefaultPii=false` và `beforeSend`; cần kiểm trên thiết bị rằng sự kiện không có header/body.

**Đã chạy:** lint, format:check, typecheck, test của `@dnl/mobile` (152 qua), `expo export --platform android` (bundle .hbc, không DSN). **Chưa chạy được (cần chủ dự án cung cấp):**

1. Tài khoản EAS, `eas init` (điền `extra.eas.projectId`), dev build Android.
2. FCM: Firebase project, `google-services.json` (ngoài git), tải khóa FCM v1 lên EAS. iOS cần thêm APNs/tài khoản Apple.
3. DSN dự án Sentry `dnl-mobile` (đặt `EXPO_PUBLIC_SENTRY_DSN` trong env của `eas.json` hoặc EAS secret; gắn lúc build); `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` nếu muốn source map.
4. Bật `PUSH_EXPO_ENABLED=true` trên staging (dữ liệu giả). Kịch bản: đăng nhập → giao việc cho tài khoản → nhận push khi app mở/nền/tắt → chạm mở đúng việc; chạm khi chưa đăng nhập không mở màn nào; đăng xuất → `sys.push_token` mất token; gây lỗi thử → Sentry nhận, không có header/body/email.

- Chưa làm: icon/màu thông báo mặc định (repo chưa có file ảnh); receipt Expo (phía API); điều hướng cho báo giá/đơn/dự án/hợp đồng (chưa có màn).

## Lát 6: dọn review PR #36 và công nợ khách (nhánh s06b-cong-no-doc, 2026-12-09)

Chỉ sửa `apps/mobile`. Không đụng api, contracts, domain, web.

- **Đích chờ của push gắn người dùng** (`push-dieu-huong.ts`): hết hạn sau 5 phút (`HAN_CHO_MS`); nếu lúc chạm đã biết người dùng thì chỉ phát cho đúng người đó; đăng xuất hoặc đổi người dùng thì xóa. Khi chạm lúc chưa đăng nhập (không biết người nhận, payload push không mang người nhận) chỉ dựa vào hạn 5 phút: người đăng nhập đầu tiên trong 5 phút nhận đích. Sửa kèm: `datSanSang(false)` lúc đang tải không còn xóa đích (trước đó khởi động nguội làm mất đích vì effect chạy sau lúc nhận).
- **Push cơ hội**: `leads/<uuid>` → `/co-hoi/<id>` (danh sách trắng UUID); loại `ch` không có link hợp lệ → tab Cơ hội; không có quyền `CO_HOI` thì về tab Thông báo; link lạ vẫn về Thông báo. **Lưu ý cho phiên API:** push nhắc hẹn cơ hội (`jobs/daily.ts`) ghi `link: 'leads'` (không id, và `LINK_HOP_LE` ở `expo-client.ts` bỏ link này), nên hiện chỉ mở được tab Cơ hội, không mở được từng cơ hội. Muốn mở thẳng thì API cần gắn link `leads/<id>` (một push gộp nhiều cơ hội nên có lẽ không cần).
- **`app.config.js`**: plugin Sentry chỉ thêm khi có cả `SENTRY_AUTH_TOKEN` và `SENTRY_ORG`.
- **Công nợ trong màn khách** (`src/ui/cong-no-khach.tsx`, `src/lib/cong-no.ts`): chỉ hiện khi có `CN_XEM` (không có thì không gọi API). `GET /v1/receivables?khach_hang_id=&con_no=true&limit=50`, phân trang cursor với nút "Tải thêm" và dòng "Đang hiển thị N / M dòng còn nợ". Hiện tổng còn nợ, số dòng; mỗi dòng: mã, tuổi nợ, dịch vụ, kỳ, còn lại, hạn, số ngày quá hạn, trạng thái. Lỗi (kể cả 403) thì ẩn phần này. Không thu tiền, giảm trừ, lập phí. Phạm vi khách và mảng do API lọc.
- **Cache offline**: thêm nhóm `cong-no` vào `NHOM_LUU` (cùng ràng buộc với `khach`: mã hóa, gắn người dùng, 24 giờ, xóa khi đăng xuất). Hạn chế: số liệu công nợ có thể cũ tới 24 giờ khi offline; chưa có dải "dữ liệu lúc …" riêng cho phần này.
- **Test**: 166 qua (mới: đích chờ theo người và hạn, cơ hội, công nợ, cache công nợ). Đã chạy typecheck, test, eslint, prettier, `expo export --platform android`.
- **Chưa làm / rủi ro**: chưa thử trên thiết bị/Expo Go (không có màn hình render test); nhãn tuổi nợ là bảng cục bộ vì `@dnl/domain` chưa có enum tuổi nợ.

## Chưa làm / để lại (lý do)

- **Lát 4–5**: đã làm ở mục "Lát 4 và 5" bên dưới (chưa chứng minh được trên thiết bị thật).
- Thu tiền và chụp ảnh chứng từ (presigned URL): cần endpoint mới ở API, ngoài S6b mobile.
- `GET /v1/sync?since=`: không có; cache đọc chỉ là bản chụp các truy vấn đã mở, không đồng bộ chủ động.
- Không phát hiện mạng bằng NetInfo (tránh thêm phụ thuộc): dựa vào lỗi gửi, hẹn giờ thử lại và sự kiện foreground. Sau khi bật lại mạng có thể
  chờ tới vài chục giây (hoặc bấm "Gửi lại ngay" ở màn Chờ đồng bộ).

## Phần cần phiên API (không sửa ở đây)

1. (ĐÃ XONG ở S6i) Gửi push thật từ `sys.push_token` khi tạo thông báo; xử lý `DeviceNotRegistered`; payload không chứa dữ liệu khách; cần quyết định lịch gửi.
2. (ĐÃ XONG ở S6i) Dọn token chết (xóa khi thu hồi refresh token, hoặc job theo `last_seen_at`) — đã nêu ở S6h.

## Đã chạy

`pnpm lint`, `pnpm format:check`, `pnpm --filter @dnl/mobile typecheck`, `pnpm --filter @dnl/mobile test` (122/122) xanh;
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
- Dữ liệu khách nằm trong file mã hóa (xem "Sửa sau review"); khóa trong SecureStore. Máy root/jailbreak hoặc malware cùng quyền vẫn có thể lấy khóa.
- Mục can_xem cần người dùng tự kiểm tra dữ liệu trên máy chủ trước khi gửi lại; app không tự biết bản ghi đã tồn tại hay chưa.
- Thay đổi chưa gửi bị xóa khi phiên hết hạn (theo quyết định của chủ dự án).
- Câu hỏi: đồng ý chia PR (lát 1–3 này, lát 4–5 sau khi có dev build/FCM/`eas init`)? Mở phiên API riêng cho gửi push và dọn token?

## Phiên kế tiếp nên bắt đầu bằng

Chủ dự án chạy các kịch bản trên và báo lỗi. Rồi (a) phiên API: gửi push thật + dọn token; (b) khi có dev build, FCM, `eas init`: lát 4 (nhận push) và lát 5 (Sentry mobile).
