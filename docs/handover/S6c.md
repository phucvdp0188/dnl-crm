# S6c – Theo dõi vận hành (2026-12-03, model Sonnet 5.5, effort medium)

## Mục tiêu

Đóng các mục "Theo dõi" của ADR-002 và handover S5b trước pilot P5: Sentry (web, api), uptime check, log mức tối thiểu, và quyết định cách kiểm e2e trên staging. Chỉ sửa file trong repo; không SSH, không chạy gì trên VPS, không sửa `packages/contracts`.

## Đã làm

Nhánh `s06c-theo-doi`, PR vào `main` (chủ dự án duyệt và merge).

1. **Sentry cho API** (`@sentry/node` 11.23.0): `apps/api/src/observability/sentry.ts`, gọi trong `main.ts`; env tùy chọn `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE` (`config/env.ts`). Không có DSN thì không `init`. `ProblemFilter` gửi lỗi 500 qua `baoLoi`; 4xx và lỗi nghiệp vụ không gửi.
2. **Sentry cho web** (`@sentry/nextjs` 11.23.0): `apps/web/src/instrumentation.ts` (server, `SENTRY_DSN_WEB` lúc chạy), `instrumentation-client.ts` (`NEXT_PUBLIC_SENTRY_DSN`, **gắn lúc build**: build arg ở `apps/web/Dockerfile` và `compose.staging.yaml`). `next.config.ts` bọc bằng `withSentryConfig` từ `@sentry/nextjs/config`, tắt upload source map và telemetry.
3. **Lọc dữ liệu cá nhân** `packages/domain/src/an-du-lieu.ts` (+ test): `an_du_lieu_su_kien` (dùng cho `beforeSend` và `beforeBreadcrumb`) và `SENTRY_DATA_COLLECTION`. SDK v11 **mặc định thu header, cookie, body, query và thông tin người dùng**, nên `dataCollection` được tắt tường minh ở mọi `init`; không dùng `sendDefaultPii` (không còn trong v11). Đã kiểm thủ công: dựng server HTTP giả làm Sentry, gây lỗi chứa SĐT, email, MST: payload không còn các giá trị đó và không có header/cookie.
4. **Healthcheck api** trong `compose.staging.yaml` đổi về liveness `/v1/health` (đảo quyết định S6b-api): `caddy` chờ `api` healthy nên readiness làm cả site không lên khi DB tạm lỗi. DB/Redis hỏng do monitor ngoài gọi `/v1/health/ready` phát hiện.
5. **Uptime, dead-man switch, log**: `docs/runbook-staging.md` mục 14 (UptimeRobot, phương án Better Stack, healthchecks.io, journald `SystemMaxUse`, lệnh xem log, smoke test), sửa mục 5 và 12. `ops/staging/dnl-backup.service` và `dnl-jobs-daily.service` có `ExecStartPost` ping `HC_BACKUP_URL` / `HC_JOBS_URL` (đọc đúng một biến từ `.env.staging`, bỏ qua nếu trống, lỗi ping không làm hỏng dịch vụ). `.env.staging.example` thêm các biến mẫu (không có giá trị thật).
6. **e2e**: `docs/adr/ADR-006-e2e-staging.md` (Đề xuất): e2e Playwright chỉ chạy ở CI và máy dev; staging kiểm bằng `pnpm smoke:staging` (`tools/smoke/staging-smoke.mjs`, chỉ đọc, đăng nhập tùy chọn).
7. `CLAUDE.md`: một dòng quy ước "Theo dõi".

## Chưa làm / để lại (lý do)

- **Chưa chạy trên VPS** và chưa tạo tài khoản Sentry, UptimeRobot, healthchecks.io: việc của chủ dự án theo runbook mục 14.
- Chưa chạy `docker compose build web` với build arg DSN, chưa chạy `docker compose config` (chỉ kiểm bằng `pnpm build` cục bộ, không có DSN).
- Chưa chạy smoke test thật (không có staging trong phiên này); script chưa được chạy trên stack dev.
- Source map web: stack trace phía trình duyệt bị nén. Muốn rõ thì cần `SENTRY_AUTH_TOKEN` lúc build.
- Tracing hiệu năng và Session Replay: tắt (replay sẽ chứa dữ liệu khách).
- Mobile: chưa làm (S6b): `@sentry/react-native`, dùng lại `SENTRY_DATA_COLLECTION` và `an_du_lieu_su_kien`.
- Log tập trung dạng dịch vụ: để ngỏ (vector → Better Stack hoặc Grafana Cloud khi cần).
- Quét regex không nhận ra tên khách hay địa chỉ; lớp bảo vệ chính là không thu body.

## Quyết định phát sinh (→ ADR)

ADR-006 (đề xuất). Quyết định healthcheck liveness ghi ở compose và runbook, không ADR riêng.

## Cách kiểm tra

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build
pnpm db:up; pnpm test:int
```

Mong đợi: tất cả xanh (đã chạy: typecheck 11/11, test domain 181, api 135, int api 475, build 6/6). Không có thay đổi `packages/contracts` hay migration.

Thủ công sau khi merge và `up -d` trên VPS: `$env:SMOKE_BASE_URL='https://crm.mocongty.net'; pnpm smoke:staging`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Chi phí và hạn mức (Sentry Developer miễn phí cỡ vài nghìn lỗi/tháng, 1 người dùng; UptimeRobot free hạn chế dùng thương mại) lấy theo hiểu biết của phiên, **cần kiểm lại trên trang của họ**. Dữ liệu lỗi nằm ở máy chủ Sentry (Mỹ hoặc EU), đã lọc nhưng vẫn rời VM.
- Câu hỏi: duyệt ADR-006? UptimeRobot hay Better Stack? Có bật healthchecks.io cho sao lưu và job?
- Healthcheck liveness nghĩa là `up --wait` xanh không chứng minh DB nối được; runbook vẫn bắt chạy `migrate` ngay sau `up`.
- `pnpm i` trên máy Windows mất ~15 phút ở worktree mới; không liên quan thay đổi.
- Thêm `@sentry/nextjs` làm tăng bundle client; chưa đo.

## Phiên kế tiếp nên bắt đầu bằng

Đọc `CLAUDE.md`, file này, `docs/runbook-staging.md` mục 14. Chủ dự án chạy mục 14 trên staging (tạo hai dự án Sentry, build lại web với `NEXT_PUBLIC_SENTRY_DSN`, thêm monitor), rồi `pnpm smoke:staging`. S6b mobile thêm Sentry theo ghi chú trên.
