# S4b – API báo giá, đơn hàng, thanh toán, dự án, công việc (2026-11-29, model Sonnet 5.5 phần A, Opus 5.5 phần B, effort high)

## Mục tiêu

P3 phần cuối: luồng Cơ hội → Báo giá → Khách duyệt → Chấp nhận → Đơn/Hợp đồng → Dự án/Việc → Thu tiền chạy qua API. Đóng băng OpenAPI v1-pilot. Xong khi: test xanh, CI xanh trên PR.

## Đã làm

Nhánh `s04b-api-ban-hang`, PR vào `main` (đường dẫn PR và kết quả CI xem trên GitHub).

- **Endpoint** (danh sách đủ và khác biệt với hệ cũ ở `docs/api-mapping.md`):
  - danh mục: `/v1/services`, `/v1/users`, `/v1/project-templates`;
  - báo giá: `/v1/quotes` (tính giá, PDF, `:send`, `:reject`, `:accept`), trang công khai `/v1/public/quotes/{token}` (xem, PDF, `:decide`);
  - đơn hàng: `/v1/orders` (`:move-status`, `/payments`, `:refund`, `:create-contract`);
  - hợp đồng: `/v1/contracts` (`:activate`, `:liquidate`);
  - dự án, việc, thông báo: `/v1/projects` (`:move-status`, `:generate-tasks`), `/v1/tasks` (`:move-status`, tick checklist), `/v1/notifications`;
  - `/v1/leads/{id}:link`;
  - lệnh `jobs:daily` (`apps/api/src/jobs/daily.ts`).
- **Domain** (`packages/domain`, golden test, ghi nguồn `File.js:hàm`):
  - `lich-lam-viec.ts`, `bao-gia.ts`, `hop-dong.ts`, `du-an.ts`, `cong-viec.ts`;
  - `don-hang.ts` (`don_calc_`, `gt_amount_`, thu, hoàn tiền), `chap-nhan.ts` (`quote_accept_`, `kt_checkNv_`);
  - sự kiện báo giá trong `co-hoi.ts`.
  - Coverage đo bằng `@vitest/coverage-v8`, ngưỡng 85%, hiện khoảng 99% dòng.
- **Hạ tầng**: migration `0006` (`sys.thong_bao`, `sys.public_link`); mã `BG`, `DH`, `CTD`, `HDG`, `PT`, `DA`, `CV`, `DVK`, `TB`; scope `bg`, `da`, `cv`, lọc mảng bằng SQL; PDF bằng `pdfmake` (font Roboto); env `WEB_BASE_URL`.
- **Contracts**: `openapi.yaml` **1.0.0-pilot**, client đã sinh lại.
- **Test**: unit domain 164; integration API 431, trong đó mới:
  - `quotes`, `ops`, `orders`, `sales-contract` (đúng quyền, sai quyền, sai phạm vi, idempotency, If-Match, response khớp OpenAPI);
  - hai người thu tiền cùng lúc, hai lần `:accept` cùng lúc;
  - rollback khi `:accept` lỗi giữa chừng (trùng MST);
  - một test đi hết luồng đến dự án hoàn thành.
- **Tài liệu**: `api-mapping.md`, ADR-004 "Bổ sung S4b", `CLAUDE.md` (lệnh `jobs:daily`).

## Chưa làm / để lại

- Gửi email báo giá, thông báo qua email/Zalo: chủ dự án chọn không làm trong S4b.
- Mẫu văn bản `CH_MauVanBan`: PDF chỉ có một mẫu cố định.
- Giá bậc thang (`CH_BacThang` chưa chuyển): dịch vụ bậc thang không có giá gợi ý.
- Bảng người giới thiệu, đối tác: tỷ lệ hoa hồng đơn mới mặc định 0; `hhngt_gt` giữ giá trị đang lưu.
- Ngoài phạm vi pilot:
  - đơn hàng: thu một lần nhiều đơn, chặn đơn trùng, theo dõi chữ ký số và hóa đơn điện tử, xác nhận và nhận hoa hồng NCC, xóa đơn, sổ quỹ;
  - hợp đồng: phụ lục;
  - công việc: duyệt nhiều cấp, khóa sổ tháng, báo cáo gắn việc, việc định kỳ, việc nối tiếp (`CH_LienKetQT`), trao đổi dự án;
  - upload file.
- Cổng khách xem báo giá, đơn, hợp đồng (P7). Hiện các route này trả 403 cho tài khoản khách.
- Không chạy tay trên `dnl_anon` trong phiên này; chỉ chạy test trên database tạm.

## Quyết định phát sinh

Ghi ở ADR-004 "Bổ sung S4b" và `api-mapping.md` mục "Quy tắc khác hệ cũ (S4b)".

- **Chủ dự án chốt khi lập kế hoạch**:
  - `:send` không gửi email;
  - khách đồng ý không tự chấp nhận;
  - điều kiện kích hoạt hợp đồng.
- **Chủ dự án chốt ở điểm dừng phần B**:
  - dòng NCC thu trực tiếp tính theo dòng; hoa hồng người giới thiệu = tiền hàng × tỷ lệ của đơn, `hhngt_gt` giữ nguyên;
  - giữ kiểm NV kế toán khi chấp nhận.
- **Thêm trong phiên, chưa nằm trong kế hoạch đã duyệt**:
  - `:decide` phải gửi `version`;
  - nhân viên sửa người phụ trách đơn sang người khác thì bị từ chối (hệ cũ âm thầm đổi về chính mình);
  - dòng đơn bị bỏ thì xóa mềm;
  - sau review: báo giá không nhận mã dịch vụ ngoài danh mục; đơn mất khách (ETL) không ghi dòng, phiếu, hợp đồng (409 `don_chua_co_khach`); `:accept` kiểm trưởng nhóm như NV phụ trách.
- **Thêm trong phiên (tiếp)**:
  - nhiều dự án cùng báo giá thì chia dòng đơn theo tên dịch vụ có trong tên dự án (hệ cũ chấm điểm gần đúng);
  - đơn mới có `version` 1 sau khi ghi tổng.

## Cách kiểm tra

```powershell
pnpm i
```

```powershell
pnpm db:up
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int; pnpm build
```

Mong đợi: tất cả xanh. `pnpm --filter @dnl/api db:generate` và `pnpm generate` không tạo thay đổi.

Sau khi merge PR, đặt tag đóng băng hợp đồng trên commit merge:

```powershell
git checkout main; git pull; git tag contracts-v1-pilot; git push origin contracts-v1-pilot
```

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **ETL nạp lại sẽ đè đơn, báo giá do ETL tạo mà người dùng đã thao tác trên hệ mới** (đúng ADR-005: hệ cũ là nguồn chính). Phiếu thu tạo trên hệ mới có mã `PT` nối tiếp bộ đếm, nên lần nạp sau gần như chắc chắn bị chặn bởi quy tắc trùng mã. Pilot dùng chung database với nạp lại thì cần dải mã riêng.
2. **Đơn cũ từ ETL**: thu tiền hoặc sửa đơn sẽ tính lại mọi tổng theo công thức mới. Đơn có người giới thiệu và dòng NCC có thể đổi `hoa_hong`, `loi_nhuan` nếu số cũ lệch công thức.
3. **Đổi `JWT_ACCESS_SECRET`** làm mất hiệu lực mọi link báo giá đã gửi. Nếu cần xoay khóa thường xuyên thì tách khóa ký link riêng.
4. **Rate limit trang công khai** theo IP (60/phút). Đứng sau proxy thì phải cấu hình đúng `TRUST_PROXY_HOPS`.
5. **Tỷ lệ hoa hồng đơn mới = 0** đến khi chuyển bảng người giới thiệu: nếu pilot cần số lợi nhuận đúng, người có GIA_NHAP phải nhập tay.
6. **Lập lịch `jobs:daily`** chưa có (cần cron ở hạ tầng, ADR-002).
7. **Hủy đơn thanh lý hợp đồng gắn đơn** (như `link_afterOrder_`). Hợp đồng tạo từ `:accept` gồm cả dịch vụ định kỳ, nên hủy phần thu một lần cũng thanh lý hợp đồng của dịch vụ kế toán đang dùng. Giữ như hệ cũ; chủ dự án quyết có đổi không.
8. **Số hợp đồng theo năm của ngày ký** (hệ cũ theo năm hiện tại): chấp nhận vào tháng 1 với ngày ký năm trước thì nối tiếp số của năm trước. Chủ dự án xác nhận quy tắc.
9. Còn mở từ trước:
   - S4a: lọc `CH_MangNghiepVu` thật, dữ liệu cũ sai định dạng, `GET /v1/leads` không phân trang;
   - S0–S3: sao lưu `SECRET_KEY`, V1–V3, V8–V12, hosting, object storage.

## Phiên kế tiếp nên bắt đầu bằng

**S5 (web pilot)**: đọc `CLAUDE.md`, file này, `packages/contracts` (v1-pilot). Endpoint cho mọi màn hình pilot đã có. Trang công khai báo giá ở web là `/bao-gia/<token>`, gọi `/v1/public/quotes/{token}`; `:decide` gửi kèm `version` đang hiển thị. Cần đổi API thì ghi vào "Câu hỏi" để phiên API xử lý.
