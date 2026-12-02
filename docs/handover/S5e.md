# S5e – API quản lý người dùng (2026-12-01, model Sonnet 5.5 medium, rà lại và gia cố bằng Opus 5.5 high)

> **Phiên thêm, không có trong bảng phiên của `docs/KE_HOACH_DNL_CRM.md` mục 7.6.** Khi dựng
> staging (S5b) phát hiện hệ mới không tạo được tài khoản, không khóa được và không đặt lại được
> mật khẩu. Số S6a, S6b đã dành cho mobile nên dùng S5e (API) và S5f (web).

## Mục tiêu

API và CLI để quản lý tài khoản theo mã quyền sẵn có `ND_QL`: tạo tài khoản, đổi vai trò, mảng,
quản lý trực tiếp, khóa và mở, đặt lại mật khẩu (bắt đổi ở lần đăng nhập đầu, tăng
`session_version`, ghi nhật ký). Phiên này là phiên API nên được sửa `packages/contracts`;
màn hình web để phiên S5f.

## Đã làm

Nhánh `s05e-api-nguoi-dung`, PR vào `main`. Không sửa `apps/web`, `apps/mobile`, `tools/migrate`.
**Không có migration**: `sys.users` đã đủ cột.

- **Hợp đồng** (`packages/contracts/openapi/openapi.yaml`, client sinh lại):
  - `GET /v1/user-accounts` (lọc `q`, `status`, `vai_tro`; cursor), `GET /v1/user-accounts/{id}` (ETag);
  - `POST /v1/user-accounts` (`Idempotency-Key`), `PATCH /v1/user-accounts/{id}` (`If-Match`);
  - `POST /v1/user-accounts/{id}:lock`, `:unlock`, `:reset-password` (`Idempotency-Key`);
  - schema `UserAccount`, `UserAccountPage`, `UserAccountSecret` (`user` + `mat_khau_tam`),
    `UserAccountCreate`, `UserAccountUpdate`, `UserStatus`, `MangNguoiDung`, `VaiTroNhanVien`.
  - `GET /v1/users` (danh bạ cho ô chọn) giữ nguyên.
- **Domain** `packages/domain/src/nguoi-dung.ts` (+ test): quy tắc của `Api.js:user_save_`,
  `api_resetPassword_`.
- **API** `apps/api/src/users/` (`UsersModule`): controller, service, `reset-password-cli.ts`.
  - `IdempotencyService` thêm tùy chọn `stored` để bản lưu 24 giờ không chứa mật khẩu tạm.
  - `LoginThrottleService` được export để mở khóa, đặt lại mật khẩu xóa bộ đếm nhập sai.
  - `sys.users` có bộ đếm mã `ND` (3 chữ số) trong `common/code-sequence.ts`.
  - `randomPassword` chuyển sang `auth/password/random-password.ts`, dùng chung với `create-admin`.
- **Vá đua phiên trong `auth`**: đăng nhập, refresh hoặc đổi mật khẩu chạy đúng lúc tài khoản bị
  khóa hay đặt lại có thể để lại phiên sống hoặc ghi đè mật khẩu tạm. Nay đăng nhập và đổi mật khẩu
  chỉ ghi khi `session_version` và trạng thái chưa đổi; refresh khóa dòng người dùng trước dòng token.
- **CLI** `node dist/cli.js reset-password <username>` (và `pnpm --filter @dnl/api reset-password`).
- **Test**: `apps/api/test/user-accounts.int.test.ts` (30 test), `contract.test.ts` thêm 5 đường dẫn.
- **Tài liệu**: ADR-004 mục "Bổ sung S5e"; `docs/runbook-staging.md` mục 6.1 viết lại, 6.2 mới
  (CLI), thêm dòng vào bảng 13.1; `CLAUDE.md` thêm lệnh và một dòng về `/v1/user-accounts`.

### Hiệu lực phiên

| Thao tác | `session_version` | Refresh token | Bộ đếm nhập sai |
| --- | --- | --- | --- |
| Đặt lại mật khẩu (API, CLI) | +1 | thu hồi hết | API xóa; CLI không (không có Redis) |
| Khóa | +1 | thu hồi hết | giữ |
| Mở khóa | giữ | – | xóa |
| Đổi vai trò, mảng, quản lý, hồ sơ | giữ | giữ | – |

## Chưa làm / để lại

- **Màn hình web (S5f)**, xem "Phiên kế tiếp".
- Ngoài phạm vi: tự sửa hồ sơ của mình (hệ cũ cho NV tự sửa họ tên, SĐT, email), sửa ma trận
  quyền (`CAIDAT`), chuyển giao khách và việc khi khóa nhân viên (`StaffOps.js:bgnv_transfer_`,
  quyền `BG_NV`), đổi tên đăng nhập, xóa tài khoản, gửi mật khẩu qua email.
- Tạo và gán vai trò KH, NCC: chờ cổng khách và nhà cung cấp (P7) và bảng đối tác.

## Quyết định phát sinh

Ghi vào ADR-004 mục "Bổ sung S5e". Các điểm khác hệ cũ:

1. Mật khẩu tạm luôn do máy chủ sinh; hệ cũ cho người quản lý tự gõ mật khẩu mới.
2. Không tự khóa mình và không tự đặt lại mật khẩu của mình; hệ cũ không chặn.
3. Đường dẫn `/v1/user-accounts` riêng thay vì mở rộng `/v1/users`, để danh bạ cho ô chọn (mọi
   nhân viên được xem) và trang quản lý (`ND_QL`) không trộn quyền.
4. **Không leo thang quyền** (chủ dự án chọn khi rà lại bằng Opus): người không phải Admin chỉ
   thao tác trên vai trò có tập quyền nằm trong tập quyền của mình, xét cả vai trò hiện tại lẫn
   vai trò mới. Lỗi phân quyền (`chi_admin`, `tu_doi_vai_tro`, `vuot_quyen`, `ngoai_mang`) trả 403.
   Thêm (chủ dự án chốt 2026-12-02, sau rà bảo mật): người chỉ có một mảng riêng chỉ thao tác trên
   tài khoản cùng mảng và không tự mở rộng mảng của mình (`ngoai_mang`).
5. Khóa, mở, đặt lại mật khẩu là hành động `:verb` cần `Idempotency-Key` nhưng không cần
   `If-Match` (người quản lý muốn khóa ngay dù hồ sơ vừa bị sửa).

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int; pnpm build
```

Mong đợi: tất cả xanh; `user-accounts.int.test.ts` 30 passed. Client sinh khớp hợp đồng:
`pnpm generate` rồi `git status` không đổi gì.

Thử bằng tay trên dữ liệu giả (hai cửa sổ, tài khoản Admin trong `apps/web/e2e/ho-tro.ts`):

```powershell
pnpm build; node apps/web/e2e/api-server.mjs
```

Đăng nhập lấy `access_token`, rồi gọi `POST /v1/user-accounts` với body
`{"username":"thu.nv","ho_ten":"Thử","vai_tro":"NV"}` và header `Idempotency-Key`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- **Chạy lại ETL `load` trước khi chuyển hẳn sẽ ghi đè** vai trò, mảng, quản lý, trạng thái khóa
  của tài khoản có trong dữ liệu nguồn (mật khẩu argon2id được giữ). Ví dụ: khóa một tài khoản trên
  staging rồi nạp lại thì nó mở lại. Tài khoản tạo mới trên hệ mới không bị đụng.
- **Mã `ND` trùng**: hệ cũ vẫn chạy song song và có thể cấp mã `ND` mà hệ mới đã cấp. Khi đó `load`
  dừng vì trùng mã (ADR-005, bổ sung S4a). Trên staging nên đặt tên đăng nhập dễ nhận ra cho tài
  khoản tạo mới.
- Mật khẩu tạm mất (đóng cửa sổ trước khi chép) thì đặt lại lần nữa; gửi lại cùng key không trả
  lại mật khẩu (có chủ đích).
- Người có `ND_QL` nhưng không phải Admin chỉ có khi sửa ma trận (mặc định chỉ Admin có). Họ
  không vượt được tập quyền của mình và, nếu chỉ có một mảng, không ra ngoài mảng đó, nhưng
  **vẫn thao tác được trên vai trò ngang hàng cùng mảng**: một Quản lý có `ND_QL` đặt lại được mật
  khẩu của Quản lý khác rồi xem khách thuộc cây của người đó; và đổi được `quan_ly_truc_tiep` của
  người khác về mình để mở rộng phạm vi. Coi `ND_QL` là quyền gần bằng Admin.
- Drizzle sinh `FOR UPDATE OF "sys"."users"` cho câu có join và Postgres từ chối; service khóa dòng
  bằng câu riêng. Ai viết `for('update', { of })` trên bảng có schema sẽ gặp lại lỗi này.

## Phiên kế tiếp nên bắt đầu bằng

**S5f – Web quản lý người dùng** (Sonnet, medium; nhánh `s05f-web-nguoi-dung`, chỉ sửa `apps/web`,
bắt đầu sau khi PR này merge). Đọc `CLAUDE.md`, file này, `docs/handover/S5.md`, ADR-004 mục
"Bổ sung S5e".

1. Menu "Người dùng" hiện khi `me.permissions` có `ND_QL` (`components/khung.tsx`).
2. `/users`: danh sách, tìm, lọc trạng thái và vai trò, "Tải thêm"; nút "Thêm người dùng" mở form
   (tên đăng nhập, họ tên, SĐT, email, vai trò NV/TN/QL/AD, mảng, quản lý trực tiếp lấy từ
   `useNhanVien`).
3. `/users/[id]`: sửa (PATCH chỉ trường đổi, `If-Match`), khóa/mở và đặt lại mật khẩu có hộp xác
   nhận. Tài khoản KH, NCC chỉ sửa họ tên, SĐT, email.
4. Mật khẩu tạm hiện **một lần** trong hộp thoại có nút chép, nói rõ "chỉ hiện một lần"; không lưu
   vào state bền, storage hay query cache. Khi response là bản gửi lại (`mat_khau_tam: null`) thì
   báo "đặt lại lần nữa để lấy mật khẩu mới".
5. Vitest cho phần logic; Playwright: Admin tạo tài khoản → đăng nhập bằng mật khẩu tạm → bị buộc
   đổi → khóa → không đăng nhập được.
6. Sửa `docs/runbook-staging.md` mục 6.1 khi đã có màn hình.
