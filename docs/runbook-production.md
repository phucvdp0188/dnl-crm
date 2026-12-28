# Runbook: chuyển VPS từ staging sang production

> Viết ở S128 (2026-12-28). **Chưa chạy lần nào trên VPS**: compose và Caddy đã kiểm bằng `docker compose config`,
> `caddy validate`; sao lưu và khôi phục thử đã chạy trên máy dev với Postgres và dữ liệu giả; R2, Resend, Zalo, rclone tới
> nhà cung cấp thật **chưa thử**. Phiên Claude không SSH và không chạy lệnh nào trên máy chủ.
>
> Người làm: chủ dự án (kiêm người vận hành máy chủ). Chuyển dữ liệu và Go: [`runbook-cutover.md`](runbook-cutover.md).
> Cứng hóa máy, Docker, DNS đã làm khi dựng staging ([`runbook-staging.md`](runbook-staging.md) mục 1–3).

Đã chốt (C2, 2026-12-28): production chạy trên VPS đang làm staging (4 vCPU, 8 GB, 55 GB), hostname `crm.mocongty.net`,
**thay hẳn staging**. Hệ quả:

- Không còn nơi thử bản mới. Chỉ triển khai commit trên `main` đã xanh CI, sao lưu trước mỗi lần (mục 11).
- Dữ liệu staging (mẫu văn bản đã nạp, thông tin công ty, tài khoản) **không** sang production.
- Volume và image staging vẫn còn trên máy để quay lại (mục 10) cho đến khi chủ dự án xóa.

Mọi lệnh `bash` chạy trên VPS, trong `/opt/dnl-crm` (`cd /opt/dnl-crm`). Không dán nội dung `.env.production`, passphrase
hay khóa vào chat, email hay repo.

Thứ tự mở dần, không bỏ bước:

| Bước | Việc | Gửi ra ngoài |
|---|---|---|
| 1–4 | Dựng production trống, sao lưu, khôi phục thử | Không gì |
| 5–7 | Thử kho file, email, Zalo với địa chỉ và số của chủ dự án | Chỉ tới chủ dự án |
| 8 | Xóa dữ liệu thử | Không gì |
| 9 | Nạp thử dữ liệu thật để nghiệm thu, rồi xóa | Không gì |
| Sau đó | Chuyển hẳn theo `runbook-cutover.md` | Theo từng đợt |

---

## 1. Chuẩn bị (trước khi đụng VPS)

- [ ] PR của S128 đã merge, CI xanh trên `main`.
- [ ] Nơi cất bản sao lưu ở **vùng khác** (ADR-002): một bucket riêng (Backblaze B2, R2 hoặc S3) và khóa chỉ cho bucket đó,
      **không có quyền xóa** nếu nhà cung cấp cho phép. Lifecycle rule: tiền tố `db/ngay/` xóa sau 30 ngày, `db/thang/` sau 365 ngày.
- [ ] Trình quản lý mật khẩu để cất passphrase sao lưu, `TICH_HOP_KHOA`, khóa API.
- [ ] Chọn lúc không ai đang dùng staging. Từ mục 2 đến hết mục 3, web không truy cập được (khoảng 30 phút).

## 2. Cất staging

Sao lưu lần cuối (dùng unit staging đang cài):

```bash
sudo systemctl start dnl-backup.service && sudo journalctl -u dnl-backup -n 10 --no-pager
```

Chép bản mới nhất ra ngoài VPS:

```bash
F=$(sudo bash -c 'ls -1t /var/backups/dnl/*.dump.gpg | head -1'); sudo install -m 600 -o "$USER" "$F" ~/staging-cuoi.dump.gpg
```

Trên máy Windows (thay `<user>` và `<VPS>`):

```powershell
scp <user>@<VPS>:staging-cuoi.dump.gpg $HOME\Documents\
```

Cất nội dung `/etc/dnl/backup.pass` (passphrase của bản này) vào trình quản lý mật khẩu nếu chưa có, rồi `rm ~/staging-cuoi.dump.gpg`.

Ghi lại những gì muốn nhập lại tay (chụp màn hình): Cài đặt → Thông tin công ty, tài khoản nhận tiền, mẫu văn bản đã sửa
tay. Chụp xong mới dừng.

Tắt timer staging và dừng stack. **Không thêm `-v`** (sẽ xóa database staging):

```bash
sudo systemctl disable --now dnl-jobs-daily.timer dnl-backup.timer
```

```bash
sudo systemctl disable --now dnl-backup-files.timer 2>/dev/null || true
```

```bash
docker compose -f compose.staging.yaml down
```

## 3. Dựng production trống

Lấy mã (chỉ sau khi đã `down`: Caddyfile mới đọc biến `APP_HOST`):

```bash
cd /opt/dnl-crm && git pull --ff-only origin main
```

### 3.1 `.env.production`

Tạo file và sinh bí mật **mới** (chỉ chạy một lần):

```bash
cp -n .env.production.example .env.production && chmod 600 .env.production
PG=$(openssl rand -hex 24); RD=$(openssl rand -hex 24)
sed -i \
  -e "s|^APP_HOST=$|APP_HOST=crm.mocongty.net|" \
  -e "s|^WEB_BASE_URL=$|WEB_BASE_URL=https://crm.mocongty.net|" \
  -e "s|^CORS_ORIGINS=$|CORS_ORIGINS=https://crm.mocongty.net|" \
  -e "s|^POSTGRES_PASSWORD=$|POSTGRES_PASSWORD=$PG|" \
  -e "s|MAT_KHAU_POSTGRES|$PG|" \
  -e "s|^REDIS_PASSWORD=$|REDIS_PASSWORD=$RD|" \
  -e "s|MAT_KHAU_REDIS|$RD|" \
  -e "s|^JWT_ACCESS_SECRET=$|JWT_ACCESS_SECRET=$(openssl rand -hex 48)|" \
  .env.production
unset PG RD
```

Điền email nhận cảnh báo chứng chỉ (và `SENTRY_*`, `HC_*` nếu dùng) bằng `nano .env.production`:

```bash
nano .env.production
```

Trỏ `.env` (Compose đọc để thay biến trong file compose) sang production, rồi kiểm (đúng thì **chỉ có chữ `OK`**):

```bash
ln -sfn .env.production .env && grep -nE 'MAT_KHAU|^(APP_HOST|ACME_EMAIL|POSTGRES_PASSWORD|REDIS_PASSWORD|JWT_ACCESS_SECRET|WEB_BASE_URL|CORS_ORIGINS)=$' .env.production; docker compose -f compose.production.yaml config -q && echo OK
```

Passphrase sao lưu riêng của production (không ghi đè file đã có):

```bash
sudo test -f /etc/dnl/backup-prod.pass || openssl rand -base64 48 | sudo tee /etc/dnl/backup-prod.pass > /dev/null
sudo chmod 600 /etc/dnl/backup-prod.pass
sudo cat /etc/dnl/backup-prod.pass
```

> **Lưu vào trình quản lý mật khẩu ngay.** Mất passphrase là mất mọi bản sao lưu.

### 3.2 Build và chạy

```bash
df -h / && docker system df
```

Cần còn ít nhất khoảng 10 GB trống (thiếu thì `docker builder prune -f`).

```bash
docker compose -f compose.production.yaml build
```

```bash
docker compose -f compose.production.yaml up -d --wait
```

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js migrate
```

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js seed
```

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js create-admin quantri
```

Tài khoản này chỉ dùng cho bước thử; mục 8 xóa nó.

### 3.3 Kiểm mặc định an toàn

```bash
docker compose -f compose.production.yaml exec api printenv MOI_TRUONG EMAIL_CHE_DO ZALO_CHE_DO
```

Phải in `production`, `tat`, `tat`. Từ máy Windows:

```powershell
curl.exe -i --ssl-no-revoke https://crm.mocongty.net/v1/health/ready
```

**Đặt ngân sách ZNS về 0.** Mã mặc định ngân sách 1.000.000 đ/tháng, không phải 0. Đăng nhập → Cài đặt → ZNS: đặt
`Ngân sách tháng`, `Phần cho tin tự động`, `Phần cho chiến dịch`, `Trần chi mỗi ngày` đều bằng **0**, để trống ô
"Bật vòng gửi chiến dịch", bấm **Lưu cài đặt ZNS**. Ô tiền bằng 0 là không chi.

Job hằng ngày **không** bật timer (bật ở bước J1 của `runbook-cutover.md`); mọi công tắc job, nhắc nợ, giữ kết nối Zalo
mặc định tắt.

## 4. Sao lưu và khôi phục thử

```bash
sudo apt-get install -y gnupg rclone
sudo rclone config
```

Tạo remote tên `dnl-backup-prod` trỏ tới bucket ở mục 1 (dùng `sudo`: sao lưu chạy bằng root). Rồi điền đích vào env
(thay `<bucket>`):

```bash
sed -i "s|^BACKUP_RCLONE_REMOTE=.*|BACKUP_RCLONE_REMOTE=dnl-backup-prod:<bucket>/db|" .env.production
```

Cài unit production (cùng tên unit staging nên đè lên) và bật **chỉ** timer sao lưu:

```bash
sudo cp ops/production/*.service ops/production/*.timer /etc/systemd/system/ && sudo systemctl daemon-reload
```

```bash
sudo systemctl enable --now dnl-backup.timer && sudo systemctl start dnl-backup.service && sudo journalctl -u dnl-backup -n 30 --no-pager
```

Kiểm đã lên nơi xa:

```bash
sudo rclone ls dnl-backup-prod:<bucket>/db
```

Phải thấy một file trong `ngay/` và một trong `thang/`. Trên máy giữ 30 bản ngày (`/var/backups/dnl-prod`) và 12 bản
tháng (`thang/`).

**Khôi phục thử bản trên máy** (nạp vào database tạm, so số dòng, xóa database tạm):

```bash
sudo /opt/dnl-crm/ops/production/khoi-phuc-thu.sh
```

**Khôi phục thử bản tải từ nơi xa** (bản thật sự dùng khi mất VPS):

```bash
sudo rclone copy dnl-backup-prod:<bucket>/db/ngay /root/thu-tai && sudo bash -c '/opt/dnl-crm/ops/production/khoi-phuc-thu.sh "$(ls -1t /root/thu-tai/*.dump.gpg | head -1)"'
```

```bash
sudo rm -rf /root/thu-tai
```

Cả hai phải kết thúc bằng `Khôi phục thử XONG`. **Làm lại mỗi tháng** và ghi một dòng vào biên bản (ngày, file, kết quả,
người làm). `jobs:daily` chưa bật nên chưa có cảnh báo trong app khi sao lưu lỗi: đặt `HC_BACKUP_URL` (healthchecks.io).

Mất cả VPS thì cần: repo, `.env.production` (cất một bản mã hóa ngoài VPS), passphrase, bản dump ở nơi xa, cấu hình rclone.

## 5. Kho file R2

> File khách thật được phép đưa lên R2, **tuân theo thỏa thuận với khách** (ý kiến luật sư, chủ dự án báo 15/12/2026;
> [`ghi-chu-phap-ly-r2.md`](ghi-chu-phap-ly-r2.md)). Ở bước này vẫn **chỉ file giả**, và để trống lại `FILE_S3_*` trong
> lúc nạp thử (mục 9): database thử bị xóa, còn file đã lên R2 thì ở lại vì ứng dụng không xóa file.

Tạo bucket `dnl-crm-prod` và token riêng chỉ cho bucket đó, CORS `https://crm.mocongty.net`
([`runbook-staging.md`](runbook-staging.md) mục 16.1). Điền `FILE_S3_*` bằng `nano .env.production`, rồi:

```bash
docker compose -f compose.production.yaml up -d --wait
```

```bash
docker compose -f compose.production.yaml run --rm api node dist/cli.js check-storage
```

Cả bảy dòng phải `ĐẠT`. Sao lưu file (`runbook-staging.md` mục 9.1, unit ở `ops/production/`) bật khi bắt đầu có file thật.

## 6. Thử email thật, chỉ tới chủ dự án

Resend: tạo API key mới `dnl-prod` (*Sending access*, giới hạn tên miền gửi). Kiểm SPF, DKIM, DMARC còn `Verified`.
Trong `.env.production`:

- `EMAIL_CHE_DO=danh_sach`
- `SMTP_HOST=smtp.resend.com`, `SMTP_USER=resend`, `SMTP_PASS=<khóa vừa tạo>`
- `EMAIL_FROM`, `EMAIL_REPLY_TO` (hộp có người đọc)
- `EMAIL_CHO_PHEP` và `EMAIL_CHUYEN_HUONG` = email của chủ dự án

```bash
nano .env.production
```

```bash
docker compose -f compose.production.yaml up -d --wait api
```

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js email:thu <email-cua-ban>
```

Thư phải tới, "xem thư gốc" thấy SPF, DKIM, DMARC `PASS`. Gửi thêm tới `khach-gia@example.com`: thư phải về hộp của bạn
(tiêu đề mang tiền tố `[staging]`, đó là nhãn chuyển hướng của mã, không phải dấu hiệu chạy nhầm môi trường).

Xong thì đặt lại `EMAIL_CHE_DO=tat` và `up -d --wait api`. **Chưa** đặt `that`: đó là bước E1 của `runbook-cutover.md`,
sau khi trả lời Q22.

## 7. Thử Zalo thật, chỉ tới số của chủ dự án

Zalo chỉ cho một refresh token dùng một lần: hai hệ cùng nối một OA sẽ làm hỏng nhau. Vì vậy **tắt Zalo hệ cũ trong suốt
lúc thử**; khách nhắn vào OA lúc đó hệ cũ không nhận và không trả lời tự động. Chọn giờ vắng, báo nhân viên.

1. Hệ cũ: màn Zalo OA đặt `ZaloBat = Không`, lưu; trang Triggers không còn `zaloDongBo`.
2. developers.zalo.me: **chép lại Callback URL và Webhook URL đang dùng**, rồi đặt
   `https://crm.mocongty.net/v1/integrations/zalo/oauth/callback` và `https://crm.mocongty.net/v1/integrations/zalo/webhook`,
   bật `user_send_*`.
3. Trong `.env.production`: `ZALO_CHE_DO=that`, `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_SECRET`, `TICH_HOP_KHOA`
   (`openssl rand -base64 32`; cất một bản). Rồi `docker compose -f compose.production.yaml up -d --wait api`.
4. Kiểm lại ngân sách ZNS vẫn bằng 0 (mục 3.3).
5. Cài đặt → Zalo → **Kết nối Zalo OA**, đăng nhập tài khoản quản trị OA. Rồi:

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js zalo:test
```

6. Tin tư vấn: từ Zalo của bạn nhắn vào OA. Trong app tạo một khách `THU NGHIEM` có người liên hệ là bạn; menu **Zalo chờ
   gán** → Gán vào người đó; trả lời từ trao đổi của khách. Tin phải tới điện thoại.
7. ZNS (chỉ khi OA có mẫu đã được Zalo duyệt; tin tính tiền thật):
   - Cài đặt → ZNS → **Đồng bộ từ Zalo**; kiểm đơn giá của mẫu.
   - Đặt `Ngân sách tháng`, `Phần cho chiến dịch`, `Trần chi mỗi ngày` = đúng đủ vài tin (ví dụ 5.000), tin tự động để 0.
   - ZNS → **Soạn chiến dịch** với mẫu đó (không gửi duyệt) → **Gửi thử** tới số của bạn, trong giờ 08:00–20:00.
   - Đặt cả bốn ô tiền **về 0**, lưu.
8. Ngắt: `ZALO_CHE_DO=tat`, `up -d --wait api`.
9. Trả hệ cũ: trên developers.zalo.me trả lại Callback và Webhook URL đã chép; hệ cũ bấm **Kết nối lại Zalo OA**, đặt
   `ZaloBat = Có`; gửi một tin thử từ hệ cũ.

Bước 9 chưa đạt thì chưa coi là xong: đây là lúc khách thật đang không được phục vụ qua Zalo.

## 8. Xóa dữ liệu thử, trả database về trắng

`load` chỉ chạy đúng trên database trắng ([`runbook-cutover.md`](runbook-cutover.md) T6).

> Lệnh dưới **xóa hẳn** database và Redis của production. Chỉ chạy khi trong đó chỉ có dữ liệu thử. Kiểm đúng tên volume
> bắt đầu bằng `dnl-prod_`; đừng xóa volume `dnl-staging_` hay `caddy`.

```bash
docker compose -f compose.production.yaml down && docker volume rm dnl-prod_postgres-data dnl-prod_redis-data
```

```bash
sudo rm -rf /var/backups/dnl-prod/thang
```

(bản "tháng này" đang là dữ liệu thử; lần sao lưu sau tạo lại.)

```bash
docker compose -f compose.production.yaml up -d --wait && docker compose -f compose.production.yaml exec api node dist/cli.js migrate && docker compose -f compose.production.yaml exec api node dist/cli.js seed
```

Kiểm trắng (mọi số phải là 0):

```bash
docker compose -f compose.production.yaml exec -T postgres psql -U dnl -d dnl_crm -c "select (select count(*) from sys.users) as nguoi_dung, (select count(*) from crm.khach_hang) as khach, (select count(*) from sys.cai_dat) as cai_dat, (select count(*) from crm.zns_chien_dich) as chien_dich;"
```

**Dừng ở đây nếu chưa làm mục 9 ngay.** Không tạo tài khoản hay bản ghi nào trước khi nạp.

## 9. Nghiệm thu và đối chiếu KPI, lương bằng dữ liệu thật (nạp thử)

Điều kiện: mục 4 đạt; `EMAIL_CHE_DO=tat`, `ZALO_CHE_DO=tat`; `FILE_S3_*` để trống (mục 5).
Đây là dữ liệu khách thật trên máy chủ: chỉ chủ dự án (hoặc người được giao) làm, chỉ người cần nghiệm thu được đăng nhập.

1. Tắt timer sao lưu trong lúc nạp thử (dữ liệu lấy lại được từ hệ cũ, không để thêm bản sao dữ liệu thật):
   `sudo systemctl disable --now dnl-backup.timer`.
2. Trên máy giữ dữ liệu: `extract`, `transform` như [`runbook-cutover.md`](runbook-cutover.md) mục 4.1.
3. Chép `extract` và `transform` vào `/opt/dnl-crm/etl-data` bằng `scp` (như `runbook-staging.md` mục 7.2). Container
   `migrate` chạy bằng uid 1000, nên giao thư mục cho uid đó và đóng với người khác:
   `sudo chown -R 1000:1000 etl-data && sudo chmod -R go-rwx etl-data`. Rồi:

```bash
docker compose -f compose.production.yaml build migrate && docker compose -f compose.production.yaml --profile etl run --rm migrate load --in /data/transform --nguon /data/extract --cho-phep-du-lieu-that
```

```bash
docker compose -f compose.production.yaml --profile etl run --rm migrate verify --in /data/transform --nguon /data/extract --mau 100
```

```bash
docker compose -f compose.production.yaml exec api node dist/cli.js seed-he-thong-tk && docker compose -f compose.production.yaml exec -T postgres psql -U dnl -d dnl_crm -c 'drop schema if exists staging cascade;'
```

4. **Đặt lại ngân sách ZNS về 0** (mục 3.3): `load` chép các cài đặt `ZNS_*` của hệ cũ sang.
5. Đối chiếu ([`runbook-cutover.md`](runbook-cutover.md) mục 5) và so KPI, lương với hệ cũ. Không chốt phiếu chi, không gửi gì.
6. Xong: làm lại **mục 8**, xóa `etl-data` (`sudo rm -rf /opt/dnl-crm/etl-data/*`), bật lại timer
   (`sudo systemctl enable --now dnl-backup.timer`).

Lần nạp chuyển hẳn làm lại từ đầu theo `runbook-cutover.md`; không dùng tiếp database nạp thử (dữ liệu đã cũ, và nạp đè
lên sẽ ghi đè theo mã).

## 10. Quay lại staging

Chỉ dùng khi **chưa** chuyển hẳn (production chưa có dữ liệu cần giữ). Volume production không bị xóa bởi các lệnh này.

```bash
sudo systemctl disable --now dnl-backup.timer
docker compose -f compose.production.yaml down
ln -sfn .env.staging .env
docker compose -f compose.staging.yaml up -d --build --wait
sudo cp ops/staging/*.service ops/staging/*.timer /etc/systemd/system/ && sudo systemctl daemon-reload
sudo systemctl enable --now dnl-jobs-daily.timer dnl-backup.timer
```

Chạy `migrate` và `seed` cho staging nếu mã đã đổi (`runbook-staging.md` mục 11).

## 11. Việc hằng ngày trên production

Trong `runbook-staging.md`, mọi `compose.staging.yaml` đọc là `compose.production.yaml`, `.env.staging` là
`.env.production`, `/var/backups/dnl` là `/var/backups/dnl-prod`, `backup.pass` là `backup-prod.pass`. Riêng khác:

- **Nâng cấp:** chỉ commit `main` đã xanh CI. `sudo systemctl start dnl-backup.service` → `git pull --ff-only origin main` →
  `build` → `up -d --wait` → `migrate` → `seed`. Caddyfile đổi thì `up -d --force-recreate caddy`. Ghi lại commit trước khi
  pull: lỗi mà chưa có migration mới thì `git checkout <commit cũ>` và build lại; đã có migration thì khôi phục dump.
- **Khôi phục thật:** các bước ở `runbook-staging.md` mục 13.3 (đổi tên file theo trên).
- **Job hằng ngày:** unit đã cài ở mục 4; bật bằng `sudo systemctl enable --now dnl-jobs-daily.timer` ở bước J1.
- **Theo dõi:** uptime monitor gọi `https://crm.mocongty.net/v1/health/ready`; Sentry và `HC_*` theo mục 14 runbook staging.
- **Không** chạy `docker compose … down -v` trên production.
