# Maestro (mobile)

Luồng kiểm tra tay-máy cho đăng nhập và xem danh sách. **Không chạy trong CI** (cần emulator).
Chỉ dùng tài khoản và dữ liệu giả; không commit mật khẩu.

1. Dựng API với dữ liệu giả: `pnpm db:up`, `pnpm --filter @dnl/api db:migrate`, `db:seed`, rồi
   `pnpm --filter @dnl/migrate start fake` + `load`, `pnpm --filter @dnl/api create-admin <tên>`
   (mật khẩu tạm in một lần; đăng nhập bằng app để đổi, hoặc dùng tài khoản đã đổi).
2. `pnpm dev` (API cổng 3001). Emulator Android thấy máy chủ ở `http://10.0.2.2:3001` (mặc định).
3. Chạy app trên emulator bằng Expo Go (APK `preview` trỏ thẳng staging, không dùng với API ở máy dev).
   - Expo Go dùng `APP_ID=host.exp.exponent`; APK `preview` dùng `vn.dnl.crm`.
4. Chạy:

```powershell
maestro test -e APP_ID=vn.dnl.crm -e MAESTRO_USER=<tên> -e MAESTRO_PASS=<mật khẩu> apps/mobile/.maestro/dang-nhap.yaml
maestro test -e APP_ID=vn.dnl.crm -e MAESTRO_USER=<tên> apps/mobile/.maestro/dang-nhap-sai.yaml
maestro test -e APP_ID=vn.dnl.crm -e MAESTRO_USER=<tên> -e MAESTRO_PASS=<mật khẩu> apps/mobile/.maestro/xem-danh-sach.yaml
maestro test -e APP_ID=vn.dnl.crm -e MAESTRO_USER=<tên> -e MAESTRO_PASS=<mật khẩu> apps/mobile/.maestro/ghi-offline.yaml   # S6b: tắt mạng → ghi → bật mạng
```

Các phần tử được chọn bằng `testID` (`ten-dang-nhap`, `mat-khau`, `nut-dang-nhap`, `the-co-hoi`, …).
