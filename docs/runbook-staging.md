# Runbook: dựng staging DNL CRM trên Ubuntu 24.04 LTS

Dành cho chủ dự án. Từng bước copy-paste được, chạy trên VPS 4 vCPU / 8 GB RAM / 55 GB NVMe,
tên miền `crm.mocongty.net`.

> **TUYỆT ĐỐI KHÔNG NẠP DỮ LIỆU KHÁCH THẬT VÀO STAGING.**
> Staging chỉ dùng **dữ liệu ẩn danh** (ADR-005) hoặc dữ liệu giả. Đây là quyết định của
> ADR-002 và theo tinh thần Nghị định 13/2023: không đưa dữ liệu thật vào dev hoặc staging.
> Công cụ ETL cũng từ chối dữ liệu chưa ẩn danh nếu không có cờ `--cho-phep-du-lieu-that`;
> **không dùng cờ đó trên staging**, cờ đó chỉ dành cho lúc chuyển hẳn sang production.

Kiến trúc: một hostname duy nhất, Caddy phía trước.

```
Internet ──80/443──> caddy ──/v1/*──> api:3001   (NestJS, global prefix /v1)
                           └──/*────> web:3000   (Next.js standalone)
                                      postgres:5432, redis:6379  (không mở cổng nào ra ngoài)
```

Nhờ cùng một origin: không cần CORS khác origin, và cookie refresh `dnl_rt` (`SameSite=Lax`)
vẫn cùng site.

Thông tin VPS (điền khi đã chốt): nhà cung cấp `<nhà cung cấp>`, vùng `<vùng>`.
ADR-002 ưu tiên Singapore, hoặc trung tâm dữ liệu tại Việt Nam nếu giá tương đương.

Mục lục:

1. [Cứng hóa máy](#1-cứng-hóa-máy)
2. [Cài Docker](#2-cài-docker)
3. [DNS](#3-dns)
4. [Lấy mã nguồn và sinh bí mật](#4-lấy-mã-nguồn-và-sinh-bí-mật)
5. [Build và chạy](#5-build-và-chạy)
6. [Khởi tạo database và tài khoản Admin](#6-khởi-tạo-database-và-tài-khoản-admin)
7. [Nạp dữ liệu ẩn danh](#7-nạp-dữ-liệu-ẩn-danh)
8. [Lịch job hằng ngày](#8-lịch-job-hằng-ngày)
9. [Sao lưu](#9-sao-lưu)
10. [Đẩy bản sao lưu sang vùng khác](#10-đẩy-bản-sao-lưu-sang-vùng-khác)
11. [Nâng cấp phiên bản](#11-nâng-cấp-phiên-bản)
12. [Xem log](#12-xem-log)
13. [Khôi phục khi lỗi](#13-khôi-phục-khi-lỗi)

---

## 1. Cứng hóa máy

Đăng nhập lần đầu bằng `root` (hoặc user mặc định của nhà cung cấp).

### 1.1 Cập nhật và đặt múi giờ

```bash
apt-get update && apt-get -y upgrade
timedatectl set-timezone Asia/Ho_Chi_Minh
hostnamectl set-hostname dnl-staging
```

### 1.2 Tạo user sudo riêng

```bash
adduser --disabled-password --gecos "" dnl
usermod -aG sudo dnl
install -d -m 700 -o dnl -g dnl /home/dnl/.ssh
```

Chép khóa công khai của bạn vào (dán nội dung file `.pub`, **không phải** khóa riêng):

```bash
nano /home/dnl/.ssh/authorized_keys
```

```bash
chown dnl:dnl /home/dnl/.ssh/authorized_keys && chmod 600 /home/dnl/.ssh/authorized_keys
```

### 1.3 SSH chỉ bằng khóa

```bash
cat > /etc/ssh/sshd_config.d/99-dnl.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
X11Forwarding no
MaxAuthTries 3
ClientAliveInterval 300
ClientAliveCountMax 2
AllowUsers dnl
EOF
sshd -t && echo "cấu hình hợp lệ"
```

> **Giữ nguyên phiên SSH hiện tại.** Mở một cửa sổ terminal **mới** và thử
> `ssh dnl@<IP VPS>`. Chỉ khi vào được bằng user `dnl` mới chạy lệnh dưới đây;
> nếu không bạn sẽ tự khóa mình ra ngoài (lúc đó phải dùng console của nhà cung cấp).

```bash
systemctl restart ssh
```

Từ đây trở đi mọi lệnh chạy bằng user `dnl` (có `sudo`).

### 1.4 Tường lửa: chỉ 22, 80, 443

```bash
sudo apt-get install -y ufw
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw --force enable
sudo ufw status verbose
```

Postgres (5432) và Redis (6379) **không** có trong danh sách: hai service này không publish
cổng nào, chỉ gọi được từ trong mạng của Compose.

### 1.5 fail2ban

```bash
sudo apt-get install -y fail2ban
sudo tee /etc/fail2ban/jail.d/sshd.local > /dev/null <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 3
findtime = 10m
bantime = 1h
EOF
sudo systemctl enable --now fail2ban
sudo fail2ban-client status sshd
```

### 1.6 Tự cập nhật bản vá bảo mật

```bash
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades   # chọn Yes
sudo tee /etc/apt/apt.conf.d/51dnl-unattended > /dev/null <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:30";
Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
EOF
sudo unattended-upgrade --dry-run --debug | tail -20
```

Khởi động lại lúc 03:30 là sau lúc sao lưu (02:00) và trước job hằng ngày (06:00);
`restart: unless-stopped` trong Compose tự bật lại container.

### 1.7 Swap 2 GB

Build Next.js tốn nhiều RAM; swap là lưới an toàn để build không bị OOM.

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-dnl-swap.conf
sudo sysctl --system
free -h
```

---

## 2. Cài Docker

Docker Engine + compose plugin từ repo chính thức của Docker (bản trong Ubuntu quá cũ).

```bash
sudo apt-get install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" |
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

Cho user `dnl` dùng docker không cần sudo (phải đăng nhập lại để nhóm có hiệu lực):

```bash
sudo usermod -aG docker dnl
exit
```

Đăng nhập lại rồi kiểm tra:

```bash
docker --version && docker compose version && docker run --rm hello-world
```

---

## 3. DNS

Tạo bản ghi tại nơi quản lý tên miền `mocongty.net`:

| Loại | Tên   | Giá trị      | TTL |
| ---- | ----- | ------------ | --- |
| A    | `crm` | `<IP VPS>`   | 300 |

Phải xong **trước** bước 5: Caddy xin chứng chỉ Let's Encrypt bằng cách để Let's Encrypt gọi
về `crm.mocongty.net`. DNS chưa trỏ đúng thì ACME thất bại.

Kiểm tra (chạy ở máy dev hoặc trên VPS):

```bash
dig +short crm.mocongty.net
```

Kết quả phải đúng IP của VPS. Nếu dùng Cloudflare thì để bản ghi ở chế độ **DNS only**
(mây xám), không proxy, cho tới khi staging chạy ổn — proxy làm `TRUST_PROXY_HOPS=1` sai
(thành 2 hop) và làm Caddy không xin được chứng chỉ theo cách mặc định.

---

## 4. Lấy mã nguồn và sinh bí mật

```bash
sudo install -d -o dnl -g dnl /opt/dnl-crm
git clone https://github.com/phucvdp0188/dnl-crm.git /opt/dnl-crm
cd /opt/dnl-crm
```

```bash
cp .env.staging.example .env.staging
chmod 600 .env.staging
```

Sinh từng bí mật (chạy lần lượt, dán kết quả vào `.env.staging` bằng `nano .env.staging`):

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -base64 36 | tr -d '\n/+=' | cut -c1-40)"
```

```bash
echo "REDIS_PASSWORD=$(openssl rand -base64 36 | tr -d '\n/+=' | cut -c1-40)"
```

```bash
echo "JWT_ACCESS_SECRET=$(openssl rand -base64 48 | tr -d '\n')"
```

```bash
echo "ANON_KEY=$(openssl rand -base64 36 | tr -d '\n/+=' | cut -c1-43)"
```

Trong `.env.staging` còn phải sửa bằng tay:

- `DATABASE_URL` và `REDIS_URL`: thay `MAT_KHAU_POSTGRES` / `MAT_KHAU_REDIS` bằng mật khẩu vừa sinh;
- `ACME_EMAIL`: hộp thư thật, Let's Encrypt gửi thông báo hết hạn vào đây;
- `ANON_TEST_PASSWORD`: mật khẩu chung cho mọi tài khoản trong dữ liệu ẩn danh (≥ 8 ký tự);
  coi như bí mật của staging, **phải giống** giá trị dùng khi chạy `anonymize` ở máy dev.

Kiểm tra lại quyền và chắc chắn file không vào git:

```bash
ls -l .env.staging && git check-ignore -v .env.staging
```

Passphrase sao lưu (dùng ở bước 9):

```bash
sudo install -d -m 700 /etc/dnl
openssl rand -base64 48 | sudo tee /etc/dnl/backup.pass > /dev/null
sudo chmod 600 /etc/dnl/backup.pass
sudo cat /etc/dnl/backup.pass
```

> **Lưu nội dung `/etc/dnl/backup.pass` vào trình quản lý mật khẩu ngay.**
> Mất passphrase là mất toàn bộ bản sao lưu đã mã hóa.

---

## 5. Build và chạy

Build image ngay trên VPS (đã chốt: không dùng GHCR).

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml build
```

Lần đầu mất khoảng 5–15 phút; build web (Next.js) là bước tốn RAM nhất, swap ở bước 1.7
lo phần đó. Theo dõi RAM ở cửa sổ khác bằng `free -h -s 5` nếu muốn.

```bash
docker compose -f compose.staging.yaml up -d --wait
```

`--wait` chờ mọi healthcheck xanh rồi mới trả về. Kiểm tra:

```bash
docker compose -f compose.staging.yaml ps
```

Mọi service phải ở trạng thái `running (healthy)`. Chứng chỉ TLS:

```bash
docker compose -f compose.staging.yaml logs caddy | grep -i "certificate obtained"
```

Thử từ ngoài (máy dev):

```powershell
curl.exe -i https://crm.mocongty.net/v1/health
```

Mong đợi `HTTP/2 200` và `{"status":"ok","service":"api"}`. Mở
`https://crm.mocongty.net` trên trình duyệt phải thấy trang đăng nhập.

---

## 6. Khởi tạo database và tài khoản Admin

Chạy CLI **trực tiếp bằng `node dist/cli.js`**, không dùng pnpm script: script `db:migrate`
chạy `tsc` trước, mà image production không mang TypeScript.

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml exec api node dist/cli.js migrate
```

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js seed
```

`seed` đặt vai trò, 42 mã quyền và ma trận mặc định; chạy lại an toàn.

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js create-admin quantri
```

Lệnh in mật khẩu ngẫu nhiên **một lần duy nhất**: chép ngay. Lần đăng nhập đầu bắt buộc đổi
mật khẩu. Sau đó đăng nhập `https://crm.mocongty.net` và tạo tài khoản cho 5 người pilot
với vai trò thật của họ (NV, TN, QL) để kiểm cả phần phân quyền.

---

## 7. Nạp dữ liệu ẩn danh

Theo ADR-005. Nguyên tắc: **ẩn danh xong ở máy dev, chỉ dữ liệu đã ẩn danh mới được rời máy dev.**

### 7.1 Trên máy dev (Windows, PowerShell)

Thư mục dữ liệu phải nằm **ngoài repo** — công cụ từ chối thư mục trong repo.

```powershell
pnpm --filter @dnl/migrate build
```

Đặt khóa cho phiên làm việc (dùng **cùng** `ANON_KEY` và `ANON_TEST_PASSWORD` với `.env.staging`):

```powershell
$env:ANON_KEY = '<ANON_KEY giống .env.staging>'; $env:ANON_TEST_PASSWORD = '<ANON_TEST_PASSWORD giống .env.staging>'
```

Đọc file export Google Sheets (không gọi Google API):

```powershell
pnpm --filter @dnl/migrate start extract --in E:\Home_PC\dnl-data\export --out E:\Home_PC\dnl-data\anon\extract
```

Ẩn danh (giữ định dạng và tính duy nhất của MST, CCCD, SĐT):

```powershell
pnpm --filter @dnl/migrate start anonymize --in E:\Home_PC\dnl-data\anon\extract --out E:\Home_PC\dnl-data\anon\anon
```

Áp mapping sang bảng mới:

```powershell
pnpm --filter @dnl/migrate start transform --in E:\Home_PC\dnl-data\anon\anon --out E:\Home_PC\dnl-data\anon\transform
```

Xem `E:\Home_PC\dnl-data\anon\transform\issues.jsonl` trước khi nạp.

### 7.2 Chép sang VPS

Chỉ chép thư mục `anon` và `transform` (đã ẩn danh). **Không** chép `extract`.

```powershell
ssh dnl@<IP VPS> "mkdir -p /opt/dnl-crm/etl-data"
scp -r E:\Home_PC\dnl-data\anon\anon dnl@<IP VPS>:/opt/dnl-crm/etl-data/anon
scp -r E:\Home_PC\dnl-data\anon\transform dnl@<IP VPS>:/opt/dnl-crm/etl-data/transform
```

`etl-data/` đã nằm trong `.gitignore` và `.dockerignore`, mount read-only vào `/data`.

### 7.3 Nạp trên VPS

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml --profile etl run --rm migrate load --in /data/transform --nguon /data/anon
```

Nạp trong một transaction, upsert theo `code`, chạy lại không đổi gì. Dừng nếu trùng mã với
dòng tạo trên hệ mới.

```bash
docker compose -f compose.staging.yaml --profile etl run --rm migrate verify --in /data/transform --nguon /data/anon --mau 1
```

`verify` kiểm số dòng, tổng tiền, FK, mẫu 1%, phạm vi khách, phân quyền; **exit ≠ 0 khi FAIL**.
FAIL thì đọc thông báo, sửa ở máy dev rồi chép lại và nạp lại — đừng chạy pilot trên dữ liệu FAIL.

Xong thì xóa dữ liệu đã chép khỏi VPS nếu không cần nạp lại:

```bash
rm -rf /opt/dnl-crm/etl-data/anon /opt/dnl-crm/etl-data/transform
```

### 7.4 Thay bằng dữ liệu giả (nếu chỉ muốn thử nhanh)

Trên máy dev:

```powershell
pnpm --filter @dnl/migrate start fake --out E:\Home_PC\dnl-data\gia\fake --khach 200 --seed 42 --dinh-dang csv
```

```powershell
pnpm --filter @dnl/migrate start extract --in E:\Home_PC\dnl-data\gia\fake --out E:\Home_PC\dnl-data\gia\extract; pnpm --filter @dnl/migrate start transform --in E:\Home_PC\dnl-data\gia\extract --out E:\Home_PC\dnl-data\gia\transform
```

Rồi chép và nạp như 7.2–7.3.

---

## 8. Lịch job hằng ngày

`jobs:daily` lo báo giá hết hạn, trạng thái hợp đồng, nhắc hẹn cơ hội. Chạy lại an toàn.

```bash
sudo cp /opt/dnl-crm/ops/staging/dnl-jobs-daily.service /opt/dnl-crm/ops/staging/dnl-jobs-daily.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnl-jobs-daily.timer
```

Kiểm tra:

```bash
systemctl list-timers dnl-jobs-daily.timer --all
```

Cột `NEXT` phải là 06:00 ngày mai theo giờ Việt Nam. Chạy thử ngay:

```bash
sudo systemctl start dnl-jobs-daily.service && journalctl -u dnl-jobs-daily -n 50 --no-pager
```

---

## 9. Sao lưu

```bash
sudo apt-get install -y gnupg
sudo cp /opt/dnl-crm/ops/staging/dnl-backup.service /opt/dnl-crm/ops/staging/dnl-backup.timer /etc/systemd/system/
sudo chmod +x /opt/dnl-crm/ops/staging/backup-postgres.sh
sudo systemctl daemon-reload
sudo systemctl enable --now dnl-backup.timer
```

Chạy thử ngay (đừng chờ đến 02:00):

```bash
sudo systemctl start dnl-backup.service && journalctl -u dnl-backup -n 50 --no-pager
```

```bash
sudo ls -lh /var/backups/dnl
```

Thử **giải mã** bản vừa tạo — bản sao lưu chưa giải mã được thì coi như chưa có:

```bash
sudo gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --decrypt /var/backups/dnl/dnl_crm-*.dump.gpg | head -c 5 | xxd
```

Mong đợi 5 byte đầu là `PGDMP` (định dạng custom của `pg_dump`).

**Số bản giữ:**

| Môi trường | Giữ                                            | Khác                                           |
| ---------- | ---------------------------------------------- | ---------------------------------------------- |
| staging    | 7 bản hằng ngày (`BACKUP_KEEP=7`)              | dữ liệu ẩn danh, nạp lại được từ máy dev       |
| production | 30 bản hằng ngày + 12 bản hằng tháng (ADR-002) | mã hóa, vùng khác, **thử khôi phục mỗi tháng** và ghi biên bản; bật PITR nếu dùng Postgres managed |

---

## 10. Đẩy bản sao lưu sang vùng khác

ADR-002 yêu cầu bản sao lưu nằm ở **vùng khác** với máy chạy. VPS ở Singapore thì bucket
đặt ở vùng khác (ví dụ Tokyo, Sydney, hoặc một nhà cung cấp khác).

```bash
sudo apt-get install -y rclone
rclone config
```

Trong `rclone config`: chọn `n` (new remote), tên `dnl-backup`, loại `s4`/`s3` tùy nhà cung
cấp (Backblaze B2, Cloudflare R2, Wasabi, S3 của nhà cung cấp VPS…), rồi điền access key.
Dùng khóa **chỉ ghi vào một bucket** (least privilege), không dùng khóa toàn quyền tài khoản.

Thử:

```bash
rclone lsd dnl-backup:
```

Bật trong `.env.staging`:

```bash
echo 'BACKUP_RCLONE_REMOTE=dnl-backup:dnl-crm-staging' >> /opt/dnl-crm/.env.staging
sudo systemctl start dnl-backup.service && journalctl -u dnl-backup -n 30 --no-pager
```

Script tự `rclone copy` bản mới sau khi tạo. Giữ **passphrase ở nơi khác với bản dump**:
bucket bị lộ mà không có passphrase thì bản dump vẫn vô dụng (AES256).

Bật lifecycle rule của bucket để xóa bản quá hạn (staging 7 ngày), hoặc chạy định kỳ:

```bash
rclone delete dnl-backup:dnl-crm-staging --min-age 7d
```

---

## 11. Nâng cấp phiên bản

```bash
cd /opt/dnl-crm && sudo systemctl start dnl-backup.service
```

Sao lưu trước đã. Rồi:

```bash
git pull --ff-only origin main
```

```bash
docker compose -f compose.staging.yaml build
```

```bash
docker compose -f compose.staging.yaml up -d --wait
```

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js migrate
```

Lưu ý:

- **Đổi hostname hoặc `NEXT_PUBLIC_API_URL` thì phải build lại `web`**: giá trị này được
  gắn vào bundle lúc build (`docker compose -f compose.staging.yaml build --no-cache web`).
- Đổi `.env.staging` thì chỉ cần `up -d` lại, không cần build (trừ biến của web ở trên).
- Đổi `ops/staging/postgres.conf`: `docker compose -f compose.staging.yaml restart postgres`.
- Đổi `ops/staging/Caddyfile`: `docker compose -f compose.staging.yaml restart caddy`.
- Đổi file systemd: `sudo cp … /etc/systemd/system/ && sudo systemctl daemon-reload`.
- Dọn image cũ khi đĩa đầy: `docker image prune -f` (xem bước 13).

---

## 12. Xem log

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml ps
```

```bash
docker compose -f compose.staging.yaml logs -f --tail 200 api
```

Đổi `api` thành `web`, `caddy`, `postgres`, `redis` tùy việc. Log mỗi service giới hạn
5 file × 10 MB (`compose.staging.yaml`), nên không bao giờ làm đầy đĩa.

| Muốn xem                    | Lệnh                                                     |
| --------------------------- | -------------------------------------------------------- |
| Lỗi của API                 | `docker compose -f compose.staging.yaml logs api \| grep -i error` |
| Truy cập HTTP, chứng chỉ    | `docker compose -f compose.staging.yaml logs caddy`      |
| Truy vấn chậm (> 500ms)     | `docker compose -f compose.staging.yaml logs postgres \| grep duration` |
| Job hằng ngày               | `journalctl -u dnl-jobs-daily -n 100 --no-pager`         |
| Sao lưu                     | `journalctl -u dnl-backup -n 100 --no-pager`             |
| Lịch sắp chạy               | `systemctl list-timers --all \| grep dnl`                |
| SSH bị chặn                 | `sudo fail2ban-client status sshd`                       |
| RAM, đĩa                    | `free -h; df -h /; docker system df`                     |

---

## 13. Khôi phục khi lỗi

### 13.1 Bảng tra nhanh

| Triệu chứng                                              | Nguyên nhân thường gặp                                     | Xử lý                                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Trình duyệt báo lỗi chứng chỉ, log caddy có `acme`        | DNS chưa trỏ đúng, cổng 80 bị chặn, hoặc Cloudflare proxy  | `dig +short crm.mocongty.net`, `sudo ufw status`, tắt proxy (mây xám), rồi `restart caddy` |
| `502 Bad Gateway`                                        | api hoặc web chưa healthy                                  | `docker compose -f compose.staging.yaml ps`, xem log service đang `unhealthy`            |
| api khởi động rồi tắt ngay, log có "Cấu hình môi trường không hợp lệ" | thiếu hoặc sai biến trong `.env.staging`        | Thông báo nêu rõ tên biến (`loadEnv` tiếng Việt). Sửa `.env.staging`, `up -d` lại        |
| api báo không kết nối được database                      | `DATABASE_URL` không khớp `POSTGRES_PASSWORD`, hoặc host sai | Host phải là `postgres`, không phải `127.0.0.1`. Sửa rồi `up -d` lại                    |
| Đăng nhập được nhưng hết phiên liên tục                  | `COOKIE_SECURE`, `CORS_ORIGINS`, `WEB_BASE_URL` không khớp hostname | Cả ba phải là `https://crm.mocongty.net`; đổi xong `up -d` lại                   |
| Mọi người dùng bị đăng xuất sau khi deploy               | `JWT_ACCESS_SECRET` đã đổi                                 | Bình thường: đăng nhập lại. Đừng đổi khóa này khi không cần                              |
| Khóa tạm theo IP sai đối tượng                           | `TRUST_PROXY_HOPS` sai                                     | Chỉ có caddy phía trước thì phải là `1`; thêm Cloudflare proxy thì là `2`                |
| Build thất bại vì hết RAM (`Killed`)                     | swap chưa bật                                              | Xem bước 1.7, rồi build lại từng service: `build api`, `build web`                      |
| Hết đĩa (`no space left`)                                | image và build cache cũ                                    | `docker system df`, rồi `docker image prune -f` và `docker builder prune -f`            |
| Redis báo `NOAUTH`                                       | `REDIS_URL` thiếu mật khẩu                                 | Dạng đúng: `redis://:MAT_KHAU@redis:6379`                                               |
| ETL báo "nằm trong repo"                                 | thư mục dữ liệu nằm trong repo                             | Đặt dữ liệu ngoài repo (máy dev: `E:\Home_PC\dnl-data\…`; VPS: mount vào `/data`)       |
| ETL từ chối vì dữ liệu chưa ẩn danh                      | đúng như thiết kế                                          | Chạy `anonymize` ở máy dev. **Không** dùng `--cho-phep-du-lieu-that` trên staging       |

### 13.2 Dựng lại toàn bộ stack (không mất dữ liệu)

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml down && docker compose -f compose.staging.yaml up -d --wait
```

`down` **không** xóa volume, nên dữ liệu Postgres và chứng chỉ vẫn còn.
Chỉ dùng `down -v` khi thực sự muốn xóa sạch dữ liệu staging.

### 13.3 Khôi phục database từ bản sao lưu

Sao lưu lại hiện trạng trước (dù đang lỗi), để còn đường lùi:

```bash
cd /opt/dnl-crm && sudo systemctl start dnl-backup.service
```

Dừng api và web để không có ai ghi trong lúc khôi phục (Postgres vẫn chạy):

```bash
docker compose -f compose.staging.yaml stop api web
```

Giải mã bản muốn khôi phục ra file tạm (chọn đúng tên file trong `/var/backups/dnl`):

```bash
sudo gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --output /tmp/khoi-phuc.dump --decrypt /var/backups/dnl/dnl_crm-20260101-0200.dump.gpg
```

Nạp vào database mới `dnl_crm_restore` để kiểm trước khi thay thế:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'CREATE DATABASE dnl_crm_restore OWNER dnl;'
```

```bash
docker compose -f compose.staging.yaml exec -T postgres pg_restore -U dnl -d dnl_crm_restore --no-owner --no-privileges < /tmp/khoi-phuc.dump
```

Kiểm nhanh (ví dụ đếm khách hàng):

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d dnl_crm_restore -c 'select count(*) from crm.khach_hang;'
```

Số liệu đúng thì đổi tên (api và web đang dừng nên không có kết nối nào giữ database):

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'ALTER DATABASE dnl_crm RENAME TO dnl_crm_loi;' -c 'ALTER DATABASE dnl_crm_restore RENAME TO dnl_crm;'
```

```bash
docker compose -f compose.staging.yaml up -d --wait && rm -f /tmp/khoi-phuc.dump
```

Chạy migration (bản dump có thể cũ hơn mã nguồn hiện tại):

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js migrate
```

Chạy ổn vài ngày rồi xóa database lỗi:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'DROP DATABASE dnl_crm_loi;'
```

### 13.4 Dựng lại từ đầu

Staging dùng dữ liệu ẩn danh nên luôn có thể làm lại từ số 0: `down -v`, rồi chạy lại từ
bước 5. Mất khoảng 30 phút. Đây cũng là lý do staging chỉ cần giữ 7 bản sao lưu.
