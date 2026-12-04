# S6a – Mobile shell (2026-12-02, model Sonnet 5.5, effort medium)

## Mục tiêu

`apps/mobile` (Expo SDK 58, Expo Router) cho nhân viên, **chỉ đọc**: đăng nhập, 5 tab, danh sách và chi tiết,
kéo để làm mới, trạng thái rỗng và lỗi. Chỉ sửa `apps/mobile`, `pnpm-lock.yaml` và tài liệu; không đụng
contracts, api, web, domain.

## Đã làm

Nhánh `s06a-mobile-shell`, PR vào `main` (chủ dự án duyệt và merge).

- **Phiên** (`src/lib/phien.ts`, port từ web): access token trong bộ nhớ, refresh token trong SecureStore
  (`src/lib/he-thong.ts`). Refresh single-flight; refresh token mới được **lưu trước khi dùng** (API xoay vòng,
  dùng lại sẽ thu hồi cả family). 401 → refresh một lần → gửi lại một lần. Chỉ 401/403 mới xóa phiên; mất mạng
  hay 5xx giữ phiên và token (lúc mở app hiện màn "Thử lại" thay vì bắt đăng nhập lại). Đăng xuất thu hồi phía
  máy chủ và luôn xóa kho ở máy. Login và đổi mật khẩu gửi `client: 'mobile'`.
- **Đổi mật khẩu bắt buộc** (`app/doi-mat-khau.tsx`) khi `must_change_password`; đây là thao tác ghi duy nhất.
- **Chỉ nhân viên**: `actor_type` khác `staff` → màn "chỉ dành cho nhân viên" + đăng xuất, không tải dữ liệu
  (`src/lib/dieu-huong.ts`, kiểm trước cả bước đổi mật khẩu).
- **5 tab** (`app/(tabs)`): Việc của tôi (`/v1/tasks?cua_toi=true`), Cơ hội (`/v1/leads` nhóm theo giai đoạn,
  công tắc "chỉ của tôi"), Khách (`/v1/customers`, tìm, tải thêm theo cursor), Thông báo (kèm huy hiệu chưa đọc),
  Tôi (hồ sơ, phiên bản, Đăng xuất). Tab Việc/Khách ẩn khi thiếu `KH_XEM`, Cơ hội ẩn khi thiếu `CO_HOI`.
- **Chi tiết chỉ đọc**: `viec/[id]`, `co-hoi/[id]` (liên hệ, hoạt động, báo giá), `khach/[id]` (Khách 360).
- Mọi danh sách và chi tiết: kéo để làm mới, trạng thái tải/rỗng/lỗi + "Thử lại" (`src/ui/khung.tsx`).
- **Tokens**: màu, khoảng cách, cỡ chữ từ `@dnl/ui-tokens`, sáng/tối theo máy (`src/ui/theme.ts`).
  Nhãn enum từ `@dnl/domain` (`nhan_enum`).
- **Định dạng** không dùng `Intl` (Hermes Android không đảm bảo locale `vi-VN`): tiền `1.234.567 ₫`, giờ cộng cố định UTC+7.
- **EAS**: `eas.json` (profile `development`, `preview`, APK internal, `EXPO_PUBLIC_API_URL` theo profile),
  `app.json` (`vn.dnl.crm`), `app.config.js` (chỉ bật cleartext HTTP trên Android khi API là `http://`).
- **Test**: 43 test Vitest (phiên: xoay token, single-flight, 401 gửi lại, thu hồi, mất mạng; lỗi API; điều hướng
  và quyền tab; mật khẩu; định dạng; nhóm cơ hội). Maestro: `.maestro/dang-nhap.yaml`, `dang-nhap-sai.yaml`,
  `xem-danh-sach.yaml` + README.

## Đã thử tay (chủ dự án, Expo Go trên điện thoại Android thật, 2026-12-02/03)

Đăng nhập thành công với tài khoản Admin dữ liệu giả; các tab, kéo để làm mới, trạng thái lỗi + "Thử lại"
(sau khi tắt rồi bật lại API dữ liệu tải lại được) hoạt động. Phát hiện: khi danh sách đã có dữ liệu mà làm mới
lỗi, nút "Thử lại" nằm ở cuối danh sách nên không thấy (tab Khách) — đã sửa bằng dải lỗi ở đầu danh sách
(`DanhSach` trong `src/ui/khung.tsx`). Tab Tôi không gọi API nên không có làm mới/thử lại (đúng thiết kế).
Đã thử thêm với dữ liệu giả: chi tiết khách và chi tiết cơ hội (chỉ xem, đúng phạm vi S6a).
**Chưa thử**: chi tiết công việc và checklist (tab Việc của tài khoản Admin trống vì chưa có việc nào giao cho
tài khoản đó; cần đăng nhập nhân viên có việc), Android emulator, Maestro, `eas build`.

## Chưa làm / để lại (lý do)

- **Chưa chạy trên Expo Go, Android emulator hay thiết bị thật, chưa chạy Maestro, chưa chạy `eas build`**:
  máy làm việc không có Android SDK, `maestro`, `eas`. Đã xác minh: `expo export --platform android` bundle
  thành công (1219 module, nên Metro + pnpm monorepo + `@dnl/*` hoạt động), typecheck, test, lint, format.
  **Chủ dự án cần chạy tay theo mục "Cách kiểm tra" trước khi merge.**
- Không có màn hình ghi: đánh dấu đã đọc thông báo, đổi giai đoạn, tick checklist, đổi trạng thái việc (S6b).
- Không có biểu tượng cho tab (chưa thêm `@expo/vector-icons`, tránh phụ thuộc không khai báo trong pnpm).
- Không có bộ nhớ đệm offline (S6b).

## Quyết định phát sinh

Không có ADR mới. Ghi nhận: refresh token mobile trượt 30 ngày, tối đa 90 ngày (ADR-004 bổ sung S2) do API quyết định;
app chỉ lưu và gửi lại. `android.package` / `ios.bundleIdentifier` đặt tạm `vn.dnl.crm`; URL `preview` trỏ
`https://crm.mocongty.net` (hostname staging đã có) — **cần chủ dự án xác nhận hoặc sửa**.

## Cách kiểm tra

```powershell
pnpm i
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test
pnpm --filter @dnl/mobile exec expo export --platform android --output-dir $env:TEMP\mobile-export
```

Mong đợi: tất cả xanh; export tạo bundle `.hbc`. Chạy thật (dữ liệu giả):

```powershell
pnpm db:up
pnpm --filter @dnl/api db:migrate; pnpm --filter @dnl/api db:seed
pnpm --filter @dnl/api create-admin <tên>
pnpm dev
pnpm --filter @dnl/mobile dev:mobile
```

- Emulator Android: mặc định gọi `http://10.0.2.2:3001`. Thiết bị thật cùng LAN: đặt `EXPO_PUBLIC_API_URL=http://<IP-LAN>:3001`
  (API phải lắng nghe ngoài localhost).
- Kịch bản: đăng nhập tài khoản mới → bị buộc đổi mật khẩu → 5 tab → mở chi tiết → kéo làm mới → tắt API thấy
  lỗi + "Thử lại" → đóng hẳn app, mở lại vẫn còn phiên → Đăng xuất.
- Maestro: xem `apps/mobile/.maestro/README.md`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Luồng mới chỉ kiểm bằng test đơn vị và bundle, chưa chạy UI thật (xem trên).
- Câu hỏi cho phiên API (không sửa contracts ở phiên này):
  1. ~~`GET /v1/leads` không phân trang~~ — đã xử lý ở S6b-api (`limit`, `cursor`, `giai_doan`). Mobile S6a vẫn gọi không `limit` (như cũ); S6b nên chuyển sang phân trang.
  2. ~~Chưa có endpoint đăng ký push token~~ — đã có ở S6b-api (`POST/DELETE /v1/me/push-tokens`).
  3. Enum giai đoạn và trạng thái trả mã; nhãn lấy từ `@dnl/domain`. Mã mới thêm ở API mà domain chưa có sẽ hiện nguyên mã.
- `ten_nguoi_phoi_hop` và `ten_dich_vu` là mảng chuỗi; mobile nối bằng dấu phẩy.
- Nhập sai mật khẩu nhiều lần sẽ bị khóa tạm (ADR-004); khi chạy Maestro `dang-nhap-sai` chỉ dùng tài khoản giả.

## Phiên kế tiếp nên bắt đầu bằng

Chủ dự án chạy thử trên Expo Go/emulator và báo lỗi (nếu có); sau pilot P5 mới làm S6b (ghi dữ liệu, offline,
push) theo `docs/KE_HOACH_DNL_CRM.md` mục 7.4.
