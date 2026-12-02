# S5f – Web quản lý người dùng (2026-12-02, model Sonnet 5.5, effort medium)

## Mục tiêu

Màn hình web cho API `/v1/user-accounts` của S5e: Admin (mã quyền `ND_QL`) tạo, sửa, khóa, mở và
đặt lại mật khẩu tài khoản. Chỉ sửa `apps/web` và tài liệu; không đụng contracts, api, domain.

## Đã làm

Nhánh `s05f-web-nguoi-dung`, PR vào `main`.

- Menu "Người dùng" (`components/khung.tsx`) hiện khi có `ND_QL`; trang thiếu quyền báo "Bạn không có quyền".
- `/users` (`features/users/index.tsx`): tìm, lọc trạng thái và vai trò, "Tải thêm", nút "Thêm người dùng"
  (tên đăng nhập, họ tên, SĐT, email, vai trò NV/TN/QL/AD, mảng mặc định là mảng của người tạo, quản lý trực tiếp).
- `/users/[id]`: sửa (PATCH chỉ trường đổi, `If-Match`), Khóa/Mở khóa và Đặt lại mật khẩu có hộp xác nhận.
  KH, NCC chỉ sửa họ tên, SĐT, email. Không hiện Khóa/Đặt lại trên tài khoản của chính mình (API vốn chặn).
- Mật khẩu tạm hiện một lần trong hộp thoại có nút "Chép". Chỉ nằm trong state của component; `useGhi`
  nhận tùy chọn mới `{ khongGiu: true }` (`gcTime: 0`) nên kết quả không nằm lại trong cache. Bản gửi lại
  (`mat_khau_tam: null`) báo "đặt lại lần nữa để lấy mật khẩu mới".
- Lỗi 403 `chi_admin`, `tu_doi_vai_tro`, `vuot_quyen`, `ngoai_mang` dịch sang câu tiếng Việt (`lib/nguoi-dung.ts: viLoi`).
- Test: `lib/nguoi-dung.test.ts` (13 test Vitest); `e2e/nguoi-dung.spec.ts` (Admin tạo → đăng nhập mật khẩu tạm
  → bị buộc đổi → khóa → không đăng nhập được → mở khóa → đặt lại; Admin không tự khóa mình); menu điện thoại thêm mục Người dùng.
- `docs/runbook-staging.md` mục 6.1 viết lại theo màn hình.

## Chưa làm / để lại

- Quản lý tài khoản KH, NCC (tạo, gán vai trò) chờ P7; màn hình chỉ sửa và khóa được chúng.
- Sửa ma trận quyền, chuyển giao khách/việc khi khóa nhân viên, tự sửa hồ sơ: ngoài phạm vi (xem S5e).
- Không thấy thiếu sót nào ở API cần ghi lại.

## Quyết định phát sinh

Không có ADR mới. Ghi nhận: mảng mặc định khi tạo lấy từ `me.mang` (đã có trong `Me`); Admin luôn gửi `mang: tat_ca`.

## Cách kiểm tra

```powershell
pnpm db:up
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build; pnpm e2e
```

Mong đợi: tất cả xanh; e2e 8 test (cổng 3000, 3001 phải trống).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- `ND_QL` gần bằng Admin (xem S5e): màn hình không thêm hạn chế nào ngoài những gì API chặn.
- Mật khẩu tạm vẫn nằm trong bộ nhớ của tab đến khi đóng hộp; người dùng mất thì đặt lại.
- Nút "Chép" cần clipboard API; không có thì người dùng tự chép từ ô (đã có thông báo).

## Phiên kế tiếp nên bắt đầu bằng

Theo `docs/KE_HOACH_DNL_CRM.md` mục 7.6 (mobile S6a). Việc nhỏ còn lại cho staging: thử màn hình này trên staging với dữ liệu ẩn danh.
