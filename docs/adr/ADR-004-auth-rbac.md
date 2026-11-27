# ADR-004: Xác thực, phân quyền và phạm vi dữ liệu

- Trạng thái: **Chấp nhận** (D4, D10, D12 – duyệt 2026-11-27)
- Phiên: S0

## Bối cảnh (hệ thống cũ, xem `legacy-map.md` mục Phân quyền)
- **Đăng nhập**: username + mật khẩu trong sheet `NguoiDung` (18 dòng).
  - Hash là PBKDF2-HMAC-SHA256 viết tay, một khối, `PW_ITER = 3000`, lưu dạng `pbkdf2$<iter>$<hex>` với salt 16 ký tự (`Auth.js:pbkdf2_`, `makePassword_`, `pw_check_`).
  - Hash rất cũ là `SHA-256(salt + '|' + pw)` (`Auth.js:hash_`), tự nâng cấp ở lần đăng nhập đúng.
- **Khóa tạm**: từ lần sai thứ 5, thời gian chờ tăng gấp đôi, tối đa 15 phút (`Auth.js:auth_lockWait_`).
- **Phiên**: dài 6 giờ, gia hạn trượt, lưu trong Script Properties (`Auth.js:ss_put_`). Đổi mật khẩu thì phiên cũ mất hiệu lực (dựa vào 8 ký tự cuối của hash).
- **Vai trò**: Nhân viên, Trưởng nhóm, Quản lý, Admin, Khách hàng, Nhà cung cấp.
- **Quyền**: 42 mã mặc định (`Config.js:PERMISSIONS`). Ma trận thật trong sheet `CH_PhanQuyen` trùng với mặc định (48 dòng, trong đó 6 dòng trùng lặp; V6 ✓).
- **Phạm vi**:
  - `Auth.js:scopeUsers_`: chính mình + cấp dưới theo `QuanLyTrucTiep`.
  - `scopeCustomers_`: theo NV_PhuTrach, TruongNhom, NV_PhapLy.
  - `scopeFilterBase_`, `TABLE_ACL`, `mang_filter_` (mảng Kế toán / Pháp lý).
  - Ẩn cột: `sanitize_`, `HIDDEN_FOR_CUSTOMER`, `HIDDEN_NO_COST`.
- **Điểm yếu cần bỏ**:
  - nâng quyền bằng bản sao user với VaiTro=Admin (`Links.js:link_sys_`, `Projects.js:695`, `Sales.js:1176`, `Web.js:14`);
  - mật khẩu admin mặc định viết cứng (`Setup.js:62`);
  - thiếu kiểm tra phạm vi ở `Sales.js:don_refund_`;
  - mã hóa tự chế `Assets.js:sec_enc_`.

## Quyết định
1. **Mật khẩu**:
   - Bảng `users` có thêm `password_algo` (`legacy_sha256`, `legacy_pbkdf2`, `argon2id`).
   - Verifier cho hash cũ viết lại đúng thuật toán của `Auth.js` (một khối PBKDF2 = XOR các vòng HMAC với khóa là mật khẩu), có test vector sinh từ chính thuật toán, **không** dùng hash thật.
   - Đăng nhập đúng bằng hash cũ thì băm lại bằng argon2id ngay.
   - Mật khẩu mới tối thiểu 8 ký tự (như `auth_changePassword_`).
   - Không có mật khẩu mặc định: Admin đầu tiên tạo bằng lệnh CLI, mật khẩu ngẫu nhiên và bắt buộc đổi.
2. **Phiên**:
   - Access token JWT 15 phút, ký bằng khóa trong secret manager.
   - Refresh token ngẫu nhiên, xoay vòng, lưu hash trong bảng `refresh_tokens` (thu hồi được, phát hiện dùng lại).
   - Web giữ refresh trong cookie `httpOnly; Secure; SameSite=Lax`; mobile giữ trong `expo-secure-store`.
   - Đổi hoặc đặt lại mật khẩu, khóa tài khoản: thu hồi mọi refresh token.
   - Khóa tạm khi đăng nhập sai giữ cơ chế tăng dần như `auth_lockWait_`, đếm bằng Redis, theo cả username và IP.
3. **RBAC**:
   - Bảng `roles`, `permissions`, `role_permissions`. Giữ nguyên mã quyền cũ để ánh xạ 1-1.
   - Ma trận chuyển từ `CH_PhanQuyen` thật. V6 đã xác minh: trùng hoàn toàn với `PERMISSIONS` mặc định, có 6 dòng trùng lặp, khi chuyển thì loại bỏ (khóa unique trên mã quyền).
   - Admin không còn "luôn đúng" ngầm định trong code: Admin có đủ mọi quyền trong bảng, kiểm tra như các vai trò khác.
4. **Phạm vi dữ liệu (ABAC)**:
   - `ScopeService` trả về điều kiện SQL theo actor:
     - `users_in_scope`: recursive CTE trên `quan_ly_truc_tiep`;
     - `customers_in_scope`: theo các cột phụ trách;
     - phạm vi theo bảng như `TABLE_ACL`;
     - lọc mảng nghiệp vụ như `mang_filter_`.
   - Mọi truy vấn danh sách và chi tiết đi qua repository có áp scope. Mọi lệnh ghi kiểm tra scope của bản ghi đích, bao gồm cả hoàn tiền.
   - Ẩn cột bằng serializer theo quyền (`GIA_NHAP` → giá nhập, lợi nhuận; khách hàng → cột nội bộ).
5. **Tác nhân hệ thống**: job và tích hợp dùng actor `system:<tên-job>`, chỉ có các quyền khai báo trong mã nguồn, có ghi nhật ký. Cấm sao chép user để nâng quyền.
6. **Cổng khách và nhà cung cấp**:
   - Cùng API, `actor_type` ∈ {staff, customer, supplier}. Guard riêng: supplier chỉ gọi được nhóm endpoint tương đương `NCC_ACTIONS`.
   - Trang công khai (báo giá, đối chiếu công nợ, khảo sát, duyệt báo cáo) dùng token ngẫu nhiên lưu hash, gắn mục đích và hạn dùng, có rate limit.
7. **Nhật ký truy cập**: bảng `audit_log` ghi trước và sau của mọi thay đổi (thay `NhatKy`), và ghi mỗi lần xem dữ liệu nhạy cảm (ví dụ mật khẩu tài khoản khách, như `tk_reveal_`).
8. **Bí mật cũ (D12)**: TaiKhoanKH (3 dòng) và token Zalo đang được mã hóa bằng `sec_enc_` với `SECRET_KEY`. Chuyển ở P7 trong phiên riêng: giải mã bằng `SECRET_KEY` (chủ dự án cung cấp ngoài git), mã hóa lại bằng AES-256-GCM, khóa giữ trong secret manager.
9. **SSO**: Google Workspace cho nhân viên là tùy chọn ở P7, chỉ làm nếu công ty dùng Workspace (câu hỏi mở số 1).

## Hệ quả
- Người dùng giữ nguyên username và mật khẩu khi chuyển sang hệ thống mới.
- Test ma trận quyền (vai trò × mã quyền) và test phạm vi (cây 3 cấp) là điều kiện nghiệm thu của P1.
- Mọi endpoint mới phải khai báo quyền và scope; CI có kiểm tra endpoint thiếu khai báo.

## Mở
- Chủ dự án xác nhận đã sao lưu `SECRET_KEY` (D12).
