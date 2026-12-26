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

## Bổ sung S2 (2026-11-27)

Mã: `apps/api/src/auth`, `src/scope`, `src/serialize`, `src/db`; danh mục quyền trong `packages/domain/src/phan-quyen.ts`.

- **Hash cũ**: `Auth.js:pbkdf2_` thực chất là PBKDF2-HMAC-SHA256 chuẩn với dkLen 32 (một khối). Verifier viết lại đúng vòng lặp và có test đối chứng với `crypto.pbkdf2Sync`. Test vector sinh bằng cách chạy nguyên văn `Auth.js` trong `node:vm` (`tools/legacy/gen-auth-vectors.mjs`), mật khẩu và salt giả.
- **argon2id**: `@node-rs/argon2`, m = 19 MiB, t = 2, p = 1 (cấu hình qua env).
- **Khóa tạm**: theo tên đăng nhập từ lần sai thứ 5 (như hệ cũ); theo IP từ lần sai thứ 20 (`LOGIN_IP_THRESHOLD`), vì cả văn phòng có thể dùng chung một IP. Bộ đếm IP không xóa khi đăng nhập đúng. Đổi mật khẩu sai mật khẩu cũ cũng tính vào bộ đếm.
- **JWT**: HS256, khóa `JWT_ACCESS_SECRET` ≥ 32 byte. Access token mang `session_version`; guard nạp lại người dùng từ DB ở mỗi request, nên khóa tài khoản hay đổi mật khẩu có hiệu lực ngay.
- **Refresh**: web trượt 6 giờ, tối đa 7 ngày; mobile trượt 30 ngày, tối đa 90 ngày (chủ dự án chọn, 2026-11-27). Dùng lại token đã xoay thì thu hồi cả family. Endpoint dùng cookie kiểm thêm `Origin`.
- **Đổi mật khẩu**: tăng `session_version`, thu hồi mọi refresh token, cấp phiên mới cho thiết bị đang dùng (giữ hành vi hệ cũ).
- **Phạm vi**: lưu trong `roles.pham_vi` (`tat_ca`, `cay_quan_ly`, `ban_than`, `khach_hang`, `khong`), không viết cứng tên vai trò trong code. Nhân viên chỉ thấy chính mình kể cả khi có người báo cáo cho mình (như `scopeUsers_`).
- **Khai báo route**: mọi handler phải có `@Public`, `@Authenticated` hoặc `@RequirePermission`; thiếu thì guard từ chối và test `routes-declared` fail trên CI. Nhà cung cấp bị chặn mặc định, chỉ mở bằng `@AllowSupplier`.
- **Chưa làm**: scope theo bảng `cv`, `bc`, `bg`, `nv`, `da`, `da2`, `ch`, `ch2`, `lh` của `TABLE_ACL` và `mang_filter_` (cần các bảng nghiệp vụ, làm ở phiên tạo bảng tương ứng); khóa ngoại `users.khach_hang_id`, `doi_tac_id` (S3); trang công khai dùng token (S4b).

## Bổ sung S4a (2026-11-28)

Mã: `apps/api/src/crm`, `src/scope`, `src/common`; quy tắc thuần trong `packages/domain`.

- **Phạm vi cơ hội** (`ScopeService.leadCondition`, scope `ch`/`ch2`) và **người liên hệ** (`contactCondition`, scope `lh`, viết lại `Leads.js:lh_scopeSet_`).
- **Ngoài phạm vi**: bản ghi lấy theo id trả 404 (không lộ là có tồn tại); tham chiếu trong body trả 403 `out_of_scope`.
- **Mảng nghiệp vụ**: dùng bảng gán mặc định `Auth.js:mang_macDinh_` viết trong `@dnl/domain` (chủ dự án chọn). Sheet `CH_MangNghiepVu` (12 dòng) chưa chuyển.
- **Ghi**: mọi POST nghiệp vụ bắt buộc `Idempotency-Key`; key theo từng người, lưu ở `sys.idempotency_key` trong cùng transaction, giữ 24 giờ. PATCH bắt buộc `If-Match` với `version`; cũ thì 409 `version_conflict`.
- **Kiểm trùng** MST, SĐT dưới advisory lock của Postgres, không dùng unique index vì dữ liệu cũ có thể đã trùng.
- **Còn lại cho S4b**: scope `bg`, `da`, `da2`, `cv` và `mang_filter_` cho các endpoint của những bảng đó.

## Bổ sung S4b (2026-11-29)

Mã: `apps/api/src/sales`, `src/ops`, `src/notifications`, `src/scope/mang-sql.ts`; quy tắc thuần trong `packages/domain`.

- **Phạm vi mới** (`ScopeService`): `quoteCondition` (scope `bg`: người lập trong cây hoặc khách trong phạm vi), `projectCondition` (`da`: khách trong phạm vi hoặc là quản lý, thành viên), `taskCondition` (`cv`: khách trong phạm vi, người thực hiện trong cây, giám sát, phối hợp, hoặc việc của dự án mình tham gia), `khachCondition` (`kh` cho đơn, hợp đồng). Scope `da2` chưa dùng (chưa có trao đổi dự án).
- **Mảng nghiệp vụ** lọc bằng SQL theo `mang_row_`, `mang_filter_` (`mang-sql.ts`): báo giá và đơn theo nhóm dịch vụ của dòng, hợp đồng theo loại, dự án theo loại, việc theo danh mục. Việc, đơn, dự án giao đích danh luôn hiện.
- **Ẩn cột**: sửa lệch tên giữa `an-cot.ts` và schema (`dich_vu`, `doi_tac_code`, `mau_cong_viec_code`); test đối chiếu cột ẩn với schema thật.
- **Chỉ nhân viên**: báo giá, hợp đồng, đơn, dự án, việc, thông báo trả 403 cho khách hàng và nhà cung cấp dù có mã quyền (cổng khách ở P7).
- **Link công khai** (mục 6): token = HMAC của id dòng `sys.public_link` bằng khóa suy từ `JWT_ACCESS_SECRET`, DB chỉ lưu SHA-256; mục đích `bao_gia`, hạn theo ngày; `:send` thu hồi link cũ. Rate limit 60 yêu cầu/phút/IP bằng Redis. Đổi `JWT_ACCESS_SECRET` thì mọi link đã gửi mất hiệu lực.
- **Khách phản hồi** không cần đăng nhập, nhật ký ghi `actor_type = anonymous`; không tự chấp nhận báo giá (chủ dự án chốt).
- **Chấp nhận báo giá và đơn hoàn thành theo dự án** không đóng vai Admin: là quy tắc có chủ đích của thao tác gốc (HD_SUA trên báo giá; quyền sửa dự án), ghi nhật ký theo người thật.
- **Tiền**: thu tiền cần DH_SUA + CN_THU và khách trong phạm vi; hoàn tiền cần DT_QL và khách trong phạm vi (hệ cũ thiếu). Thu, hoàn khóa dòng đơn (`FOR UPDATE`) rồi mới tính số còn lại từ phiếu.
- **Job** `jobs:daily` chạy bằng `defineSystemActor('jobs-daily', ['HD_SUA', 'CO_HOI'])`.


## Bổ sung S5e (2026-12-01)

Mã: `apps/api/src/users`, `src/cli.ts`; quy tắc thuần trong `packages/domain/src/nguoi-dung.ts`.

- **Quản lý tài khoản** dưới `/v1/user-accounts` (mã quyền `ND_QL`, chỉ nhân viên): danh sách, chi tiết, tạo, sửa, khóa, mở, đặt lại mật khẩu. `GET /v1/users` giữ nguyên làm danh bạ cho ô chọn. `ND_QL` thấy mọi tài khoản như hệ cũ (`TABLE_ACL.NguoiDung`), không lọc theo cây quản lý.
- **Quy tắc** viết lại `Api.js:user_save_`, `api_resetPassword_`: chỉ Admin thao tác trên tài khoản Admin hoặc gán vai trò Admin; không phải Admin thì không tự đổi vai trò; luôn còn ít nhất một Admin đang hoạt động; Admin luôn mảng `tat_ca`; đổi sang mảng riêng bị chặn khi còn phụ trách khách đang hoạt động ở mảng kia; quản lý trực tiếp là nhân viên đang hoạt động và không tạo vòng. **Chặt hơn hệ cũ**: không tự khóa mình, không tự đặt lại mật khẩu của mình.
- **Không leo thang quyền** (chủ dự án chốt 2026-12-01, chặt hơn `user_save_`): người không phải Admin chỉ tạo, gán, sửa, khóa, mở, đặt lại mật khẩu cho vai trò mà **mọi mã quyền của nó mình cũng có**, xét cả vai trò hiện tại và vai trò mới của tài khoản đích. Tính theo `role_permissions` đang dùng, không viết cứng tên vai trò. Với ma trận mặc định chỉ Admin có `ND_QL` nên chưa ai bị ảnh hưởng; quy tắc có tác dụng khi ma trận cấp `ND_QL` cho vai trò khác. Vai trò ngang hàng (cùng tập quyền) vẫn thao tác được với nhau. **Không mở rộng mảng** (chủ dự án chốt 2026-12-02): người không phải Admin mà chỉ có một mảng riêng (`ke_toan` hoặc `phap_ly`) chỉ tạo, sửa, khóa, mở, đặt lại mật khẩu cho tài khoản **cùng mảng**, và không đưa tài khoản nào, kể cả của mình, sang mảng khác hay `tat_ca`; khi tạo phải nêu mảng của mình (mặc định `tat_ca` bị chặn). Tài khoản `tat_ca` (và KH, NCC, vốn `tat_ca`) chỉ người mảng `tat_ca` hoặc Admin thao tác được. Vi phạm quy tắc phân quyền (`chi_admin`, `tu_doi_vai_tro`, `vuot_quyen`, `ngoai_mang`) trả **403**.
- **Người làm được đọc lại dưới khóa**: trạng thái, `session_version` và quyền của người gọi được nạp lại trong transaction sau khi giữ khóa `nguoi_dung`, nên quyền vừa bị thu hay tài khoản vừa bị khóa bởi người khác không còn dùng được cho lệnh đang chờ.
- Response có mật khẩu tạm gửi `Cache-Control: no-store`.
- **Mật khẩu tạm** luôn do máy chủ sinh (120 bit), không cho người quản lý tự đặt (hệ cũ cho). Tạo và đặt lại đều bắt đổi ở lần đăng nhập đầu. Mật khẩu chỉ trả ở response đầu tiên: bản lưu cho `Idempotency-Key` không chứa nó (`IdempotencyService` thêm tùy chọn `stored`), không ghi vào nhật ký.
- **Hiệu lực**: đặt lại và khóa tăng `session_version` và thu hồi mọi refresh token (mục 2); đặt lại và mở khóa xóa bộ đếm đăng nhập sai theo tên. Đổi vai trò, mảng, quản lý không đăng xuất vì quyền được nạp lại ở mỗi request.
- **Đua với phiên đang mở**: đăng nhập, đổi mật khẩu chỉ ghi khi `session_version` và trạng thái chưa đổi kể từ lúc đọc; refresh khóa dòng người dùng (`for share`) trước dòng token và ký access token bằng `session_version` đọc trong cùng transaction.
- **Đồng thời**: mọi lệnh ghi giữ advisory lock `nguoi_dung` đến hết transaction, nên hai lệnh khóa hai Admin cuối không cùng thành công và kiểm trùng tên đăng nhập không bị chen.
- **Vai trò**: v1 chỉ tạo và gán NV, TN, QL, AD. Tài khoản KH, NCC đã chuyển sang chỉ sửa được họ tên, SĐT, email, và khóa, mở, đặt lại mật khẩu (cổng ở P7).
- **Mã** `ND###` cấp bằng `sys.code_sequence` (ETL đặt bộ đếm theo mã lớn nhất); trùng mã do ETL nạp sau thì bỏ qua mã đó.
- **Cứu hộ**: `node dist/cli.js reset-password <username>` khi không còn ai có `ND_QL` đăng nhập được; ghi nhật ký bằng `defineSystemActor('cli-reset-password', ['ND_QL'])`. Không cần Redis nên không xóa khóa tạm (tự hết sau tối đa 15 phút).

## Bổ sung S35 (2026-12-16): quyền riêng theo tài khoản

Chủ dự án chốt (C2 của `ke-hoach-bo-sung-36-menu.md`): giá dịch vụ của khách cần quyền riêng, Quản lý và Admin có sẵn, Admin cấp thêm hoặc thu hồi được theo từng người.

- Mã mới `KH_PHI` (mức phí riêng, giảm giá, kỳ thu). Sửa dịch vụ (ngày, ghi chú, trạng thái) vẫn là `KH_SUA`.
- Bảng `sys.user_permissions(user_id, permission_code, hieu_luc cap|thu_hoi)`. Quyền hiệu lực = quyền vai trò + cấp − thu hồi (`@dnl/domain` `quyen_hieu_luc`), tính trong `ActorLoader` ở mỗi request nên thu hồi có hiệu lực ngay. Chỉ áp cho tài khoản nhân viên; đổi tài khoản sang khách hay nhà cung cấp thì ghi đè không còn tác dụng.
- **Danh sách cho phép** `MA_QUYEN_CAP_RIENG` (hiện chỉ `KH_PHI`): mã ngoài danh sách không cấp được, dòng lạ trong bảng bị bỏ qua. Thêm mã vào danh sách là một quyết định phân quyền mới, phải ghi vào đây và xét lại `kiem_khong_vuot_quyen` (hiện so theo quyền vai trò, không tính quyền riêng).
- Chỉ vai trò Admin đọc và đổi (`GET`, `PUT /v1/user-accounts/{id}/permissions`), không chỉ dựa vào `ND_QL`. Mỗi thay đổi ghi `audit_log` (`user.quyen_rieng`).
- Phạm vi dữ liệu (mục 4) không đổi.

## Bổ sung S53 (2026-12-21): sửa ma trận quyền (C7)

Chủ dự án chốt: chỉ Admin sửa ma trận vai trò × mã quyền, không ai cấp lẻ được `ND_QL`, `CAIDAT`, Admin không tự khóa mình.

- `PUT /v1/permission-matrix/{ma}/{vai_tro}` (`{co: boolean}`), cổng `CAIDAT` **và** kiểm `roleCode === 'AD'` ngay trong transaction (đọc lại người làm dưới khóa `nguoi_dung`, như S35). Hiệu lực ngay: `ActorLoader` nạp quyền theo vai trò ở mỗi request, không cần đăng nhập lại. Mỗi ô đổi ghi `audit_log` `role.quyen` (`entity_id = "<vai_tro>:<mã>"`, trước/sau). Đặt lại đúng giá trị cũ không ghi gì.
- Luật cứng (`@dnl/domain` `kiem_sua_ma_tran`): `ND_QL`, `CAIDAT` chỉ thuộc Admin; Admin không bị thu hai mã đó; nhà cung cấp luôn không có mã nào; khách chỉ được các mã đang có ở ma trận mặc định của khách (thu hồi thì được), nên không thể cấp `KH_SUA`, `CN_THU`, `GIA_NHAP`… cho tài khoản khách. `MA_QUYEN_CAP_RIENG` vẫn chỉ `['KH_PHI']`. Với nhân viên (NV, TN, QL), Admin cấp mọi mã khác theo ý (kể cả mã nhạy cảm như `GIA_NHAP`, `CN_GIAMTRU`); thay đổi nằm trong nhật ký.
- `db:seed` không ghi đè ma trận đã sửa (chỉ thêm mặc định cho vai trò hoặc mã quyền **mới**).
- `kiem_khong_vuot_quyen` (quản lý người dùng) so theo quyền vai trò sau khi sửa ma trận. Vì `ND_QL` khóa cho Admin nên chưa có đường nào cho người khác Admin quản lý tài khoản; nếu ma trận lệch trong DB, **gắn tài khoản khách/nhà cung cấp với doanh nghiệp/đối tác vẫn chỉ Admin** (`kiemQuyenLienKet`).
- Tài khoản khách: `khach_hang_id` bắt buộc khi tạo vai trò KH; đổi liên kết tăng `session_version` và thu hồi mọi refresh token. Tài khoản nhà cung cấp: `doi_tac_id` bắt buộc nhưng chưa kiểm tồn tại vì chưa có bảng đối tác.
- Xem nhật ký (`GET /v1/audit-log`) chỉ Admin; `before`/`after` đã bỏ khóa bí mật, IP chỉ giữ phần mạng.

## Bổ sung S107 (2026-12-26): siết quyền lương, khác hệ cũ

Chủ dự án chốt sau S105 (điểm 1, 2, 3, 5 ở `docs/handover/S105.md`). Quy tắc thuần: `@dnl/domain` `quyen-the-kpi.ts`, `kpi-chot.ts`, `thu-chi.ts`.

- **Số tiền trên thẻ KPI dự án** (`GET /v1/projects/{id}/kpi`): tiền theo người (P3 được chia, thưởng tư vấn – chốt, bốn công đoạn, hoa hồng up-sell) chỉ trả cho người xem được lương người đó (`duoc_xem_phieu`: của mình, Admin, hoặc `KPI_XEM`/`KPI_CHOT` và trong cây cấp dưới); người khác nhận `null`. Tỷ lệ chia và bảng đơn giá vẫn công khai cho nhân viên, nên đây **không** phải bí mật tuyệt đối: người cố tính vẫn ước được.
- **Không tự sửa đầu vào lương:** người có phần trên hồ sơ (`co_phan_luong`: phụ trách, người chính, phối hợp, được chia P3, người chốt, chủ hồ sơ, người được giao bước công đoạn, người hưởng up-sell), trừ Admin, không sửa được ô nào của thẻ KPI, và không sửa được `phu_trach_hs`, `ngay_nhan_hs` ở `PATCH /v1/projects/{id}`. Kiểm cả trước và sau khi ghi nên cũng không tự thêm mình được.
- **Mức thưởng KPI kế toán:** người có `CAIDAT` (trừ Admin) không đặt, không bỏ mức riêng của chính mình.
- **Ẩn danh:** phiếu sổ thu chi nhập tay liên quan lương (không gắn chứng từ gốc; đối tượng nhân viên hoặc khoản mục, ghi chú về lương) được thay số tiền bằng số giả.
- **Giữ như hệ cũ:** người có `DT_QL` thấy phiếu chi lương trong sổ thu chi. Nhật ký hệ thống (chỉ Admin) có số lương trong `before`/`after`.
- **Chưa chặn:** đổi quản lý dự án, giá trị, tên, mô tả, trạng thái, tạo dự án, ngày bắt đầu; bước công việc giao ở màn Công việc; % doanh số nhóm của trưởng nhóm (cách tính công đoạn) phụ thuộc ngày thu đủ và người phụ trách hồ sơ của cấp dưới.
