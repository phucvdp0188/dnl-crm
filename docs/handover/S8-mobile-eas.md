# S8-mobile-eas – Chuẩn bị build APK `preview` trên EAS và nhận push FCM (2026-12-14, model Sonnet 5.5)

## Mục tiêu

Làm phần "Mobile" ở mục 6 của `docs/huong-dan-tai-khoan-ha-tang.md`: sửa mã để chủ dự án build được APK `preview`
trên EAS và app nhận push FCM. Không tạo tài khoản, không chạy `eas init`, không build trên EAS.

## Đã làm (nhánh `s08-mobile-eas`)

- `apps/mobile/app.config.js`: có `GOOGLE_SERVICES_JSON` thì đặt `android.googleServicesFile`, không có thì giữ nguyên.
- `apps/mobile/eas.json`: profile `preview` thêm `"environment": "preview"` và ghim `node` 22.23.2, `pnpm` 10.34.9.
  Image EAS cho SDK 58 có sẵn pnpm 11 ([hạ tầng build](https://docs.expo.dev/build-reference/infrastructure/)),
  repo dùng pnpm 10 (`packageManager`, lockfile, `onlyBuiltDependencies`).
- `apps/mobile/eas.json`: **bỏ profile `development`** (chủ dự án chọn). Nó đặt `developmentClient: true` mà app không
  có `expo-dev-client`. `.maestro/README.md` sửa theo.
- `apps/mobile/package.json`: script `eas-build-post-install` chạy `pnpm --filter "@dnl/mobile^..." run build`, build
  `contracts`, `domain`, `ui-tokens` (chúng xuất từ `dist/`). EAS đọc hook từ `package.json` của app.
- `.gitignore`: chặn `google-services.json`, `GoogleService-Info.plist`, `*firebase-adminsdk*.json`,
  `*service-account*.json`, `*serviceAccount*.json`. Repo không có `.easignore` nên EAS cũng theo `.gitignore`.
- `docs/huong-dan-tai-khoan-ha-tang.md`: cập nhật bảng tóm tắt, mục 2.2, 3.3, 5 và 6.

## Chưa làm / để lại (lý do)

- `eas init`, biến trên expo.dev, khóa FCM V1, build APK, thử push: cần tài khoản của chủ dự án.
- `extra.eas.projectId` chưa có, nên app hiện tại chưa lấy được token push.
- Thiếu `GOOGLE_SERVICES_JSON` thì build vẫn xanh nhưng push không chạy (app bỏ qua im lặng, xem `push.ts`). Chưa làm
  build fail trong trường hợp này.
- `EXPO_PUBLIC_SENTRY_DSN` cho mobile: chủ dự án thêm trên expo.dev (mục 3.3 của hướng dẫn).

## Quyết định phát sinh

Không có ADR mới.

## Việc chủ dự án làm (PowerShell, ở thư mục gốc của repo)

1. `pnpm i`
2. `npm install --global eas-cli`, rồi `eas login` (tự gõ mật khẩu, không gửi cho ai).
3. `cd apps\mobile`, rồi `eas init`. Xem `git diff app.json`: phải có `extra.eas.projectId` (và `owner` nếu dùng tổ
   chức). Lệnh không tự ghi được thì thêm tay ID nó in ra. Commit trên một nhánh và mở PR.
4. Firebase: tạo dự án và app Android `vn.dnl.crm`, tải `google-services.json` và khóa service account về
   `E:\Home_PC\dnl-secrets\` (mục 3.1, 3.2 của hướng dẫn). **Không chép vào repo, không dán vào chat.** `.gitignore`
   chỉ chặn tên mặc định: khóa tạo từ Google Cloud có tên `<dự án>-<mã>.json` sẽ không bị chặn.
5. Trên expo.dev: khóa FCM V1 vào Credentials; `google-services.json` vào biến file `GOOGLE_SERVICES_JSON`, môi trường
   `preview` (mục 3.2, 3.3).
6. `eas build --platform android --profile preview` (trong `apps\mobile`). Chọn **Generate new keystore** khi được hỏi.
7. Cài APK, bật `PUSH_EXPO_ENABLED=true` trên staging, thử theo mục 3.4 của hướng dẫn.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

```powershell
pnpm i
pnpm --filter @dnl/mobile run eas-build-post-install
pnpm --filter @dnl/mobile typecheck
pnpm --filter @dnl/mobile test
pnpm lint; pnpm format:check
pnpm --filter @dnl/mobile exec expo export --platform android --output-dir $env:TEMP\mobile-export
```

Kết quả phiên này (14/12/2026, worktree sạch, `pnpm install --frozen-lockfile` bằng pnpm 10.34.9):

- Hook build chạy từ lúc chưa có `dist/`, tạo đủ `dist/` cho ba gói.
- typecheck mobile, test mobile (166/166), lint, format:check: xanh.
- `expo export --platform android`: xanh.
- `expo config --type prebuild`: không có biến thì không có `android.googleServicesFile`; có biến thì đúng đường dẫn.
- `expo prebuild --platform android --no-install` với `google-services.json` giả: file được chép vào `android/app/`,
  plugin `com.google.gms.google-services` được gắn (thư mục `android/` đã xóa sau khi thử).
- Máy này chạy Node 26, không phải 22; phiên bản Node trên EAS chỉ được kiểm khi build thật. CI dùng Node 22.

Prebuild cảnh báo `userInterfaceStyle` cần `expo-system-ui` (có từ trước, không chặn build; chế độ tối theo hệ thống có
thể không có tác dụng trên Android).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- **Chưa build thử trên EAS.** Rủi ro còn lại: cài phụ thuộc pnpm monorepo trên máy EAS, hook build, gradle. Lỗi thì
  gửi log build (đã che giá trị bí mật).
- Tài liệu Expo khuyên không dùng visibility **Secret** cho biến mà cấu hình app đọc (EAS CLI đọc cấu hình ở máy bạn).
  Ở đây thiếu biến lúc đọc trên máy bạn là chấp nhận được (cấu hình bỏ qua); nếu CLI vẫn phàn nàn thì đổi sang
  **Sensitive**.
- Image và phiên bản trên EAS đổi theo thời gian; nâng Expo SDK thì xem lại `node` trong `eas.json`.

## Phiên kế tiếp nên bắt đầu bằng

Chủ dự án làm 7 bước trên. Sau đó một phiên mobile xử lý lỗi build nếu có, thử push trên điện thoại (nhận khi app
mở/nền/tắt, chạm mở đúng việc, đăng xuất mất token) và Sentry mobile (xem `S6b-mobile.md`).
