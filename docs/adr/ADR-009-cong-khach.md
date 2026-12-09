# ADR-009: Cổng khách hàng – xác thực, phạm vi dữ liệu, bề mặt công khai

- Trạng thái: **Đã duyệt** 2026-12-09 (S7-M2 thiết kế; chủ dự án chốt theo khuyến nghị cùng các quyết định Q14–Q22 ở `../s07-m2-ke-hoach.md`)
- Phiên: S7-M2-thiet-ke
- Liên quan: ADR-002 (staging, một hostname), ADR-003 (lưu file), ADR-004 (quyền, phạm vi, link công khai),
  ADR-008 (bảng báo cáo, chứng từ mà cổng khách đọc), ADR-007 (công nợ khách xem), `../legacy-map-viec-dinh-ky.md` mục 6

## Bối cảnh

- Cổng khách là **bề mặt bảo mật mới của hệ mới**: tới hết P5 + S6 mọi người đăng nhập đều là nhân viên; ADR-004 đã dự trù
  `actor_type ∈ {staff, customer, supplier}` và `roles.pham_vi='khach_hang'`, nhưng **chưa có đường đăng nhập nào cho khách**,
  chưa có endpoint nào dành cho khách.
- Hệ cũ cho khách đăng nhập **cùng bảng `NguoiDung`** (`VaiTro='Khách hàng'`, `MaKH`), cùng API, cùng cơ chế phân quyền;
  chặn bằng `scopeCustomers_` (một khách = một `MaKH`), `sanitize_`, và vài câu `if (user.VaiTro === 'Khách hàng')` rải trong `Api.js`
  (bản đồ mục 6.2). Khách còn được quyền `TK_XEM` để xem mật khẩu tài khoản thuế / chữ ký số của chính mình.
- Pilot đã có: `sys.users` (`khach_hang_id`, `session_version`, `must_change_password`, `status`, xóa mềm), `sys.roles.pham_vi`,
  `sys.refresh_tokens`, `sys.audit_log`, `sys.public_link` + `apps/api/src/sales/public-link.ts` (token = HMAC theo id, DB chỉ lưu SHA-256),
  `apps/api/src/sales/public-quotes.ts` (tiền lệ trang công khai), `LoginThrottleService`, `an-cot.ts` (ẩn cột), `ScopeService`.
- Rủi ro hệ cũ cần không lặp lại (`legacy-map.md` mục "Rủi ro trong code hiện tại"): nâng quyền bằng user hệ thống giả `VaiTro='Admin'`,
  zip hồ sơ chia sẻ `ANYONE_WITH_LINK`, token duyệt báo cáo lưu dạng chữ.

## Quyết định đề xuất

### 1. Một hệ xác thực, hai loại actor – không hai cổng riêng

1. Khách vẫn là một dòng `sys.users` với `khach_hang_id` không null và vai trò có `pham_vi='khach_hang'`.
   **Không** tạo bảng `customer_users` riêng: trùng lặp cơ chế mật khẩu, phiên, khóa tài khoản là nguồn lỗi bảo mật lớn hơn.
2. Thêm cột suy ra được kiểm tra bằng CHECK thay vì tin vào dữ liệu: `users` thêm
   `check('users_khach_hang_khop_pham_vi')` – vai trò `pham_vi='khach_hang'` ⇔ `khach_hang_id is not null`
   (thực hiện bằng cột đệm `la_khach boolean generated` hoặc trigger, chốt khi cài; mục tiêu là **không có tài khoản khách nào không gắn khách**,
   và không có tài khoản nhân viên nào vô tình gắn `khach_hang_id`).
3. Phiên và token dùng chung cơ chế S2: access token ngắn + refresh cookie `dnl_rt` `SameSite=Lax`, `session_version` để thu hồi.
   Khách dùng **cùng** `/v1/auth/*`; không có endpoint đăng nhập riêng (ít đường vào = ít chỗ sai).
4. **Guard mặc định chặn**: thêm `@KhachHangDuocDung()` (hoặc thuộc tính trong `@RequirePermission`) — mọi endpoint **không** khai báo
   thì actor khách bị `403` ở guard, không phụ thuộc việc lập trình viên có nhớ thêm `if` hay không (khác hệ cũ).
   Test `routes-declared` mở rộng: mỗi route phải nói rõ khách dùng được hay không.
5. Đổi mật khẩu lần đầu: tài khoản khách tạo ra luôn `must_change_password=true`, mật khẩu tạm in một lần (như `create-admin`),
   **không bao giờ lưu hay ghi nhật ký mật khẩu tạm** (CLAUDE.md).

### 2. Đăng nhập của khách (Q14)

| Lựa chọn                           | Đánh giá                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| (a) Username + mật khẩu như hệ cũ  | Chuyển dữ liệu được ngay (hash cũ tự nâng cấp), khách đã quen; rủi ro mật khẩu yếu, dùng chung trong doanh nghiệp |
| (b) OTP qua email / Zalo, không mật khẩu | Không còn mật khẩu để mất; phụ thuộc email/Zalo đúng và kênh gửi (Zalo adapter chưa có, P7 mục 3)     |
| (c) (a) + OTP khi đăng nhập từ thiết bị mới | An toàn hơn rõ rệt, nhưng cần quản lý thiết bị tin cậy                                            |

Đề xuất: **(a) ở lát đầu, nền sẵn cho (c)**: giữ username/mật khẩu, nhưng ngay từ đầu thêm:

- khóa tạm theo **tài khoản + IP** (hệ cũ chỉ theo tên đăng nhập, nên có thể bị dùng để khóa tài khoản người khác — 🐞 bản đồ 6.1):
  dùng lại `LoginThrottleService`, thêm chiều IP và trần theo IP;
- bắt buộc độ dài tối thiểu `DO_DAI_MAT_KHAU_TOI_THIEU` (đã có trong `@dnl/domain` `dang-nhap.ts`);
- nhật ký đăng nhập của khách vào `sys.audit_log` (`hanh_dong='dang_nhap'`, lưu IP, user agent đã cắt), kể cả lần sai;
- màn "Thiết bị & lần đăng nhập gần đây" trong cổng khách, để khách tự phát hiện bất thường.

Tài khoản khách bị khóa khi khách hàng ngừng hợp tác: **không tự khóa** (khách vẫn xem lịch sử, như hệ cũ), nhưng khi
`crm.khach_hang.trang_thai` chuyển `ngung` thì cổng khách thành **chỉ đọc** (Q17).

### 3. Phạm vi dữ liệu: ba lớp, kiểm ở tầng dưới cùng

1. **Lớp truy vấn (`ScopeService`)**: với actor khách, mọi điều kiện scope rút về `khach_hang_id = <khách của actor>`:
   `khachCondition`, `taskCondition`, `quoteCondition`, `projectCondition` đã có đều phải có nhánh khách **trả về điều kiện hẹp nhất**,
   và các scope `nv`, `da` (theo thành viên), `ch`, `lh` trả `false` (không dòng nào) như `scopeFilterBase_` cũ.
2. **Lớp bản ghi**: mọi endpoint đọc một bản ghi theo id vẫn gọi `assertCustomer`-tương đương (ScopeService) → `404` (không `403`,
   để không tiết lộ sự tồn tại), như S4a đã làm.
3. **Lớp cột (`an-cot.ts`)**: danh sách cột ẩn với khách khai **theo bảng, trong `@dnl/domain`**, có test liệt kê đủ bảng mới:
   `bao_cao` (ghi chú nội bộ, người duyệt C1/C2, người xác nhận, lịch sử, yêu cầu bổ sung),
   `cong_viec` (ghi chú nội bộ, người thực hiện, lịch sử duyệt, số lần trả lại, đối chiếu tài khoản),
   `ho_so_chung_tu` (người cập nhật), `cong_no` (các cột nội bộ theo ADR-007), `khach_hang` (cột xếp hạng, nguồn, người giới thiệu).
   Nguyên tắc: **khách chỉ thấy kết quả, không thấy quy trình nội bộ** (hệ cũ cũng vậy: `bc_detail_` không trả lịch sử cho khách).
4. Trạng thái lọc thêm (giữ hệ cũ): khách chỉ thấy `ops.bao_cao` ở các trạng thái
   `cho_kh_duyet`, `da_duyet`, `da_nop_cho_chap_nhan`, `cho_ql_xac_nhan`, `hoan_tat`; chỉ thấy biên bản bàn giao `da_ban_giao`.
   Lọc này nằm trong hàm thuần (`bao-cao-thue.ts: khach_thay_duoc`), không rải trong controller.

### 4. Khách được làm gì (Q15, Q16)

| Việc                                     | Quyền          | Ghi chú                                                                                   |
| ---------------------------------------- | -------------- | ----------------------------------------------------------------------------------------- |
| Xem hồ sơ doanh nghiệp mình              | `KH_XEM`       | Cột ẩn theo mục 3.3                                                                        |
| Xem và tải báo cáo đã nộp                | `KH_XEM`       | File qua URL có hạn (mục 6), không chia sẻ công khai                                       |
| Duyệt báo cáo trước khi nộp              | `KH_DUYETBC`   | Trong app, hoặc link công khai (mục 5)                                                     |
| Xem danh sách chứng từ cần nộp           | `KH_XEM`       | `ops.ho_so_chung_tu` theo kỳ                                                               |
| **Tải chứng từ lên**                     | `KH_UPLOAD`    | Q16: đề xuất **bật**, giới hạn loại và kích thước file, quét tên file, không ghi đè bản cũ |
| Xem công nợ, báo giá, hợp đồng, đơn hàng | `CN_XEM`, `HD_XEM`, `DH_XEM` | Chỉ đọc                                                                      |
| Nhắn tin với công ty                     | `TD_GUI`       | Thuộc module trao đổi; cổng khách chỉ hiện                                                 |
| Xem tiến độ hồ sơ, dự án                 | `KH_XEM`       | Port `kh_tienDo_`                                                                          |
| **Xem mật khẩu tài khoản thuế / CKS**    | `TK_XEM`       | Q15: đề xuất **không** cho khách xem (khác hệ cũ); hoặc chỉ hiện tên đăng nhập, ẩn mật khẩu |

- Khách **không** được: thấy nhân sự công ty, thấy việc nội bộ, thấy điểm KPI, gọi bất kỳ endpoint ghi nào ngoài hai việc trên
  (duyệt báo cáo, tải chứng từ) và đổi mật khẩu của chính mình.
- Mọi hành động ghi của khách vào `sys.audit_log` với `actor_type='customer'`.

### 5. Trang công khai (không đăng nhập)

- Dùng **`sys.public_link`** cho mọi link gửi khách, không thêm cột token vào bảng nghiệp vụ:
  `muc_dich='duyet_bao_cao'`, `doi_tuong_id = ops.bao_cao.id`, `het_han = ngày gửi + 14` (giữ 14 ngày của hệ cũ),
  token = HMAC theo id (`public-link.ts`), DB chỉ lưu SHA-256; tạo link mới thì thu hồi link cũ.
- Endpoint công khai theo tiền lệ `public-quotes.ts`: `@Public`, rate limit theo IP, trả **tối thiểu** dữ liệu cần để khách quyết định
  (tên doanh nghiệp, loại báo cáo, kỳ, hạn, danh sách file, người phụ trách), không trả lịch sử, không trả dữ liệu khách khác.
- Khách quyết định trên trang công khai phải nhập họ tên (như hệ cũ), ghi `kh_duyet_boi`, `kh_duyet_luc`, nguồn `qua_link`;
  link **dùng một lần** cho hành động (thu hồi ngay sau khi quyết định).
- **Không** có cơ chế "quá hạn coi như đồng ý" (hệ cũ cũng không).
- Trang công khai không bao giờ nhận file tải lên và không bao giờ hiện mật khẩu, công nợ chi tiết hay dữ liệu của khách khác.

### 6. File của khách (ADR-003)

- Khách tải file lên: kiểm phần mở rộng theo danh sách trắng (pdf, ảnh, xlsx, docx, xml, zip), giới hạn kích thước theo cài đặt,
  tên file được chuẩn hóa (không dùng tên khách gửi lên làm đường dẫn), lưu dưới khóa theo `khach_hang_id/ky/`.
- Khách tải file về: **URL có hạn** do API cấp (presigned / endpoint phát file qua ScopeService), **không** dùng link chia sẻ công khai.
  Bỏ hẳn kiểu zip chia sẻ `ANYONE_WITH_LINK` của hệ cũ: gói zip (nếu làm) phát qua endpoint có kiểm quyền.
- Không bao giờ phát file theo đường dẫn do client truyền; luôn phát theo id bản ghi.

### 7. Không có "đóng vai Admin"

Giữ nguyên quy ước đã có: job và tiến trình hệ thống dùng `defineSystemActor` (CLAUDE.md), không tạo user giả vai trò Admin
(hệ cũ có `WEB_SYS`, `link_sys_`, `gh_daily_` — `legacy-map.md` rủi ro 4). Trang công khai chạy với actor ẩn danh có **đúng một** quyền:
đọc/ghi bản ghi mà token trỏ tới.

### 8. Chuyển dữ liệu

- Tài khoản khách: `NguoiDung` với `VaiTro='Khách hàng'` → `sys.users` + `khach_hang_id`, `role_id` của vai trò khách,
  `password_algo='legacy_pbkdf2'`, `must_change_password` theo cột `DoiMK` của hệ cũ.
  Dòng không có `MaKH` hoặc `MaKH` không tồn tại → **không nạp**, ghi `issues.jsonl` (`tk_khach_thieu_kh`).
- `anonymize` phải đổi username, email, số điện thoại của tài khoản khách; mật khẩu dùng `ANON_TEST_PASSWORD` (đã có).
- Token duyệt báo cáo cũ (`BaoCao.KH_Token`) không chuyển (ADR-008 mục 7).
- `verify` thêm mục `tai_khoan_khach`: mỗi tài khoản khách gắn đúng một khách còn tồn tại; không có tài khoản khách nào có quyền
  ngoài danh sách cho phép; không có vai trò nào vừa `pham_vi='khach_hang'` vừa có quyền nhân viên.

## Phương án đã loại

- **Ứng dụng và cơ sở dữ liệu riêng cho cổng khách**: an toàn nhất về cách ly nhưng phải nhân đôi dữ liệu và đồng bộ; quy mô dự án không chịu được.
- **Bảng `customer_users` riêng với cơ chế phiên riêng**: nhân đôi mã xác thực — chính là chỗ dễ sai nhất.
- **Chỉ OTP (không mật khẩu) ngay từ lát đầu**: phụ thuộc kênh gửi; Zalo adapter chưa có, email của khách ⚠ chưa biết đã đủ và đúng chưa.
- **Cho khách xem mật khẩu tài khoản thuế / CKS như hệ cũ**: tiện cho khách nhưng để mật khẩu đi qua một bề mặt công khai mới;
  nếu chủ dự án muốn giữ thì phải gắn với D12 (mã hóa bằng khóa trong secret manager) và ghi nhật ký mỗi lần xem.
- **Guard "mặc định cho phép, chặn bằng `if`"** như hệ cũ: một chỗ quên là một lỗ rò dữ liệu khách.

## Hệ quả

- `packages/contracts` thêm nhóm `/v1/portal/*` (tên đề xuất): `me`, `reports`, `reports/{id}:approve`, `document-checklists`,
  `documents` (POST upload), `receivables`, `orders`, `projects`, `files/{id}` và trang công khai `/v1/public/reports/{token}`.
  Mọi endpoint `/v1/portal/*` chỉ dành cho actor khách; endpoint nội bộ **không** nằm trong nhóm này.
- `apps/api`: guard mới, mở rộng `ScopeService` và `an-cot.ts`, nhật ký đăng nhập, rate limit theo IP.
- `apps/web`: một nhóm route riêng cho cổng khách (layout, menu dựng theo dịch vụ như `kh_portalInfo_`).
- `apps/mobile`: v1 chỉ cho nhân viên (kế hoạch mục 3.4), cổng khách **không** lên mobile ở đợt này.
- Lát cắt cổng khách phải chạy `/security-review` và được review riêng bởi Opus (kế hoạch mục 2, lát f).

## Mở

- Q14–Q22 ở `../s07-m2-ke-hoach.md` (đăng nhập, `TK_XEM`, khách tự upload, khách ngừng hợp tác, có làm cổng khách ở đợt này hay sau).
- ⚠ Quy mô thật của cổng khách (số tài khoản khách đang hoạt động, khách có dùng upload không) – bản đồ mục 7 điểm 8.
- D4 (SSO cho nhân viên) và D12 (`SECRET_KEY`, mật khẩu `TaiKhoanKH`) trong `KE_HOACH_DNL_CRM.md` mục 6 vẫn chờ chốt và ảnh hưởng mục 2, mục 4.
