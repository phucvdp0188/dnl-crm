# Hướng dẫn chuẩn bị tài khoản dịch vụ ngoài: Sentry, Expo, Firebase, email gửi

Dành cho chủ dự án. Giá và giới hạn được tra ngày **10/12/2026** trên trang của nhà cung cấp (nguồn ở cuối mỗi mục).
Giá và tên nút có thể đổi: thấy khác thì tin trang của họ và báo lại để sửa tài liệu.

## Tóm tắt

| Thứ tự | Dịch vụ     | Để làm gì                      | Tạo xong dùng được chưa?                                        | Chi phí khởi đầu |
| ------ | ----------- | ------------------------------ | --------------------------------------------------------------- | ---------------- |
| 1      | Sentry      | Báo lỗi của ứng dụng           | **Được ngay** cho API và web; mobile chờ có bản build           | 0 USD            |
| 2      | Expo (EAS)  | Đóng gói app Android           | **Chưa**: cần một phiên sửa mã ([mục 6](#6-việc-mã-còn-thiếu))  | 0 USD            |
| 3      | Firebase    | Thông báo đẩy (push) tới máy   | **Chưa**: cần cùng phiên sửa mã đó                              | 0 USD            |
| 4      | Email (SMTP) | Gửi thư nhắc nợ cho khách     | **Chưa**: mã chưa nối cổng gửi thư và chưa đọc biến SMTP nào    | 0 USD            |

Giả định của tài liệu (sai thì báo lại): app mobile bản đầu **chỉ Android**; thư gửi đi từ **tên miền công ty bạn sửa được
DNS**; **dưới vài nghìn thư mỗi tháng**.

---

## 0. Chuẩn bị chung (làm trước, khoảng 15 phút)

1. **Một email của công ty làm chủ mọi tài khoản** (ví dụ `kythuat@<tên miền công ty>`), không dùng email cá nhân của nhân
   viên. Người đó nghỉ việc thì công ty vẫn giữ được tài khoản.
2. **Một trình quản lý mật khẩu** (Bitwarden, 1Password…). Mỗi dịch vụ một mật khẩu riêng, dài, do máy sinh.
3. **Bật xác thực 2 lớp (2FA)** cho từng tài khoản và cho chính email ở bước 1. Cất mã khôi phục (recovery code) vào
   trình quản lý mật khẩu.
4. Tạo thư mục **ngoài repo** để tạm giữ file khóa: `E:\Home_PC\dnl-secrets\`.

```powershell
New-Item -ItemType Directory -Force E:\Home_PC\dnl-secrets
```

### Cái gì là bí mật, cất ở đâu

| Thứ                                  | Mức độ                      | Cất ở đâu                                                      |
| ------------------------------------ | --------------------------- | -------------------------------------------------------------- |
| Mật khẩu, mã khôi phục 2FA           | Bí mật                      | Trình quản lý mật khẩu                                         |
| Sentry DSN                           | Ít nhạy cảm (chỉ gửi lỗi vào) | `.env.staging` trên VPS; không commit                        |
| Sentry auth token                    | Bí mật                      | Trình quản lý mật khẩu, biến bí mật trên Expo                  |
| `google-services.json`               | Ít nhạy cảm                 | Biến dạng file trên Expo; không để trong repo                  |
| **File khóa service account** (FCM)  | **Rất nhạy cảm**            | Tải lên Expo, rồi xóa khỏi máy hoặc cất trong trình mật khẩu   |
| Khóa API email (mật khẩu SMTP)       | **Rất nhạy cảm**            | Trình quản lý mật khẩu; sau này vào `.env.staging`             |
| Expo access token                    | **Rất nhạy cảm**            | `.env.staging`                                                 |

> **Không dán** mật khẩu, khóa, token, `google-services.json` hay file service account vào chat (kể cả chat với Claude),
> email, Zalo hay ảnh chụp màn hình. Khi cần hỏi, chỉ gửi **thông báo lỗi** đã che giá trị.

> `.gitignore` của repo **chưa chặn** `google-services.json` và file service account. Vì vậy đừng bao giờ chép hai file đó
> vào thư mục `E:\Home_PC\dnl-crm`.

---

## 1. Sentry (lỗi ứng dụng)

**Khuyến nghị:** sentry.io, gói **Developer** (miễn phí). Mã của hệ đã nối sẵn.

| Gói miễn phí (Developer) | Giá trị                                     |
| ------------------------ | ------------------------------------------- |
| Người dùng               | 1                                           |
| Lỗi mỗi tháng            | 5.000                                       |
| Thời gian xem lại        | 30 ngày                                     |
| Số dự án                 | Không giới hạn                              |
| Gói trả phí rẻ nhất      | Team: 29 USD/tháng (26 nếu trả năm), chưa thuế |

Tài khoản mới có 14 ngày dùng thử, hết hạn tự về gói Developer.

### 1.1 Tạo tài khoản và tổ chức

1. Vào <https://sentry.io> → đăng ký bằng email công ty.
2. Khi tạo tổ chức (**Create a New Organization**), chọn **Data Storage Location**. Khuyến nghị **EU** (Frankfurt).
   **Chọn rồi không đổi được**; muốn đổi phải tạo tổ chức mới.
3. Bật 2FA: **Account Settings → Security** (<https://sentry.io/settings/account/security/>).
4. Chặn lưu địa chỉ IP: **Organization Settings → Security & Privacy**, tìm tùy chọn không lưu IP. Giữ nguyên phần
   **Data Scrubbing** đang bật.

### 1.2 Tạo ba dự án và lấy DSN

| Tên dự án    | Nền tảng chọn |
| ------------ | ------------- |
| `dnl-api`    | Node.js       |
| `dnl-web`    | Next.js       |
| `dnl-mobile` | React Native  |

Sentry sẽ hiện hướng dẫn cài thư viện: **bỏ qua**, mã đã cài rồi. Với mỗi dự án, vào phần cài đặt của dự án →
**Client Keys (DSN)** → chép DSN (một dòng bắt đầu bằng `https://`).

### 1.3 Điền vào máy chủ

| Giá trị            | Biến trong `/opt/dnl-crm/.env.staging` |
| ------------------ | -------------------------------------- |
| DSN của `dnl-api`  | `SENTRY_DSN`                           |
| DSN của `dnl-web`  | `SENTRY_DSN_WEB`                       |
| DSN của `dnl-web`  | `NEXT_PUBLIC_SENTRY_DSN`               |
| DSN của `dnl-mobile` | Để dành: `EXPO_PUBLIC_SENTRY_DSN` lúc build app |

Đăng nhập VPS rồi mở file:

```bash
cd /opt/dnl-crm && nano .env.staging
```

Dán DSN ngay sau dấu `=`, **không dấu nháy, không dấu `<` `>`, không khoảng trắng**. Lưu bằng `Ctrl+O`, `Enter`, thoát
bằng `Ctrl+X`. Sau đó build lại web (bắt buộc vì `NEXT_PUBLIC_SENTRY_DSN` được gắn lúc build, mất vài phút):

```bash
docker compose -f compose.staging.yaml build web
```

```bash
docker compose -f compose.staging.yaml up -d --wait
```

### 1.4 Kiểm tra

Gửi một tin thử từ container API (không làm hỏng gì, không chứa dữ liệu khách):

```bash
docker compose -f compose.staging.yaml exec api node -e "import('@sentry/node').then(async (S) => { S.init({ dsn: process.env.SENTRY_DSN, environment: 'staging' }); S.captureMessage('thu ket noi sentry'); console.log(await S.flush(5000) ? 'da gui' : 'khong gui duoc'); })"
```

Mong đợi in `da gui`, và sau khoảng một phút dự án `dnl-api` trong Sentry có mục `thu ket noi sentry`. (Lệnh này chưa
được chạy thử trên VPS; lỗi thì gửi lại thông báo.)

- API không khởi động, log có `SENTRY_DSN: phải là DSN của Sentry`: giá trị dán sai. Sửa, hoặc để trống để tắt.
- Web: chỉ gửi khi có lỗi thật. Lỗi tự gõ trong console của trình duyệt **không** dùng để thử được.

### 1.5 Lưu ý

- Hệ đã lọc header, cookie, body, IP, email, SĐT, MST trước khi gửi. Bộ lọc không nhận ra tên khách hay địa chỉ, nên
  staging vẫn chỉ dùng dữ liệu ẩn danh.
- **Auth token** (chỉ để tải source map cho mobile, làm sau): **Organization Settings → Developer Settings →
  Organization Tokens**. Token chỉ hiện một lần.

Nguồn: [giá](https://sentry.io/pricing/) · [tính phí](https://docs.sentry.io/pricing/) ·
[nơi lưu dữ liệu](https://docs.sentry.io/organization/data-storage-location/) ·
[DSN](https://docs.sentry.io/concepts/key-terms/dsn-explainer/) · [token](https://docs.sentry.io/account/auth-tokens/) ·
[2FA](https://docs.sentry.io/organization/authentication/two-factor-authentication/) ·
[lọc dữ liệu](https://docs.sentry.io/security-legal-pii/scrubbing/server-side-scrubbing/)

---

## 2. Expo và EAS (đóng gói app Android)

**Khuyến nghị:** gói **Free**. Bản đầu chỉ cần vài lần build mỗi tháng.

| Gói Free                  | Giá trị                                              |
| ------------------------- | ---------------------------------------------------- |
| Build mỗi tháng           | 15 Android và 15 iOS                                 |
| Hàng đợi                  | Ưu tiên thấp, giờ cao điểm có thể chờ hơn 90 phút    |
| Thời gian tối đa mỗi build | 45 phút                                             |
| Gói trả phí rẻ nhất       | Starter: 19 USD/tháng kèm 45 USD tín dụng build      |

### 2.1 Việc làm ngay

1. Đăng ký tại <https://expo.dev/signup> bằng email công ty.
2. Bật 2FA bằng ứng dụng xác thực: <https://expo.dev/settings#two-factor-auth>. Cất file mã khôi phục.
3. Báo lại **tên tài khoản (username) hoặc tên tổ chức** trên Expo (đây không phải bí mật).

### 2.2 Việc làm trong phiên sửa mã

Các bước này ghi vào file của dự án nên làm trên một nhánh riêng, cùng với [mục 6](#6-việc-mã-còn-thiếu).

```powershell
npm install --global eas-cli
```

```powershell
eas login
```

`eas login` hỏi mật khẩu: **bạn tự gõ**. Các lệnh sau chạy trong thư mục `apps\mobile`:

```powershell
eas init
```

Lệnh tạo dự án trên Expo và cấp `projectId` (không phải bí mật). Mã app đọc `extra.eas.projectId` để lấy token push.
App có cả `app.json` và `app.config.js`; nếu lệnh không tự ghi được thì nó in ra ID để thêm vào `app.json`.

Sau khi mục 6 xong và đã làm Firebase (mục 3):

```powershell
eas build --platform android --profile preview
```

Bản `preview` là file APK trỏ thẳng về `https://crm.mocongty.net`. Được hỏi về khóa ký Android thì chọn
**Generate new keystore** (Expo giữ khóa). Build xong, mở link tải trên điện thoại Android để cài.

### 2.3 Kiểm tra

- `eas whoami` in đúng tài khoản công ty.
- Trên expo.dev có dự án `dnl-crm`.
- APK cài được, đăng nhập được bằng tài khoản thử.

Nguồn: [giá](https://expo.dev/pricing) · [gói](https://docs.expo.dev/billing/plans/) ·
[cài đặt build](https://docs.expo.dev/build/setup/) ·
[monorepo](https://docs.expo.dev/build-reference/build-with-monorepos/) ·
[2FA](https://docs.expo.dev/accounts/two-factor/)

---

## 3. Firebase / FCM (thông báo đẩy Android)

**Khuyến nghị:** một dự án Firebase gói **Spark** (miễn phí). Cloud Messaging (FCM) không tính phí.
Đường đi của một thông báo: API của hệ → máy chủ Expo → FCM của Google → điện thoại. Nội dung chỉ là tiêu đề cố định và
mã đối tượng, không có dữ liệu khách.

### 3.1 Tạo dự án và app Android

1. Vào <https://console.firebase.google.com/>, đăng nhập tài khoản Google của công ty (đã bật 2FA).
2. Tạo dự án mới, đặt tên (ví dụ `dnl-crm`), chấp nhận điều khoản, **Continue**, **Create project**. Google Analytics là
   tùy chọn: khuyến nghị **tắt**.
3. Bấm biểu tượng **Android** (hoặc **Add app**).
4. **Android package name:** `vn.dnl.crm`. Gõ đúng từng ký tự: **không sửa được về sau**. Muốn tên khác (ví dụ theo tên
   miền công ty) thì quyết **trước** bước này và báo lại để sửa `app.json`.
5. **Register app** → **Download google-services.json** → lưu vào `E:\Home_PC\dnl-secrets\`. Các bước cài SDK Firebase
   hiện sau đó: bỏ qua.

### 3.2 Lấy khóa FCM V1 và đưa lên Expo

Cần đã chạy `eas init` (mục 2.2).

1. Trong Firebase: **Settings → Service accounts** → **Generate new private key** → **Generate key**. Một file JSON tải
   về; chuyển ngay vào `E:\Home_PC\dnl-secrets\`.
2. Trên expo.dev, mở dự án → **Project settings → Credentials** → Android → **Add application identifier**
   (`vn.dnl.crm`) → **Service credentials → FCM V1 service account key** → **Add a service account key** → tải file lên →
   **Save**.
3. Xóa file khóa khỏi máy (hoặc đính kèm vào trình quản lý mật khẩu rồi xóa). Lỡ lộ thì xóa khóa đó trong Google Cloud
   và tạo khóa mới.

### 3.3 Đưa google-services.json lên Expo

Trên expo.dev: **Project settings → Environment variables → Add Variables**.

| Trường      | Điền                                  |
| ----------- | ------------------------------------- |
| Name        | `GOOGLE_SERVICES_JSON`                |
| Value       | Kiểu **file**, chọn `google-services.json` |
| Environment | `preview`                             |
| Visibility  | **Secret**                            |

Cùng chỗ này, thêm `EXPO_PUBLIC_SENTRY_DSN` (DSN của `dnl-mobile`, visibility plain text) cho môi trường `preview`.

> Biến này chỉ có tác dụng sau khi mục 6 đã thêm dòng đọc `GOOGLE_SERVICES_JSON` vào cấu hình app.

### 3.4 Bật push trên staging và kiểm tra

Chỉ làm sau khi đã cài APK mới lên điện thoại. Trên VPS, sửa `.env.staging` thành `PUSH_EXPO_ENABLED=true`, rồi:

```bash
cd /opt/dnl-crm && docker compose -f compose.staging.yaml up -d api
```

1. Đăng nhập app trên điện thoại, **cho phép** thông báo.
2. Trên web, giao một việc cho tài khoản đó.
3. Điện thoại nhận thông báo trong vòng khoảng một phút. Chạm vào phải mở đúng việc.
4. Xem log nếu không thấy: `docker compose -f compose.staging.yaml logs api | grep PushSender`.

Từ 21:00 đến 07:00 (giờ Việt Nam) hệ giữ thông báo lại, gửi sau 07:00. Tắt khẩn: `PUSH_EXPO_ENABLED=false`.

**Tùy chọn, tăng bảo mật:** tạo token tại <https://expo.dev/settings/access-tokens>, đặt vào `PUSH_EXPO_ACCESS_TOKEN`
trong `.env.staging`, **rồi mới** bật *enhanced push security* trên Expo (làm ngược thứ tự thì push bị từ chối).

Nguồn: [thêm Firebase cho Android](https://firebase.google.com/docs/android/setup) ·
[giá Firebase](https://firebase.google.com/pricing) ·
[khóa FCM V1](https://docs.expo.dev/push-notifications/fcm-credentials/) ·
[biến môi trường Expo](https://docs.expo.dev/eas/environment-variables/usage/) ·
[token gửi push](https://docs.expo.dev/push-notifications/sending-notifications/)

---

## 4. Email gửi (SMTP)

> **Chưa dùng được.** Hệ mới chỉ có khung cổng gửi (`apps/api/src/cong-no/email-sender.ts`) và hộp thư giả cho test.
> Job hằng ngày không gửi thư nào, kể cả khi bạn đã có tài khoản. Làm mục này sớm để tên miền được xác thực sẵn.

### 4.1 Chọn nhà cung cấp

| Nhà cung cấp  | Miễn phí                                  | Trả phí                                  | Ghi chú                                                      |
| ------------- | ----------------------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| **Resend**    | 3.000 thư/tháng, tối đa **100 thư/ngày**  | Pro 20 USD/tháng, 50.000 thư             | **Khuyến nghị**: dễ làm nhất                                 |
| Amazon SES    | Có ưu đãi cho khách mới, điều kiện cần xem trong AWS | Khoảng 0,16 USD/1.000 thư (gói Essentials) | Rẻ khi nhiều thư; phải xin ra khỏi chế độ thử (sandbox), thiết lập phức tạp |
| Zoho ZeptoMail | Tặng lượt đầu (10.000 thư, hạn 6 tháng)  | Mua theo lượt; chưa đọc được giá         | Đáng xem nếu công ty đang dùng Zoho                          |

Chưa so sánh được Brevo và SMTP của Google Workspace vì không đọc được trang chính thức của họ.

**Điểm cần để ý:** job nhắc nợ chạy một lần mỗi sáng. Nếu có ngày phải nhắc **hơn 100 khách**, gói miễn phí của Resend
không đủ: dùng Pro hoặc SES. Ước lượng số này từ hệ cũ trước khi chuyển hẳn.

### 4.2 Các bước (Resend)

1. Đăng ký tại <https://resend.com> bằng email công ty; bật xác thực nhiều lớp (Multi-factor authentication) trong cài
   đặt tài khoản.
2. Chọn **tên miền con** để gửi, ví dụ `thongbao.<tên miền công ty>`. Làm vậy thư của hệ không ảnh hưởng hộp thư đang
   dùng.
3. Trang **Domains** → **Add Domain** → nhập tên miền con → chọn vùng (region).
4. Mở tab **Records**. Tại nơi quản lý DNS, thêm **đúng từng bản ghi** Resend hiện ra (DKIM, SPF). **Không sửa, không xóa
   bản ghi MX đang có** của tên miền chính. Dùng Cloudflare thì để bản ghi ở chế độ DNS only.
5. Chờ trạng thái xác thực (thường 15 phút, có thể tới 72 giờ).
6. Thêm bản ghi DMARC ở mức theo dõi (nếu tên miền chính đã có DMARC thì hỏi lại trước khi đổi):

   | Loại | Tên                  | Giá trị                                          |
   | ---- | -------------------- | ------------------------------------------------ |
   | TXT  | `_dmarc.thongbao`    | `v=DMARC1; p=none; rua=mailto:<email nhận báo cáo>` |

7. Trang **API keys** → **Create API Key** → tên `dnl-staging` → quyền **Sending access** → giới hạn đúng tên miền vừa
   thêm. **Khóa chỉ hiện một lần**: chép vào trình quản lý mật khẩu.

### 4.3 Giá trị cần giữ cho phiên nối mã

| Mục               | Giá trị                                    |
| ----------------- | ------------------------------------------ |
| Máy chủ           | `smtp.resend.com`                          |
| Cổng              | `587` (STARTTLS) hoặc `465`                |
| Tên đăng nhập     | `resend` (đúng chữ này)                    |
| Mật khẩu          | Khóa API ở bước 7                          |
| Địa chỉ người gửi | Ví dụ `ketoan@thongbao.<tên miền công ty>` |
| Địa chỉ trả lời   | Hộp thư thật của kế toán, có người đọc     |

**Đừng thêm vào `.env.staging` lúc này**: chưa có tên biến nào, phiên nối mã sẽ đặt tên.

### 4.4 Kiểm tra (từ VPS)

Một số nhà cung cấp VPS chặn cổng gửi thư. Kiểm tra trước:

```bash
timeout 5 bash -c '</dev/tcp/smtp.resend.com/587' && echo "cong 587 mo" || echo "bi chan"
```

Gửi một thư thử **tới chính email của bạn**. Thay hai địa chỉ; lệnh sẽ hỏi mật khẩu, dán khóa API (không hiện trên màn
hình, không lưu vào lịch sử lệnh):

```bash
printf 'From: <nguoi-gui>\r\nTo: <email-cua-ban>\r\nSubject: Thu thu\r\n\r\nThu thu tu VPS.\r\n' | curl --ssl-reqd smtp://smtp.resend.com:587 --user resend --mail-from <nguoi-gui> --mail-rcpt <email-cua-ban> -T -
```

Trong lệnh `--mail-from` và `--mail-rcpt`, thay cả cụm kể cả dấu `<` `>`. Nhận được thư thì mở phần "xem thư gốc" và
kiểm tra SPF, DKIM, DMARC đều `PASS`.

### 4.5 Lưu ý

- Thư nhắc nợ mang tên khách và số tiền, đi qua máy chủ ở nước ngoài. Trước khi gửi cho khách thật, xem lại nghĩa vụ về
  dữ liệu cá nhân (Nghị định 13/2023) với người phụ trách pháp lý.
- Trên staging **chỉ gửi tới địa chỉ của chính mình**.

Nguồn: [giá Resend](https://resend.com/pricing) · [SMTP](https://resend.com/docs/send-with-smtp) ·
[thêm tên miền](https://resend.com/docs/add-a-domain) · [khóa API](https://resend.com/docs/create-an-api-key) ·
[giá SES](https://aws.amazon.com/ses/pricing/) · [FAQ SES](https://aws.amazon.com/ses/faqs/) ·
[ZeptoMail](https://www.zoho.com/zeptomail/pricing.html) ·
[yêu cầu người gửi của Gmail](https://support.google.com/a/answer/81126)

---

## 5. Danh sách đánh dấu

- [ ] Email công ty, trình quản lý mật khẩu, thư mục `E:\Home_PC\dnl-secrets\`
- [ ] Sentry: tổ chức (vùng EU), 2FA, ba dự án
- [ ] Sentry: điền ba biến trên VPS, build lại web, thấy tin thử
- [ ] Expo: tài khoản, 2FA, báo lại tên tài khoản
- [ ] Firebase: dự án, app `vn.dnl.crm`, tải `google-services.json`
- [ ] Phiên sửa mã mục 6, `eas init`
- [ ] Khóa FCM V1 và biến `GOOGLE_SERVICES_JSON` trên Expo
- [ ] Build APK `preview`, bật push, thử trên điện thoại
- [ ] Resend: tên miền gửi đã xác thực, khóa API đã cất, thư thử `PASS`
- [ ] Phiên nối SMTP vào `EmailSender`

## 6. Việc mã còn thiếu

Dành cho phiên lập trình, chủ dự án không phải tự làm. Phát hiện khi đọc mã, **chưa build thử trên EAS**.

**Mobile (`apps/mobile`, `.gitignore`):**

1. `eas init`: thêm `extra.eas.projectId` (và `owner` nếu dùng tổ chức) vào cấu hình app.
2. `app.config.js`: đặt `android.googleServicesFile` từ `process.env.GOOGLE_SERVICES_JSON`.
3. `eas.json`: gắn `"environment": "preview"` cho profile `preview` để nhận biến trên Expo.
4. Các gói `@dnl/*` xuất từ `dist/`: cần script `eas-build-post-install` build chúng trên máy EAS; kiểm tra thêm phiên bản
   Node và pnpm của EAS.
5. Profile `development` đặt `developmentClient: true` nhưng chưa có gói `expo-dev-client`. Thêm gói hoặc bỏ profile.
6. `.gitignore`: chặn `google-services.json` và file khóa service account.

**API (email):**

1. Viết `EmailSender` gửi qua SMTP, thêm biến cấu hình vào `config/env.ts`, `.env.example`, `.env.staging.example`.
2. Truyền cổng gửi vào `jobs:daily`; `quotaConLai()` phải phản ánh giới hạn ngày của nhà cung cấp.
3. Chặn staging gửi thư ra địa chỉ không thuộc danh sách cho phép, **trước khi** bật `NhacNo_CauHinh`.

Nguồn cho mục 6: [monorepo trên EAS](https://docs.expo.dev/build-reference/build-with-monorepos/) ·
[hook build](https://docs.expo.dev/build-reference/npm-hooks/).
