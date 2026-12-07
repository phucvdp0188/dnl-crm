# S6b-api – readiness, phân trang cơ hội, push token (2026-12-03, model Sonnet 5.5, effort medium)

## Mục tiêu

Ba thay đổi API mà handover S5b và S6a ghi là "câu hỏi cho phiên API", để chuẩn bị pilot P5 và mobile S6b.
Chỉ sửa `apps/api`, `packages/contracts`, `compose.staging.yaml`, runbook, docs. Không đổi hành vi v1-pilot khác.

## Đã làm

Nhánh `s06b-api`, PR vào `main` (chủ dự án duyệt và merge).

1. **Readiness** `GET /v1/health/ready` (`apps/api/src/health/health.controller.ts`, `@Public`): `select 1` tới Postgres
   và `PING` tới Redis, mỗi lệnh tối đa 2 giây, chạy song song. 200 `{status:'ok', checks}`; lỗi → 503
   `{status:'unavailable', checks:{database|redis:'fail'}}`, chi tiết lỗi chỉ vào log. `/v1/health` giữ nguyên làm liveness.
   - `compose.staging.yaml`: healthcheck `api` đổi sang `/v1/health/ready`. Docker không restart container vì `unhealthy`
     (chỉ `restart: unless-stopped` khi tiến trình thoát), nên DB tạm lỗi không gây restart liên tục. Đánh đổi: `caddy` phụ thuộc
     `api: service_healthy`, nên `up -d` đúng lúc DB hỏng thì caddy chưa lên. Muốn tránh, đổi lại URL về `/v1/health`.
   - `docs/runbook-staging.md` mục kiểm sau triển khai dùng `/v1/health/ready`.
2. **Phân trang `GET /v1/leads`**: thêm `limit` (1–200, tùy chọn), `cursor`, `giai_doan`. Response thêm `next_cursor`
   (`string|null`). **Không có `limit` → trả cả bảng như cũ**, nên web (kanban, dashboard) và mobile không phải sửa.
   `tong` tính trên toàn tập sau các bộ lọc trừ `giai_doan`; `total` là số dòng sau mọi bộ lọc, trước khi cắt trang.
   Thứ tự không đổi. Cursor là offset mã hóa base64url; sai → 400. ScopeService và `sanitize` giữ nguyên.
3. **Push token** `POST /v1/me/push-tokens` và `DELETE /v1/me/push-tokens?token=` (`apps/api/src/notifications/push-tokens.ts`),
   bảng `sys.push_token` (migration `0007_push_token.sql`). Chỉ nhân viên. POST idempotent theo token (upsert, 200), token đang
   của người khác chuyển sang người hiện tại, tối đa 20 token mỗi người (bỏ cái ít dùng nhất). DELETE chỉ xóa của chính mình,
   luôn 204. Token không bao giờ vào log và không có trong response. Chưa gửi push.

Test mới: `test/health-ready.int.test.ts`, `test/push-tokens.int.test.ts`, 3 ca mới trong `test/leads.int.test.ts`. Client sinh ra
(`packages/contracts/src/generated/schema.ts`) đã commit; `docs/api-mapping.md` cập nhật.

## Chưa làm / để lại (lý do)

- Không gửi push thật (ngoài phạm vi). Không tự xóa token khi đăng xuất: mobile phải gọi `DELETE /v1/me/push-tokens` trước khi đăng xuất.
- Phân trang leads mới giảm kích thước response: lọc `q` vẫn chạy trong bộ nhớ trên tập đã nạp, nên truy vấn DB chưa nhẹ hơn.
  Cần khi số cơ hội lên hàng chục nghìn (đẩy lọc xuống SQL).
- `pnpm e2e` đã chạy sau khi viết file này: 7 test Playwright qua trên API thật của nhánh (đăng nhập, luồng cơ hội đến dự án hoàn thành có tải kanban qua `/v1/leads` với `next_cursor`, quản lý người dùng); CI của PR #18 cũng xanh job e2e.

## Quyết định phát sinh

Không có ADR mới. Hình dạng response giữ envelope cũ (`rows`, `next_cursor`), cursor mờ dạng offset thay vì khóa `code`
vì thứ tự là `ngay_hen_tiep asc nulls last, code desc`.

## Cách kiểm tra

```powershell
pnpm db:up
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int
pnpm generate; git diff --exit-code packages/contracts
pnpm --filter @dnl/api db:generate   # không được sinh migration mới
```

Mong đợi: tất cả xanh, không có diff. Thủ công: chạy API với `DATABASE_URL` sai mật khẩu → `/v1/health` 200, `/v1/health/ready` 503.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Cursor offset: cơ hội mới chen vào giữa các lần tải có thể lệch một dòng giữa hai trang; chấp nhận cho danh sách mobile.
- Healthcheck `api` dùng readiness: xem đánh đổi với `caddy` ở trên. Chủ dự án chọn giữ hay quay lại liveness.
- Token đổi chủ im lặng khi cùng máy đăng nhập tài khoản khác (đúng ý đồ), nhưng nghĩa là push tới người trước dừng ngay.

## Phiên kế tiếp nên bắt đầu bằng

S6b mobile: dùng `limit/cursor` cho tab Cơ hội, gọi `POST /v1/me/push-tokens` sau đăng nhập và `DELETE` trước đăng xuất
(sau khi chạy lại `pnpm generate`/build contracts). Phiên gửi push thật cần quyết định lịch, và dùng bảng `sys.push_token`.
