# Sổ tay vận hành DNL CRM

Một file để tra nhanh: thuật ngữ, chạy thử trên máy, deploy lên `crm.mocongty.net`, chuẩn bị Cloudflare và các checklist.
Soạn ngày 2026-12-12; cập nhật ngày 2026-12-16 theo `main` đến PR #89; mục 8 (lộ trình) cập nhật ngày 2026-12-23, đến S74. Phần Cloudflare (mục 5) vẫn là nội dung ngày 12/12. File này **tóm tắt và chỉ đường**; chi tiết từng bước nằm ở
[`runbook-staging.md`](runbook-staging.md), [`runbook-cutover.md`](runbook-cutover.md), [`uat-pilot.md`](uat-pilot.md),
[`huong-dan-tai-khoan-ha-tang.md`](huong-dan-tai-khoan-ha-tang.md) và [ADR-002](adr/ADR-002-hosting.md).

Cách đọc các nhãn:

- **Chạy ở máy dev (PowerShell)**: máy Windows của bạn, thư mục `C:\dev\dnl-crm` (`E:\Home_PC\dnl-crm` là bản cũ).
- **Chạy ở VPS (bash, qua SSH)**: máy chủ staging, thư mục `/opt/dnl-crm`. Lệnh PowerShell dán vào VPS sẽ lỗi, và ngược lại.
- **(chưa kiểm)**: tôi chưa thử hoặc chưa tra được nguồn; đừng coi là chắc chắn.
- **(đề xuất)**: gợi ý của người soạn, không phải quyết định của dự án.

Không có bí mật, mật khẩu, địa chỉ IP hay dữ liệu khách trong file này. Đừng thêm vào.

## Mục lục

1. [Thuật ngữ](#1-thuật-ngữ)
2. [Chạy thử trên localhost](#2-chạy-thử-trên-localhost)
3. [Lỗi đã gặp và cách xử lý](#3-lỗi-đã-gặp-và-cách-xử-lý)
4. [Deploy và redeploy staging](#4-deploy-và-redeploy-staging)
5. [Chuẩn bị hạ tầng: Cloudflare](#5-chuẩn-bị-hạ-tầng-cloudflare)
6. [Gợi ý thêm: lệnh hằng ngày, GitHub, checklist](#6-gợi-ý-thêm-lệnh-hằng-ngày-github-checklist)
7. [Xuất bản mã mới của hệ cũ (Apps Script)](#7-xuất-bản-mã-mới-của-hệ-cũ-apps-script)
8. [Lộ trình hoàn thiện và tiến độ](#8-lộ-trình-hoàn-thiện-và-tiến-độ)

---

## 1. Thuật ngữ

### 1.1 Các môi trường và đường đi

```
dev (máy bạn)  ->  staging (VPS, crm.mocongty.net)  ->  pilot (nhóm nhỏ dùng thử)  ->  cutover  ->  production
 dữ liệu giả        dữ liệu giả hoặc ẩn danh             vẫn là staging, dữ liệu ẩn danh        dữ liệu thật
```

| Môi trường | Là gì | Dữ liệu | Hiện trạng |
| --- | --- | --- | --- |
| dev | Máy Windows của bạn (`localhost:3000` và `3001`) | Giả | Đang dùng |
| staging | VPS chạy Docker Compose, có tên miền và HTTPS | **Giả hoặc ẩn danh, không bao giờ dữ liệu khách thật** | `crm.mocongty.net` |
| production | Bản dùng thật hằng ngày | Thật | **Chưa có** ([`runbook-cutover.md`](runbook-cutover.md) mục 0, B1) |

### 1.2 Bảng thuật ngữ A–Z

| Thuật ngữ | Nghĩa (một câu) | Ví dụ trong dự án |
| --- | --- | --- |
| ACME / Let's Encrypt | Giao thức và nhà cấp chứng chỉ HTTPS miễn phí, tự gia hạn | Caddy tự xin chứng chỉ cho `crm.mocongty.net` |
| ADR | Tài liệu ghi một quyết định kiến trúc và lý do | `docs/adr/ADR-002-hosting.md` (hosting, môi trường, sao lưu) |
| Anonymize (ẩn danh) | Biến dữ liệu thật thành dữ liệu không truy ngược được nhưng giữ định dạng | `pnpm --filter @dnl/migrate start anonymize` |
| Backup / Restore | Sao lưu / khôi phục từ bản sao lưu | `ops/staging/backup-postgres.sh` chạy 02:00, giữ 7 bản |
| Branch (nhánh) | Dòng thay đổi riêng, tách khỏi `main` | `s17-so-tay-van-hanh` |
| Build | Biến mã nguồn thành bản chạy được | `docker compose -f compose.staging.yaml build`, `pnpm build` |
| Caddy | Phần mềm reverse proxy của staging, tự lo HTTPS | `ops/staging/Caddyfile` |
| CI | Máy chủ tự chạy kiểm tra mỗi khi có PR | `.github/workflows/ci.yml` (lint, typecheck, test, build, e2e) |
| CD | Tự đưa bản đã qua CI lên máy chủ | **Chưa có**: deploy đang làm tay theo mục 4 |
| Cloudflare proxy | Cloudflare đứng giữa người dùng và VPS (mây cam); "DNS only" là mây xám | Mục 5 |
| Commit | Một lần ghi nhóm thay đổi vào lịch sử Git, kèm mô tả | `API: pnpm dev tự nạp .env ở thư mục gốc` |
| Container / Image | Image là gói đóng sẵn của một app; container là bản đang chạy từ image | `dnl-crm/api:staging`, `dnl-crm/web:staging` |
| Cutover | Thời điểm chuyển hẳn từ CRM Google Sheets cũ sang hệ mới, bắt đầu dùng dữ liệu thật | `runbook-cutover.md` |
| Deploy | Đưa app lên máy chủ để chạy | Mục 4 |
| Redeploy / Upgrade | Thay bản đang chạy bằng bản mới hơn | Runbook mục 11 "Nâng cấp phiên bản" |
| DNS | Hệ thống đổi tên miền thành địa chỉ IP | Bản ghi `A` tên `crm` trỏ về VPS |
| Docker Compose | Công cụ khai báo và chạy nhiều container cùng lúc | `compose.yaml` (dev), `compose.staging.yaml` (staging) |
| Downtime | Thời gian app không dùng được | Vài giây khi `up -d` thay container; chưa đo (chưa kiểm) |
| `.env` | File biến cấu hình trên máy, không vào git | `.env` (dev), `.env.staging` (VPS, quyền 600) |
| E2E test | Test chạy cả luồng qua trình duyệt thật trên API thật | `pnpm e2e` (Playwright); xóa và tạo lại database `dnl_e2e` |
| Environment (môi trường) | Một nơi chạy app riêng với database riêng | dev, staging, production |
| ETL / Data migration | Rút dữ liệu từ hệ cũ, biến đổi, nạp vào hệ mới | `tools/migrate`: `extract`, `transform`, `load`, `verify` |
| Handover | Tài liệu bàn giao cuối mỗi phiên làm việc | `docs/handover/S17.md` |
| Healthcheck | Địa chỉ để hỏi "app còn sống không" | `/v1/health` (sống), `/v1/health/ready` (có database và Redis) |
| Hotfix | Bản sửa gấp cho lỗi đang xảy ra ở hệ đang chạy | Làm bằng nhánh riêng rồi deploy như bình thường |
| HTTPS / TLS | Mã hóa đường truyền giữa trình duyệt và máy chủ | Cookie `COOKIE_SECURE=true` |
| Integration test | Test có database và Redis thật, không qua trình duyệt | `pnpm test:int` (cần `pnpm db:up`) |
| Lint / format / typecheck | Kiểm phong cách, định dạng và kiểu của mã | `pnpm lint`, `pnpm format:check`, `pnpm typecheck` |
| Merge | Gộp nhánh đã duyệt vào `main` | Chủ dự án bấm merge PR |
| Migration (schema) | Cập nhật cấu trúc bảng database theo mã mới | `db:migrate` / `node dist/cli.js migrate` |
| Monorepo / turbo | Nhiều gói trong một repo; turbo build gói theo đúng thứ tự | `apps/*`, `packages/*`, `turbo.json` |
| Node.js / pnpm | Môi trường chạy JavaScript / trình cài gói | Node 22, pnpm 10.34.9 |
| Pilot | Giai đoạn một nhóm nhỏ người thật dùng thử trước khi triển khai rộng | Nhóm nội bộ 5 người (NV, TN, QL), theo handover S6d |
| Port (cổng) / PID | Cổng là "cửa" một chương trình lắng nghe; PID là số hiệu tiến trình | Web 3000, API 3001; PID 26280 từng giữ cổng 3001 |
| Production | Bản dùng thật hằng ngày với dữ liệu thật | Chưa dựng |
| Pull request (PR) | Đề nghị gộp một nhánh vào `main`, có chỗ để duyệt và chạy CI | PR #28 (`pnpm dev` tự nạp `.env`) |
| Push / Pull / Clone | Đẩy commit lên GitHub / kéo về máy / tải cả repo | VPS `git pull --ff-only origin main` |
| R2 | Kho lưu file của Cloudflare, dùng cho file đính kèm | Runbook mục 16 (khác Cloudflare proxy) |
| Release | Một phiên bản được chốt để phát hành | Chưa dùng tag phiên bản (chưa kiểm) |
| Reverse proxy | Cửa nhận mọi truy cập rồi chuyển vào đúng app phía sau | Caddy: `/v1/*` sang api, còn lại sang web |
| Rollback | Quay về bản trước khi bản mới lỗi | Mục 4.6 |
| Seed | Nạp dữ liệu nền cần thiết như vai trò, quyền | `db:seed` (vai trò, 51 mã quyền, ma trận mặc định) |
| Sentry | Dịch vụ gom lỗi của app | Bật khi có `SENTRY_DSN` |
| Smoke test | Thử nhanh các chức năng sống còn sau khi deploy | `pnpm smoke:staging` (chỉ đọc) |
| SSH / VPS | Cách đăng nhập máy chủ từ xa / máy chủ thuê | Đăng nhập VPS rồi vào `/opt/dnl-crm` |
| Staging | Môi trường thử giống thật trước khi dùng thật, dữ liệu giả hoặc ẩn danh | `crm.mocongty.net` |
| systemd timer | Lịch chạy việc định kỳ trên Linux | `jobs:daily` 06:00 và sao lưu 02:00, giờ `Asia/Ho_Chi_Minh` |
| UAT | Người dùng tự kiểm xem app có làm đúng nghiệp vụ không | [`uat-pilot.md`](uat-pilot.md) |
| Unit test | Test từng hàm riêng lẻ, không cần Docker | `pnpm test` |
| Uptime monitor | Dịch vụ ngoài gọi app định kỳ và báo khi hỏng | Runbook mục 14.2; hiện đang hoãn theo quyết định của chủ dự án |
| Worktree | Thư mục làm việc riêng của một nhánh, để nhiều phiên không đè nhau | `.claude/worktrees/...` |
| Zero-downtime deploy | Deploy mà người dùng không bị gián đoạn | Cách hiện tại chưa phải |

---

## 2. Chạy thử trên localhost

### 2.1 Phần mềm cần có

| Phần mềm | Yêu cầu của dự án | Ghi chú |
| --- | --- | --- |
| Node.js | 22 LTS (`.nvmrc` ghi `22`, `engines` ghi `>=22.13`) | Máy dev có Node 22 ở `C:\dev\node22`; `node --version` ra 26 thì terminal đang dùng bản khác |
| pnpm | 10.34.9 (`packageManager` trong `package.json`) | Cài: `npm i -g pnpm@10.34.9` |
| Docker Desktop | Bản mới | Chạy Postgres 16, Redis, S3 giả ở dev |
| Git | Bản mới | |
| Chromium cho Playwright | Chỉ khi chạy e2e | `pnpm --filter @dnl/web exec playwright install chromium` |

### 2.2 Mỗi lần mở máy

Chạy ở máy dev (PowerShell):

```powershell
cd C:\dev\dnl-crm
```

```powershell
pnpm db:up
```

```powershell
pnpm dev
```

Giữ cửa sổ này mở khi dùng app, `Ctrl+C` để tắt. Mở:

- Web: http://localhost:3000
- API: http://localhost:3001/v1/health, phải thấy trạng thái `ok`.

Hết việc thì `pnpm db:down` (chỉ dừng container, **không** mất dữ liệu).

### 2.3 Sau khi `git pull` (có mã mới)

Chạy ở máy dev (PowerShell), từng lệnh một, lệnh nào lỗi thì dừng:

```powershell
git switch main
```

```powershell
git pull
```

```powershell
pnpm i
```

```powershell
pnpm db:up
```

```powershell
pnpm turbo run build --filter=@dnl/domain --filter=@dnl/contracts
```

```powershell
pnpm --filter @dnl/api db:migrate
```

```powershell
pnpm --filter @dnl/api db:seed
```

```powershell
pnpm dev
```

Vì sao có bước build gói dùng chung: gói trong `packages/` xuất từ thư mục `dist/`, còn `db:migrate` chỉ chạy `tsc` của API
chứ không build các gói nó dùng. `dist/` cũ thì TypeScript báo lỗi (xem mục 3). `pnpm dev` thì turbo tự build.

`seed` cần chạy lại vì mã quyền tăng theo phiên bản; chạy lại an toàn. `db:seed-he-thong-tk` (danh mục tài khoản TT 133 / TT 99)
chỉ chạy **sau** khi đã nạp dữ liệu cũ bằng ETL, nếu chạy trước thì bước nạp bị trùng mã.

### 2.4 Đăng nhập, tài khoản, quên mật khẩu

- Đăng nhập bằng tài khoản Admin bạn đã có tại http://localhost:3000.
- Database trắng, chưa có tài khoản nào (thay `<username>`):

```powershell
pnpm --filter @dnl/api create-admin <username>
```

Lệnh in mật khẩu ngẫu nhiên **một lần**, bắt buộc đổi khi đăng nhập lần đầu.

- Quên mật khẩu, in mật khẩu tạm một lần và đăng xuất mọi thiết bị:

```powershell
pnpm --filter @dnl/api reset-password <username>
```

### 2.5 `.env` được API tự nạp (từ PR #28)

- Tạo một lần: sao chép `.env.example` thành `.env` ở thư mục gốc, điền `JWT_ACCESS_SECRET` (chuỗi ngẫu nhiên, ít nhất 32 byte). `.env` không vào git.
- Sinh khóa:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- `pnpm dev` của API và các lệnh `db:migrate`, `db:seed`, `db:seed-he-thong-tk`, `create-admin`, `reset-password`, `check-storage`, `jobs:daily` đều chạy
  `node --env-file-if-exists=../../.env`, nên tự đọc `.env`. Biến đã đặt sẵn trong shell được ưu tiên hơn file. `start` không nạp (production lấy env từ Compose).
- Vì sao phải làm vậy: API chỉ đọc biến môi trường của tiến trình (`loadEnv()`), trong khi `.env` trước đó chỉ Docker Compose đọc. Qua `pnpm dev`, turbo 2 (chế độ strict)
  còn lọc bỏ cả biến đặt trong shell vì `turbo.json` không khai báo, nên API báo `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET` là `undefined`.
- Lưu ý an toàn: các lệnh CLI giờ đọc `.env` gốc nếu có. Đừng đặt `DATABASE_URL` của staging hay dữ liệu thật vào file này.

### 2.6 Cần dữ liệu để xem app

Database mới thì màn hình trống. Dữ liệu giả: xem [`runbook-staging.md`](runbook-staging.md) mục 7.4 (`fake`, `extract`, `transform`, rồi `load`).
Dữ liệu thật **không** vào dev hay staging.

### 2.7 Các lệnh kiểm tra mã

| Lệnh | Việc | Cần Docker |
| --- | --- | --- |
| `pnpm test` | Unit test mọi gói | Không |
| `pnpm test:int` | Test với Postgres, Redis, S3 giả | Có (`pnpm db:up`) |
| `pnpm e2e` | Playwright trên API thật; **xóa và tạo lại database `dnl_e2e`**; cổng 3000 và 3001 phải trống | Có |
| `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Kiểm kiểu, ESLint, Prettier | Không |
| `pnpm build` | Build mọi gói | Không |

---

## 3. Lỗi đã gặp và cách xử lý

| Triệu chứng | Nguyên nhân | Cách xử lý |
| --- | --- | --- |
| `localhost:3001` báo "refused to connect"; log API: `Cấu hình môi trường không hợp lệ: DATABASE_URL, REDIS_URL, JWT_ACCESS_SECRET: expected string, received undefined` | API không thấy biến môi trường: script cũ không nạp `.env`, và turbo strict lọc biến của shell | Dùng bản có PR #28 (`git pull`), có `.env` ở thư mục gốc với `JWT_ACCESS_SECRET` đã điền; cửa sổ mới không phải nạp biến tay |
| `pnpm --filter @dnl/api db:migrate` báo lỗi TypeScript, ví dụ `Argument of type '"KENH_NHAC"' is not assignable ...` ở `src/db/schema/fin.ts` | `packages/domain/dist` là bản build cũ, thiếu enum mới; `db:migrate` không tự build gói phụ thuộc | `pnpm turbo run build --filter=@dnl/domain --filter=@dnl/contracts`, rồi chạy lại `db:migrate` |
| Cổng 3000 hoặc 3001 đang bận, hoặc `pnpm dev` / `pnpm e2e` không lên | Một tiến trình `node` cũ (phiên khác, lần chạy trước) còn giữ cổng | Xem cách tìm và tắt ngay dưới bảng |
| `pnpm i` chạy rất lâu (hơn 10 phút), log `downloaded 0, reused ...` | Kho cache pnpm ở ổ khác với dự án nên không tạo được hard link, phải copy từng file; antivirus quét `node_modules` | `pnpm store path` để xem; nếu ở ổ `C:` mà dự án ở `E:`, đặt `pnpm config set store-dir E:\.pnpm-store --global`; để cài chạy xong, đừng ngắt giữa chừng |
| Trên VPS dán `$env:SMOKE_BASE_URL = '...'; pnpm smoke:staging` thì báo `:SMOKE_BASE_URL: command not found` và `pnpm: command not found` | Lệnh PowerShell chạy nhầm trên máy Linux; VPS không có pnpm và không cần | Smoke test chạy ở **máy dev** (PowerShell); trên VPS chỉ dùng lệnh bash trong mục 4 |
| Log `pnpm dev` lặp hàng loạt dòng `Restarting 'dist/main.js'` | `tsc --watch` ghi lại từng file trong `dist` nên `node --watch` khởi động lại theo | Bình thường; chỉ lo khi có lỗi đỏ ở cuối |
| `node --version` ra 26.x | Máy dùng Node lệch `.nvmrc` (22) | Dùng Node 22 ở `C:\dev\node22`: trong cửa sổ PowerShell đó chạy `$env:Path = "C:\dev\node22;$env:Path"` |
| Smoke test PASS nhưng không chắc bản mới đã lên | Smoke test chỉ chứng minh app sống, không chứng minh phiên bản | Trên VPS: `git log -1 --oneline` và `docker compose -f compose.staging.yaml ps` (mục 4.4) |

**Tìm và tắt tiến trình giữ cổng** (chạy ở máy dev, PowerShell). Chỉ tắt tiến trình **bạn biết là của mình**; nếu không chắc,
hỏi lại phiên đã bật nó:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3000,3001 -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess
```

```powershell
Get-CimInstance Win32_Process -Filter "ProcessId=<PID>" | Select-Object ProcessId,Name,CreationDate,CommandLine
```

```powershell
Stop-Process -Id <PID>
```

`Access is denied` thì đóng cửa sổ terminal đã khởi động nó, hoặc Task Manager chọn End task. Tiến trình cha (`concurrently`, `tsc --watch`)
có thể còn, và cổng bị chiếm lại ngay thì phải tắt cả chúng.

---

## 4. Deploy và redeploy staging

### 4.1 Hiểu đúng cách mã lên VPS

- VPS **không lấy mã từ máy bạn**. Nó `git pull` nhánh `main` trên GitHub, bằng một deploy key **chỉ đọc** (runbook mục 4), trong thư mục `/opt/dnl-crm`.
- Vì vậy chỉ cái đã **merge vào `main`** mới lên được. Nhánh đang làm, file chưa commit trên máy bạn không lên.
- Image được build **trên VPS** (không qua registry). `up -d` tạo lại container với image mới.
- Deploy hiện là **làm tay** (chưa có CD). Việc đổi nhánh `main` không tự đổi staging.
- Không cần dừng các phiên đang làm trên nhánh riêng. Chỉ nên tạm đừng merge PR mới trong lúc deploy để biết chắc mình đã đưa bản nào.

### 4.2 Trước khi deploy (kiểm ở máy dev)

- PR đã merge, **CI xanh trên đúng commit sẽ deploy** (GitHub → Actions, hoặc trang PR).
- Báo người đang pilot về khoảng gián đoạn ngắn.
- Biết commit đích: `git fetch` rồi `git log -1 --oneline origin/main`.

### 4.3 Các bước (theo runbook mục 11, bổ sung bước 7)

Đăng nhập SSH vào VPS rồi chạy từng lệnh một **ở VPS (bash)**; lệnh nào lỗi thì dừng và dán log lại.

1. Ghi lại bản đang chạy, để còn đường quay về:

```bash
cd /opt/dnl-crm && git log -1 --oneline
```

2. Sao lưu database:

```bash
sudo systemctl start dnl-backup.service
```

3. Lấy mã mới (`--ff-only` từ chối nếu lịch sử không đi thẳng), rồi kiểm commit đúng bản đích:

```bash
git pull --ff-only origin main
```

```bash
git log -1 --oneline
```

4. Build image (vài phút; bản cũ vẫn chạy trong lúc này):

```bash
docker compose -f compose.staging.yaml build
```

5. Chuyển sang bản mới (`--wait` chờ mọi healthcheck xanh):

```bash
docker compose -f compose.staging.yaml up -d --wait
```

6. Cập nhật cấu trúc database:

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js migrate
```

7. Cập nhật vai trò và quyền. **(đề xuất)**: runbook mục 11 chưa ghi bước này, nhưng số mã quyền đã tăng (42 → 51) nên cần; chạy lại an toàn:

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js seed
```

8. Chỉ khi cần danh mục tài khoản TT 133 / TT 99 và đã nạp xong dữ liệu cũ:

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js seed-he-thong-tk
```

Trong image production gọi `node dist/cli.js <lệnh>`, **không** dùng pnpm script (image không có TypeScript).

**Việc riêng của đợt PR #85–#89** (cập nhật từ bản trước đó):

- Bắt buộc chạy bước 6 (`migrate`, thêm migration `0017` và `0018`) **rồi** bước 7 (`seed`, gán quyền `KH_PHI` cho Quản lý, Admin).
- Sau đó, người cần sửa mức phí mà không phải Quản lý hay Admin: Admin cấp `KH_PHI` riêng ở trang tài khoản người dùng. Người được cấp tải lại trang.
- Thử nhanh: sửa mức phí dịch vụ của một khách giả. Thử thêm màn công việc, dự án (PR #88) và Bảng việc, lịch năm (PR #89); tải tệp cần R2 (runbook mục 16).

**Email gửi qua Resend (mặc định tắt).** Muốn bật trên staging thì làm theo runbook mục 17: điền khối biến email vào `.env.staging`
(`EMAIL_CHE_DO=danh_sach`, không bao giờ `that`), gửi thư thử bằng `node dist/cli.js email:thu <địa chỉ>`, rồi mới bật nhắc nợ.
Khóa API (`SMTP_PASS`) tự điền trên VPS, không gửi vào chat, không commit.

### 4.4 Kiểm sau deploy

Chạy ở VPS (bash): đúng commit, mọi service `running (healthy)` và cột `CREATED` là vừa tạo lại:

```bash
git log -1 --oneline
```

```bash
docker compose -f compose.staging.yaml ps
```

```bash
docker compose -f compose.staging.yaml logs --since 10m api | grep -i error
```

Chạy ở máy dev (PowerShell): smoke test chỉ đọc (health, readiness, trang đăng nhập, header bảo mật, hạn chứng chỉ, route cần đăng nhập trả 401):

```powershell
$env:SMOKE_BASE_URL = 'https://crm.mocongty.net'; pnpm smoke:staging
```

Rồi mở https://crm.mocongty.net, đăng nhập bằng một tài khoản thử và xem màn hình chính. Không dùng tài khoản Admin hay người pilot cho smoke test có đăng nhập (runbook mục 14.4).
**Không** chạy `pnpm e2e` vào staging.

### 4.5 Khi nào cần làm thêm gì

| Bạn đổi | Cần làm (ở VPS) |
| --- | --- |
| Mã nguồn (đã merge vào `main`) | Mục 4.3 |
| `.env.staging` | `docker compose -f compose.staging.yaml up -d --wait` (không cần build) |
| Hostname hoặc `NEXT_PUBLIC_API_URL` | `docker compose -f compose.staging.yaml build --no-cache web`, rồi `up -d --wait` (giá trị này gắn vào bundle lúc build) |
| `ops/staging/Caddyfile` | `docker compose -f compose.staging.yaml restart caddy` |
| `ops/staging/postgres.conf` | `docker compose -f compose.staging.yaml restart postgres` |
| File systemd trong `ops/staging/` | `sudo cp ... /etc/systemd/system/ && sudo systemctl daemon-reload` |
| Đĩa đầy (`no space left`) | `docker image prune -f` và `docker builder prune -f` |

### 4.6 Khi deploy hỏng: rollback và khôi phục

Mục 13 của runbook là nguồn chính. Tóm tắt để chọn đường:

| Tình huống | Hướng xử lý |
| --- | --- |
| App lỗi nhưng chưa chạy `migrate` | Quay mã về commit đã ghi ở bước 1, build lại, `up -d --wait` (**đề xuất, chưa diễn tập**) |
| Đã `migrate`, mã mới lỗi | Migration không tự đảo ngược; thường phải **khôi phục database** từ bản sao lưu vừa tạo ở bước 2 (runbook 13.3) |
| Container hỏng, dữ liệu vẫn ổn | Dựng lại stack, không mất dữ liệu (runbook 13.2) |
| Muốn thử bản sao lưu có nạp lại được không | Diễn tập khôi phục không dừng app (runbook 13.4) |
| Hỏng nặng | Staging dùng dữ liệu ẩn danh nên làm lại từ đầu được, khoảng 30 phút (runbook 13.5) |

Quay mã về bản cũ, chạy ở VPS (bash), **(đề xuất, chưa diễn tập)**; thay `<sha>` bằng mã ở bước 1:

```bash
git switch --detach <sha>
```

```bash
docker compose -f compose.staging.yaml build && docker compose -f compose.staging.yaml up -d --wait
```

Xong việc thì trở lại nhánh để lần pull sau không lỗi:

```bash
git switch main
```

Dựng lại stack không mất dữ liệu (`down` không xóa volume; **đừng** dùng `down -v` trừ khi muốn xóa sạch staging):

```bash
docker compose -f compose.staging.yaml down && docker compose -f compose.staging.yaml up -d --wait
```

Khi lỗi mà không biết nguyên nhân: xem bảng tra nhanh ở runbook mục 13.1 (chứng chỉ, 502, thiếu biến môi trường, hết phiên liên tục, hết RAM khi build...).

---

## 5. Chuẩn bị hạ tầng: Cloudflare

> **Trạng thái:** có dùng Cloudflare phía trước `crm.mocongty.net` hay không **vẫn là câu hỏi mở** (handover S5b, câu 2). Runbook hiện khuyến nghị **DNS only** (mây xám).
> Mục này chỉ là hướng dẫn chuẩn bị, **chưa làm gì trên Cloudflare, VPS hay DNS thật**. Các chỗ cần quyết định nằm ở mục 5.8.
> Nguồn bên ngoài đã tra ngày 2026-12-12 (liên kết ở cuối mục); chi tiết giao diện dashboard có thể đã đổi.

Đừng nhầm hai việc dùng cùng tên Cloudflare:

| Việc | Là gì | Trạng thái |
| --- | --- | --- |
| Cloudflare R2 | Kho lưu file đính kèm (ADR-003), cấu hình `FILE_S3_*`, runbook mục 16 | Đã có hướng dẫn, chỉ file giả |
| Cloudflare proxy / Tunnel | Cloudflare đứng trước web và API để bảo vệ, tăng tốc, che IP máy chủ | **Chưa quyết định**, là nội dung mục này |

### 5.1 Ba mô hình để chọn

| Mô hình | Cách hoạt động | Cần đổi trong dự án |
| --- | --- | --- |
| **A. DNS only (hiện tại)** | Cloudflare chỉ giữ bản ghi DNS (mây xám); người dùng nối thẳng vào VPS, Caddy xin chứng chỉ như hiện nay | Không đổi gì |
| **B. Proxy (mây cam)** | Người dùng nối vào Cloudflare, Cloudflare nối vào Caddy trên VPS | Mục 5.3 đến 5.6: chế độ SSL, cách có chứng chỉ, tin IP Cloudflare ở Caddy, số hop, tường lửa |
| **C. Cloudflare Tunnel** | `cloudflared` trên VPS gọi **ra** Cloudflare, VPS không cần mở cổng 80/443 ra Internet | Thêm container `cloudflared`, bỏ mở 80/443, đổi quy tắc tường lửa; chưa có trong repo (chưa kiểm chi tiết) |

Mô hình A chạy được ngay và đủ cho staging. B và C chỉ đáng làm khi cần lớp bảo vệ (WAF, giới hạn truy cập) hoặc che địa chỉ VPS.

### 5.2 DNS

| Việc | Hướng dẫn |
| --- | --- |
| Đưa tên miền về Cloudflare | Đổi nameserver của `mocongty.net` sang cặp Cloudflare cấp; làm ở nơi quản lý tên miền. Giữ nguyên các bản ghi mail (MX...) và để chúng ở **DNS only** |
| Bản ghi trỏ vào VPS | `A` (và `AAAA` nếu VPS có IPv6) tên `crm`, giá trị là IP của VPS; đã có sẵn theo runbook mục 3 |
| Proxied hay DNS only | Mây cam = có proxy (mô hình B); mây xám = không (mô hình A) |
| TTL | Với bản ghi proxy, TTL do Cloudflare quản; khi cần quay lại thì chuyển mây cam về mây xám |
| Kiểm | `dig +short crm.mocongty.net`: bản ghi proxy trả về IP của Cloudflare, không phải IP VPS |

Quay lui rất nhanh: đổi bản ghi về mây xám (DNS only). Làm trên dashboard Cloudflare, không cần đụng VPS.

### 5.3 Chế độ SSL/TLS và chứng chỉ (chỉ cho mô hình B)

- Đặt chế độ **Full (strict)** (khuyến nghị). Cloudflare khi đó kiểm chứng chỉ của VPS: chưa hết hạn, do CA công khai (như Let's Encrypt) hoặc Cloudflare Origin CA cấp, và tên khớp hostname.
  Chứng chỉ Let's Encrypt của Caddy **dùng được** với Full (strict).
- Không dùng Flexible: chặng Cloudflare đến VPS không mã hóa (kiến thức chung, chưa kiểm trong phiên này).
- Chứng chỉ hết hạn mà chế độ Full (strict) thì Cloudflare **không tự hạ** xuống Full, người dùng thấy lỗi 526: phải giữ chứng chỉ trên VPS còn hạn.

Chọn một cách có chứng chỉ trên VPS khi bật proxy:

| Cách | Ưu | Nhược |
| --- | --- | --- |
| **Giữ Let's Encrypt, xác thực DNS-01** qua module `caddy-dns/cloudflare` và API token riêng | Chắc chắn chạy được sau proxy; chứng chỉ tự gia hạn | Image `caddy:2-alpine` trong `compose.staging.yaml` là bản gốc, **không có module này**; phải build Caddy riêng (xcaddy) và đổi compose. Cần API token Cloudflare quyền sửa DNS, là bí mật |
| Giữ Let's Encrypt, xác thực HTTP-01 | Không đổi image | Cộng đồng Caddy báo lúc chạy được lúc lỗi khi sau proxy; TLS-ALPN-01 thì lỗi vì Cloudflare chặn |
| **Cloudflare Origin CA** (chứng chỉ do Cloudflare cấp, đặt thủ công cho Caddy) | Không cần xin hay gia hạn qua ACME, hạn dài | Chỉ Cloudflare tin; tắt proxy (mây xám) thì trình duyệt báo lỗi chứng chỉ; phải sửa `Caddyfile` để dùng file chứng chỉ |
| Tunnel (mô hình C) | Chứng chỉ phía người dùng do Cloudflare lo; không mở cổng | Mô hình khác hẳn, phải thêm `cloudflared` |

### 5.4 Khóa cổng 80/443 chỉ cho Cloudflare vào (mô hình B)

- Ý tưởng: sau khi bật proxy, VPS chỉ cần nhận kết nối từ dải IP của Cloudflare, người khác nối thẳng vào IP VPS thì bị chặn. Danh sách dải IP chính thức ở https://www.cloudflare.com/ips/ và **có thể đổi theo thời gian**, nên phải có cách cập nhật định kỳ.
- Hiện tường lửa theo runbook mục 1.4 mở `22/tcp`, `80/tcp`, `443/tcp`, `443/udp` cho mọi nguồn. Chỉ giới hạn nguồn cho 80/443; **giữ nguyên SSH** theo cách runbook (khóa SSH và fail2ban).
- **Cảnh báo (kiến thức chung, chưa kiểm trên VPS này):** cổng Docker publish thường đi **vòng qua `ufw`**, nên rule `ufw` giới hạn IP cho cổng 80/443 do Caddy publish có thể không có tác dụng; khi làm thật phải kiểm bằng cách thử nối từ một IP không thuộc Cloudflare.
- Phương án khác: **Authenticated Origin Pulls** (Cloudflare gửi chứng chỉ khách để VPS xác minh) cần VPS vẫn nhận kết nối vào; và **không dùng chung** với Tunnel (theo tài liệu Cloudflare).

### 5.5 Các tùy chọn nên cân nhắc trên Cloudflare

| Tùy chọn | Ghi chú |
| --- | --- |
| Always Use HTTPS | Chuyển http sang https ở Cloudflare; chỉ hiện khi chế độ SSL không phải Off |
| HSTS | `Caddyfile` **đã gửi** `Strict-Transport-Security: max-age=31536000; includeSubDomains`. HSTS không đảo ngược trong thời hạn `max-age`; chỉ bật ở một nơi, và đừng bật khi chưa chắc HTTPS luôn chạy |
| WAF và giới hạn tần suất | Gói Free chỉ có quy tắc đếm theo IP với hành động Block, giới hạn thời lượng; **kiểm lại trên dashboard** gói đang dùng. Hữu ích cho `/v1/auth/*` (đăng nhập) |
| Bot Fight Mode | Công tắc bật tắt, **không loại trừ được** bằng quy tắc ở gói Free. Có thể chặn nhầm truy cập tự động hợp lệ như uptime monitor, smoke test, app mobile (chưa kiểm): thử trước |
| Cloudflare Access | Bắt đăng nhập (email, mã) trước khi vào web, gói Free tới 50 người; mỗi người đăng nhập chiếm một chỗ. Với staging dùng chung **một hostname** cho web, API và link công khai cho khách (`/bao-gia/<token>`), nên phải thiết kế riêng: chặn cả `/v1/*` có thể làm app mobile và link công khai không dùng được |

Với staging ít người dùng, thứ tự ưu tiên hợp lý (đề xuất): Full (strict), Always Use HTTPS, rồi giới hạn tần suất cho đăng nhập; Access và Bot Fight Mode để sau khi đã thử.

### 5.6 Những điểm phải kiểm hoặc đổi trong dự án khi bật proxy

| # | Chỗ | Hiện tại | Khi có Cloudflare phía trước |
| --- | --- | --- | --- |
| 1 | `TRUST_PROXY_HOPS` (`.env.staging`, đọc ở `apps/api/src/app.ts`) | `1` (đúng một proxy: Caddy) | Số hop phải đúng, xem phân tích bên dưới. Dùng cho `req.ip` |
| 2 | Cấu hình Caddy (`ops/staging/Caddyfile`) | Không khai báo proxy nào là tin cậy | Phải khai báo dải IP Cloudflare là tin cậy (`trusted_proxies`, có thể kèm `trusted_proxies_strict` từ Caddy 2.8, và `client_ip_headers`); nếu không, API chỉ thấy IP của Cloudflare |
| 3 | Lấy IP thật của người dùng | Từ `X-Forwarded-For` do Caddy đặt | Cloudflare khuyến nghị đọc `CF-Connecting-IP` (một IP, ổn định) thay vì `X-Forwarded-For` |
| 4 | `LOGIN_IP_THRESHOLD` (mặc định 20) | Khóa tạm theo IP từ lần sai thứ 20 | Nếu IP sai (mọi người cùng một IP của Cloudflare) thì **một người nhập sai nhiều lần có thể khóa cả công ty**; ngược lại IP bị giả thì khóa không có tác dụng |
| 5 | Giới hạn tần suất trang công khai (60 lần/phút theo IP, handover S4b) | Theo IP | Cùng vấn đề với mục 4 |
| 6 | `COOKIE_SECURE`, `CORS_ORIGINS`, `WEB_BASE_URL` | `true`, `https://crm.mocongty.net` | Suy luận: **không đổi** vì hostname và HTTPS phía người dùng không đổi (chưa kiểm trên hệ thật) |
| 7 | Healthcheck trong Compose (`/v1/health`) | Gọi nội bộ | Không đổi. Uptime monitor ngoài (`/v1/health/ready`) đi qua Cloudflare nên chịu WAF và Bot Fight Mode |
| 8 | `pnpm smoke:staging` | Kiểm HSTS và hạn chứng chỉ | Qua proxy, chứng chỉ người dùng thấy là của Cloudflare, không phải của Caddy; ý nghĩa của hai mục này đổi (chưa kiểm) |
| 9 | Runbook mục 3 và 13.1 | Ghi "DNS only", "thêm Cloudflare proxy thì `TRUST_PROXY_HOPS` là 2" | Cần sửa lại khi đã chọn mô hình; **không** tự đổi trước khi chủ dự án quyết định |
| 10 | Kho file R2 | Tải lên qua địa chỉ R2, không qua `crm.mocongty.net` | Suy luận: không đổi (chưa kiểm) |

**Phân tích về số hop (suy ra từ tài liệu Caddy và `app.ts`, chưa thử trên hệ thật):**

- Theo tài liệu Caddy, mặc định Caddy **không tin proxy nào** và bỏ qua `X-Forwarded-For` gửi tới, rồi tự đặt lại bằng địa chỉ của bên nối trực tiếp.
  Với Cloudflare phía trước, bên nối trực tiếp là máy của Cloudflare, nên API nhận một chuỗi chỉ chứa IP Cloudflare.
- `app.ts` tin đúng `TRUST_PROXY_HOPS` hop. Khi đó cả `1` lẫn `2` đều làm `req.ip` thành IP Cloudflare, không phải IP người dùng.
  Vì vậy chỉ đổi số từ `1` sang `2` (như runbook đang ghi) **chưa đủ** nếu Caddy chưa tin dải IP Cloudflare.
- Sau khi Caddy đã tin dải IP Cloudflare, chuỗi sẽ chứa IP người dùng và IP Cloudflare; số hop đúng phụ thuộc cấu hình chi tiết, **phải thử** trước khi chốt.
- Cách thử trên staging, sau khi cấu hình, **ở VPS (bash)**: đăng nhập thử rồi xem IP API ghi lại (mỗi lần đăng nhập đều có một dòng nhật ký):

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d dnl_crm -c "select at, action, ip from sys.audit_log where action like 'auth.login%' order by id desc limit 5;"
```

IP in ra phải là IP công cộng của máy bạn đang dùng, không phải dải IP Cloudflare. Nếu sai thì chỉnh Caddy hoặc `TRUST_PROXY_HOPS`, rồi thử lại.

### 5.7 Thứ tự làm đề xuất khi chủ dự án chọn mô hình B

1. Quyết định các câu ở mục 5.8; chuẩn bị tài khoản Cloudflare và đưa `mocongty.net` về Cloudflare (mây xám, chưa proxy). Kiểm staging vẫn chạy bình thường.
2. Chốt cách có chứng chỉ (mục 5.3); nếu chọn DNS-01 thì build Caddy riêng và thử trước ở mây xám.
3. Cấu hình Caddy tin dải IP Cloudflare; đặt `TRUST_PROXY_HOPS` theo kết quả thử; `up -d`.
4. Đặt chế độ **Full (strict)**, rồi chuyển bản ghi sang mây cam.
5. Kiểm: trang đăng nhập, đăng nhập thử, truy vấn nhật ký ở mục 5.6 thấy IP đúng, `pnpm smoke:staging`.
6. Khóa nguồn vào cổng 80/443 chỉ cho Cloudflare (mục 5.4), rồi bật các tùy chọn ở mục 5.5 từng cái một.
7. Cập nhật runbook mục 3, 13.1 và `.env.staging.example` theo mô hình đã chọn (phiên riêng).

Có sự cố thì quay lại mây xám.

### 5.8 Câu hỏi cho chủ dự án

1. **Chọn mô hình nào** cho staging: A (DNS only), B (proxy) hay C (Tunnel)? Production sau này có theo cùng mô hình không, và dùng tên miền nào?
2. Nếu chọn B: chứng chỉ theo **DNS-01** (phải build Caddy riêng và giữ một API token Cloudflare trên VPS) hay **Origin CA**?
3. Có cần **Cloudflare Access** cho staging không, và ai nằm trong danh sách được vào? Chấp nhận việc app mobile và link công khai phải có ngoại lệ không?
4. Có **giới hạn tần suất / WAF** ngay không, hay chỉ bật Full (strict) và Always Use HTTPS trước?
5. Uptime monitor (runbook mục 14.2) đang hoãn: nếu bật proxy thì cần cho phép nó đi qua WAF.
6. Ai giữ tài khoản Cloudflare và token (quyền tối thiểu, lưu trong trình quản lý mật khẩu, **không** gửi vào chat hay commit)?

### 5.9 Nguồn đã tra (2026-12-12)

- [Caddy: reverse_proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) và [tùy chọn toàn cục (`trusted_proxies`, `client_ip_headers`)](https://caddyserver.com/docs/caddyfile/options)
- [Cloudflare: chế độ mã hóa SSL/TLS](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/), [Full (strict)](https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/full-strict/), [Origin CA](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/)
- [Cloudflare: khôi phục IP người dùng](https://developers.cloudflare.com/support/troubleshooting/restoring-visitor-ips/restoring-original-visitor-ips/) và [dải IP Cloudflare](https://www.cloudflare.com/ips/)
- [Cloudflare: Authenticated Origin Pulls](https://developers.cloudflare.com/ssl/origin-configuration/authenticated-origin-pull/) và [Tunnel](https://developers.cloudflare.com/tunnel/)
- [Caddy phía sau Cloudflare (diễn đàn cộng đồng)](https://caddy.community/t/https-behind-cloudflare-proxy/13400) và [module `caddy-dns/cloudflare`](https://github.com/caddy-dns/cloudflare)

---

## 6. Gợi ý thêm: lệnh hằng ngày, GitHub, checklist

### 6.1 Lệnh dùng hằng ngày

| Việc | Ở đâu | Lệnh |
| --- | --- | --- |
| Bật database và Redis | Máy dev | `pnpm db:up` |
| Chạy API và web | Máy dev | `pnpm dev` |
| Tắt database và Redis (không mất dữ liệu) | Máy dev | `pnpm db:down` |
| Kéo mã mới | Máy dev | `git switch main` rồi `git pull` |
| Cập nhật database | Máy dev | `pnpm --filter @dnl/api db:migrate` rồi `db:seed` |
| Kiểm mã | Máy dev | `pnpm lint`, `pnpm typecheck`, `pnpm test` |
| Smoke test staging | Máy dev | `$env:SMOKE_BASE_URL = 'https://crm.mocongty.net'; pnpm smoke:staging` |
| Xem trạng thái dịch vụ | VPS | `docker compose -f compose.staging.yaml ps` |
| Xem log API | VPS | `docker compose -f compose.staging.yaml logs -f --tail 200 api` |
| Sao lưu ngay | VPS | `sudo systemctl start dnl-backup.service` |
| Lịch sắp chạy | VPS | `systemctl list-timers --all \| grep dnl` |

Ở VPS, lệnh `docker compose` chạy trong `/opt/dnl-crm`.

### 6.2 Quy trình làm việc với GitHub

```
nhánh sNN-ten  ->  commit  ->  push  ->  Pull Request  ->  CI  ->  chủ dự án duyệt và merge vào main  ->  deploy tay lên VPS
```

- Vai trò: GitHub là bản sao lưu ngoài máy, lịch sử thay đổi, **cổng duyệt** (chủ dự án merge mọi PR) và nơi chạy CI. Không có GitHub thì mã chỉ nằm ở một máy, không có bước duyệt, CI, và VPS không có nơi lấy mã.
- Quy ước (`CLAUDE.md`): mỗi việc một nhánh `sNN-<tên>`, bắt đầu bằng kế hoạch chờ duyệt, kết thúc bằng `docs/handover/SNN.md`, không commit bí mật.
- CI chạy hai job: `lint, typecheck, test, build` (cùng test tích hợp, kiểm client sinh khớp OpenAPI, migration khớp schema) và `e2e web trên API thật`.
- Việc bảo vệ nhánh `main` (bắt buộc CI xanh, bắt buộc duyệt) trên GitHub: chưa kiểm cấu hình hiện tại.
- Nhiều phiên cùng làm: mỗi phiên dùng worktree riêng; không sửa cùng một package cùng lúc; `packages/contracts` chỉ sửa trong phiên API.

### 6.3 Checklist trước và sau khi deploy

Trước:

- [ ] PR đã merge, CI xanh trên đúng commit; biết commit đích.
- [ ] Đã ghi commit đang chạy trên VPS (để quay về).
- [ ] Đã sao lưu (`dnl-backup.service`) và thấy bản mới trong `/var/backups/dnl`.
- [ ] Đã báo người pilot.
- [ ] Không có thay đổi biến môi trường bắt buộc mới (đọc `.env.staging.example` và handover của các PR vừa merge).

Sau:

- [ ] `git log -1 --oneline` trên VPS đúng commit đích.
- [ ] `docker compose ps`: mọi service `running (healthy)`, cột `CREATED` mới.
- [ ] `migrate` và `seed` chạy không lỗi.
- [ ] Smoke test toàn PASS; đăng nhập thử được.
- [ ] Log API vài phút đầu không có lỗi mới; Sentry không có lỗi lạ (nếu đã bật).

### 6.4 Checklist bảo mật cơ bản cho staging và pilot

- [ ] **Không có dữ liệu khách thật** trong dev, staging, bản sao lưu của staging hay file chép sang VPS. ETL từ chối dữ liệu chưa ẩn danh; **không** dùng `--cho-phep-du-lieu-that` trên staging.
- [ ] `.env.staging` quyền 600, không vào git, không dán nội dung vào chat; sinh khóa mới cho mỗi môi trường.
- [ ] `ANON_TEST_PASSWORD` coi như bí mật (mọi tài khoản ẩn danh dùng chung mật khẩu này).
- [ ] Tường lửa chỉ mở 22, 80, 443; SSH chỉ bằng khóa; `fail2ban` chạy; tự cập nhật bản vá bảo mật (runbook mục 1).
- [ ] Postgres và Redis **không** publish cổng; deploy key của GitHub chỉ đọc.
- [ ] Passphrase sao lưu lưu ở nơi khác (trình quản lý mật khẩu); mất nó là mất cả bản sao lưu.
- [ ] Tài khoản pilot đúng vai trò tối thiểu (NV, TN, QL); mỗi người một tài khoản, đổi mật khẩu tạm lần đầu. Smoke test dùng một tài khoản thử riêng.
- [ ] Không gửi body, header hay dữ liệu khách vào Sentry (đã có `an_du_lieu_su_kien`).
- [ ] Mật khẩu hay token lỡ dán vào chat hoặc commit thì coi như lộ: đổi ngay.
- [ ] Nếu bật Cloudflare: token chỉ quyền tối thiểu, bật xác thực hai bước cho tài khoản Cloudflare và GitHub.

### 6.5 Lịch sao lưu và diễn tập khôi phục

| Việc | Tần suất | Chi tiết |
| --- | --- | --- |
| Sao lưu `pg_dump` mã hóa | Hằng ngày 02:00 (giờ `Asia/Ho_Chi_Minh`) | Staging giữ 7 bản (`BACKUP_KEEP=7`); runbook mục 9 |
| Chạy thử giải mã bản mới nhất | Sau lần đầu bật sao lưu, và khi đổi passphrase | Runbook mục 9: "bản sao lưu chưa giải mã được thì coi như chưa có" |
| Diễn tập khôi phục không dừng app | Staging: sau mỗi thay đổi lớn về database (đề xuất). Production: **mỗi tháng**, ghi biên bản (ADR-002) | Runbook mục 13.4 |
| Bản sao lưu sang vùng khác | Theo mỗi lần sao lưu (khi đã cấu hình `rclone`) | Runbook mục 10; trạng thái trên VPS: chưa kiểm |
| Production | 30 bản hằng ngày và 12 bản hằng tháng, mã hóa, vùng khác | ADR-002 |
| Báo khi sao lưu hoặc job không chạy | healthchecks.io, chu kỳ 1 ngày | Runbook mục 14.2 |

Lưu ý: sao lưu database **không gồm** nội dung file trên R2 (runbook 16.3).

### 6.6 Cách đọc log

Ở VPS (bash), trong `/opt/dnl-crm`:

| Muốn xem | Lệnh |
| --- | --- |
| Mọi service, 1 giờ qua | `docker compose -f compose.staging.yaml logs --since 1h --timestamps` |
| Lỗi của API | `docker compose -f compose.staging.yaml logs api \| grep -i error` |
| Truy cập HTTP, chứng chỉ | `docker compose -f compose.staging.yaml logs caddy` |
| Phản hồi 5xx của Caddy | `docker compose -f compose.staging.yaml logs caddy \| grep -E '"status": ?5[0-9]{2}'` |
| Truy vấn chậm (hơn 500ms) | `docker compose -f compose.staging.yaml logs postgres \| grep duration` |
| Job hằng ngày | `sudo journalctl -u dnl-jobs-daily -n 100 --no-pager` |
| Sao lưu | `sudo journalctl -u dnl-backup -n 100 --no-pager` |
| RAM, đĩa | `free -h; df -h /; docker system df` |

Log mỗi service giới hạn 5 file × 10 MB nên không làm đầy đĩa. Dán log lỗi (không dán `.env`) khi nhờ hỗ trợ.

### 6.7 Việc nên làm trước cutover

Chi tiết từng bước, câu hỏi còn mở và việc chuẩn bị nằm ở [`runbook-cutover.md`](runbook-cutover.md); runbook đó ghi rõ **chưa diễn tập lần nào**. Tóm tắt:

- [ ] Có môi trường production (compose, tên miền, sao lưu vùng khác); staging **cấm** dữ liệu thật.
- [ ] Chủ dự án trả lời C1 đến C12 (chuyển một lần hay từng module, đóng băng hệ cũ thế nào, ngày chuyển, cửa sổ quay lui...).
- [ ] Hệ mới gửi được email nếu cần nhắc nợ: mã đã có (hàng đợi `sys.tin_di`), **chưa thử gửi thật trên staging** (runbook mục 17).
- [ ] Hoàn tất UAT pilot ([`uat-pilot.md`](uat-pilot.md)) và các đợt trong `ke-hoach-hoan-thien.md`.
- [ ] Xác minh còn mở trong `verification-status.md` (V1, V2, V3, V11, V12, sheet `*_LT`).
- [ ] Đã xuất bản mã mới nhất của hệ cũ và đối chiếu các chỗ ghi "chưa đối chiếu" (mục 7).
- [ ] Diễn tập chuyển và quay lui ít nhất một lần trên bản ẩn danh mới nhất, có biên bản; `verify` PASS.
- [ ] Production đã sao lưu **và khôi phục thử được**.
- [ ] Người dùng đã được hướng dẫn, có kênh báo lỗi trong ngày chuyển; đã báo trước khách nếu link cũ sẽ không dùng được.
- [ ] Nếu dùng Cloudflare cho production: các quyết định ở mục 5.8 đã chốt và đã thử trên staging.

### 6.8 Gợi ý cải tiến cho các phiên sau (đề xuất)

- Cập nhật runbook mục 11 để có bước `seed` sau `migrate`.
- Viết script `deploy` một lệnh trên VPS (sao lưu, pull, build, up, migrate, seed, kiểm) để giảm sai sót khi làm tay.
- Diễn tập quay mã về bản cũ trên staging rồi ghi lại vào runbook.
- Khi đã chọn mô hình Cloudflare: cập nhật runbook mục 3, 13.1 và `.env.staging.example`.
- Bật uptime monitor (runbook mục 14.2) khi chủ dự án quyết định hết hoãn.

---

## 7. Xuất bản mã mới của hệ cũ (Apps Script)

**Đã làm ngày 2026-12-25:** bản 3.16.30 ở `E:\Home_PC\DNL_CRM_v1_moi`, đã đối chiếu ở S94 ([`doi-chieu-ma-3-16-30.md`](doi-chieu-ma-3-16-30.md)). Các bước dưới giữ lại để dùng khi hệ cũ ra bản mới hơn.

**Khi nào làm:** trước ngày chuyển hẳn (quyết định C1 ngày 2026-12-16). Bản đang có ở `E:\Home_PC\DNL_CRM_v1` là **3.16.26**,
cũ hơn app được rà soát (3.16.28/29). Chỉ menu 06 và 07 (Zalo, ZNS) phải chờ bản mới.

**Nguyên tắc:** bạn tự chạy, bằng tài khoản Google có quyền trên script. Chỉ tải về (`pull`), **không bao giờ `push` hay `deploy`**.
Tải vào thư mục mới, không ghi đè thư mục cũ. Mã có thể chứa khóa ghi cứng nên giữ ngoài repo và không gửi cho ai.

Các lệnh chạy ở máy dev (PowerShell), từng lệnh một. `.clasp.json` để `rootDir` trống nên mã tải về nằm ngay trong thư mục mới.

1. Mở https://script.google.com/home/usersettings và bật "Google Apps Script API".

2. Tạo thư mục mới:

```powershell
New-Item -ItemType Directory E:\Home_PC\DNL_CRM_v1_moi
```

3. Chép file cấu hình sang:

```powershell
Copy-Item E:\Home_PC\DNL_CRM_v1\.clasp.json E:\Home_PC\DNL_CRM_v1_moi\
```

4. Vào thư mục mới:

```powershell
Set-Location E:\Home_PC\DNL_CRM_v1_moi
```

5. Đăng nhập Google:

```powershell
npx -y @google/clasp@2 login
```

6. Tải mã về:

```powershell
npx -y @google/clasp@2 pull
```

7. Kiểm phiên bản, mong đợi 3.16.28 hoặc 3.16.29:

```powershell
Select-String -Path .\Config.js -Pattern "APP_VERSION"
```

**Nếu vẫn ra 3.16.26:** `.clasp.json` đang trỏ tới project khác với app đang chạy. Mở đúng project trên script.google.com, vào
**Cài đặt dự án**, chép **Script ID**, thay vào `scriptId` trong `.clasp.json` của thư mục mới, rồi `pull` lại.

8. Đăng xuất để máy không giữ quyền vào tài khoản Google:

```powershell
npx -y @google/clasp@2 logout
```

Xong thì báo cho phiên làm việc đường dẫn thư mục mới và số phiên bản ở bước 7, để đối chiếu (chỉ đọc).

---

## 8. Lộ trình hoàn thiện và tiến độ

Cập nhật ngày 2026-12-25, đến S99 (PR #154; migration mới nhất là `0037`). Cập nhật lại mục này mỗi khi một phiên được merge.
Nguồn: [`ke-hoach-bo-sung-36-menu.md`](ke-hoach-bo-sung-36-menu.md) (phiên `Kxx`), [`s07-m3-ke-hoach.md`](s07-m3-ke-hoach.md) (lát tích hợp),
[`doi-chieu-36-menu.md`](doi-chieu-36-menu.md) (tính năng).

Phần nền (phiên S0–S33: đăng nhập và phân quyền, chuyển dữ liệu, CRM cơ bản, mobile, công nợ, việc định kỳ, staging) đã xong
và không tính vào bảng dưới.

### 8.1 Tiến độ tổng

| Thước đo | Đã xong | Tổng | Tỷ lệ |
| --- | ---: | ---: | ---: |
| Hạng mục kế hoạch **trước chuyển hẳn** | 28 | 30 | **93%** |
| Toàn bộ hạng mục kế hoạch | 33 | 43 | 77% |
| Tính năng theo đặc tả 36 menu (một phần tính nửa điểm) | khoảng 170 | 216 dòng | khoảng 79% |

"Hạng mục" là một phiên `Kxx` hoặc một lát tích hợp. Các hạng mục nặng nhẹ khác nhau nên tỷ lệ chỉ để theo dõi, không phải
ước tính thời gian. Đang làm, đã mở PR chưa merge, hoặc làm một phần chưa tính là xong (lát g tính từ khi PR S68 merge). Phiên S52 (API Tổng quan bổ sung) và S70–S78 (giao diện, khối PDF, bộ mẫu và lệnh nạp, trình bày PDF, thông tin công ty) là việc thêm ngoài kế hoạch gốc, không tính vào bảng. Dòng 36 menu đếm theo dấu ✅ 🟡 ❌ trong [`doi-chieu-36-menu.md`](doi-chieu-36-menu.md), do từng phiên tự cập nhật (đọc mã, chưa nghiệm thu).

### 8.2 Lộ trình

| Chặng | Nội dung | Đã xong | Còn lại | Trước chuyển hẳn? |
| --- | --- | --- | --- | --- |
| 1. Đợt A: dùng hằng ngày | Khách, công việc, bảng việc, chứng từ, hồ sơ, Tổng quan | 11/11: K01–K11 | Hết (xem việc nối web còn lại ở 8.4) | Có |
| 2. Đợt B phần đầu | Cài đặt, bán hàng, công nợ | 6/6: K12–K17 | Hết (xem việc còn treo ở 8.4) | Có (menu 11 đã làm ở K14, K15) |
| 3. Tích hợp | Email, website, Zalo | 8/9: lát x, a, b, c, d, e, f, g | **1:** h (chuyển hẳn; S69 mới chuẩn bị runbook) | Có |
| 4. Đợt B phần sau | Đối tác, người giới thiệu, thu chi, lãi lỗ | 4/4: K18–K21 | Hết | Có (chốt 2026-12-24) |
| 5. Đợt C | Đề xuất, bàn giao, KPI và lương, khảo sát, hướng dẫn, đọc tờ khai, ZNS | 5/13: K22–K26 | **8:** K27–K31, K33–K35 (K27 đã mở PR, K30 đang làm) | Không (K32 đã bỏ) |

K33 (trong chặng 5) đã rút khỏi phạm vi bắt buộc trước chuyển hẳn, làm sau (chủ dự án chốt 2026-12-23, câu M1 của [`runbook-cutover.md`](runbook-cutover.md)).

K22 (đề xuất nội bộ, menu 18; S88): ngày 2026-12-25 chủ dự án yêu cầu làm ngay. K22 **không** vì thế thành điều kiện chuyển hẳn. API, domain, ETL, web (S95) đã merge. Xem [`handover/S88.md`](handover/S88.md), [`handover/S91.md`](handover/S91.md), [`handover/S95.md`](handover/S95.md).

K23 (báo cáo công việc, bàn giao, menu 25, 26; S93): API, domain, ETL, web (S99) đã merge. Staging cần `db:migrate` (0035, 0036). K23 không thành điều kiện chuyển hẳn. Xem [`handover/S93.md`](handover/S93.md), [`handover/S99.md`](handover/S99.md).

K25–K27 (hiệu suất, KPI, lương, menu 19–21): domain, API, ETL (S105), web (S106). Staging cần `db:migrate` (0039, 0040). Không thành điều kiện chuyển hẳn; KPI, lương vẫn làm tay vài tháng đầu. Xem [`handover/S105.md`](handover/S105.md), [`handover/S106.md`](handover/S106.md).

Đối chiếu mã 3.16.30 (S94): công thức tiền không đổi; chỗ chặn chuyển hẳn A1–A5, A8 đã sửa (S96, S98); A6 để K35; A10–A13 ghi vào runbook chuyển hẳn (chưa làm).

K30 (hướng dẫn, sức khỏe hệ thống, sao lưu tệp; S100): API, domain, ops; còn web (K31). Staging cần `db:migrate` (0038) và chép lại các file systemd (runbook mục 9.1). K30 không thành điều kiện chuyển hẳn. Xem [`handover/S100.md`](handover/S100.md).

Thứ tự tiếp theo: các việc trước chuyển hẳn ở 8.3, 8.4 và lát h. Chỉ chạy một phiên API một lúc vì `packages/contracts` chỉ sửa trong phiên API, và một phiên web một lúc.

### 8.3 Việc ngoài các phiên (chưa xong, đều cần trước chuyển hẳn)

| Việc | Ai làm |
| --- | --- |
| Dùng thử trên staging và nghiệm thu (UAT) | Chủ dự án và nhóm pilot (đã có K01–K17 để dùng thử, staging cần build lại `api`, `web`, `migrate`, chạy `db:migrate` đến 0037 và `seed`) |
| Dựng production, sao lưu và thử khôi phục | Chủ dự án cùng phiên triển khai |
| Diễn tập chuyển dữ liệu và quay lui (`runbook-cutover.md`) | Chủ dự án cùng phiên triển khai |
| Thử gửi email thật và Zalo thật (đã báo có Resend + DNS và Zalo OA, 2026-12-23; khóa SMTP, thư thử, cấu hình ứng dụng Zalo chưa kiểm) | Chủ dự án cùng phiên triển khai |
| Trả lời câu hỏi còn mở: Q22, C1–C12 và M2–M4 của runbook cutover (xem 8.4) | Chủ dự án |

### 8.4 Việc còn treo (tính đến 2026-12-25)

Ghi để phiên điều phối mới không phải dựa vào lịch sử chat. Xong việc nào thì xóa dòng đó.

**Làm tiếp**

- Deploy lại staging (đến PR #154): build lại `api`, `web`, `migrate`, chạy `db:migrate` (đến 0037) và `db:seed`. Sau deploy, nhập thông tin công ty và logo ở Cài đặt → Công ty, rồi tải thử báo giá và một hợp đồng. Bộ mẫu đã nạp ngày 2026-12-23.
- Sau S95, S99: bấm thử Đề xuất, Báo cáo công việc, Bàn giao trên staging bằng tài khoản Kế toán, Nhân viên, Quản lý, Admin. Lập biên bản bàn giao **trước** khi khóa tài khoản người nghỉ. Còn thiếu: xuất Excel ba danh sách, ô "BC nhân viên" trên Tổng quan, khách xem biên bản trên cổng ([`handover/S99.md`](handover/S99.md)).
- Sau S106: bấm thử Hiệu suất, KPI & thù lao, KPI kế toán trên staging bằng tài khoản Nhân viên, TN, Admin; đối chiếu một kỳ lương với hệ cũ trước khi dùng (C13); ba điểm quyền lương đã chốt 2026-12-26 (S107), ba điểm còn lại ở [`handover/S105.md`](handover/S105.md).
- Sau S96, S98: chạy ETL trên file export đã ẩn danh (mới thử dữ liệu giả); xem lại điều 10.3 trong mẫu hợp đồng sau khi nạp.
- Rà soát trước vận hành (S80): danh sách việc xếp nhóm, đề xuất chia phiên và việc của chủ dự án ở [`ra-soat-truoc-van-hanh.md`](ra-soat-truoc-van-hanh.md).
- Chốt 2026-12-24: xây K18–K21 trước ngày chuyển hẳn (thu chi, hoa hồng, đối tác); KPI, lương vẫn làm tay vài tháng đầu.
- Trang Tổng quan mới (#127): xem ở chế độ sáng và tối (theo cài đặt máy) và thời gian đáp của `GET /v1/overview`.
- Sau K17 (S60): bấm thử các màn công nợ mới trên staging; cần đăng nhập bằng Kế toán để xem nút đúng quyền. Xem [`handover/S60.md`](handover/S60.md).
- Còn lại của K09: xuất Excel danh sách khách; nhập hàng loạt chứng từ và bảng kê hóa đơn tháng (nhập tuần tự 500 dòng còn chậm).
- Sau K21 (S85): bấm thử Sổ thu chi và Lãi lỗ trên staging bằng tài khoản Kế toán; đối chiếu một tháng lãi lỗ với hệ cũ (công thức port từ bản 3.16.26; S94 thấy bản 3.16.30 không đổi công thức tiền). Xem [`handover/S85.md`](handover/S85.md).
- Sau S90: bấm thử trên staging (Kế toán lập phiếu chi cho nhân viên; lập đơn "NCC thu trực tiếp" với dịch vụ không khai hoa hồng). Trước khi vận hành, đếm đơn lập thiếu hoa hồng NCC bằng câu SQL trong [`handover/S90.md`](handover/S90.md).
- Còn lại của K15 (cần API trước): nhập đơn từ file, tạo khách ngay trên đơn (chọn người giới thiệu trên đơn: S83). Xem [`handover/S56.md`](handover/S56.md).
- Sau S64: bấm thử Email khách trên staging (chi tiết công việc, gửi hàng loạt, cài đặt). Xem [`handover/S64.md`](handover/S64.md).
- Sau S68: đặt `WEB_KET_NOI_KHOA` trên staging, thử bằng `web:ky-thu` (runbook mục 19) rồi xem Cài đặt → Website. Xem [`handover/S68.md`](handover/S68.md).

- Trước chuyển hẳn (S69, [`runbook-cutover.md`](runbook-cutover.md) mục 10): ETL chuyển cài đặt `Zalo*`, `EmailCV_*` hoặc sửa ADR-010 (G2); sửa hàng rào hoặc tài liệu Zalo `gia` trên staging (G8); khối PDF (G10): S71 đã vẽ 16 khối, còn ba khối mẫu đối tác và logo; khối chưa vẽ nay in dòng đỏ và API trả `canh_bao`. Xem [`handover/S69.md`](handover/S69.md).

- Q23 (chốt 2026-12-23, phương án c): đổi nút gửi của hai UX Block "Dự toán" sang plugin, giữ phần tính dự toán, **trước Go** ([`runbook-cutover.md`](runbook-cutover.md) bước T10). Chưa chắc action `dnlc_lead` nhận được dữ liệu dự toán, phải xem mã plugin trước.

- Văn bản (S71, S73): chỉ lập văn bản từ màn hợp đồng; chín thiếu sót của bộ dựng ghi ở [`handover/S73.md`](handover/S73.md) (dấu gạch đầu dòng, ngắt trang khối ký, biên bản thanh lý không tự lấy số liệu…).
- Trên staging: nhập cài đặt `DiaDanh`, xuất thử PDF từng mẫu (bộ mẫu đã nạp).
- Soạn báo giá và các màn xử lý đặc thù chưa chia nhóm hộp thoại, biểu mẫu (S70, S74).

**Chờ chủ dự án**

- Đề xuất (K22): Admin duy nhất tự gửi (không có Quản lý khác), hoặc không còn ai khác để duyệt: đang tự duyệt như hệ cũ, giữ hay chặn gửi? (S91)
- Runbook cutover M2 (hệ cũ có tự gửi email gia hạn không), M3 (link cổng khách trong thư), M4 (mẫu thật dùng khối PDF nào).
- Đưa mã plugin "DNL Connector" (repo không có) để làm việc Q23 ở trên.
- Người đại diện và chức vụ để in ở khối ký.
- Mẫu văn bản: chủ dự án duyệt mười mẫu ở [`mau-van-ban/`](mau-van-ban/README.md) và đã nạp lên staging (2026-12-23); production nạp sau khi nạp dữ liệu cũ. Nếu nhân viên đã sửa mẫu trong sheet `CH_MauVanBan` của hệ cũ thì xuất sheet đó (để ngoài repo).
- Mẫu đối tác (hợp đồng nguyên tắc, đối tác) có đang dùng không?
- Website, khối "Dự toán phí mở công ty": chữ ký số 2 năm hiện giá 1.800.000 đ nhưng cộng 1.300.000 đ; 3 năm hiện 2.000.000 đ nhưng cộng 2.200.000 đ. Xác nhận giá đúng rồi sửa trên WordPress.
- DMARC `_dmarc.thongbao.mocongty.net` đã sửa đúng `v=DMARC1` (2026-12-25); còn dấu chấm thừa sau địa chỉ nhận báo cáo. Gửi thư thử từ staging và kiểm SPF, DKIM, DMARC (runbook mục 17.3).
- "Kỳ báo cáo" của K12 nghĩa là gì. Chưa làm vì không thấy cấu hình này trong hệ cũ; làm rõ hoặc bỏ.
- Quét thử mã VietQR (K16) bằng app ngân hàng với tài khoản thật; mới kiểm bằng test.
- Đối chiếu 3.16.30: các câu hỏi còn lại ở mục "câu hỏi" của [`handover/S94.md`](handover/S94.md) (app đang chạy có đúng 3.16.30, menu 06 đếm theo người hay cặp người–doanh nghiệp, có làm chiến dịch ZNS tốn phí không).

**Đã quyết để sau**

- Q22 (email khách nước ngoài): chỉ xem lại khi bật gửi email thật; giữ `EMAIL_CHE_DO=tat`.
- Chưa tách quyền "ký" khỏi `HD_SUA`; văn bản đã ký không ai mở khóa (C8).
