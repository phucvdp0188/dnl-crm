# Runbook: dựng staging DNL CRM trên Ubuntu 24.04 LTS

Dành cho chủ dự án. Từng bước copy-paste được, chạy trên VPS 4 vCPU / 8 GB RAM / 55 GB NVMe,
tên miền `crm.mocongty.net`.

> **Từ 2026-12-28 VPS này chuyển thành production** ([`runbook-production.md`](runbook-production.md)). Tài liệu này còn dùng
> cho một máy staging khác nếu dựng lại, và cho các mục chung (cứng hóa máy, log, khôi phục) mà runbook production trỏ tới.

> **TUYỆT ĐỐI KHÔNG NẠP DỮ LIỆU KHÁCH THẬT VÀO STAGING.**
> Staging chỉ dùng **dữ liệu ẩn danh** (ADR-005) hoặc dữ liệu giả. Đây là quyết định của
> ADR-002 và theo Luật bảo vệ dữ liệu cá nhân 91/2025/QH15: không đưa dữ liệu thật vào dev hoặc staging.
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
14. [Theo dõi: Sentry, uptime, log, smoke test](#14-theo-dõi-sentry-uptime-log-smoke-test)
15. [Push Expo](#15-push-expo-s6i)
16. [Kho file Cloudflare R2](#16-kho-file-cloudflare-r2-adr-003)

---

## 1. Cứng hóa máy

### 1.0 Cài hệ điều hành và khóa SSH

Cài **Ubuntu 24.04 LTS bản thuần**. Trên AZDIGI: _Thông tin máy chủ → Install → Ubuntu_, chọn
`ubuntu-24.04-x86_64`, không chọn bản có hậu tố (panel web sẽ chiếm cổng 80/443).
**Cài lại sẽ xóa toàn bộ đĩa.**

Tạo khóa SSH trên **máy Windows** (đặt passphrase):

```powershell
New-Item -ItemType Directory -Force $HOME\.ssh
```

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\dnl_staging
```

```powershell
Get-Content $HOME\.ssh\dnl_staging.pub | Set-Clipboard
```

Ở màn hình cài lại, chọn **Add SSH key** và dán (chỉ khóa `.pub`). Đăng nhập lần đầu bằng
`root` **từ máy Windows**, không phải từ trong VPS:

```powershell
ssh -i $HOME\.ssh\dnl_staging root@180.93.16.131
```

Báo `REMOTE HOST IDENTIFICATION HAS CHANGED` sau khi cài lại thì chạy
`ssh-keygen -R 180.93.16.131` trên máy Windows.

### 1.1 Cập nhật và đặt múi giờ

```bash
apt-get update && apt-get -y upgrade
timedatectl set-timezone Asia/Ho_Chi_Minh
hostnamectl set-hostname dnl-staging
grep -q dnl-staging /etc/hosts || echo "127.0.1.1 dnl-staging" >> /etc/hosts
```

### 1.2 Tạo user sudo riêng

```bash
adduser --gecos "" dnl
```

Lệnh hỏi mật khẩu: đặt mật khẩu mạnh và lưu vào trình quản lý mật khẩu. `sudo` cần đến nó;
user không có mật khẩu sẽ không `sudo` được sau khi đã tắt đăng nhập root.

```bash
usermod -aG sudo dnl
install -d -m 700 -o dnl -g dnl /home/dnl/.ssh
install -m 600 -o dnl -g dnl /root/.ssh/authorized_keys /home/dnl/.ssh/authorized_keys
```

Nếu không có `/root/.ssh/authorized_keys` (chưa thêm khóa lúc cài), dán khóa công khai bằng
`nano /home/dnl/.ssh/authorized_keys` rồi `chown dnl:dnl` và `chmod 600` file đó.

**Giữ cửa sổ `root`**, mở cửa sổ PowerShell mới và thử cả hai:

```powershell
ssh -i $HOME\.ssh\dnl_staging dnl@180.93.16.131
```

```bash
sudo whoami
```

Phải in ra `root`. Chưa được thì không làm bước 1.3.

### 1.3 SSH chỉ bằng khóa

Chạy bằng `root` (cửa sổ đang giữ, hoặc `sudo -i`). Tên file phải bắt đầu bằng `00-`: sshd lấy
giá trị đọc được **đầu tiên**, nên file đứng sau `50-cloud-init.conf` sẽ bị file đó đè.

```bash
cat > /etc/ssh/sshd_config.d/00-dnl.conf <<'EOF'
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
sshd -T | grep -E "^(permitrootlogin|passwordauthentication|allowusers)"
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
sudo apt-get update   # kết quả phải có dòng download.docker.com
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

Repo là **private**: VPS cần một deploy key **chỉ đọc**.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" && cat ~/.ssh/github_deploy.pub
```

Dán dòng vừa in vào GitHub → repo → _Settings → Deploy keys → Add deploy key_, **không tick**
"Allow write access". Rồi:

```bash
sudo install -d -o dnl -g dnl /opt/dnl-crm
git -c core.sshCommand="ssh -i ~/.ssh/github_deploy" clone git@github.com:phucvdp0188/dnl-crm.git /opt/dnl-crm
```

Vân tay ED25519 đúng của GitHub: `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU`.

```bash
cd /opt/dnl-crm && git config core.sshCommand "ssh -i ~/.ssh/github_deploy"
```

Tạo `.env.staging` và tự điền bí mật (không in ra màn hình, **chỉ chạy một lần**):

```bash
cd /opt/dnl-crm
cp -n .env.staging.example .env.staging && chmod 600 .env.staging
PG=$(openssl rand -hex 24); RD=$(openssl rand -hex 24)
sed -i \
  -e "s|^POSTGRES_PASSWORD=$|POSTGRES_PASSWORD=$PG|" \
  -e "s|MAT_KHAU_POSTGRES|$PG|" \
  -e "s|^REDIS_PASSWORD=$|REDIS_PASSWORD=$RD|" \
  -e "s|MAT_KHAU_REDIS|$RD|" \
  -e "s|^JWT_ACCESS_SECRET=$|JWT_ACCESS_SECRET=$(openssl rand -hex 48)|" \
  -e "s|^ANON_KEY=$|ANON_KEY=$(openssl rand -hex 32)|" \
  -e "s|^ANON_TEST_PASSWORD=$|ANON_TEST_PASSWORD=$(openssl rand -hex 8)|" \
  .env.staging
unset PG RD
```

Điền email nhận cảnh báo chứng chỉ (thay bằng email thật):

```bash
sed -i "s|^ACME_EMAIL=.*|ACME_EMAIL=email-cua-ban@tenmien.com|" .env.staging
```

Compose chỉ tự đọc file tên `.env` để thay biến trong `compose.staging.yaml`, nên tạo liên kết.
Thiếu bước này thì các lệnh `docker compose` và timer đều báo thiếu biến:

```bash
ln -s .env.staging .env
```

Kiểm tra (kết quả đúng là **chỉ có chữ `OK`**):

```bash
grep -nE '^[A-Z_]+=$|MAT_KHAU|example\.com|email-cua-ban' .env.staging; docker compose -f compose.staging.yaml config -q && echo OK
```

`ANON_KEY` và `ANON_TEST_PASSWORD` phải **giống** giá trị dùng khi chạy `anonymize` ở máy dev
(mục 7). Không dán hay chụp nội dung `.env.staging` cho người khác.

Passphrase sao lưu (dùng ở bước 9; không ghi đè file đã có):

```bash
sudo install -d -m 700 /etc/dnl
sudo test -f /etc/dnl/backup.pass || openssl rand -base64 48 | sudo tee /etc/dnl/backup.pass > /dev/null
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
curl.exe -i --ssl-no-revoke https://crm.mocongty.net/v1/health/ready
```

`--ssl-no-revoke`: curl của Windows có thể báo lỗi `0x80092012` khi không tra được danh sách
thu hồi; cờ này bỏ bước tra đó, vẫn kiểm chuỗi chứng chỉ. `/v1/health/ready` chạy `select 1` tới
Postgres và `PING` tới Redis (mỗi lệnh tối đa 2 giây). `/v1/health` chỉ là liveness, **không** kiểm
database. Healthcheck của container `api` dùng `/v1/health` (liveness): `caddy` chờ `api` healthy,
nên nếu dùng readiness thì `up -d` đúng lúc database lỗi sẽ làm cả site không lên. Docker không tự
khắc phục được lỗi database, nên việc phát hiện nó giao cho monitor bên ngoài gọi `/v1/health/ready`
(mục 14.2). Hệ quả: `up --wait` xanh **không** chứng minh api nối được database; vì vậy bước 6 chạy
`migrate` ngay sau `up` (sai `DATABASE_URL` thì bước đó thất bại).

Mong đợi `200` và `{"status":"ok","checks":{"database":"ok","redis":"ok"}}`. Lỗi: `503` với
`"fail"` ở phụ thuộc hỏng (chi tiết lỗi chỉ có trong log `api`). Mở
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

`seed` đặt vai trò, 53 mã quyền và ma trận mặc định; chạy lại an toàn. Mỗi lần cập nhật bản có mã quyền mới (ví dụ
`BV_XEMCTY` của S7-M2-d) chạy lại `seed` để thêm mã và ma trận mặc định cho mã đó; quyền đã chỉnh tay không bị ghi đè.

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js create-admin quantri
```

Lệnh in mật khẩu ngẫu nhiên **một lần duy nhất**: chép ngay. Lần đăng nhập đầu bắt buộc đổi
mật khẩu.

### 6.1 Tài khoản cho người pilot

Từ bản có màn hình quản lý người dùng (S5f), Admin làm việc này trên web, không cần SQL hay API
tay. Đăng nhập bằng tài khoản Admin, mở menu **Người dùng** (chỉ hiện với mã quyền `ND_QL`):

- **Thêm người dùng**: nhập tên đăng nhập, họ tên, vai trò, mảng, quản lý trực tiếp. Hệ thống sinh
  mật khẩu tạm và **chỉ hiện một lần** trong hộp thoại: bấm "Chép", gửi cho người dùng qua kênh
  riêng rồi mới đóng hộp. Đóng rồi là không xem lại được; mất thì đặt lại. Lần đăng nhập đầu hệ
  thống bắt đổi mật khẩu.
- **Đặt lại mật khẩu** (trang chi tiết của người đó): mật khẩu cũ mất hiệu lực, mọi phiên đang mở
  bị đăng xuất, mật khẩu tạm mới cũng hiện một lần.
- **Khóa / Mở khóa**: khóa thì đăng xuất ngay và không đăng nhập được. Không tự khóa hay tự đặt lại
  mật khẩu của chính mình (dùng 6.2 nếu Admin duy nhất quên mật khẩu).
- Người không phải Admin mà có `ND_QL` bị chặn khi thao tác trên Admin, trên vai trò có quyền rộng
  hơn mình, hoặc ngoài mảng của mình; màn hình báo lý do bằng tiếng Việt.

Với dữ liệu đã nạp từ nguồn ẩn danh, nên làm sau khi nạp xong ở mục 7. Tài khoản có sẵn trong dữ
liệu ẩn danh thì liệt kê bằng SQL như dưới đây rồi đặt lại mật khẩu trên màn hình:

Liệt kê tài khoản dùng được (tên đăng nhập đã ẩn danh, dạng `user1234`):

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d dnl_crm -c "select u.username, r.code as vai_tro, u.ho_ten from sys.users u join sys.roles r on r.id = u.role_id where u.status = 'hoat_dong' and u.deleted_at is null and u.password_hash is not null and r.code in ('AD','QL','TN','NV') order by r.code, u.username;"
```

1. Chọn 5 tài khoản đủ các vai trò NV, TN, QL để kiểm cả phần phân quyền.
2. Với mỗi tài khoản, đặt lại mật khẩu trên màn hình Người dùng (hoặc mục 6.2 bằng dòng lệnh) để có mật khẩu tạm riêng, rồi gửi cho từng
   người qua kênh riêng. Lần đăng nhập đầu hệ thống bắt đổi mật khẩu.

Tài khoản chưa đặt lại hay đổi mật khẩu vẫn dùng chung `ANON_TEST_PASSWORD` đã dùng lúc
`anonymize` (mục 7.1), kể cả tài khoản quyền cao (`AD`, `QL`). Coi giá trị này là bí mật;
tài khoản không dùng đến thì khóa (nút Khóa trên màn hình Người dùng) hoặc đặt lại mật khẩu.

Nạp lại dữ liệu (mục 7.3) **không** ghi đè mật khẩu của tài khoản đã đăng nhập, đã đổi hoặc đã
đặt lại mật khẩu trên hệ mới, nhưng **ghi đè** vai trò, mảng, quản lý trực tiếp và trạng thái khóa
của tài khoản có trong dữ liệu nguồn.

### 6.2 Đặt lại mật khẩu bằng dòng lệnh

Dùng khi không còn ai đặt lại được trong ứng dụng, ví dụ Admin duy nhất quên mật khẩu:

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml exec api node dist/cli.js reset-password <ten-dang-nhap>
```

Lệnh in mật khẩu tạm **một lần duy nhất**, bắt đổi ở lần đăng nhập đầu, đăng xuất mọi thiết bị
đang mở và ghi nhật ký (`system:cli-reset-password`). Lệnh **không** mở khóa tài khoản và không
xóa khóa tạm do nhập sai: chờ tối đa 15 phút rồi đăng nhập.

---

## 7. Nạp dữ liệu ẩn danh

Theo ADR-005. Nguyên tắc: **ẩn danh xong ở máy dev, chỉ dữ liệu đã ẩn danh mới được rời máy dev.**

### 7.1 Trên máy dev (Windows, PowerShell)

Thư mục dữ liệu phải nằm **ngoài repo** — công cụ từ chối thư mục trong repo.

```powershell
pnpm --filter @dnl/migrate build
```

Đặt khóa cho phiên làm việc, dùng **cùng** `ANON_KEY` và `ANON_TEST_PASSWORD` với `.env.staging`.
Xem hai giá trị trên VPS rồi lưu vào trình quản lý mật khẩu:

```powershell
ssh -i $HOME\.ssh\dnl_staging dnl@<IP VPS> "grep '^ANON_' /opt/dnl-crm/.env.staging"
```

> **`ANON_TEST_PASSWORD` phải đúng là giá trị bạn biết.** Chuỗi đặt trong cửa sổ PowerShell lúc
> chạy `anonymize` trở thành mật khẩu của **mọi tài khoản** trong dữ liệu nạp lên staging; giá
> trị trong `.env.staging` trên VPS không tự áp vào dữ liệu đã ẩn danh. Gõ sai hoặc dán nhầm
> (ví dụ dán nguyên chữ mẫu) thì không đăng nhập được bằng mật khẩu bạn tưởng; phải chạy lại
> `anonymize`, `transform`, chép và nạp lại.

Nhập bằng `Read-Host` để bí mật không hiện trên màn hình và không nằm trong lịch sử lệnh. Chạy
**từng lệnh một**, dán giá trị khi được hỏi:

```powershell
$env:ANON_KEY = [Net.NetworkCredential]::new('', (Read-Host 'ANON_KEY' -AsSecureString)).Password
```

```powershell
$env:ANON_TEST_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'ANON_TEST_PASSWORD' -AsSecureString)).Password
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
ssh -i $HOME\.ssh\dnl_staging dnl@<IP VPS> "mkdir -p /opt/dnl-crm/etl-data"
```

```powershell
scp -i $HOME\.ssh\dnl_staging -r E:\Home_PC\dnl-data\anon\anon dnl@<IP VPS>:/opt/dnl-crm/etl-data/anon
```

```powershell
scp -i $HOME\.ssh\dnl_staging -r E:\Home_PC\dnl-data\anon\transform dnl@<IP VPS>:/opt/dnl-crm/etl-data/transform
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

`verify` kiểm số dòng, tổng tiền, FK, mẫu 1%, phạm vi khách, phân quyền, cài đặt (không còn khóa ngoài danh sách,
công tắc job tắt); **exit ≠ 0 khi FAIL**.
FAIL thì đọc thông báo, sửa ở máy dev rồi chép lại và nạp lại — đừng chạy pilot trên dữ liệu FAIL.

Sau khi `load` (không chạy trước, sẽ trùng mã làm ETL dừng): nạp danh mục tài khoản TT 133 / TT 99 cho chế độ nào
dữ liệu chuyển sang chưa có. Chạy lại an toàn.

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js seed-he-thong-tk
```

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

### 7.5 Database đã nạp bằng bản ETL trước S14

Bản cũ chép **mọi** cài đặt, gồm bí mật (`WebKhoa`, cấu hình Zalo), và có thể bật sẵn job nhắc nợ, rủi ro nợ. Kiểm
(chỉ in tên khóa):

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d dnl_crm -c "select t.ten from sys.cai_dat t join mig.load_ledger l on l.bang = 'sys.cai_dat' and l.code = t.code order by 1;"
```

Thấy `WebKhoa`, `Zalo…` hay khóa ngoài `migration-mapping.md` mục 4.3 thì làm theo thứ tự:

1. Nâng cấp mã (mục 11) và tắt timer: `sudo systemctl disable --now dnl-jobs-daily.timer`.
2. Trên máy dev, xóa các thư mục `extract`, `anon`, `transform` cũ rồi làm lại mục 7.1, 7.2. Trên VPS xóa
   `/opt/dnl-crm/etl-data` trước khi chép.
3. **Nên làm: dựng lại database từ đầu** (mục 13.5). Cách này bỏ luôn sổ lỗi, bản chép `staging` và hồ sơ rủi ro, việc
   mà job có thể đã tạo.
4. Chỉ khi cần giữ dữ liệu đã nhập thử: nạp lại (mục 7.3). `load` xóa hẳn cài đặt ngoài danh sách và tắt lại hai công
   tắc; `load` dừng vì trùng mã thì quay về bước 3. Rồi xóa bản chép và giá trị còn trong sổ lỗi:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d dnl_crm -c "drop schema if exists staging cascade;" -c "update mig.migration_issue set gia_tri = null where bang = 'CH_DanhMuc';"
```

5. Chạy `verify` (PASS), bật lại timer: `sudo systemctl enable --now dnl-jobs-daily.timer`.
6. Bản sao lưu tạo sau lần nạp cũ vẫn chứa bí mật: xóa các bản đó trong `/var/backups/dnl` và ở nơi lưu ngoài máy
   (mục 10), rồi sao lưu lại (mục 9).
7. Nếu bộ đã nạp lấy từ export **thật**: chủ dự án tạo khóa website mới trên hệ cũ (và xoay cấu hình Zalo nếu có trong
   danh sách kiểm ở trên).

---

## 8. Lịch job hằng ngày

`jobs:daily` lo báo giá hết hạn, trạng thái hợp đồng, nhắc hẹn cơ hội. Chạy lại an toàn.

Bước `lap_cong_no` (lập phí tháng trước, S7c) **tắt mặc định** (Q11): chỉ chạy khi `sys.cai_dat` có khóa
`LapPhiTuDong` = `true`. Thiếu khóa là tắt. Chỉ bật khi đã chuyển hẳn module công nợ, để hệ cũ và hệ mới không
cùng lập phí; kết quả in ở `lap_cong_no_bat`, `cong_no_da_lap` trong log của job.

Bước `sinh_viec_dinh_ky` (S7-M2) **tắt mặc định** (Q1): chỉ chạy khi `sys.cai_dat` có khóa `SinhViecTuDong` = `true`.
Bật khi đã chuyển hẳn module việc định kỳ (và đã tắt trigger sinh việc của hệ cũ). Kết quả log: `sinh_viec_bat`,
`viec_da_sinh`, `chung_tu_da_sinh`, `sinh_viec_loi`. Xem trước bất cứ lúc nào bằng `POST /v1/recurring-tasks:preview`.

Bước `nhac_bao_cao` (S7-M2 lát e) **tắt mặc định**: chỉ chạy khi `sys.cai_dat` có khóa `NhacBaoCaoTuDong` = `true`. Chỉ tạo
thông báo trong app (sắp đến hạn, quá hạn, khách chưa duyệt, chờ chấp nhận, hồ sơ treo), mỗi phiếu mỗi mốc một lần một ngày. Bật khi đã chuyển hẳn
module báo cáo và tắt trigger nhắc của hệ cũ. Kết quả log: `nhac_bao_cao_bat`, `nhac_bao_cao_da_tao`, `nhac_bao_cao_loi`.
Hạn link khách duyệt báo cáo lấy từ khóa `BC_HanLinkNgay` (số ngày, thiếu thì 14).

Hai bước S7e cũng **tắt mặc định**: `nhac_no` (nhắc nợ tự động, khóa `NhacNo_CauHinh` có `bat`) và `rui_ro_no` (hồ sơ rủi ro,
`RuiRoNo_CauHinh`). Bật qua `PUT /v1/settings/dunning` và `/v1/settings/debt-risk` (CAIDAT). Mỗi bước một transaction
và khóa riêng, lỗi một bước không chặn bước khác. Khi `EMAIL_CHE_DO=tat` (mặc định, mục 17) job không có cổng gửi, nên
`nhac_no` không gửi, không ghi nhật ký và không tính mốc (stderr báo một dòng); `rui_ro_no` vẫn mở hồ sơ, tạo việc, nhật ký
hồ sơ ghi "chưa gửi thông báo nợ". Chỉ bật sau khi đã cấu hình và thử email theo mục 17. Job chỉ **xếp thư vào hàng đợi**;
tiến trình API gửi (mục 17.5). Kết quả log: `nhac_no_bat`, `nhac_no_da_xep`, `nhac_no_loi`, `rui_ro_bat`, `rui_ro_da_xu_ly`,
`rui_ro_loi`, `tin_di_da_dong`, `tin_di_da_xoa_noi_dung`, `tin_di_loi`.

Bước `email_khach_cong_viec` (S63) **tắt mặc định**: chỉ chạy khi `EmailCV_TuDong` = `true` (`PATCH /v1/settings/task-emails`,
CAIDAT) và có cổng gửi (mục 17). Chỉ bật khi chuyển hẳn, cùng ngày tắt `mk_daily_` của hệ cũ, để khách không nhận hai thư.
Kết quả log: `email_cv_bat`, `email_cv_da_xep`, `email_cv_loi`.

Bước `canh_bao_sao_luu` (K30) luôn chạy: sao lưu lỗi hoặc quá 36 giờ thì báo Admin trong app, mỗi ngày một lần;
chưa từng ghi nhận thì không báo. Cuối job ghi thời điểm chạy và bước lỗi cho màn Sức khỏe hệ thống.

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
sudo systemctl start dnl-jobs-daily.service && sudo journalctl -u dnl-jobs-daily -n 50 --no-pager
```

---

## 9. Sao lưu

```bash
sudo apt-get install -y gnupg
sudo cp /opt/dnl-crm/ops/staging/dnl-backup.service /opt/dnl-crm/ops/staging/dnl-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnl-backup.timer
```

Chạy thử ngay (đừng chờ đến 02:00):

```bash
sudo systemctl start dnl-backup.service && sudo journalctl -u dnl-backup -n 50 --no-pager
```

```bash
sudo ls -lh /var/backups/dnl
```

Thử **giải mã** bản vừa tạo — bản sao lưu chưa giải mã được thì coi như chưa có:

```bash
sudo bash -c 'gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --decrypt "$(ls -1t /var/backups/dnl/*.dump.gpg | head -1)" | head -c 5; echo'
```

Mong đợi in ra `PGDMP` (định dạng custom của `pg_dump`). Kèm theo có thể có thông báo
`Broken pipe` của `gpg`: bình thường, vì `head` chỉ đọc 5 byte rồi đóng đường ống.

Lệnh trên mới đọc phần đầu file. Giải mã **toàn bộ** (không ghi gì ra đĩa) để chắc file không
hỏng giữa chừng:

```bash
sudo bash -c 'gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --decrypt "$(ls -1t /var/backups/dnl/*.dump.gpg | head -1)" > /dev/null && echo "giải mã trọn vẹn"'
```

Muốn chắc bản dump nạp lại được thì diễn tập khôi phục ở mục 13.4.

**Số bản giữ:**

| Môi trường | Giữ                                            | Khác                                           |
| ---------- | ---------------------------------------------- | ---------------------------------------------- |
| staging    | 7 bản hằng ngày (`BACKUP_KEEP=7`)              | dữ liệu ẩn danh, nạp lại được từ máy dev       |
| production | 30 bản hằng ngày + 12 bản hằng tháng (ADR-002) | mã hóa, vùng khác, **thử khôi phục mỗi tháng** và ghi biên bản; bật PITR nếu dùng Postgres managed |

---

### 9.1 Sao lưu tệp đính kèm (kho R2) – K30

Mục 9 chỉ sao lưu database, **không** gồm nội dung file trên R2. `ops/staging/backup-files.sh` chép kho R2 sang một
**nhà cung cấp hoặc tài khoản khác** (ví dụ Backblaze B2), mã hóa bằng `rclone crypt`. Chỉ `copy --immutable`, không
bao giờ `sync`: tệp bị xóa hay sửa ở kho gốc không làm mất bản đã sao; bản sao giữ mãi. Staging chỉ có file giả nên để
tắt cũng được; production phải bật.

> Script mới thử bằng một kho giả trên đĩa (container `rclone/rclone`), **chưa chạy với R2 và B2 thật**.

Trên dashboard:

- Cloudflare R2: tạo token **Object Read only** cho đúng bucket đang dùng (không dùng lại khóa của ứng dụng).
- Đích: tạo bucket riêng và khóa **không có quyền xóa** (B2: application key chỉ `listBuckets`, `listFiles`,
  `readFiles`, `writeFiles`).

Trên máy chủ (cần rclone 1.59 trở lên cho `--metadata`; bản của `apt` cũ hơn thì cài theo trang rclone.org):

```bash
rclone version
sudo rclone config
```

Tạo ba remote: `dnl-r2` (loại `s3`, provider Cloudflare, token chỉ đọc), `dnl-files` (đích) và `dnl-files-crypt`
(loại `crypt`, `remote = dnl-files:<bucket>/files`, đặt mật khẩu và salt). **Chép mật khẩu và salt ra nơi ngoài VPS**
(trình quản lý mật khẩu): mất là không khôi phục được. Rồi bật trong `.env.staging`:

```bash
echo 'BACKUP_FILES_SOURCE=dnl-r2:<tên bucket R2>' | sudo tee -a /opt/dnl-crm/.env.staging
echo 'BACKUP_FILES_REMOTE=dnl-files-crypt:' | sudo tee -a /opt/dnl-crm/.env.staging
sudo cp /opt/dnl-crm/ops/staging/dnl-backup-files.service /opt/dnl-crm/ops/staging/dnl-backup-files.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dnl-backup-files.timer
sudo systemctl start dnl-backup-files.service
sudo journalctl -u dnl-backup-files -n 30 --no-pager
```

Chưa đặt hai biến thì service thoát êm và **không** ghi nhận gì (đừng đặt `HC_FILES_URL` khi chưa bật sao lưu).

**Kiểm hằng tháng** (so nội dung đã giải mã với kho gốc):

```bash
sudo rclone cryptcheck dnl-r2:<tên bucket R2> dnl-files-crypt: --one-way
```

**Khôi phục** (dùng token R2 có quyền ghi, tạm thời; `--immutable` để không đè object đang có):

```bash
sudo rclone copy dnl-files-crypt: <remote R2 có quyền ghi>:<bucket> --immutable --metadata -v
```

Sau khôi phục, chạy "Đối chiếu tệp" ở màn Sức khỏe hệ thống (`GET /v1/system-health/file-checks`).

**Báo lỗi sao lưu** (cả database và tệp) có ba lớp:

1. healthchecks.io nhận `/fail` ngay khi service lỗi (mục 14.2).
2. Script ghi kết quả vào database (`node dist/cli.js sao-luu:ghi <db|tep> <ok|loi>`), màn Sức khỏe hiển thị.
3. `jobs:daily` báo Admin trong app khi lần gần nhất lỗi hoặc bản thành công cuối quá 36 giờ.

Ghi trạng thái cần container `api` đang chạy; không ghi được thì script chỉ cảnh báo, bản sao lưu vẫn giữ nguyên.

---

## 10. Đẩy bản sao lưu sang vùng khác

ADR-002 yêu cầu bản sao lưu nằm ở **vùng khác** với máy chạy. VPS ở Singapore thì bucket
đặt ở vùng khác (ví dụ Tokyo, Sydney, hoặc một nhà cung cấp khác).

```bash
sudo apt-get install -y rclone
sudo rclone config
```

Dùng `sudo` vì sao lưu chạy bằng root, không thấy cấu hình của user `dnl`.
Trong `rclone config`: chọn `n` (new remote), tên `dnl-backup`, loại `s4`/`s3` tùy nhà cung
cấp (Backblaze B2, Cloudflare R2, Wasabi, S3 của nhà cung cấp VPS…), rồi điền access key.
Dùng khóa **chỉ ghi vào một bucket** (least privilege), không dùng khóa toàn quyền tài khoản.

Thử:

```bash
sudo rclone lsd dnl-backup:
```

Bật trong `.env.staging`:

```bash
echo 'BACKUP_RCLONE_REMOTE=dnl-backup:dnl-crm-staging' >> /opt/dnl-crm/.env.staging
sudo systemctl start dnl-backup.service && sudo journalctl -u dnl-backup -n 30 --no-pager
```

Script tự `rclone copy` bản mới sau khi tạo. Giữ **passphrase ở nơi khác với bản dump**:
bucket bị lộ mà không có passphrase thì bản dump vẫn vô dụng (AES256).

Bật lifecycle rule của bucket để xóa bản quá hạn (staging 7 ngày), hoặc chạy định kỳ:

```bash
sudo rclone delete dnl-backup:dnl-crm-staging --min-age 7d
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

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js seed
```

`seed` thêm vai trò và mã quyền mới của phiên bản (chạy lại an toàn).

Lưu ý:

- **Đổi hostname hoặc `NEXT_PUBLIC_API_URL` thì phải build lại `web`**: giá trị này được
  gắn vào bundle lúc build (`docker compose -f compose.staging.yaml build --no-cache web`).
- Đổi `.env.staging` thì chỉ cần `up -d` lại, không cần build (trừ biến của web ở trên).
- Đổi `ops/staging/postgres.conf`: `docker compose -f compose.staging.yaml restart postgres`.
- Đổi `ops/staging/Caddyfile` (kể cả do `git pull`): `docker compose -f compose.staging.yaml up -d --force-recreate caddy`.
  `up -d` thường **không** tạo lại container này nên cấu hình mới không có hiệu lực.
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
| Job hằng ngày               | `sudo journalctl -u dnl-jobs-daily -n 100 --no-pager`    |
| Sao lưu                     | `sudo journalctl -u dnl-backup -n 100 --no-pager`        |
| Lịch sắp chạy               | `systemctl list-timers --all \| grep dnl`                |
| SSH bị chặn                 | `sudo fail2ban-client status sshd`                       |
| RAM, đĩa                    | `free -h; df -h /; docker system df`                     |
| Mọi service, 1 giờ qua      | `docker compose -f compose.staging.yaml logs --since 1h --timestamps` |
| Phản hồi 5xx của caddy      | `docker compose -f compose.staging.yaml logs caddy \| grep -E '\"status\": ?5[0-9]{2}'` |

### 12.1 Token link công khai và dữ liệu cá nhân trong log

Link báo giá, đối chiếu công nợ, duyệt báo cáo, khảo sát mang token ngay trong URL: ai có token là mở
được. Caddy che trước khi ghi, cả log truy cập lẫn log lỗi (snippet `che_token` trong
`ops/staging/Caddyfile`):

- URL và Referer: token thành `:token`; `code`, `state` của callback Zalo cũng vậy. Mọi chuỗi từ 43 ký tự
  base64url đều bị che, kể cả ở route chưa khai.
- Query mang dữ liệu cá nhân hoặc bí mật: giữ tên tham số, giá trị thành `:token` (bộ lọc chỉ có một chuỗi
  thay thế). Ví dụ `/v1/customers?q=:token&limit=20`.

  | Tham số         | Nội dung                                    |
  | --------------- | ------------------------------------------- |
  | `q`             | Ô tìm kiếm: tên, SĐT, MST, email khách      |
  | `actor`         | Username nhân viên (lọc nhật ký)            |
  | `nha_cung_cap`  | Tên nhà cung cấp nhập tự do                 |
  | `token`         | Expo push token                             |
  | `code`, `state` | Callback OAuth Zalo                         |
  | `tiep`          | Giữ đường dẫn, chỉ che phần sau `%3F`       |

  Các tham số khác (id, ngày, kỳ, trạng thái, phân trang, mã nội bộ) ghi nguyên. **Route thêm tham số mang
  dữ liệu cá nhân** (ví dụ lọc theo SĐT) thì thêm tên vào cả hai dòng `regexp` của `che_token` và một ca vào
  bài kiểm.
- Header request và response không ghi. Còn lại: IP, method, host, đường dẫn đã che, status, thời gian,
  kích thước, `user_agent`, `referer`.
- Để tìm một phiếu khi gỡ lỗi: dùng thời gian, IP, đường dẫn; phía hệ thống xem nhật ký thao tác. Không
  bật lại log URL gốc.

API không ghi log request, Sentry đã che (mục 14.1).

Kiểm lại sau mỗi lần sửa `Caddyfile`, **trên máy dev** (cần Docker và Node, chỉ dùng token giả):

```bash
node ops/staging/kiem-che-token.mjs
```

Đạt khi dòng cuối là `PASS`.

### 12.2 Xử lý log cũ đã chứa token, query (làm một lần khi nâng cấp lên bản có che)

1. Lấy mã mới rồi tạo lại container caddy. Log Docker cũ (`json-file`) bị xóa cùng container; chứng chỉ
   nằm ở volume `caddy-data` nên không phải xin lại. Site gián đoạn vài giây.

```bash
cd /opt/dnl-crm && git pull --ff-only origin main
```

```bash
docker compose -f compose.staging.yaml up -d --force-recreate --wait caddy
```

2. Kiểm trên máy chủ: mở một link sai bất kỳ (ví dụ `https://<hostname>/bao-gia/thu`), rồi xem log. Phải
   thấy `/bao-gia/:token`:

```bash
docker compose -f compose.staging.yaml logs caddy | grep bao-gia
```

3. Xóa các bản log caddy đã chép ra ngoài container (file lưu tay, đính kèm issue, chat, dịch vụ gom log).
4. **Nếu log cũ có thể đã lọt ra ngoài** (người không có quyền SSH đọc được, hoặc đã chép đi): thu hồi mọi
   link công khai còn sống rồi gửi lại cho người cần. Link cũ trả 404; "Lấy link" khảo sát tạo link mới.
   Đổi `JWT_ACCESS_SECRET` **không** vô hiệu được link cũ vì database so theo hash của token.

```bash
docker compose -f compose.staging.yaml exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "update sys.public_link set thu_hoi_luc = now() where thu_hoi_luc is null"'
```

Log cũ cũng chứa giá trị query (`q`…); bước 1 và 3 xóa luôn.

Callback Zalo (`code`, `state`) chỉ dùng được một lần và hết hạn nhanh, không cần xử lý thêm.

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
| Admin duy nhất quên mật khẩu                             | không còn ai có `ND_QL` đăng nhập được                     | `node dist/cli.js reset-password <ten-dang-nhap>` (mục 6.2)                              |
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

Tạo database mới `dnl_crm_restore` để kiểm trước khi thay thế:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'CREATE DATABASE dnl_crm_restore OWNER dnl;'
```

Chạy `sudo -v` trước (để mật khẩu không bị hỏi giữa đường ống), rồi giải mã và nạp thẳng, không
để file dump chưa mã hóa trên đĩa. Chọn đúng tên file (xem bằng `sudo ls /var/backups/dnl`):

```bash
sudo -v
sudo gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --decrypt /var/backups/dnl/dnl_crm-20260101-0200.dump.gpg | docker compose -f compose.staging.yaml exec -T postgres pg_restore -U dnl -d dnl_crm_restore --no-owner --no-privileges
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
docker compose -f compose.staging.yaml up -d --wait
```

Chạy migration (bản dump có thể cũ hơn mã nguồn hiện tại):

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js migrate
```

Chạy ổn vài ngày rồi xóa database lỗi:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'DROP DATABASE dnl_crm_loi;'
```

### 13.4 Diễn tập khôi phục (không dừng ứng dụng)

Nạp bản sao lưu vào database tạm `dnl_crm_restore`, so số dòng rồi xóa. api và web vẫn chạy trên
`dnl_crm`. **Không** chạy lệnh `ALTER DATABASE` của mục 13.3 khi diễn tập.

Tạo bản sao lưu mới để số liệu so được với hiện trạng:

```bash
cd /opt/dnl-crm && sudo systemctl start dnl-backup.service && sudo journalctl -u dnl-backup -n 10 --no-pager
```

Tạo database tạm. Báo `already exists` thì dừng lại: đó là phần còn lại của lần trước hoặc của
một lần khôi phục dở, xem kỹ rồi mới xóa.

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'CREATE DATABASE dnl_crm_restore OWNER dnl;'
```

Giải mã bản mới nhất và nạp thẳng vào database tạm (chạy lần lượt từng lệnh):

```bash
sudo -v
```

```bash
FILE=$(sudo bash -c 'ls -1t /var/backups/dnl/*.dump.gpg | head -1'); echo "$FILE"
```

```bash
sudo gpg --batch --quiet --passphrase-file /etc/dnl/backup.pass --decrypt "$FILE" | docker compose -f compose.staging.yaml exec -T postgres pg_restore -U dnl -d dnl_crm_restore --no-owner --no-privileges --exit-on-error
```

So số dòng của hai database:

```bash
for db in dnl_crm dnl_crm_restore; do echo "== $db"; docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d "$db" -c 'select (select count(*) from crm.khach_hang) as khach, (select count(*) from sales.don_hang) as don, (select count(*) from fin.thanh_toan) as thanh_toan, (select count(*) from sys.users) as nguoi_dung;'; done
```

Hai bảng số phải giống nhau (chỉ được lệch nếu có người ghi sau lúc sao lưu). Xong thì xóa
database tạm, **đúng tên `dnl_crm_restore`**:

```bash
docker compose -f compose.staging.yaml exec -T postgres psql -U dnl -d postgres -c 'DROP DATABASE dnl_crm_restore;'
```

Cách này kiểm được bản dump nạp lại được, chưa kiểm ứng dụng chạy trên bản khôi phục.

### 13.5 Dựng lại từ đầu

Staging dùng dữ liệu ẩn danh nên luôn có thể làm lại từ số 0: `down -v`, rồi chạy lại từ
bước 5. Mất khoảng 30 phút. Đây cũng là lý do staging chỉ cần giữ 7 bản sao lưu.

---

## 14. Theo dõi: Sentry, uptime, log, smoke test

Mục tiêu cho pilot 5 người: biết **trong vài phút** khi site chết hoặc database hỏng, biết khi
sao lưu hoặc job im lặng không chạy, và nhận lỗi ứng dụng kèm stack trace mà **không gửi dữ liệu
khách** ra ngoài. Mọi thứ dưới đây là tùy chọn: bỏ trống biến thì tắt.
Hạn mức và giá của các dịch vụ dưới đây thay đổi; kiểm lại trên trang của họ trước khi đăng ký.

### 14.1 Sentry (lỗi ứng dụng)

Dùng sentry.io, gói Developer miễn phí (cỡ vài nghìn lỗi mỗi tháng, một người dùng; đủ cho
pilot). Dữ liệu lưu ở máy chủ của Sentry (Mỹ hoặc EU, chọn lúc tạo tổ chức). Tạo **hai dự án**:
`dnl-api` (nền tảng Node.js) và `dnl-web` (Next.js). Lấy DSN của từng dự án (Settings → Client Keys).

Điền vào `.env.staging` (không dán DSN vào chat hay commit). **Thay cả cụm `<DSN của ...>`, kể cả
hai dấu `<` `>`, bằng DSN thật** (một dòng bắt đầu bằng `https://`, không dấu nháy, không khoảng
trắng). Để nguyên `<...>`, thêm nháy hoặc dán dòng hướng dẫn của Sentry thì API **không khởi động
được** và log báo `SENTRY_DSN: phải là DSN của Sentry` (bản cũ chỉ báo `SENTRY_DSN: Invalid URL`).
Khi đó sửa lại giá trị, hoặc để trống `SENTRY_DSN=` để tắt Sentry, rồi `up -d --wait`.

```bash
cd /opt/dnl-crm
sed -i "s|^SENTRY_DSN=.*|SENTRY_DSN=<DSN của dnl-api>|" .env.staging
sed -i "s|^SENTRY_DSN_WEB=.*|SENTRY_DSN_WEB=<DSN của dnl-web>|" .env.staging
sed -i "s|^NEXT_PUBLIC_SENTRY_DSN=.*|NEXT_PUBLIC_SENTRY_DSN=<DSN của dnl-web>|" .env.staging
sed -i "s|^SENTRY_RELEASE=.*|SENTRY_RELEASE=$(git rev-parse --short HEAD)|" .env.staging
```

> **`NEXT_PUBLIC_SENTRY_DSN` được gắn vào bundle lúc build.** Thêm hoặc đổi nó thì phải build lại
> web, `up -d` thôi là chưa đủ:
> `docker compose -f compose.staging.yaml build web && docker compose -f compose.staging.yaml up -d --wait`.
> Hai biến `SENTRY_DSN` (api) và `SENTRY_DSN_WEB` chỉ cần `up -d` lại.

Kiểm tra: sau khi `up -d`, log api không có lỗi khởi động. Sentry chỉ nhận sự kiện khi có lỗi 500 thật (lỗi 4xx và lỗi nghiệp vụ không gửi). Muốn thử trọn đường, chạy API ở máy dev với DSN của một dự án thử và gây một lỗi 500; không cố làm hỏng staging.

**Dữ liệu không gửi đi:** header, cookie, body, query, địa chỉ IP, thông tin người dùng (chỉ giữ `id`),
Session Replay (tắt). Mọi chuỗi còn lại bị quét để ẩn email, SĐT, MST, CCCD và khóa tên
`password/token/secret/authorization`. Token của mọi link công khai trong URL bị thay bằng `:token`,
query của callback OAuth Zalo bị bỏ.
Hàm lọc: `packages/domain/src/an-du-lieu.ts` (có test). Regex không nhận ra tên khách hay địa chỉ:
lớp bảo vệ chính là không gửi body. **Không** thêm `Sentry.setContext`/`extra` chứa dữ liệu khách.

Chưa làm: upload source map của web (stack trace bị nén; cần `SENTRY_AUTH_TOKEN` lúc build), tracing
hiệu năng.

**Mobile (S6b lát 5):** tạo dự án thứ ba `dnl-mobile` (React Native). DSN đặt ở `EXPO_PUBLIC_SENTRY_DSN` lúc build EAS
(env của profile trong `apps/mobile/eas.json` hoặc EAS secret; không commit); trống thì Sentry mobile tắt hẳn. Cùng quy tắc dữ liệu
như trên (`an_du_lieu_su_kien`, không replay, không ảnh chụp màn hình). Source map: thêm `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` khi build.

### 14.2 Uptime check (từ ngoài VM)

Dùng một dịch vụ bên ngoài, không đặt chung VM (VM chết thì monitor trên VM cũng chết).
Khuyến nghị **UptimeRobot** (gói miễn phí cỡ 50 monitor, chu kỳ 5 phút; điều khoản gói miễn phí
hạn chế cho mục đích thương mại, nếu vướng thì dùng **Better Stack** gói miễn phí, cỡ 10 monitor, 3 phút).
Tạo hai monitor loại HTTP(s):

| Tên          | URL                                        | Điều kiện                                  |
| ------------ | ------------------------------------------ | ------------------------------------------ |
| `dnl-api`    | `https://crm.mocongty.net/v1/health/ready` | HTTP 200 và có từ khóa `"status":"ok"`     |
| `dnl-web`    | `https://crm.mocongty.net/login`           | HTTP 200                                   |

Kênh báo: email của chủ dự án, thêm Telegram nếu muốn. Monitor `dnl-api` báo đỏ khi Postgres hoặc
Redis hỏng (503), kể cả lúc container vẫn `running`: xem `docker compose ps`, `logs api`, rồi mục 13.1.
Cũng bật theo dõi hạn chứng chỉ SSL nếu dịch vụ có.

**Báo khi sao lưu hoặc job không chạy** (healthchecks.io, gói miễn phí): tạo hai check, `dnl-backup`
(chu kỳ 1 ngày, grace 2 giờ) và `dnl-jobs-daily` (1 ngày, grace 2 giờ), dán URL ping vào
`HC_BACKUP_URL` và `HC_JOBS_URL` trong `.env.staging` (bật sao lưu tệp ở mục 9.1 thì thêm check `dnl-backup-files`,
`HC_FILES_URL`). Dịch vụ systemd gọi URL đó **sau khi chạy
thành công** (`ExecStartPost`) và gọi `<URL>/fail` khi lỗi (`ExecStopPost`), nên check đỏ nghĩa là không chạy hoặc đã lỗi. Cập nhật file systemd:

```bash
sudo cp /opt/dnl-crm/ops/staging/dnl-backup.service /opt/dnl-crm/ops/staging/dnl-jobs-daily.service /etc/systemd/system/
sudo systemctl daemon-reload
```

Thử: `sudo systemctl start dnl-backup.service`, rồi xem check chuyển xanh.

### 14.3 Log tập trung (mức tối thiểu)

Chưa dựng hệ thống log riêng. Với một VM và 5 người dùng, ba lớp sau là đủ:

1. Log Docker (json-file, 5 file × 10 MB mỗi service) xem bằng mục 12; nhiều service cùng lúc:
   `docker compose -f compose.staging.yaml logs -f --since 1h --timestamps`.
2. journald cho timer và dịch vụ systemd. Giới hạn dung lượng:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=500M\nMaxRetentionSec=1month\n' | sudo tee /etc/systemd/journald.conf.d/dnl.conf
sudo systemctl restart systemd-journald
```

3. Sentry (14.1) gom lỗi ứng dụng kèm ngữ cảnh, thay cho việc `grep` log.

Khi cần hơn (nhiều người dùng, cần tìm lại log cũ hơn vài ngày): đẩy log container sang Better Stack
hoặc Grafana Cloud (gói miễn phí) bằng một container `vector`. Chưa làm; **không** dựng ELK trên VM này.

### 14.4 Smoke test chỉ đọc sau mỗi lần nâng cấp

Chạy từ máy dev (ADR-006), không cần SSH:

```powershell
$env:SMOKE_BASE_URL = 'https://crm.mocongty.net'; pnpm smoke:staging
```

Kiểm health, readiness, trang đăng nhập, header bảo mật, hạn chứng chỉ, và route cần đăng nhập trả 401.
Muốn thử cả đăng nhập, dùng **một tài khoản thử** (không dùng tài khoản Admin hay người pilot), nhập bằng
`Read-Host` như mục 7.1:

```powershell
$env:SMOKE_USERNAME = Read-Host 'SMOKE_USERNAME'
$env:SMOKE_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'SMOKE_PASSWORD' -AsSecureString)).Password
pnpm smoke:staging
```

Đăng nhập tạo một phiên và một dòng nhật ký rồi đăng xuất; không ghi dữ liệu nghiệp vụ. Thoát với
mã ≠ 0 khi có mục FAIL. **Không** chạy Playwright e2e vào staging (`pnpm e2e` xóa và tạo lại database `dnl_e2e`
cục bộ): xem ADR-006.

## 15. Push Expo (S6i)

API gửi push nền cho thông báo mới của nhân viên. **Mặc định tắt**; chỉ bật khi mobile đã có dev build, FCM
(`google-services.json`) và `extra.eas.projectId` (xem handover S6h). Không dùng được trên Expo Go Android.

1. Trong `.env.staging` đặt `PUSH_EXPO_ENABLED=true` (các biến `PUSH_*` khác xem `.env.staging.example`), rồi `docker compose -f compose.staging.yaml up -d api`.
2. Nhóm mặc định: `cv`, `buoc`, `ch`. Giờ yên lặng mặc định 21:00–07:00 giờ Việt Nam: tin tạo trong khung này giữ lại và gửi từ 07:00 (nhắc hẹn của `jobs:daily` 06:00 đến lúc 07:00). Tin chờ quá 24 giờ bị bỏ.
3. Tin push chỉ có tiêu đề cố định theo loại và `data` gồm loại + đường dẫn id; không có tên khách, SĐT, MST, tiền. Token Expo không vào log hay Sentry.
4. Xem hoạt động: `docker compose -f compose.staging.yaml logs api | grep PushSender` (chỉ có số đếm và mã lỗi như `http_503`). Trạng thái từng thông báo ở cột `sys.thong_bao.push_trang_thai` (`cho`, `da_gui`, `bo_qua`, `loi`).
5. Token chết: Expo báo `DeviceNotRegistered` thì token bị xóa ngay; đổi/đặt lại mật khẩu, khóa tài khoản xóa mọi token của người đó; `jobs:daily` xóa token quá 90 ngày không thấy thiết bị.
6. Tắt khẩn: `PUSH_EXPO_ENABLED=false` rồi `up -d api`. Thông báo trong app vẫn hoạt động bình thường.

## 16. Kho file Cloudflare R2 (ADR-003)

> **Chỉ file giả.** Chưa có ý kiến pháp lý (Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP; `docs/ghi-chu-phap-ly-r2.md`) thì không đưa file khách thật lên R2.

Bỏ qua mục này thì ứng dụng vẫn chạy; chỉ các route `/v1/files` trả 503.

### 16.1 Tạo bucket và khóa (trên dashboard Cloudflare)

1. R2 → tạo bucket, kho loại **Standard**, ví dụ `dnl-crm-staging`. **Không** bật truy cập công khai
   (không `r2.dev`, không custom domain).
2. R2 → Manage API tokens → tạo token quyền **Object Read & Write**, **chỉ cho bucket đó**. Mỗi môi trường
   một bucket và một token riêng.
3. Bucket → Settings → CORS policy:

```json
[
  {
    "AllowedOrigins": ["https://crm.mocongty.net"],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["content-type", "content-disposition", "if-none-match"],
    "MaxAgeSeconds": 3600
  }
]
```

### 16.2 Điền cấu hình và kiểm

Điền `FILE_S3_*` trong `.env.staging` trên VPS, rồi:

```bash
docker compose -f compose.staging.yaml up -d --wait
```

```bash
docker compose -f compose.staging.yaml run --rm api node dist/cli.js check-storage
```

Cả bảy dòng phải `ĐẠT`. Lệnh chỉ dùng file giả trong `kiem-tra/` và tự xóa. Có dòng `LỖI` thì xóa
`FILE_S3_*`, báo lại, đừng dùng.

### 16.3 Giữ phiên bản

R2 không có versioning. Ứng dụng giữ mọi phiên bản bằng khóa mới cho mỗi lần tải và không bao giờ xóa. Người
có token hoặc quyền dashboard vẫn xóa được: với production, cân nhắc **bucket lock** cho tiền tố
`khach_hang/` (đã khóa thì không xóa được cho tới hết hạn khóa).

Sao lưu database (mục 9) **không** gồm nội dung file trên R2; sao lưu file ở mục 9.1.

## 17. Email gửi qua Resend (S7-M3 lát a)

Mặc định **tắt**. Trên staging chỉ chạy chế độ `danh_sach`: thư tới địa chỉ không nằm trong `EMAIL_CHO_PHEP` được chuyển
về `EMAIL_CHUYEN_HUONG` với tiêu đề bắt đầu bằng `[staging]`.

### 17.1 Resend và DNS (chủ dự án, làm một lần)

1. Tạo tài khoản và bật xác thực nhiều lớp ([hướng dẫn tài khoản](huong-dan-tai-khoan-ha-tang.md) mục 4.2).
2. **Domains → Add Domain** → `thongbao.mocongty.net`.
3. Thêm đúng các bản ghi Resend hiện ra vào DNS của `mocongty.net`. Không sửa, không xóa bản ghi MX đang có.
4. Thêm TXT `_dmarc.thongbao` = `v=DMARC1; p=none; rua=mailto:<email nhận báo cáo>`.
5. Chờ trạng thái **Verified**, rồi **API keys → Create API Key** (`dnl-staging`, *Sending access*, giới hạn tên miền
   trên). Khóa chỉ hiện một lần: cất vào trình quản lý mật khẩu.

### 17.2 Điền cấu hình

Cập nhật mã theo mục 11, rồi kiểm cổng 587 không bị nhà cung cấp VPS chặn:

```bash
timeout 5 bash -c '</dev/tcp/smtp.resend.com/587' && echo "cong 587 mo" || echo "bi chan"
```

Chép khối "Email gửi qua SMTP" từ `.env.staging.example` vào `/opt/dnl-crm/.env.staging`, đặt `EMAIL_CHE_DO=danh_sach`,
`SMTP_PASS` (khóa API), `EMAIL_REPLY_TO`, `EMAIL_CHO_PHEP` và `EMAIL_CHUYEN_HUONG` (cùng là email của bạn).
`EMAIL_CHO_PHEP` chỉ nhận **địa chỉ đầy đủ**, không nhận `@tên-miền` (API không khởi động). `EMAIL_CHE_DO=that` bị từ chối
vì `compose.staging.yaml` đặt cố định `MOI_TRUONG=staging`:

```bash
cd /opt/dnl-crm && nano .env.staging
```

```bash
docker compose -f compose.staging.yaml up -d --wait api
```

API không lên được thì xem `docker compose -f compose.staging.yaml logs api`: dòng `Cấu hình môi trường không hợp lệ` nêu
biến sai.

### 17.3 Thư thử

```bash
docker compose -f compose.staging.yaml exec api node dist/cli.js email:thu <email-cua-ban>
```

Mong đợi in `Đã giao cho máy chủ SMTP. Message-ID: …`. Mở thư, chọn "xem thư gốc": **SPF, DKIM, DMARC đều `PASS`**.

Thử hàng rào bằng một địa chỉ giả (`email:thu khach-gia@example.com`): phải in `(đã chuyển hướng về EMAIL_CHUYEN_HUONG)`
và thư tới hộp của bạn.

Thử từ API (quyền `CAIDAT`): `GET /v1/integrations/email` (chế độ, hạn mức đã dùng, số tin lỗi; không trả mật khẩu SMTP),
`POST /v1/integrations/email:test` với `{"den": "<một địa chỉ>"}` (cùng hàng rào; tối đa 5 thư mỗi người trong 10 phút),
`PATCH /v1/integrations/email` với `{"du_tru": 30}` (số lượt chừa cho tin của khách). Chế độ, máy chủ và hạn mức ngày vẫn chỉ sửa trong `.env.staging`.

### 17.4 Bật nhắc nợ

- Bật `NhacNo_CauHinh` bằng `PUT /v1/settings/dunning` (CAIDAT, mục 8). Chạy thử:
  `sudo systemctl start dnl-jobs-daily.service && sudo journalctl -u dnl-jobs-daily -n 50 --no-pager`.
- Mọi thư chuyển hướng về hộp của bạn. `EMAIL_GIOI_HAN_NGAY=35` giữ mức tối đa 5 thư nhắc nợ mỗi ngày (hệ luôn chừa 30);
  đặt từ 30 trở xuống thì không thư nhắc nợ nào đi.
- Thư bị chuyển hướng ghi `Đã gửi (chuyển hướng staging)` ở `nhac_no.ket_qua` và vẫn tính mốc: khách không nhận gì trên staging.
- `RuiRoNo_CauHinh` dùng chung cổng này; bật thì thông báo nợ của hồ sơ rủi ro cũng đi.
- **Không xếp được** (hết hạn mức, `dia_chi_sai`, `bo_qua`) thì không ghi `nhac_no`, mốc còn nguyên, lần chạy sau xét lại trên
  số nợ mới. Job báo `nhac_no_loi: true` (trừ hết hạn mức). Địa chỉ sai dạng: NV phụ trách nhận thông báo trong app, sửa
  email của khách.
- `nhac_no.ket_qua`: `Đang gửi` (đang chờ trong hàng đợi) → `Đã gửi` / `Lỗi gửi (<mã>)` / `Không rõ đã gửi` /
  `Chưa gửi (<mã>)`. Chỉ `Chưa gửi` (chắc chắn chưa giao cho máy chủ SMTP) không tính mốc.
- Hồ sơ rủi ro nợ không gửi được thông báo lần 1/2: hồ sơ và việc vẫn chạy, nhật ký hồ sơ ghi `chưa gửi thông báo nợ lần N`,
  NV phụ trách nhận thông báo để **gửi tay**.
- `EMAIL_CHE_DO=gia` (chỉ cho dev, test) bị từ chối trên staging và production: API và CLI không khởi động.

**Tắt khẩn:** đặt `EMAIL_CHE_DO=tat`, rồi `docker compose -f compose.staging.yaml up -d api`. Thư đang chờ nằm lại trong
hàng đợi; bật lại trong 48 giờ thì thư nhắc nợ vẫn đi, quá hạn thì thành `het_han`.

### 17.5 Hàng đợi tin đi

Thư nằm ở bảng `sys.tin_di`; tiến trình `api` lấy gửi mỗi 15 giây. Xem bằng tài khoản có quyền `CAIDAT`:
`GET /v1/outbox?trang_thai=loi` (lọc thêm `kenh`, `loai`, `khach_hang_id`); log: `docker compose -f compose.staging.yaml logs api | grep "tin đi"`.

| `trang_thai`        | Nghĩa và việc cần làm                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `cho`               | Đang chờ: hết hạn mức thì dời sang 00:05 hôm sau; lỗi tạm thì thử lại sau 1, 5, 30 phút, 2, 6 giờ.                      |
| `da_gui`            | Đã giao cho máy chủ SMTP (`ket_qua_ma` = `chuyen_huong` nếu bị hàng rào chuyển hướng).                                  |
| `loi`               | Máy chủ từ chối hoặc hỏng quá 6 lần. Sửa nguyên nhân rồi `POST /v1/outbox/{id}:retry`.                                  |
| `khong_ro`          | Không biết thư đã đi chưa. Hệ **không tự gửi lại**: hỏi khách hoặc xem log của nhà cung cấp trước khi `:retry`.        |
| `bo_qua`, `het_han` | Bị hàng rào bỏ, hoặc quá 48 giờ chưa gửi được. Không gửi lại bằng `:retry`; lần chạy job sau xét lại.                   |

Máy chủ SMTP hỏng hoặc sai khóa: thư nằm yên ở `cho`, không mất lần thử, log ghi mã (`EAUTH`, `ETIMEDOUT`/`ECONNECTION`).
Sau 90 ngày nội dung thư bị xóa (giữ người nhận, thời điểm, kết quả), khi đó không gửi lại được.

`:retry` cũng gửi lại tin Zalo tư vấn và ZNS `loi` / `khong_ro` (hạn mới 24 giờ). Hệ từ chối (409) khi OA tắt hoặc chưa kết nối,
uid hay số điện thoại không còn thuộc khách (hoặc người đó chọn nhận email), cửa sổ Zalo đã đóng, nội dung đã đi dự phòng bằng
ZNS / email, hoặc là tin giữ kết nối.

## 18. Zalo OA (S7-M3 lát d)

**Staging không bao giờ nối OA thật khi hệ cũ còn chạy (R10).** `ZALO_CHE_DO=that` bị API và CLI từ chối khi `MOI_TRUONG=staging`;
trên staging chỉ để `tat` (mặc định). `gia` (Zalo giả trong bộ nhớ) chỉ dùng trên máy dev: staging chạy `NODE_ENV=production` nên đặt `gia` là API không khởi động. Phần dưới là cho lúc chuyển hẳn (production).

### 18.1 Cấu hình

1. Tạo khóa: `openssl rand -base64 32` → `TICH_HOP_KHOA` trong `.env.staging`/`.env` của VPS (quyền 600). Mất khóa = mất token đã lưu (kết nối lại bằng OAuth, không mất dữ liệu khác).
2. Người giữ quyền quản trị OA và App tự đăng nhập <https://developers.zalo.me>, mở ứng dụng của công ty: trang thông tin ứng dụng có `ZALO_APP_ID` và `ZALO_APP_SECRET` (khóa bí mật của ứng dụng); mục Official Account → Webhook có `ZALO_OA_SECRET` (OA Secret Key, dùng ký webhook). Vị trí menu lấy theo tài liệu, chưa kiểm trên tài khoản thật. Dán thẳng vào file env trên máy chủ, không gửi qua chat hay đưa vào repo.
3. Cấu hình ứng dụng: **Callback URL** `https://<hostname>/v1/integrations/zalo/oauth/callback`; **Webhook URL** `https://<hostname>/v1/integrations/zalo/webhook`; bật sự kiện `user_send_*`.
4. Đặt `ZALO_CHE_DO`, khởi động lại `api`.

### 18.2 Kết nối OA

Admin (`CAIDAT`): `POST /v1/integrations/zalo/oauth:start` → mở `url` trả về trong trình duyệt, đăng nhập Zalo bằng tài khoản quản trị OA, cho phép. Trình duyệt quay về `/cai-dat/zalo?ket-qua=thanh-cong|loi`.
`state` dùng một lần, hết hạn sau 20 phút. Kiểm: `GET /v1/integrations/zalo` (không trả token), `POST /v1/integrations/zalo:test` hoặc `pnpm --filter @dnl/api zalo:test` (in tên OA và hạn token).
Token tự làm mới mỗi ngày ở bước `zalo_token` của `jobs:daily` (refresh token chỉ dùng một lần; hai tiến trình không bao giờ cùng làm mới nhờ khóa Postgres). Nếu bước này báo lỗi `zalo_oauth`: refresh token hết hạn hoặc bị thu hồi, kết nối lại bằng OAuth.

### 18.3 Đổi khóa mã hóa

Đặt khóa mới ở `TICH_HOP_KHOA`, khóa cũ ở `TICH_HOP_KHOA_CU`, rồi chạy `node dist/cli.js tich-hop:doi-khoa` trong container `api`. Chạy lại an toàn; dừng và không ghi gì nếu có dòng không giải mã được bằng khóa nào. Xong thì bỏ `TICH_HOP_KHOA_CU`.

### 18.4 Việc hằng ngày và khi có sự cố

- Tin khách nhắn vào OA đến bằng webhook (phản hồi dưới 2 giây, xử lý nền 5 giây một lần); đối soát 30 phút một lần bù tin lỡ.
- Webhook bị 401 hàng loạt: sai `ZALO_OA_SECRET`/`ZALO_APP_ID`, hoặc đồng hồ máy chủ lệch quá 10 phút. Zalo sẽ ngừng gọi webhook nếu lỗi kéo dài.
- Tin chưa liên kết: nhân viên (`TD_GUI`) xem `GET /v1/zalo/unlinked` và gán tay; khách nhắn mã liên kết (`GET /v1/contacts/{id}/zalo`) thì tự liên kết. Mã sai quá 5 lần trong 24 giờ bị chặn.
- Nội dung tin Zalo bị xóa sau 90 ngày (giữ uid, thời điểm, trạng thái).

### 18.5 Gửi cho khách (lát e)

- Cần `db:migrate` (0022).
- Cấu hình: `GET`/`PATCH /v1/integrations/zalo` (`CAIDAT`): bảng kênh, cửa sổ, giữ kết nối, giờ gửi, mẫu ZNS, nhắc nợ qua Zalo. Giữ kết nối, ZNS và nhắc nợ qua Zalo **tắt mặc định**.
- OA chưa kết nối thì trả lời trao đổi và thông báo đi bằng email; `jobs:daily` không xếp tin Zalo.
- Khách đổi tài khoản Zalo: nhân viên gỡ liên kết cũ (`zalo:unlink`) rồi khách nhắn lại mã.
- Trước khi bật ZNS phải thử mẫu trên OA thật (V10).

### 18.6 ZNS: ngân sách, mẫu, chiến dịch (menu 07)

ZNS tính tiền mỗi tin. Mặc định **không gửi gì**: ngân sách bằng 0 là không chi, mẫu chưa có đơn giá bị chặn, vòng gửi chiến dịch tắt. Chưa có màn web (K35c), dùng API với tài khoản có quyền.

1. `POST /v1/zns/templates:sync` (`CAIDAT`; OA cần quyền "Quản lý Message Template"), rồi `GET /v1/zns/templates`. Đối chiếu đơn giá với bảng giá Zalo, sửa bằng `PATCH /v1/zns/templates/{id}` (`don_gia`); giá sửa tay không bị đồng bộ ghi đè.
2. `PATCH /v1/zns/settings`: `ngan_sach`, `tu_dong`, `chien_dich`, `tran_ngay` (VND), giờ gửi. ZNS tự động dùng mẫu theo loại tin (`loai_mau`), không có thì `ZaloZNS_Template`. **Dữ liệu chuyển từ hệ cũ có thể đã gán sẵn mẫu theo loại**: đặt ngân sách là các loại đó bắt đầu gửi.
3. Chiến dịch: tạo, gửi duyệt, người khác có `ZNS_DUYET` duyệt. Gửi thử (`:test`) tính tiền thật.
4. Bật vòng gửi: `PATCH /v1/zns/settings` `{"vong_gui": true}`. Vòng chạy trong tiến trình `api` mỗi 10 phút, tối đa 60 tin mỗi nhịp, trong giờ gửi. Tắt: đặt lại `false`, hoặc dừng từng chiến dịch (`:stop`).
5. Theo dõi: `GET /v1/zns/report`; `GET /v1/zns/settings` có `da_dung`. Quản lý và Admin nhận thông báo khi chạm mức cảnh báo ngân sách tháng.

## 19. Website WordPress (S7-M3 lát c)

Staging **không** nhận website thật. Thử bằng lệnh ký thử hoặc một WordPress thử riêng.

1. Sinh khóa trên VPS: `openssl rand -hex 32`, điền `WEB_KET_NOI_KHOA` trong `.env.staging`, rồi `docker compose -f compose.staging.yaml up -d api`.
2. Đã chạy `db:migrate` (bảng `crm.web_lead`).
3. Thử: trong container `api`, `node dist/cli.js web:ky-thu ping --url https://<hostname>/v1/integrations/wordpress` → `{"ok":true,…}`. Sau đó `lead`, `woo` (tạo cơ hội giả, người nhận thấy thông báo), `track --ma <mã hồ sơ giả> --sdt <số của khách đó>`.
4. Cấu hình: `GET`/`PATCH /v1/integrations/wordpress` (`CAIDAT`): bật tắt, người nhận, lần gọi cuối, số lead. Trên web: Cài đặt → Website.
5. Xoay khóa: khóa mới vào `WEB_KET_NOI_KHOA`, khóa đang dùng vào `WEB_KET_NOI_KHOA_CU`, khởi động lại `api`, đổi khóa trong plugin, rồi bỏ `_CU`.

**Chuyển hẳn (production, chủ dự án làm):** nạp dữ liệu cũ **trước** (để `ref` cũ chặn trùng) → đặt khóa mới → trong plugin "DNL Connector" đổi **cùng lúc** "Địa chỉ app" thành `https://<hostname>/v1/integrations/wordpress` và "Khoá kết nối" → bấm kiểm tra kết nối → gửi một form và một đơn WooCommerce thử, thử trang "Tra cứu tiến độ hồ sơ" bằng một hồ sơ nội bộ. Rollback: trả URL và khóa cũ trong plugin.

| Plugin báo | Nguyên nhân thường gặp |
| --- | --- |
| Sai khoá kết nối | Khóa dán thiếu ký tự, hoặc `api` chưa khởi động lại sau khi đổi env |
| Yêu cầu hết hạn | Đồng hồ máy chủ WordPress lệch quá 10 phút |
| App chưa tạo khoá / Kết nối đang tắt | `WEB_KET_NOI_KHOA` trống / tắt ở cài đặt |

## 20. Nạp bộ mẫu văn bản (S76)

Mười mẫu ở `docs/mau-van-ban/` (chủ dự án duyệt 2026-12-23; căn cứ pháp luật **chưa** đối chiếu văn bản gốc). Chạy
**sau** khi nạp dữ liệu (mục 7): lệnh từ chối ghi khi database chưa nạp, vì mã `MVB…` cấp trước sẽ trùng mã cũ làm
`load` dừng. Image không chứa `docs`, nên mount thư mục mẫu trong bản mã trên VPS vào container.

Trước hết nâng cấp mã (mục 11, phải build lại image). Rồi **xem trước**, không ghi gì:

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml run --rm -v /opt/dnl-crm/docs/mau-van-ban:/mau:ro api node dist/cli.js nap-mau-van-ban /mau --xem-truoc
```

Đọc kết quả thấy đúng ý thì chạy thật:

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml run --rm -v /opt/dnl-crm/docs/mau-van-ban:/mau:ro api node dist/cli.js nap-mau-van-ban /mau
```

| Kết quả mỗi dòng | Nghĩa |
| --- | --- |
| thêm | Tạo mẫu mới, có mã gốc. "không đặt mặc định vì MVB… đang là mặc định": mẫu cũ vẫn là mặc định |
| không đổi | Mẫu trong hệ giống hệt file |
| giữ nguyên | Đã có mẫu khác nội dung (nạp từ dữ liệu cũ, dán tay cùng tên, đã sửa trong app) hoặc đã xóa: không đụng tới |
| ghi đè | Chỉ khi có `--ghi-de` |

Muốn thay mẫu đang có bằng bộ mới và đặt mặc định theo bảng trong README thì thêm `--ghi-de` (cũng nên xem trước).
Cờ này ghi đè **mọi** mẫu khác bộ, kể cả mẫu đã sửa trong app, và tạo lại mẫu đã xóa; trạng thái bật/tắt được giữ.
Văn bản đã lập không đổi. Dữ liệu giả (mục 7.4) có sẵn vài mẫu giả không mã gốc đang làm mặc định: cần `--ghi-de`
để bộ mới thành mặc định.

Nạp lại dữ liệu (`load`) sẽ đưa mẫu có nguồn từ dữ liệu cũ về nội dung cũ: chạy lại lệnh với `--ghi-de`. Nếu export mới
có thêm mẫu trong sheet `CH_MauVanBan` thì mã của nó có thể trùng mã lệnh này đã cấp, và `load` dừng: dựng lại database
(mục 13.5), nạp, rồi chạy lại lệnh.
