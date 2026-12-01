# S5b – Dựng staging cho pilot (2026-11-30, model Opus 5, effort medium)

> **Phiên thêm, không có trong bảng phiên của `docs/KE_HOACH_DNL_CRM.md` mục 7.6.**
> S5 đóng được web pilot nhưng không đóng được tiêu chí "e2e xanh trên API thật ở staging"
> vì chưa có staging. Phiên này tạo toàn bộ phần hạ tầng để chủ dự án tự dựng staging.

## Mục tiêu

Có đủ file và tài liệu trong repo để chủ dự án tự dựng staging theo ADR-002 trên VPS đã có
(4 vCPU / 8 GB RAM / 55 GB NVMe) với tên miền `crm.mocongty.net`, nạp dữ liệu ẩn danh, có
TLS, sao lưu và lịch job — phục vụ pilot nội bộ 5 người (P5).

**Phạm vi: chỉ tạo file trong repo.** Không SSH vào VPS, không chạy lệnh trên VPS, không hỏi
mật khẩu hay khóa của chủ dự án. Chủ dự án tự chạy theo runbook.

## Đã làm

Nhánh `s05b-staging`, PR vào `main`. Không sửa `packages/contracts`, `apps/api/src`,
`tools/migrate/src`.

### Image (build trên VPS, không qua registry)

- **`apps/api/Dockerfile`**: multi-stage `node:22-bookworm-slim`, pnpm 10 qua corepack.
  `pnpm install --filter=@dnl/api... --filter=dnl-crm` nên **không** cài `apps/mobile` và
  `apps/web`; `pnpm turbo run build --filter=@dnl/api` tự build `@dnl/contracts` và
  `@dnl/domain` trước; `pnpm deploy --prod --legacy /out` để image cuối **không có
  devDependencies**. Chạy bằng user `node`, `HOST=0.0.0.0`.
- **`apps/web/Dockerfile`**: như trên, thêm `ARG NEXT_PUBLIC_API_URL` (gắn vào bundle lúc
  build, mặc định `https://crm.mocongty.net`). Dùng `output: 'standalone'` nên image cuối chỉ
  mang `node_modules` cần chạy. User `node`, `HOSTNAME=0.0.0.0`.
- **`tools/migrate/Dockerfile`** (*thêm ngoài 9 việc được giao*): cần vì Postgres không
  publish cổng nào ra ngoài, nên `load` và `verify` phải chạy trong mạng Compose. Service
  `migrate` dùng `profiles: ['etl']` nên không chạy cùng `up -d`.
- **`.dockerignore`**: loại `node_modules`, `dist`, `.next`, `docs`, `tools/legacy`, và
  **mọi `.env*`, `*.xlsx`, `dnl-data/`, `etl-data/`, `*.csv`** — bí mật và dữ liệu không bao
  giờ vào image.
- **`apps/web/next.config.ts`**: thêm `output: 'standalone'` và `outputFileTracingRoot`
  (đây là file mã nguồn duy nhất bị sửa). Trên máy dev và CI chỉ thêm `.next/standalone`.

### Compose và proxy

- **`compose.staging.yaml`** (`name: dnl-staging`, khác project dev nên chạy song song được):
  `caddy`, `web`, `api`, `postgres:16-alpine`, `redis:7-alpine`, `migrate` (profile `etl`).
  - **Chỉ `caddy` publish cổng** 80, 443 và 443/udp (HTTP/3). `postgres`, `redis`, `api`,
    `web` không có `ports` nào.
  - Healthcheck cho **mọi** service; api và web dùng `fetch` của Node nên không cần cài
    `curl`/`wget` vào image. `depends_on: service_healthy` theo thứ tự
    postgres/redis → api → web → caddy.
  - `restart: unless-stopped` và giới hạn log 5 × 10 MB cho mọi service.
  - Volume: `postgres-data`, `redis-data`, `caddy-data` (chứng chỉ ACME), `caddy-config`.
  - Redis có `--requirepass` dù không mở cổng (một container bị chiếm thì không đọc được session).
  - Postgres dùng `scram-sha-256` và `ops/staging/postgres.conf` mount read-only.
  - Biến thiếu thì `up` dừng ngay với thông báo tiếng Việt (`${VAR:?thiếu VAR}`).
- **`ops/staging/Caddyfile`**: **một hostname duy nhất** `{$STAGING_HOST}`; `/v1/*` sang
  `api:3001` (NestJS có global prefix `v1` nên không strip gì), còn lại sang `web:3000`.
  Tự xin và tự gia hạn Let's Encrypt, tự chuyển HTTP → HTTPS, có HSTS, `nosniff`,
  `X-Frame-Options`, `Referrer-Policy`. Admin API chỉ nghe `127.0.0.1:2019` cho healthcheck.
- Nhờ cùng origin: **không cần CORS khác origin** và cookie refresh `dnl_rt` (`SameSite=Lax`)
  vẫn cùng site. Staging đặt `COOKIE_SECURE=true`, `TRUST_PROXY_HOPS=1`, `CORS_ORIGINS` và
  `WEB_BASE_URL` cùng là `https://crm.mocongty.net`.

### Cấu hình, sao lưu, lịch

- **`.env.staging.example`**: mọi biến `apps/api/src/config/env.ts` cần, cộng biến hạ tầng và
  sao lưu. Mỗi bí mật có lệnh sinh kèm theo (`openssl rand`, `node -e "...randomBytes(32)"`).
  Ghi rõ file thật `.env.staging` ngoài git, quyền 600. **`.gitignore` phải thêm
  `!.env.staging.example`** vì mẫu `.env.*` đang chặn cả file mẫu này (đã sửa); cũng thêm
  `etl-data/`.
- **`ops/staging/postgres.conf`**: tham số cho 8 GB RAM **dùng chung** với hai tiến trình
  Node, redis và caddy — ngân sách ~2 GB cho Postgres, không phải 25% RAM máy.
  `shared_buffers=1GB`, `effective_cache_size=3GB`, `work_mem=16MB`,
  `maintenance_work_mem=256MB`, `max_connections=100`, `max_wal_size=4GB`,
  `checkpoint_completion_target=0.9`, `random_page_cost=1.1` và
  `effective_io_concurrency=200` (NVMe), `max_parallel_workers=4` (4 vCPU),
  `timezone='Asia/Ho_Chi_Minh'`, `log_min_duration_statement=500ms`.
  Không đặt `statement_timeout` ở mức server vì ETL `load` chạy cả lần nạp trong một transaction.
- **`ops/staging/backup-postgres.sh`**: `pg_dump -Fc` trong container → `gpg --symmetric
  --cipher-algo AES256` → `/var/backups/dnl/<db>-<ngày>.dump.gpg`, `umask 077`, ghi file tạm
  rồi mới đổi tên (không bao giờ giữ bản dump dở), `set -euo pipefail` nên lỗi `pg_dump`
  không bị `gpg` che. Tùy chọn `rclone copy` sang object storage **vùng khác**. Dọn bản cũ
  theo `BACKUP_KEEP`.
  **Staging giữ 7 bản hằng ngày; production theo ADR-002: 30 bản hằng ngày + 12 bản hằng
  tháng, thử khôi phục mỗi tháng và ghi biên bản.**
- **systemd** (`ops/staging/`): `dnl-jobs-daily.timer` chạy 06:00 và `dnl-backup.timer` chạy
  02:00, cả hai `OnCalendar=... Asia/Ho_Chi_Minh` (systemd 255 của Ubuntu 24.04 nhận hậu tố
  múi giờ) với `Persistent=true` — `jobs:daily` chạy lại an toàn nên chạy bù không sao.
  Service gọi `node dist/cli.js jobs:daily`, **không** dùng pnpm script.

### Tài liệu

- **`docs/runbook-staging.md`** (tiếng Việt, copy-paste được, 13 mục): cảnh báo không nạp dữ
  liệu thật ở ngay đầu file; cứng hóa Ubuntu 24.04 (user sudo riêng, SSH chỉ bằng khóa — có
  nhắc giữ phiên cũ để không tự khóa mình ra ngoài, `ufw` chỉ 22/80/443, `fail2ban`,
  `unattended-upgrades` khởi động lại 03:30, swap 2 GB); Docker Engine + compose plugin; bản
  ghi DNS A (kèm lưu ý Cloudflare phải để DNS only); sinh bí mật; build và chạy;
  `migrate`/`seed`/`create-admin`; nạp dữ liệu ẩn danh (ẩn danh ở máy dev, chỉ chép thư mục
  đã ẩn danh sang VPS, nạp bằng profile `etl`, `verify` phải PASS); lịch job; sao lưu kèm
  bước **thử giải mã** bản vừa tạo; đẩy sang vùng khác bằng `rclone`; nâng cấp phiên bản; xem
  log (bảng tra); khôi phục khi lỗi (bảng 13 triệu chứng → cách xử lý, và quy trình khôi phục
  từ dump vào database mới rồi đổi tên).
- **`CLAUDE.md`**: mục mới "Triển khai staging (ADR-002)" — bảng file, và 5 quy ước khi sửa
  (chỉ caddy publish cổng; một hostname duy nhất; trong image prod gọi `node dist/cli.js`;
  mọi service có healthcheck và giới hạn log; build trên VPS).

## Chưa làm / để lại

- **Chưa chạy thật trên VPS.** Mọi thứ được kiểm trên máy dev (xem "Cách kiểm tra"). Tiêu chí
  "e2e xanh trên API thật ở staging" **vẫn chưa đóng** cho tới khi chủ dự án chạy runbook.
  Chạy e2e trỏ vào staging cũng chưa có: `apps/web/e2e` hiện dựng dữ liệu vào database
  `dnl_e2e` cục bộ.
- **Theo dõi (ADR-002 mục "Theo dõi") chưa làm**: Sentry (web, api, mobile), uptime check,
  log tập trung. Hiện chỉ có log của Docker và journald.
- **Không thêm workflow GHCR** (chủ dự án chốt build trên VPS). Nếu sau này build trên VPS
  quá chậm thì thêm `.github/workflows/` push `ghcr.io` và đổi `image:` trong compose.
- `compose.staging.yaml` chưa đặt giới hạn CPU/RAM cho từng service. Một container ăn hết RAM
  vẫn làm cả máy chậm. Chưa cần ở quy mô 5 người, nên để lại.
- Chưa có cách luân chuyển (`rotate`) `JWT_ACCESS_SECRET` mà không đăng xuất mọi người.
- Chưa tự động hóa `rclone` lifecycle: runbook chỉ hướng dẫn đặt rule bằng tay.
- Chưa có môi trường production. ADR-002 nói production 2 vCPU / 4 GB và Postgres managed nếu
  ngân sách cho phép; phần lớn file ở đây dùng lại được, nhưng **tham số Postgres và số bản
  sao lưu phải đổi**.

## Quyết định phát sinh

Không có ADR mới. ADR-002 vẫn đúng nguyên văn; các lựa chọn dưới đây là chi tiết thực hiện.

1. **Reverse proxy: Caddy** (không nginx + certbot). Tự xin và tự gia hạn Let's Encrypt, cấu
   hình ngắn, không cần cron renew — ít việc vận hành nhất cho một VM.
2. **Một hostname duy nhất** thay cho `crm.` + `api.`. Lý do: cookie refresh `dnl_rt` là
   `SameSite=Lax`, cùng site thì không phải đổi sang `SameSite=None` (kéo theo rủi ro CSRF),
   và không cần CORS khác origin. Hệ quả: `/v1/*` là đường dẫn dành riêng cho API, web không
   được dùng tiền tố này.
3. **`tools/migrate/Dockerfile`** thêm ngoài phạm vi được giao. Không có nó thì không nạp
   được dữ liệu vào staging mà vẫn giữ Postgres không publish cổng (lựa chọn khác là mở cổng
   5432 ra Internet — bị loại).
4. **Mã hóa sao lưu bằng `gpg --symmetric` (AES256)**, không `age` (phải cài thêm) và không
   `openssl enc` (không có xác thực toàn vẹn). `gnupg` đã có hoặc cài một dòng trên Ubuntu.
5. **Ngân sách Postgres ~2 GB trên máy 8 GB**, không theo công thức 25% RAM thông thường: máy
   này còn chạy hai tiến trình Node, redis và caddy.
6. **ADR-002 mục "Mở" (nhà cung cấp và vùng) vẫn để mở**: chủ dự án chưa cho biết nhà cung
   cấp và vùng của VPS. Runbook để `<nhà cung cấp>` / `<vùng>` ở phần đầu để điền sau.

## Cách kiểm tra

Trên máy dev (đã chạy, tất cả xanh):

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build
```

Mong đợi: lint và format sạch, typecheck 11/11, test 10/10 (api 135 test), build 6/6.

Kiểm cấu hình Compose (cần một `.env.staging` đã điền; dùng file tạm ngoài repo, xóa sau):

```powershell
docker compose -f compose.staging.yaml config
```

Build cả ba image:

```powershell
docker compose -f compose.staging.yaml build api web; docker compose -f compose.staging.yaml --profile etl build migrate
```

Đã build được trên máy dev (Docker 29.9.3, Compose v5.7.1): api 435 MB, web 383 MB,
migrate 400 MB.

Kiểm Caddyfile mà không xin chứng chỉ:

```powershell
docker run --rm -e STAGING_HOST=crm.mocongty.net -e ACME_EMAIL=a@example.com -v "//e/Home_PC/dnl-crm/ops/staging/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

Mong đợi `Valid configuration`, không warning.

Chạy thử stack **không có caddy** (có caddy thì nó sẽ cố xin chứng chỉ cho tên miền thật):

```powershell
docker compose -f compose.staging.yaml up -d --wait postgres redis api web
```

Đã chạy và xác nhận:

- bốn service đều `healthy`;
- `node dist/cli.js migrate` → "Đã chạy migration.";
- `seed` → "6 vai trò mới, 42 mã quyền mới, 135 quyền gán thêm.";
- `create-admin quantri` → in mật khẩu tạm một lần;
- `jobs:daily` chạy hai lần cho cùng kết quả (chạy lại an toàn);
- image api **không có** `typescript` hay `node_modules/.bin/tsc`; api và web đều chạy bằng
  user `node`;
- `https://crm.mocongty.net` đã được nhúng vào bundle của web;
- web trả HTML tiếng Việt ở `/`, và từ container web gọi được `http://api:3001/v1/health`;
- `migrate` (profile `etl`) in đúng hướng dẫn dùng của `@dnl/migrate`.

Dọn sau khi thử: `docker compose -f compose.staging.yaml down -v` và xóa `.env.staging`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

Câu hỏi:

1. **Nhà cung cấp và vùng của VPS?** Để điền vào `docs/runbook-staging.md` và đóng mục "Mở"
   của ADR-002.
2. **Có dùng Cloudflare trước `crm.mocongty.net` không?** Nếu bật proxy (mây vàng) thì
   `TRUST_PROXY_HOPS` phải là `2`, không phải `1`, và Caddy cần cấu hình khác để xin chứng
   chỉ. Runbook hiện khuyến nghị để DNS only.
3. **Bộ dữ liệu export nào dùng để ẩn danh?** Runbook giả định
   `E:\Home_PC\dnl-data\export`. Theo handover S5 (và memo "Hidden seq counters"), hiện chạy
   ETL **không có `seq.csv`** cho tới lúc chuyển hẳn.
4. Pilot cần tài khoản cho 5 người với vai trò gì (NV, TN, QL)? Runbook chỉ tạo một Admin.

Rủi ro, nợ kỹ thuật:

- **`/v1/health` không kiểm database.** Trong lúc thử, api báo `healthy` dù `DATABASE_URL`
  sai mật khẩu (mọi request nghiệp vụ mới lỗi). Nghĩa là `up --wait` xanh **không** chứng
  minh api kết nối được database — runbook vì vậy bắt chạy `migrate` ngay sau `up`, bước đó
  thất bại nếu kết nối sai. Muốn chắc hơn thì cần endpoint readiness có kiểm database:
  **câu hỏi cho phiên API**.
- **Mất `/etc/dnl/backup.pass` là mất toàn bộ bản sao lưu.** Runbook nhắc lưu ra trình quản
  lý mật khẩu; không có cơ chế nào bắt buộc.
- **Một VM là một điểm lỗi duy nhất** (ADR-002 đã chấp nhận). Khôi phục bằng tay theo mục 13
  của runbook, chưa diễn tập.
- **Chưa diễn tập khôi phục.** Runbook mục 9 chỉ kiểm giải mã được bản dump, chưa kiểm
  `pg_restore` chạy thật. Nên làm một lần trước khi pilot bắt đầu.
- Chủ dự án sửa `.env.staging` rồi quên `up -d` lại thì cấu hình không có hiệu lực; đổi
  `NEXT_PUBLIC_API_URL` thì phải build lại `web` (runbook mục 11 có ghi).
- `unattended-upgrades` được đặt tự khởi động lại máy lúc 03:30. Lợi là luôn có bản vá, hại
  là có thể gián đoạn ngắn ban đêm; `restart: unless-stopped` tự bật lại container.
- `pnpm deploy --legacy` là cờ tương thích của pnpm 10. pnpm nâng cấp lớn có thể bỏ cờ này;
  lúc đó đổi sang `inject-workspace-packages` hoặc cài prod trong stage cuối.
- Các câu hỏi còn mở từ S5 (mã trùng khi ETL nạp lại, tỷ lệ hoa hồng 0, đơn "Đã thanh toán"
  mà `con_lai` > 0, các endpoint còn thiếu) **chưa được giải quyết ở phiên này** và vẫn cần
  chốt trước pilot — nhất là việc đối chiếu `con_lai` trên bản ẩn danh, giờ đã làm được trên
  staging.

## Phiên kế tiếp nên bắt đầu bằng

Đọc `CLAUDE.md`, file này, `docs/handover/S5.md` và `docs/adr/ADR-002-hosting.md`.

1. Chủ dự án chạy `docs/runbook-staging.md` trên VPS. Nếu bước nào sai thì sửa runbook trước,
   vì đây là tài liệu vận hành chính.
2. Nạp dữ liệu ẩn danh, rồi **chạy lại kịch bản pilot bằng tay với từng vai trò (NV, TN, QL)**
   như S5 đã đề nghị, và đối chiếu các đơn có `con_lai` > 0 mà trạng thái "Đã thanh toán".
3. Cho e2e chạy được trỏ vào staging (hoặc kết luận rằng e2e chỉ chạy ở CI và staging chỉ
   kiểm bằng tay) để đóng tiêu chí của P4/P5.
4. Theo dõi: Sentry + uptime check (ADR-002), nên làm trước khi pilot chạy thật.

## Bổ sung sau khi chủ dự án cài thật (nhánh `s05c-runbook`)

Chủ dự án chạy runbook trên VPS AZDIGI (Ubuntu 24.04). Ngày 2026-11-30 staging chạy ở
`https://crm.mocongty.net`: chứng chỉ Let's Encrypt hợp lệ, `/v1/health` và trang chủ trả 200.
**Chưa xác nhận** đăng nhập Admin, lịch job, sao lưu, nạp dữ liệu và khôi phục.

Đã sửa trong `docs/runbook-staging.md`:

- user `dnl` tạo không có mật khẩu nên không `sudo` được;
- cấu hình SSH đặt tên `99-` bị `50-cloud-init.conf` đè, đổi thành `00-`;
- đổi tên máy mà không thêm vào `/etc/hosts`;
- repo private nên cần deploy key;
- thiếu liên kết `.env` → `.env.staging`;
- `curl.exe` trên Windows lỗi tra thu hồi chứng chỉ;
- lệnh thử giải mã không khớp được `*` vì thư mục chỉ root đọc được;
- `rclone` phải cấu hình bằng `sudo`;
- khôi phục để lại file dump chưa mã hóa trong `/tmp`.

Các phần "chưa xác nhận" này đã được xác nhận ngày 2026-12-01, xem mục dưới.

## Bổ sung: kết quả kiểm trên staging (2026-12-01, nhánh `s05d-tai-lieu-staging`)

Chủ dự án cài và kiểm xong staging `https://crm.mocongty.net`. Phiên ghi mục này không SSH vào
VPS; các kết quả dưới đây là do chủ dự án xác nhận.

Đã xác nhận:

- đăng nhập Admin;
- timer của job hằng ngày và của sao lưu;
- sao lưu, và giải mã được bản sao lưu;
- nạp dữ liệu ẩn danh, `verify` **PASS 9/9**: 560 khách, 410 đơn, 747 thanh toán;
- thử khôi phục vào database tạm: số dòng khớp. **Chưa chạy ứng dụng trên bản khôi phục.**

**HOÃN: đẩy bản sao lưu sang nơi khác** (runbook mục 10). Bản sao lưu hiện chỉ nằm trên chính
VPS: mất máy là mất cả dữ liệu lẫn bản sao lưu. **Bắt buộc làm trước production** (ADR-002).

Phát hiện:

- **Hệ mới chưa có quản lý người dùng hay đặt lại mật khẩu.**
- Pilot dùng **5 tài khoản có sẵn từ dữ liệu ẩn danh** (runbook mục 6.1); đây là cách tạm cho
  câu hỏi 4 ở trên. Tài khoản chưa đổi mật khẩu vẫn dùng chung `ANON_TEST_PASSWORD`.

Các câu "Chưa chạy thật trên VPS" và "Chưa diễn tập khôi phục" ở trên không còn đúng (trừ việc
chạy ứng dụng trên bản khôi phục). Tiêu chí "e2e xanh trên API thật ở staging" **vẫn chưa đóng**.

Đã sửa trong `docs/runbook-staging.md`:

- mục 6: bỏ chỉ dẫn tạo tài khoản pilot trong ứng dụng, thay bằng dùng tài khoản đã nạp;
- mục 7: cảnh báo về `ANON_TEST_PASSWORD`, nhập bí mật bằng `Read-Host`, `ssh`/`scp` thêm `-i`;
- `journalctl` thêm `sudo`;
- mục 9: giải thích `Broken pipe`, thêm lệnh giải mã toàn bộ;
- mục 13.4 mới: diễn tập khôi phục không dừng ứng dụng.

Việc còn lại: bật đẩy sao lưu trước production; chốt phiên nào làm quản lý người dùng và đặt lại
mật khẩu.
