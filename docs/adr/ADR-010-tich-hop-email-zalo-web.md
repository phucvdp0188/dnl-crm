# ADR-010: Kiến trúc tích hợp – email (SMTP), Zalo OA, website WordPress

- Trạng thái: **Đã duyệt** 2026-12-15 (đề xuất 2026-12-10, S7-M3 thiết kế), trừ Q22 (email qua nhà cung cấp nước ngoài) chưa chốt; V9, V10 chưa xác minh. Quyết định Q1–Q22 ở `../s07-m3-ke-hoach.md` mục 1
- Phiên: S7-M3-thiet-ke
- Liên quan: ADR-002 (staging, một hostname, bí mật ngoài git), ADR-004 (quyền, actor hệ thống, link công khai), ADR-005 (chuyển dữ liệu,
  chạy song song), ADR-007 (nhắc nợ Q14, `fin.nhac_no`), ADR-008 (`ops.cong_viec_email_kh`, cột `email_kh_*` của mẫu việc),
  ADR-009 (cổng khách), `../legacy-map-tich-hop.md` (quy tắc W…, E…, Z…, rủi ro R1–R12), `../huong-dan-tai-khoan-ha-tang.md` mục 4

## Bối cảnh

- Hệ cũ gửi thư bằng `MailApp`, gửi Zalo bằng `UrlFetchApp`, ngay trong lời gọi nghiệp vụ, lỗi bị nuốt (E6), không thử lại, không
  có hàng đợi (trừ `ZaloHangDoi` của nhân viên, 0 dòng). Token Zalo mã hóa tự chế (R5); khóa website lộ ra trình duyệt (R1).
- Hệ mới đã có:
  - cổng `EmailSender` + `HopThuGia` (`apps/api/src/cong-no/email-sender.ts`, S7e); `nhac-no.service.ts` ghi `fin.nhac_no` "Đang gửi"
    trong transaction rồi **gửi đồng bộ sau commit** – chưa có cổng thật nên job không gửi gì;
  - **mẫu hàng đợi trên Postgres** của push (S6i): `sys.thong_bao.push_trang_thai`, vòng nền 15 giây trong tiến trình API, lùi theo cấp số
    nhân, số lần tối đa, log chỉ số đếm (`notifications/push-sender.service.ts`);
  - Redis (`REDIS`, `ioredis`, tiền tố `REDIS_PREFIX`), `defineSystemActor`, `sys.public_link`, Sentry có bộ lọc `an_du_lieu_su_kien`;
  - các cột `zalo_*` trên `crm.lien_he` và `crm.khach_hang` đã chuyển dữ liệu (`migration-mapping.md` 4.5, 4.6).
- `jobs:daily` chạy bằng **tiến trình CLI riêng** (systemd timer, ADR-002), không phải trong tiến trình API.
- D13 (đã duyệt): Zalo dùng **webhook** thay polling. D12: bí mật mới quản lý ngoài Sheet, không dùng `SECRET_KEY` cũ.
- Module công nợ (S7-CN) **đang chờ** cổng SMTP để bật `NhacNo_CauHinh` trước khi chuyển hẳn.

## Quyết định đề xuất

### 1. Nguyên tắc

1. **Nghiệp vụ không gọi mạng.** Nghiệp vụ chỉ *xếp tin* vào hàng đợi trong cùng transaction với dữ liệu của nó (outbox). Một vòng nền
   trong tiến trình API đọc hàng đợi và gọi nhà cung cấp. Ngoại lệ duy nhất: lát a (mục 3.2) cho `jobs:daily` gọi SMTP sau commit như mã
   hiện tại, để module công nợ không phải chờ hàng đợi.
2. **Cổng (port) + bộ chuyển (adapter)**: `EmailSender`, `ZaloClient` là interface; mỗi cổng có bản thật và bản giả. Test và staging tiêm
   bản giả hoặc bản có hàng rào (mục 6).
3. **Quy tắc chọn kênh là hàm thuần** trong `@dnl/domain` (`kenh-gui.ts`), có unit test theo từng quy tắc Z20–Z54; API chỉ đọc dữ liệu,
   gọi hàm, ghi kết quả.
4. **Không lưu nội dung tin lâu dài hơn cần thiết** (dữ liệu cá nhân, Luật 91/2025/QH15): nội dung thư/tin trong hàng đợi bị xóa sau
   90 ngày, giữ siêu dữ liệu (ai, khi nào, kênh, kết quả).
5. Mã nằm trong `apps/api/src/tich-hop/` (`email/`, `zalo/`, `web/`, `hang-doi/`). `cong-no/email-sender.ts` chuyển sang
   `tich-hop/email/` và giữ một dòng re-export để không phá import của S7-CN.

### 2. Hàng đợi tin đi `sys.tin_di` (outbox chung cho email, Zalo, ZNS)

Một bảng cho mọi kênh, vì cùng vòng đời (chờ → gửi → kết quả), cùng chống trùng, cùng màn hình theo dõi. Dữ liệu riêng của kênh để ở `jsonb`.

| Cột                                   | Kiểu / ràng buộc                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `id`, `code`                          | uuid, mã `TD…`                                                                                                      |
| `kenh`                                | enum `email`, `zalo_tu_van`, `zns`                                                                                 |
| `loai`                                | text: loại tin nghiệp vụ (`nhac_no`, `duyetBC`, `chungTu`, `thanhToan`, `giaHan`, `email_cong_viec`, `lead_web`, `giu_ket_noi`, `chat`, `thu_he_thong`…) |
| `nhom_id`                             | uuid: một thông báo gốc có thể sinh nhiều dòng (nhiều người nhận, chuỗi dự phòng Zalo → ZNS → email)               |
| `khoa_trung`                          | text **unique** (khi khác null): cùng khóa chỉ xếp một lần (ví dụ `nhac-no:<khach>:<moc>:<ngay>`)                    |
| `den`                                 | text: địa chỉ email, Zalo uid hoặc SĐT `84…`                                                                         |
| `khach_hang_id`, `lien_he_id`, `user_id` | uuid null: người nhận theo nghiệp vụ, để lọc theo phạm vi và hiện lịch sử trên hồ sơ khách                      |
| `noi_dung`                            | jsonb: email `{tieu_de, text, html?, reply_to?, cc?}`; Zalo `{text, nut?, url?}`; ZNS `{template_id, data}`          |
| `uu_tien`                             | enum `khach` \| `noi_bo` (dự trữ hạn mức, E2)                                                                        |
| `trang_thai`                          | enum `cho`, `dang_gui`, `da_gui`, `loi`, `bo_qua`, `khong_ro`, `het_han`                                             |
| `so_lan`, `lan_cuoi`, `gui_sau`       | thử lại có lùi; `gui_sau` để hẹn giờ (giờ yên tĩnh, thư gộp)                                                        |
| `het_han_luc`                         | quá hạn mà chưa gửi → `het_han` (ví dụ tin giữ kết nối hết ý nghĩa sau 1 ngày)                                       |
| `ket_qua_ma`, `ket_qua_id`            | mã lỗi ngắn hoặc mã của nhà cung cấp (message-id SMTP, msg_id Zalo) – **không** lưu thông điệp lỗi nguyên văn        |
| `doi_tuong`, `doi_tuong_id`           | bản ghi nghiệp vụ cần báo lại kết quả (ví dụ `fin.nhac_no`)                                                          |
| `xoa_noi_dung_luc`                    | sau 90 ngày đặt `noi_dung = null`                                                                                   |
| `created_by`, `created_at`            | actor xếp tin                                                                                                       |

**Vòng gửi nền** (`TinDiWorker`, theo mẫu `push-sender.service.ts`):

- Mỗi 15 giây lấy tối đa N dòng `cho` có `gui_sau ≤ now()` bằng `SELECT … FOR UPDATE SKIP LOCKED`, đặt `dang_gui` + `lan_cuoi` rồi commit,
  gửi, ghi kết quả. Một tiến trình API trên staging/production; `SKIP LOCKED` cho phép chạy hai tiến trình mà không gửi đôi.
- **Thử lại**: lỗi tạm (mạng, SMTP 4xx, Zalo lỗi hệ thống, hết lượt gọi) → `cho` với `gui_sau` lùi 1 phút, 5 phút, 30 phút, 2 giờ, 6 giờ;
  quá 5 lần → `loi`. Lỗi vĩnh viễn (SMTP 5xx địa chỉ sai, Zalo "ngoài cửa sổ", ZNS mẫu sai) → `loi` ngay và **kích hoạt bước dự phòng**
  của nhóm (mục 4.4). Lỗi token Zalo → làm mới token rồi thử lại một lần ngay (Z8).
- **Gửi nhiều nhất một lần** với tin cho khách: dòng kẹt ở `dang_gui` quá 10 phút (tiến trình chết giữa chừng) chuyển `khong_ro`,
  **không tự gửi lại**; màn hình quản trị cho người có `CAIDAT` xem và bấm gửi lại. Lý do: SMTP và Zalo không có khóa chống trùng phía nhà
  cung cấp; khách nhận hai thư nhắc nợ tệ hơn một thư chậm.
- **Báo lại nghiệp vụ**: bảng `doi_tuong` → hàm cập nhật đăng ký sẵn (ví dụ `fin.nhac_no.ket_qua = 'Đã gửi' | 'Lỗi gửi (<mã>)'`).
  Thêm `doi_tuong` mới = thêm một hàm, không sửa vòng gửi.
- **Hạn mức email** (E2, E3): `con_lai = EMAIL_GIOI_HAN_NGAY − số dòng email da_gui hôm nay (giờ VN)`. Tin `noi_bo` chỉ gửi khi
  `con_lai > EmailDuTru` (cài đặt, mặc định 30); tin `khach` gửi đến hết. Hết hạn mức → dòng giữ `cho`, `gui_sau` = 00:05 ngày mai.
  `EmailSender.quotaConLai()` trả đúng con số này (job nhắc nợ đang đọc nó).
- Log và Sentry: chỉ số đếm theo kênh/trạng thái và mã lỗi ngắn; không địa chỉ, không nội dung (theo `an_du_lieu_su_kien`).

**Đã làm (S32 lát b, 2026-12-15).** Khác hoặc cụ thể hơn mô tả trên:

- `loai`: tin gửi khách theo bảng kênh dùng khóa của hệ cũ (`duyetBC`, `daNop`, `chungTu`, `thanhToan`, `giaHan`…), vì ETL
  chuyển `loai_tin` nguyên giá trị và `@dnl/domain` `kenh-gui.ts` (lát x) giữ khóa đó. Lát b mới xếp ba loại, đều ngoài bảng
  kênh: `nhac_no`, `thong_bao_no` (cả hai ứng với dòng `thanhToan` nếu sau này gửi qua Zalo, Q19) và `thu_he_thong`.
- Thêm cột `so_nguoi_nhan`: một ô nhiều địa chỉ tính đủ lượt. Hạn mức = tổng số người nhận của các dòng email `dang_gui`,
  `da_gui`, `khong_ro`, `loi` đã thử trong ngày (giờ VN), không chỉ `da_gui`.
- Chỉ thử lại khi **chắc thư chưa đi** (SMTP 4xx, lỗi trước lệnh DATA). Đứt hoặc quá giờ không rõ giai đoạn → `khong_ro`.
- `EmailSender` bỏ `quotaConLai`, `giuCho`; còn `gioiHanNgay`, `kiemNguoiNhan`, `sanSang`, `gui`. Email không còn dùng Redis.
  `noi_dung` chưa có `cc`.
- Mốc nhắc: tin kết thúc mà chắc chắn chưa giao (hàng rào, quá `het_han_luc` 48 giờ, lỗi kết nối quá số lần) ghi
  `Chưa gửi (<mã>)`, không tính mốc.
- Thư rủi ro nợ cũng qua hàng đợi; không gửi được thì ghi nhật ký hồ sơ và báo NV gửi tay.
- `email:thu` vẫn gửi ngay (để in message-id) và ghi một dòng `tin_di`.
- `zalo_tu_van`, `zns`, bước dự phòng theo `nhom_id` và giờ yên tĩnh: chưa làm (lát sau).

### 3. Email

#### 3.1 Cổng

`EmailSender` giữ chữ ký hiện tại (`quotaConLai`, `gui`) và mở rộng không phá: `ThuDiDen` thêm `html?`, `replyTo?`, `cc?`,
`tenNguoiGui?`. Bản thật: `SmtpEmailSender` (thư viện `nodemailer`, cài ở lát a – phiên này không cài gì).

#### 3.2 Lát a – SMTP sớm cho module công nợ (không cần hàng đợi)

- `SmtpEmailSender` + biến môi trường (mục 5) + hàng rào staging (mục 6) + đếm hạn mức ngày bằng Redis
  (`email:dem:<yyyy-MM-dd>`, `INCR`, hết hạn sau 48 giờ) – vì chưa có `sys.tin_di` để đếm.
- `cli.ts jobs:daily` tạo `SmtpEmailSender` khi `EMAIL_CHE_DO ≠ tat` và truyền vào `chayHangNgay(db, homNay, { email })`.
  `nhac-no.service.ts` **không đổi**: ghi "Đang gửi" trong transaction, gửi sau commit, cập nhật `ket_qua`.
- Thêm `pnpm --filter @dnl/api email:thu <địa chỉ>` (gửi một thư thử qua đúng cổng, in message-id) để người vận hành kiểm SPF/DKIM.
- Rủi ro chấp nhận tạm: tiến trình chết sau commit, trước khi gửi → `nhac_no` kẹt "Đang gửi", không gửi lại (đúng tinh thần "nhiều nhất một
  lần"). Lát b chuyển nhắc nợ sang `sys.tin_di` và xóa rủi ro này.

**Đã làm (S16, 2026-12-11)**, Q1 và Q4 đã duyệt. Khác mô tả trên: hạn mức đếm theo người nhận và giữ chỗ trước khi
gửi; `nhac_no` chỉ chọn tối đa `còn lại − EMAIL_DU_TRU` khách mỗi lần chạy để phần dư không bị ghi lỗi và mất mốc.

**Bổ sung S22 (2026-12-14):** cổng `EmailSender` thêm `sanSang()` và `giuCho(den, duTru)`; job giữ chỗ hạn mức **trước** khi ghi
`nhac_no`. Không gửi được trước khi giao thư thì không tính mốc; hồ sơ rủi ro nợ thì ghi nhật ký và báo gửi tay (chủ dự án
duyệt). `EMAIL_CHE_DO=gia` bị cấm khi `NODE_ENV=production` hoặc `MOI_TRUONG=staging`. Lát b thay bộ đếm Redis bằng đếm từ
`sys.tin_di`.

#### 3.3 Mẫu thư

- Một bộ dựng thư dùng chung (`tich-hop/email/mau-thu.ts`): khung HTML đơn giản (tên công ty, lời chào, nội dung, nút, chân thư), bản text
  song song, mọi giá trị được escape. Không mang lại trình soạn ba kiểu của `mnb_*` (E4): thư nội bộ không còn là kênh chính (Q5).
- Thư theo công việc (E30–E38): mẫu và biến `{{…}}` (E31) port sang `@dnl/domain` (`mau-email-cong-viec.ts`) có unit test; quy tắc
  chống trùng E32–E34 là hàm thuần; mỗi lần gửi ghi `ops.cong_viec_email_kh` như E36.
- `reply_to` theo quy ước cũ: email nhân viên phụ trách / người bấm gửi → `EMAIL_REPLY_TO` (mặc định của công ty).

**Đã làm (S63 lát f, 2026-12-22).** Khác hoặc cụ thể hơn mô tả trên:

- Route: `GET /v1/tasks/{id}/customer-email`, `:send`; `GET /v1/task-emails`, `POST /v1/task-emails:bulk-send` (`CV_SUA`);
  `GET`, `PATCH /v1/settings/task-emails` (`CAIDAT`). Mẫu email sửa qua `/v1/task-templates` (`email_kh_*`). Không migration.
- Thư đi qua `sys.tin_di` (`loai = email_cong_viec`, hạn 48 giờ). Dòng `ops.cong_viec_email_kh` ghi `Đang gửi` cùng
  transaction, vòng gửi cập nhật. Kết quả bắt đầu bằng `Lỗi` không tính vào số lần; `Không rõ đã gửi` vẫn tính.
- Mọi đường gửi lấy `khoaHanMuc` trước khi đọc lịch sử, nên hai lệnh cùng lúc không gửi đôi.
- Gửi tay không chừa dự trữ; tự động dừng khi hạn mức còn ≤ `EmailCV_GiuLai`. `EmailDuTru` không áp (tin của khách).
- Biến "thông báo nộp" (`Bosung.js:bs_noCtx_`) ở `@dnl/domain` `thong-bao-nop.ts`. Mẫu cần số nợ mà không có: tự động
  và hàng loạt bỏ qua, gửi tay không nhận bản nháp chưa sửa. Người mảng Pháp lý không được điền biến nợ.
- Không làm `cc`, xem thử mẫu (`mk_preview_`), tạo việc thông báo nộp hàng loạt (`Bosung.js`).

### 4. Zalo OA

#### 4.1 Cổng

`ZaloClient`: `guiTuVan(uid, text, nut?)`, `guiZns(sdt84, templateId, data, trackingId)`, `thongTinOa()`, `doiMa(code, verifier)`,
`lamMoiToken(refresh)`, `danhSachChatGanDay(offset, count)` (đối soát). Bản thật gọi bốn host ở Z1 bằng `fetch` có timeout 15 giây.
Bản giả `ZaloGia`: ghi tin vào bộ nhớ, mô phỏng được lỗi token, ngoài cửa sổ, lỗi ZNS.

#### 4.2 Token và bí mật

- App ID, **App secret** và **OA secret key** (ký webhook) là bí mật tĩnh → biến môi trường (mục 5).
- Access token và refresh token **đổi lúc chạy** (refresh chỉ dùng một lần, Z6) nên không để trong env được → bảng `sys.bi_mat_tich_hop`
  (`ten` khóa chính, `gia_tri` bytea mã hóa **AES-256-GCM** với IV ngẫu nhiên, `phien_ban_khoa`, `het_han`, `cap_nhat_luc`, `cap_nhat_boi`).
  Khóa mã hóa `TICH_HOP_KHOA` (32 byte, base64) ở env; đổi khóa: đặt khóa mới vào `TICH_HOP_KHOA`, khóa cũ vào `TICH_HOP_KHOA_CU`,
  lệnh `tich-hop:doi-khoa` mã hóa lại mọi dòng. Không API nào trả giá trị; màn hình chỉ hiện "đã có / hạn đến".
- **Làm mới đơn luồng** (Z7, R10): trong transaction lấy `pg_advisory_xact_lock(<hằng 'zalo.token'>)`, đọc lại, nếu tiến trình khác vừa làm
  mới (token khác token đã dùng, còn hạn > 10 phút) thì dùng luôn; không thì gọi Zalo và ghi cả hai token mới **trong cùng transaction**.
  Khóa ở Postgres nên đúng cho cả tiến trình API lẫn CLI `jobs:daily`.
- `jobs:daily` bước `zalo_token`: ép làm mới mỗi ngày (Z10) để refresh token không quá hạn khi ít tin.
- **Kết nối một lần bấm** (Z5): `POST /v1/integrations/zalo/oauth:start` (`CAIDAT`) sinh `code_verifier`, `state`, lưu Redis 20 phút
  (khóa theo `state`, đọc bằng `GETDEL` – dùng một lần), trả URL cấp quyền. `GET /v1/integrations/zalo/oauth/callback` (`@Public`) kiểm
  `state`, đổi `code`, lưu token, ghi `sys.audit_log`, chuyển hướng về trang cài đặt web với kết quả. Callback URL đăng ký trên Zalo for
  Developers là `https://<hostname>/v1/integrations/zalo/oauth/callback` (một hostname, ADR-002).

#### 4.3 Nhận tin: webhook + đối soát

- `POST /v1/integrations/zalo/webhook` (`@Public`, giới hạn kích thước thân, giới hạn lượt theo IP):
  1. kiểm chữ ký sự kiện bằng OA secret key và kiểm dấu thời gian (bỏ sự kiện quá 10 phút). **Công thức chữ ký và tên header phải lấy
     đúng từ tài liệu chính thức của Zalo khi làm lát d** – tài liệu này không ghi chắc để tránh sai; so sánh bằng `timingSafeEqual`;
  2. ghi nguyên sự kiện (đã bỏ trường không cần) vào `crm.zalo_su_kien` với **khóa duy nhất theo mã sự kiện / msg_id** (Zalo có thể gửi lại);
  3. trả 200 ngay; một vòng nền xử lý sự kiện theo đúng Z72–Z74 (mã liên kết, ghi trao đổi, cập nhật `zalo_tuong_tac_cuoi`, báo NV phụ
     trách bằng thông báo trong app + push – Z46).
- **Đối soát**: mỗi 30 phút gọi `listrecentchat` (trang đầu) và thêm sự kiện còn thiếu (trùng khóa thì bỏ) – lưới an toàn khi webhook
  hỏng hoặc khi máy chủ tạm ngừng; thay cho polling 10 phút làm nguồn chính (R7).
- Bảng:
  - `crm.zalo_su_kien` ← `ZaloLog` dòng "Nhận…" (uid, tên Zalo, loại tin, nội dung đã chuẩn hóa Z73, thời điểm, `trang_thai_xu_ly`,
    `khach_hang_id`/`lien_he_id`/`user_id` khi đã gán; dòng chưa gán = hộp "chưa liên kết" Z74);
  - `crm.trao_doi` (tối thiểu, ← `TraoDoi` 9 dòng): `khach_hang_id`, `ben_gui` (`khach`/`nhan_vien`), `nguoi_gui`, `kenh`
    (`zalo`/`cong_khach`/`email`), `noi_dung`, `ma_ngoai` (unique, chống trùng `z:<msg_id>@<khách>` như Z74), thời điểm. Cổng khách
    (ADR-009) sau này dùng lại bảng này (Q12);
  - tin gửi đi và lỗi gửi nằm ở `sys.tin_di`; dòng gửi của `ZaloLog` chuyển vào `sys.tin_di` với trạng thái gốc (`da_gui` / `loi`), nội dung chỉ 90 ngày gần nhất (Q20, Q21).

#### 4.4 Gửi tin cho khách – bộ chọn kênh

- `@dnl/domain/kenh-gui.ts` (hàm thuần, không I/O):
  - `cua_so_zalo(tuong_tac_cuoi, now, so_ngay, an_toan_gio)` – Z20–Z21;
  - `chon_nguoi_nhan(nguoi_lien_he[], loai, bang_kenh)` – Z30–Z33;
  - `ke_hoach_gui(…)` → danh sách bước có thứ tự: các tin tư vấn (mỗi uid một lần), ZNS dự phòng, email (song song hoặc dự phòng) – Z40–Z43;
  - `so_dien_thoai_zns(chuoi)` – Z41; `doc_ma_lien_ket(text, tien_to)` – Z60–Z61; `giu_ket_noi(…)` – Z50–Z54.
- API `ThongBaoKhachService.gui(khachHangId, loai, noiDung, url?, nut?)`: đọc người liên hệ, cấu hình, gọi `ke_hoach_gui`, xếp **bước đầu**
  của mỗi chuỗi vào `sys.tin_di` (cùng `nhom_id`). Bước sau (ZNS, email dự phòng) chỉ được xếp khi vòng gửi thấy bước trước `loi` –
  nên quyết định dự phòng dựa trên kết quả thật, không đoán trước.
- Bảng loại tin × kênh (Z31) lưu ở `sys.cai_dat` (`ZaloKH_BangKenh`, jsonb, kiểm bằng zod), mặc định = `ZLKH_LOAI` của hệ cũ.
- Cửa sổ đóng mà vẫn được xếp (dữ liệu cũ) → vòng gửi ghi `bo_qua` (`ngoai_cua_so`) và kích hoạt dự phòng; Zalo trả lỗi không phải token
  → xóa `zalo_tuong_tac_cuoi` của người nhận (Z23).
- Giờ gửi: tin giữ kết nối chỉ 08:00–20:00 (Z51) bằng `gui_sau`; tin nghiệp vụ gửi ngay.
- Nhắc nợ (Q14 của S7-CN, mục "(c) thêm Zalo ZNS"): sau lát e (Q19 của module này), `nhac-no` gọi `ThongBaoKhachService` loại `thanh_toan` thay vì
  xếp email trực tiếp – bật bằng cài đặt, mặc định giữ email.

#### 4.5 Liên kết khách ↔ Zalo

- Giữ cách nhắn mã vào OA (Z60–Z63) vì khách đã quen. Mã mới = 4 byte đầu `HMAC-SHA256('zalo-<loại>:<id>:<muối>', khóa dẫn xuất từ
  TICH_HOP_KHOA)` mod 10⁶; **mọi mã cũ chưa dùng đổi** (Z65) – uid đã liên kết giữ nguyên.
- Chặn dò mã (R6): mỗi uid tối đa 5 lần nhắn mã sai / 24 giờ (Redis); quá thì bỏ qua mã, ghi sự kiện cho quản trị.
- Gán tay từ hộp "chưa liên kết" cần `TD_GUI` và kiểm phạm vi khách (Z63, `ScopeService`).

#### 4.6 Zalo cho nhân viên

Không làm trong module này (Q13): `NV_Zalo` và `ZaloHangDoi` 0 dòng, push mobile (S6i) đã thay. Bảng loại tin để sẵn nhóm `nv` nếu sau
này cần.

**Đã làm (S42 lát d, 2026-12-16).** Khác hoặc cụ thể hơn mô tả trên:

- `ZALO_CHE_DO` = `tat` (mặc định) | `gia` | `that`. `gia` bị cấm khi `NODE_ENV=production`; **`that` bị cấm khi `MOI_TRUONG=staging`** (R10). Không biến nào xác nhận vượt hàng rào này: muốn thử OA thử nghiệm trên staging thì lát h thêm biến riêng.
- Khóa sinh mã liên kết (`zalo.khoa_ma`) là **khóa ngẫu nhiên riêng**, sinh một lần, lưu mã hóa trong `sys.bi_mat_tich_hop`, không dẫn xuất từ `TICH_HOP_KHOA` (mục 4.5): đổi khóa mã hóa không làm đổi mọi mã. Mã chỉ cho người liên hệ (`LH`); `DT`, `GT` chưa có bảng nên chưa hỗ trợ; mã kiểu cũ `<Tiền tố> 123456` (`KH`) nhận ra nhưng không tạo liên kết (Q18). Hai người liên hệ trùng mã → coi như mã sai.
- Webhook: chữ ký `sha256(app_id + thân thô + timestamp + OA secret)` so bằng `timingSafeEqual` trên thân thô (`rawBody` của Fastify); lệch quá **10 phút** thì từ chối (bản gửi lại muộn hơn của Zalo do đối soát bù). Mọi từ chối cùng một 401; giới hạn lượt chỉ tính request **sai chữ ký** theo IP (để lưu lượng hợp lệ của Zalo không bao giờ bị 429, vì Zalo hủy đăng ký webhook khi lỗi kéo dài).
- OAuth: `state` dùng một lần (`GETDEL`), hết hạn sau 20 phút; callback chuyển hướng về đường dẫn cố định `<WEB_BASE_URL>/cai-dat/zalo?ket-qua=…`. Token làm mới trong khóa Postgres (`pg_advisory_xact_lock`), đọc lại trong khóa, ghi hai token cùng transaction.
- Chặn dò mã (Q17): Redis `zalo:ma_sai:<uid>` 24 giờ; **Redis lỗi thì không liên kết** (fail-closed). Gán tay giới hạn 30 lần/giờ/người (Redis lỗi thì không chặn).
- Tin xác nhận liên kết đi qua `sys.tin_di` (`kenh = zalo_tu_van`, `loai = xac_nhan_lien_ket`, ngoài bảng kênh như `thu_he_thong`); chỉ gửi một lần, không nêu tên người hay doanh nghiệp. `guiTinZaloCho` chỉ xử lý tin xác nhận; phần còn lại của kênh Zalo là lát e.
- `ZaloLog` chuyển vào `crm.zalo_su_kien` (mọi kênh, `nguon = chuyen_du_lieu`), **không** vào `sys.tin_di` như mục 4.6 viết: dòng gửi giữ làm lịch sử `bo_qua` (xem `migration-mapping.md` 4.42). Hai bảng `zalo_su_kien`, `trao_doi` có thêm `version`, `updated_at`, `deleted_at` để bộ nạp chung của `@dnl/migrate` dùng được.
- Đã thêm ba API cho người liên hệ để nhân viên đưa mã cho khách (`GET /v1/contacts/{id}/zalo`, `:reset-code`, `:unlink`) thay vì để lát g.
- Đối soát gọi Zalo **ngoài** transaction, ghi mỗi trang bằng một transaction ngắn (bộ đếm mã bị khóa đến khi commit, giữ lâu thì webhook phải chờ quá 2 giây).
- Thông báo "Khách nhắn Zalo" **không chép nội dung tin**: `sys.thong_bao` không bị dọn sau 90 ngày và thông báo có thể đi qua push.
- Không lấy được token (chưa kết nối OA, refresh hỏng) thì tin chờ ở hàng đợi, thử lại sau 5 phút; không tính là Zalo từ chối người nhận (Z23).
- `GET /v1/customers/{id}/conversations` phân trang theo `(luc, id)` giảm dần.
**Đã làm (S43 lát e, 2026-12-17).** Khác hoặc cụ thể hơn mục 4.4:

- Nhóm tin lưu ở bảng `sys.nhom_tin` (migration 0022): giữ kế hoạch dự phòng đến khi mọi tin của bước trước kết thúc, rồi mới xếp ZNS, sau đó email; một kết quả gộp báo về bản ghi nghiệp vụ. Email bù cho người "Chỉ Zalo" bị từ chối cũng chờ cả thư song song gửi xong.
- **Nhiều nhất một lần:** có tin `khong_ro` thì coi như đã đi, không dự phòng. Tin Zalo/ZNS có hạn 24 giờ (chưa kết nối OA thì rơi xuống email), email 48 giờ.
- Bảng kênh lưu ở khóa sẵn có `ZaloKenhKH` (dạng hệ cũ, đã chuyển dữ liệu), không phải `ZaloKH_BangKenh`.
- `ThongBaoKhachService` là hàm `guiChoKhach` (`tich-hop/gui-khach/`) để CLI `jobs:daily` dùng được.
- Giữ kết nối **tắt khi thiếu cài đặt** `ZaloGiuKetNoi` (hệ cũ mặc định bật). Job 06:00 hẹn gửi 08:00, hết hạn 20:00.
- Nhắc nợ qua Zalo bật bằng `ZaloNhacNo` (mặc định tắt). Chọn khách vẫn cần email hồ sơ và kiểm hạn mức theo email hồ sơ.
- ZNS chỉ xếp khi đã cấu hình `ZaloZNS_Template`; đường dẫn và thân lấy theo `Zalo.js`, chưa kiểm với Zalo thật (V10).
- **Đổi Z62:** khớp mã mà người liên hệ đã có Zalo khác thì không ghi đè; báo người phụ trách, tin vào hộp chưa liên kết. **Đổi Z63:** gán tay uid đang thuộc khách hay người liên hệ ngoài phạm vi thì 409 `uid_ngoai_pham_vi`, kể cả có `xac_nhan`.
- API mới: `POST /v1/customers/{id}/conversations` (`TD_GUI`), `PATCH /v1/integrations/zalo` (`CAIDAT`).
- Chưa làm: Zalo cho "Báo khách" chứng từ (C5), để phiên sau.

**Đã làm (S67, 2026-12-22).** Siết thêm Z63 trước khi nối OA thật:

- Xem mã, đổi mã, gỡ liên kết và gán tay đều đòi người gọi thấy **mọi** khách (chưa xóa) của người liên hệ, nối qua
  `khach_hang.lien_he_id` hoặc `kh_lien_he`; thiếu một khách thì 409 `lien_he_ngoai_pham_vi`, thông điệp không nêu tên.
  Chỉ thấy người liên hệ là chưa đủ, vì Zalo của họ nhận tin của tất cả các khách đó (lấy mã rồi tự nhắn vào OA cũng
  là liên kết được). Khách chưa ai phụ trách tính là ngoài phạm vi.
- Kiểm lúc thao tác, không kiểm lúc gắn khách: liên kết hoặc mã đã lấy từ trước vẫn còn hiệu lực.

### 5. Website WordPress – giữ nguyên giao thức `Web.js`

- Endpoint `POST /v1/integrations/wordpress` (`@Public`). **Plugin chỉ đổi URL đích** trong phần cài đặt (Q7, phải xác minh plugin cho đổi).
- Nhận thân JSON `{ ts, payload, sig }` với **mọi** `Content-Type` (`application/json`, `text/plain`, không có) vì Apps Script không
  kiểm; chữ ký tính trên trường `payload` (chuỗi), nên không cần thân thô.
- Kiểm đúng thứ tự W3: kết nối bật (`WebBat` trong `sys.cai_dat`) → có khóa → `|now − ts| ≤ 600` → chữ ký HMAC-SHA256 hex
  (so bằng `timingSafeEqual`, chấp nhận **khóa hiện tại hoặc khóa cũ** trong thời gian xoay khóa) → chống lặp bằng Redis
  `SET wn:<48 ký tự đầu sig> NX EX 900` (Redis lỗi → từ chối, không bỏ qua bước này) → `JSON.parse(payload)`.
- **Phản hồi giữ dạng W5**: HTTP 200, `{ ok: true, data }` hoặc `{ ok: false, error: '<tiếng Việt>' }` với **đúng các thông điệp cũ**
  (plugin có thể hiện chúng cho quản trị WordPress). Thân không phải JSON cũng trả 200 `{ ok:false }` như `doPost` cũ; chỉ thân quá
  64 KB bị chặn ở tầng HTTP (413). Mọi lỗi ghi log mã ngắn + Sentry không kèm thân.
- Actor `defineSystemActor('web-connector', ['CO_HOI'])` (R3).
- `ping` (W8): `{ ten, phienBan, choNhung: false, url: <WEB_BASE_URL> }`.
- `lead` (W20–W30): port nguyên quy tắc. Đoán dịch vụ `web_matchDV_` (W24) và chuẩn hóa chuỗi là hàm thuần `@dnl/domain/web-lead.ts`
  (golden test bằng cặp đầu vào / kết quả viết tay từ mã). Chống trùng `ref` (W21) bằng bảng `crm.web_lead` (`ref` unique, `co_hoi_id`,
  `lien_he_id`, nguồn, trang, `ip`, thời điểm) thay vì tìm chuỗi trong ghi chú (W32); ETL tách `[WEB:<ref>]` trong `CoHoi.GhiChu` cũ vào bảng
  này để chống trùng liên tục qua lúc chuyển hẳn. Cơ hội vẫn mang ghi chú như W27 (trừ thẻ ref). Báo người nhận bằng **thông báo trong app +
  push** (loại `ch`), email chỉ khi Q10 chọn giữ.
- `track` (W40–W45) nếu Q8 giữ: giới hạn lượt bằng Redis (20 lần sai/IP/15 phút theo `p.ip` do plugin ký; 6 lần sai/mã/15 phút), thông điệp
  chung W43, che tên W45; **bỏ** SĐT nhân viên, số tiền còn nợ (R4) – thay bằng số điện thoại công ty.
- Plugin trên website bật cả nguồn đơn hàng WooCommerce (S33): `lead` phải nhận đúng trường `sanPham` (W24, W27) khi nguồn là đơn hàng.
- Không làm `k:'api'`, `k:'shell'` (W50–W52), không làm `?embed=1` (W13) (Q9; S33 xác minh không trang nào nhúng iframe tới Apps Script). Yêu cầu có `k` → `{ ok:false, error:'Thao tác không hỗ trợ' }`.
- Khóa: `WEB_KET_NOI_KHOA` (64 ký tự hex, sinh bằng `openssl rand -hex 32`) và `WEB_KET_NOI_KHOA_CU` (tùy chọn) ở env – **không có API
  đọc khóa** (R1). Màn hình cài đặt chỉ hiện "đã có khóa", lần gọi cuối (Redis `web:lan_cuoi`), số lead 30 ngày.

### 6. Dev, test, staging: hộp thư giả và hàng rào

| Môi trường | Email                                                                                                                                   | Zalo                                                                                                     | WordPress                                                                          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Unit test  | `HopThuGia` tiêm vào                                                                                                                    | `ZaloGia`                                                                                                | gọi controller với chữ ký tự tính                                                  |
| Test tích hợp, e2e | `EMAIL_CHE_DO=gia` (ghi vào `sys.tin_di` trạng thái `da_gui`, `ket_qua_ma='gia'`)                                              | `ZALO_CHE_DO=gia`                                                                                        | như trên                                                                           |
| Dev máy    | **Mailpit** (thêm vào `compose.yaml`, chỉ mở `127.0.0.1`): `EMAIL_CHE_DO=that`, SMTP trỏ Mailpit, xem thư ở giao diện web Mailpit          | `gia`                                                                                                    | script ký thử `tools/…/wp-ky-thu` (lát c)                                          |
| Staging    | `EMAIL_CHE_DO=danh_sach`: chỉ gửi tới địa chỉ đầy đủ trong `EMAIL_CHO_PHEP` (không nhận `@tên-miền`, S16 theo review); địa chỉ khác **chuyển hướng** về `EMAIL_CHUYEN_HUONG` với tiêu đề `[staging] ` (không ghi địa chỉ gốc vào tiêu đề); không đặt chuyển hướng → `bo_qua` | `gia` mặc định. **Không bao giờ** kết nối OA thật của công ty khi hệ cũ còn chạy (R10); muốn thử thật thì dùng **OA thử nghiệm riêng** | khóa riêng của staging, gọi từ một trang WordPress thử hoặc script; không trỏ plugin thật |
| Production | `that`                                                                                                                                  | `that`                                                                                                   | khóa thật                                                                          |

- Hàng rào kiểm lúc khởi động (zod `superRefine`): `EMAIL_CHE_DO=danh_sach` bắt buộc có `EMAIL_CHO_PHEP`; `that` bắt buộc
  `EMAIL_XAC_NHAN_GUI_THAT=gui-that-toi-khach-hang` khi máy chủ SMTP không phải loopback (Mailpit khi dev không cần); `compose.staging.yaml` đặt `MOI_TRUONG=staging` và `that` bị từ chối ở đó (S16 theo review). Mặc định `tat` – giữ hành vi hiện tại (không cổng gửi).
- Hàng rào nằm **trong bộ chuyển**, không ở nghiệp vụ, nên mọi đường gửi (job, gửi tay, thư thử) đều qua.

### 7. Biến môi trường mới (đặt tên chốt ở đây; `.env.example`, `.env.staging.example` cập nhật ở lát làm)

| Biến                                                    | Bí mật | Ghi chú                                                                          |
| ------------------------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| `EMAIL_CHE_DO`                                          |        | `tat` \| `gia` \| `danh_sach` \| `that`, mặc định `tat`                          |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`    |        | Resend: `smtp.resend.com`, 587, `false` (STARTTLS), `resend`                      |
| `SMTP_PASS`                                             | ✔      | khóa API nhà cung cấp                                                            |
| `EMAIL_FROM`, `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`       |        | địa chỉ trên tên miền con đã xác thực                                            |
| `EMAIL_GIOI_HAN_NGAY`                                   |        | mặc định 100 (Resend miễn phí)                                                   |
| `EMAIL_CHO_PHEP`, `EMAIL_CHUYEN_HUONG`                  |        | staging                                                                          |
| `EMAIL_XAC_NHAN_GUI_THAT`                               |        | production                                                                       |
| `TICH_HOP_KHOA`, `TICH_HOP_KHOA_CU`                     | ✔      | mã hóa token Zalo, dẫn xuất mã liên kết                                          |
| `ZALO_CHE_DO`                                           |        | `tat` \| `gia` \| `that`                                                         |
| `ZALO_APP_ID`                                           |        |                                                                                  |
| `ZALO_APP_SECRET`, `ZALO_OA_SECRET`                     | ✔      | OAuth; ký webhook                                                                |
| `WEB_KET_NOI_KHOA`, `WEB_KET_NOI_KHOA_CU`               | ✔      | HMAC plugin WordPress                                                            |

Bí mật vào `.env.staging` quyền 600 trên VPS (ADR-002) và trình quản lý mật khẩu của chủ dự án (`huong-dan-tai-khoan-ha-tang.md` mục 0).
Cấu hình **nghiệp vụ** (bật/tắt, người nhận lead, bảng kênh, giờ gộp, `EmailDuTru`, `EmailCV_*`) ở `sys.cai_dat`, sửa bằng `CAIDAT`.

### 8. Quyền và route

| Route                                               | Khai báo                                        |
| --------------------------------------------------- | ----------------------------------------------- |
| `POST /v1/integrations/wordpress`                   | `@Public` (xác thực bằng HMAC), giới hạn lượt   |
| `POST /v1/integrations/zalo/webhook`                | `@Public` (chữ ký Zalo), giới hạn lượt          |
| `GET /v1/integrations/zalo/oauth/callback`          | `@Public` (state dùng một lần)                  |
| `GET/PATCH /v1/integrations/{email,zalo,wordpress}` (cấu hình, trạng thái) | `@RequirePermission('CAIDAT')` |
| `POST /v1/integrations/zalo/oauth:start`, `…/zalo:test`, `…/email:test` | `@RequirePermission('CAIDAT')` |
| `GET /v1/outbox` (theo dõi tin đi), `POST /v1/outbox/{id}:retry` | `@RequirePermission('CAIDAT')`               |
| Hộp Zalo chưa liên kết, gán / gỡ liên kết, trao đổi | `@RequirePermission('TD_GUI')` + `ScopeService` |
| Email theo công việc (`/v1/tasks/{id}/customer-email…`) | `CV_SUA` (E37)                              |

Không thêm mã quyền mới; test `routes-declared` mở rộng cho ba route `@Public` mới.

**Đã làm (S65 lát c, 2026-12-22).** Mã ở `apps/api/src/tich-hop/web`. Khác hoặc cụ thể hơn mục 5:

- Thứ tự kiểm theo đúng `web_handle_`: có khóa → `WebBat` → `ts` → chữ ký → chống lặp → `payload`.
- Dấu chống lặp giữ **1300 giây** (không phải 900): `ts` được sớm 600 giây nên 900 còn cho phát lại. Khóa Redis lấy từ chữ ký đã
  tính (chữ thường), đổi chữ hoa không né được.
- Route `POST` nhận mọi `Content-Type` qua một parser riêng chỉ cho route này; thân quá 64 KB → 413.
- Khác W23 (rà bảo mật): người liên hệ **đã gắn với khách hàng** không được form điền SĐT, email còn trống; giá trị khách gõ
  nằm trong ghi chú cơ hội để nhân viên xác nhận. Nếu không, người lạ biết email và MST gắn được SĐT của mình rồi tra cứu hồ
  sơ, hoặc biết SĐT gắn được email của mình để nhận thư của khách.
- `track`: khóa đếm lượt sai theo mã hoặc MST đã chuẩn hóa; mã dạng `DA…/DH…/BC…` không rơi sang tra MST (hệ cũ thêm ký tự
  là né được giới hạn). Lượt được giữ trước khi tra. Trả đúng khóa JSON cũ; `sdtPhuTrach` rỗng, `conLai` 0, `lienHe.sdt` là
  `SDTCongTy` (Q8); `congKhach` rỗng vì web mới chưa có cổng khách.
- `track` không còn khớp `DonHang.SDTNhan`: cột đó không có ở đơn hàng của hệ mới (thuộc biên bản bàn giao).
- `ping` trả `phienBan: '4.0'`, `choNhung: false`, `url: WEB_BASE_URL`.
- Cài đặt: `GET`, `PATCH /v1/integrations/wordpress` (`CAIDAT`); `WebNguoiNhan` giữ mã `ND…`; không có API tạo hay đọc khóa.
- Migration `0028` (`crm.web_lead`), `0029` (khóa ngoại deferrable). Lệnh ký thử `web:ky-thu`.

## Phương án đã loại

- **BullMQ trên Redis**: thêm một hạ tầng trạng thái thứ hai, khó xếp tin trong cùng transaction với nghiệp vụ (mất tin nếu commit xong mà
  đẩy Redis lỗi), khó truy vấn theo khách để hiện lịch sử. Mẫu outbox Postgres đã chạy ở push.
- **Gửi đồng bộ trong request** (như hệ cũ): request chậm theo nhà cung cấp, lỗi bị nuốt hoặc làm hỏng nghiệp vụ.
- **Token Zalo trong biến môi trường**: refresh token đổi mỗi lần làm mới, env không ghi được lúc chạy.
- **Giữ polling 10 phút làm nguồn chính**: mất tin khi nhiều (R7), trái D13. Polling chỉ còn làm đối soát.
- **Đổi giao thức WordPress** (OAuth, JWT, REST mới): buộc sửa plugin; không có lợi bảo mật đáng kể so với HMAC + timestamp + chống lặp.
- **Gmail API / SMTP của Google Workspace**: ràng buộc tài khoản cá nhân, hạn mức thấp, cần OAuth; chưa có thông tin V8.
- **Một bảng hàng đợi riêng cho mỗi kênh**: lặp lại vòng gửi, chống trùng và màn hình theo dõi.

## Hệ quả

- Lát a (SMTP) làm được ngay, không đổi schema, không đổi contracts; module công nợ bật được nhắc nợ trên staging với hàng rào.
- Thêm bảng `sys.tin_di`, `sys.bi_mat_tich_hop`, `crm.zalo_su_kien`, `crm.trao_doi`, `crm.web_lead` (các lát b–e).
- Một vòng nền mới trong tiến trình API (tin đi) và một cho sự kiện Zalo; healthcheck readiness **không** phụ thuộc SMTP hay Zalo
  (nhà cung cấp lỗi không làm API "không sẵn sàng").
- Callback OAuth và webhook cần hostname công khai có TLS (đã có: Caddy, ADR-002).
- Plugin WordPress phải đổi URL lúc chuyển hẳn; mã liên kết Zalo chưa dùng đổi; tin Zalo giữ nguyên OA.
- Nội dung tin bị xóa sau 90 ngày: tra cứu nội dung thư cũ hơn phải xem hộp thư người gửi (reply-to) hoặc nhà cung cấp.

## Mở

- Công thức chữ ký webhook Zalo, danh sách sự kiện, cách xác thực tên miền cho webhook: đọc tài liệu chính thức ở lát d.
- Plugin "DNL Connector" có cho đổi URL đích không (V9): **có** (S33, 2026-12-15: ô "Địa chỉ app" sửa được). Còn mở: plugin còn gửi lead thật không. Nếu plugin đang chạy với Apps Script thì nó đã theo được chuyển hướng 302 của Google; URL mới không chuyển hướng nên không vướng.
- Hai UX Block "Dự toán" trên website gọi thẳng một Apps Script riêng từ trình duyệt, không qua plugin và không có chữ ký; endpoint `/v1/integrations/wordpress` không thay thế được. Quyết định ở `s07-m3-ke-hoach.md` Q23.
- Giá ZNS và mẫu đã duyệt – V10.
- Có cần thư gộp cuối ngày cho khách (Z45, 0 dòng) – Q15.

## Bổ sung K35a (2026-12-28): ZNS có ngân sách và chiến dịch

Chủ dự án chốt 2026-12-26: công ty có dùng chiến dịch ZNS; ngân sách mặc định 1.000.000 đ/tháng, sửa được trong cài đặt (**đổi 2026-12-28, S129:** bốn ô tiền mặc định 0 là không chi, và ETL không chuyển ngân sách của hệ cũ). Điều này bổ sung Q14 (ZNS không còn chỉ là bước dự phòng).

- Quy tắc thuần ở `@dnl/domain` `zns.ts` (nguồn `ZaloZNS.js`, golden `docs/input/golden/zns`); bảng `crm.zns_mau`, `zns_chien_dich`, `zns_nguoi_nhan`, `zns_gui`. Chi phí và số tin tính từ `zns_gui`, không lưu cột tổng.
- Khác hệ cũ: ô ngân sách (tháng, tự động, chiến dịch, trần ngày) bằng 0 là **không chi**; mẫu chưa có đơn giá bị **chặn**; tin `Không rõ` và tin đang chờ tính như đã chi; tin OA miễn phí không tính vào giới hạn tin/khách; duyệt kiểm cả phần chiến dịch lẫn tổng tháng; người nhận đã chốt được kiểm lại lúc gửi.
- K35a chưa chặn ngân sách ở đường ZNS tự động đang có (`tich-hop/gui-khach`): việc của K35b. Đến lúc đó giữ điều kiện A10, không cấu hình `ZaloZNS_Template`.
