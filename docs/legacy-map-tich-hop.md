# Bản đồ nghiệp vụ: tích hợp email, Zalo OA, website WordPress (S7-M3)

Bổ sung cho `legacy-map.md` mục 6 (Tích hợp) và mục 3 dòng 1 (lead từ website). Viết lại từ mã cũ **chỉ đọc** ở
`E:\Home_PC\DNL_CRM_v1` (`Web.js`, `Tasks.js` 3.16.24, `MailKH.js` 3.14.0, `Workflow.js` mục 8, `Zalo.js` 3.16.25,
`ZaloKH.js` 3.16.25, `ZaloNV.js` 3.16.26, `Setup.js`), không chạy mã, không mở dữ liệu khách.
**Không chép** khóa, token, App ID, OA ID hay địa chỉ nào từ mã cũ: chỗ nào mã cũ ghi cứng giá trị của công ty, tài liệu chỉ ghi
"giá trị mặc định ghi cứng". Ký hiệu: ⚠ = chưa xác minh được từ mã; 🐞 = nghi lỗi hoặc rủi ro của hệ cũ, cần quyết giữ hay sửa
(xem `s07-m3-ke-hoach.md` mục 1). Mã quy tắc (W…, E…, Z…) dùng để ADR-010 và kế hoạch trích lại.

Thiết kế mới: `adr/ADR-010-tich-hop-email-zalo-web.md`. Kế hoạch và quyết định cần chốt: `s07-m3-ke-hoach.md`.

## 0. Tổng quan

```text
Website WordPress (plugin "DNL Connector") ──POST {ts,payload,sig}──► Web.js:doPost ─► web_handle_ ─► ping | lead | track
                                                                         ├─ k:'api'   ─► Api.js:api (bản "web nhanh")
                                                                         └─ k:'shell' ─► Bosung.js:wn_shell_
Nghiệp vụ (việc, báo cáo, gia hạn, nhắc nợ…) ─► sendMail_ (nội bộ, qua mẫu mnb_send_) ─► MailApp
                                             └► zl_notify_ → zlkh_notify_ (gửi khách) ─► Zalo tư vấn │ ZNS │ Email (ngay hoặc gộp)
tb_push_ (thông báo trong app) ─► zlnv_onPush_ ─► ZaloHangDoi ─► zlnv_deliver_ (Zalo nhân viên, không được thì email)
Trigger 10 phút zaloDongBo ─► zl_sync_ (polling tin khách nhắn OA) + zlnv_tick_ + zlkh_tick_
Tác vụ 06:00 chayHangNgay ─► bước 'zalo' (làm mới token + giữ kết nối), 'emailKhach' (mk_daily_), 'email' (task_dailyDigest_)
```

Số dòng (2026-11-27, `schema-legacy.md`): `ZaloLog` 667, `TraoDoi` 9, `CV_EmailKH` 5, `NV_Zalo` **0**, `ZaloHangDoi` **0**,
`KH_ThuGop` **0**, `LienHe` 131, `KH_LienHe` 20, `KhachHang` 151, `NguoiDung` 18, `ThongBao` 655.
Suy ra: **Zalo gửi khách đang được dùng**; Zalo cho nhân viên và email gộp cho khách **chưa ai dùng**; email theo công việc dùng rất ít.
Plugin WordPress: S33 (2026-12-15) xác minh **một phần** V9 từ website: plugin đang bật và trỏ vào Apps Script, nhưng còn gửi lead thật hay không **chưa biết** (mã không lưu số lead theo nguồn ngoài `CoHoi.NguonKhach='Website'`). Ngoài plugin còn hai UX Block "Dự toán" gọi thẳng một Apps Script riêng từ trình duyệt (không chữ ký) và ba chỗ nhúng Google Form; xem `s07-m3-ke-hoach.md` Q23, Q24.

## 1. Website WordPress – plugin "DNL Connector" (`Web.js`)

### 1.1 Giao thức

| #   | Quy tắc                                                                                                                                                                                                                                   | Nguồn                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| W1  | Website POST tới **URL web app của Apps Script** (cùng URL với `doGet`), thân là JSON `{ ts, payload, sig }`. `payload` là **chuỗi** JSON `{ action, … }`; `ts` là giây Unix                                                                 | `Web.js` chú thích đầu file, `doPost` |
| W2  | `sig = HMAC-SHA256(ts + '.' + payload, KhoaWeb)`, mã hóa **hex chữ thường**; so sánh với `String(b.sig).toLowerCase()`. Khóa là chuỗi UTF-8                                                                                                 | `web_hmac_`, `web_handle_`    |
| W3  | Thứ tự kiểm: có khóa (`WebKhoa`) → kết nối đang bật (`WebBat='Có'`) → `|now − ts| ≤ 600` giây → chữ ký → chống gửi lặp → `JSON.parse(payload)`                                                                                              | `web_handle_`                 |
| W4  | Chống gửi lặp: khóa cache `wn_` + 48 ký tự đầu của `sig`, giữ **900 giây**; gặp lại → lỗi "Yêu cầu bị gửi lặp." Khóa được ghi **trước** khi xử lý, nên yêu cầu lỗi giữa chừng cũng không gửi lại nguyên văn được (plugin phải ký lại với `ts` mới) | `web_handle_`                 |
| W5  | Phản hồi **luôn HTTP 200** (Apps Script `ContentService`), thân `{ ok: true, data }` hoặc `{ ok: false, error: '<thông điệp tiếng Việt>' }`. Mọi lỗi (sai khóa, hết hạn, thiếu dữ liệu) đi qua `error`                                           | `doPost`                      |
| W6  | Lần gọi cuối được ghi vào `WEB_LAST` (Script Properties) để màn hình Cài đặt hiện "lần cuối"                                                                                                                                              | `web_handle_`, `web_cfg_`     |
| W7  | Action không thuộc `ping`, `lead`, `track` → lỗi "Thao tác không hỗ trợ"                                                                                                                                                                  | `web_handle_`                 |
| W8  | `ping` trả `{ ten (TenCongTy), phienBan (APP_VERSION), choNhung, url }`                                                                                                                                                                   | `web_handle_`                 |
| W9  | `lead` chạy trong khóa ghi chung (`withLock_`); `track` chỉ đọc                                                                                                                                                                           | `web_handle_`                 |

### 1.2 Cấu hình (`CH_DanhMuc`, nhóm `CaiDat`)

| #   | Quy tắc                                                                                                                                                                       | Nguồn                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| W10 | `WebKhoa` = 64 ký tự hex (hai UUID bỏ gạch). Tạo mới ghi đè khóa cũ ngay → plugin phải dán lại khóa, **không có giai đoạn hai khóa**                                              | `web_keyNew_`            |
| W11 | 🐞 `web_cfg_` trả **nguyên khóa** (`khoa`) về trình duyệt cho người có `CAIDAT` (rủi ro #6 của `legacy-map.md`). Khóa còn nằm dạng chữ trong Sheet `CH_DanhMuc`                   | `web_cfg_`               |
| W12 | `WebNguoiNhan`: nhân viên nhận lead; phải là nhân viên (`isStaff_`). Không đặt hoặc bị khóa → **Admin đầu tiên** còn hoạt động                                                   | `web_cfgSave_`, `web_nguoiNhan_` |
| W13 | `WebChoNhung` (mặc định `Không`, tạo khóa lần đầu thì bật `Có`): cho phép `doGet?embed=1` hiển thị cổng khách trong iframe (`XFrameOptionsMode.ALLOWALL`)                        | `web_embedOk_`, `Api.js:doGet` (dòng 13) |
| W14 | `WebTenMien` chỉ để hiển thị; **không dùng để kiểm nguồn gọi**                                                                                                                 | `web_cfgSave_`           |
| W15 | Màn hình Cài đặt đếm lead website 30 ngày và tổng: `CoHoi` có `NguonKhach='Website'` và `NguoiTao='WEBSITE'`                                                                     | `web_cfg_`               |

### 1.3 `lead` – khách để lại thông tin trên website

Tham số `p`: `{ ref, nguon, ten, sdt, email, congTy, dichVu, noiDung, giaTri, trang, sanPham: [{ten, sl, gia}], ip }`.

| #   | Quy tắc                                                                                                                                                                                                                   | Nguồn                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| W20 | Mọi chuỗi qua `web_clip_`: bỏ ký tự điều khiển, `trim`, cắt độ dài (ref 80, tên 100, sdt 40, email 120, công ty 150, dịch vụ 400, lời nhắn 1500, trang 200, tên sản phẩm 120, nguồn 40/60)                                    | `web_clip_`, `web_lead_` |
| W21 | **Chống trùng theo `ref`**: nếu có `ref`, tìm `CoHoi` có `GhiChu` chứa `[WEB:<ref>]` → trả `{ maCH, maLH, trung: true }`, không tạo gì                                                                                       | `web_lead_`              |
| W22 | SĐT chỉ giữ khi `phoneKey_` nhận ra; email phải khớp `^[^@\s]+@[^@\s]+\.[^@\s]{2,}$` (chữ thường). Thiếu cả hai → lỗi "Khách chưa để lại số điện thoại hoặc email hợp lệ."                                                     | `web_lead_`              |
| W23 | Người liên hệ: tìm theo SĐT (`lh_byPhone_`), rồi theo email (trong danh sách email cách nhau `,;` hoặc khoảng trắng). Có thì chỉ **bổ sung** email/SĐT còn trống; không có thì tạo `LienHe` (người phụ trách = người nhận lead, ghi chú "Từ website (nguồn)") | `web_lead_`              |
| W24 | Đoán dịch vụ (`web_matchDV_`): ghép chuỗi `dichVu` (tách `,;`) + tên tối đa 20 sản phẩm; so với `CH_DichVu` đang kích hoạt. Trùng mã `MaDV` → chọn luôn; không thì so từ (bỏ dấu `ux_norm_`, thay từ đồng nghĩa `WEB_DONG_NGHIA`, bỏ từ dừng `WEB_TU_BO`, bỏ dấu phân cách nghìn); cần ≥ 2 từ chung khi chuỗi có > 1 từ, tỉ lệ trùng ≥ 0,6, chọn điểm cao nhất | `web_tokens_`, `web_matchDV_` |
| W25 | Khách hàng gắn kèm: `KhachHang` có `MaLH` của người liên hệ và trạng thái khác `Ngừng`, `Đã thanh lý` (lấy dòng đầu)                                                                                                     | `web_lead_`              |
| W26 | Giá trị dự kiến: `giaTri` nếu > 0, không thì tổng `DonGia` của các dịch vụ đoán được                                                                                                                                     | `web_lead_`              |
| W27 | Tạo `CoHoi`: tên = tên các dịch vụ nối " + " (hoặc dịch vụ khách gõ / sản phẩm đầu / "Khách hỏi từ website") + " – " + tên DN (khách cũ) hoặc công ty khách gõ hoặc tên người liên hệ; `GiaiDoan='Mới'`, `NguonKhach='Website'`, `NgayHenTiep` = hôm nay, `NguoiTao='WEBSITE'`, `MaNGT` lấy từ người liên hệ; `GhiChu` nhiều dòng (nguồn, dịch vụ, sản phẩm × số lượng (giá), doanh nghiệp, lời nhắn, trang, thẻ `[WEB:ref]`) | `web_lead_`              |
| W28 | Ghi hoạt động cơ hội "Ghi chú – Khách gửi từ website (nguồn)" và nhật ký `NhatKy`, actor là `WEB_SYS`                                                                                                                       | `web_lead_`              |
| W29 | Báo người nhận lead **bằng email** (nếu có email): tiêu đề "Khách mới từ website: <tên>", thân gồm SĐT, email, ghi chú (bỏ thẻ ref), mã cơ hội và link mở app. **Không** tạo thông báo trong app                                | `web_lead_`              |
| W30 | Trả `{ maCH, maLH, trung: false, nguoiNhan: <họ tên> }`                                                                                                                                                                   | `web_lead_`              |
| W31 | 🐞 Actor `WEB_SYS = { MaND:'WEBSITE', VaiTro:'Admin' }` – user hệ thống giả quyền Admin (rủi ro #4)                                                                                                                         | `Web.js:14`              |
| W32 | 🐞 Chống trùng `ref` quét toàn bộ `CoHoi.GhiChu` bằng chuỗi con: chậm và vỡ nếu ai sửa ghi chú                                                                                                                              | `web_lead_`              |

### 1.4 `track` – khách tra cứu tiến độ hồ sơ

Tham số `p`: `{ ma, sdt, ip }`.

| #   | Quy tắc                                                                                                                                                                                                                   | Nguồn       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| W40 | `ma` viết hoa, bỏ khoảng trắng; cần ≥ 4 ký tự và `sdt` hợp lệ (`phoneKey_`)                                                                                                                                              | `web_track_` |
| W41 | Giới hạn: theo IP (`p.ip`, chỉ giữ ký tự hex `.` `:`) **20 lần sai / 15 phút**; theo mã **6 lần sai / 15 phút**. Đạt ngưỡng → lỗi "tra cứu sai quá nhiều lần". Tra đúng thì xóa bộ đếm theo mã (bộ đếm IP giữ nguyên). 🐞 Không có `ip` thì chỉ còn giới hạn theo mã | `web_track_` |
| W42 | Nhận dạng: tiền tố `DA` → dự án, `DH` → đơn hàng, `BC` → báo cáo; bản ghi `Hủy` coi như không thấy. Không có tiền tố → coi là MST (giữ số và `-`, cần ≥ 9 ký tự)                                                         | `web_track_` |
| W43 | SĐT phải trùng (`phoneKey_`) một trong: `KhachHang.SDT`, SĐT của người liên hệ chính, và với đơn hàng thêm `SDTNhan`; mỗi ô có thể chứa nhiều số cách `,;/`. Sai → **một thông điệp chung** `WEB_LOI_TRACK` (không lộ là sai mã hay sai SĐT) | `web_track_` |
| W44 | Kết quả theo mã: dự án → 1 mục (tiến độ %, các bước = việc không hủy sắp theo hạn, quá hạn, người quản lý và SĐT); đơn hàng → đơn + các dự án của đơn; báo cáo → 1 mục (trạng thái rút gọn theo `BC_VISIBLE_KH`, số file); MST → tối đa 5 dự án (đang chạy hoặc kết thúc ≤ 30 ngày) + 5 đơn gần nhất | `web_daItem_`, `web_dhItem_`, `web_bcItem_` |
| W45 | Tên khách bị che (`web_mask_`: hai từ cuối chỉ giữ chữ đầu + `***`); trả thêm liên hệ NV pháp lý (hoặc NV phụ trách, hoặc SĐT công ty) và link cổng khách                                                                   | `web_mask_`, `web_track_` |
| W46 | 🐞 Kết quả lộ họ tên và **SĐT nhân viên**, tên các bước việc nội bộ, số tiền còn nợ của đơn – cho bất kỳ ai biết mã + SĐT                                                                                                     | `web_dhItem_`, `web_daItem_` |

### 1.5 "Web nhanh" và nhúng

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| W50 | `doPost` với `k:'api'` chuyển nguyên `api(token, action, params)` – **toàn bộ API** của app qua POST, cho giao diện đặt ở hosting riêng (`DiaChiAppNhanh`)                                                                | `Web.js:doPost`, `Bosung.js:wn_shell_` |
| W51 | `k:'shell'` trả `{ execUrl, diaChi, ten, ver }` để trang vỏ biết gọi đâu                                                                                                                                                  | `Bosung.js:wn_shell_`       |
| W52 | Hệ mới đã có web riêng (`apps/web`) và API REST: hai nhánh này **không còn lý do tồn tại**                                                                                                                                 | –                           |

## 2. Email

### 2.1 Cổng gửi chung `sendMail_` (thư nội bộ)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| E1  | Chỉ dùng `MailApp` (hạn mức ngày của tài khoản Google chủ script; ⚠ loại tài khoản chưa xác minh – V8)                                                                                                                     | `Tasks.js:sendMail_`     |
| E2  | **Dự trữ hạn mức** `EmailDuTru` (mặc định 30): khi số thư còn lại trong ngày ≤ dự trữ thì `sendMail_` **không gửi** thư nội bộ (trả `false`, đếm `_MAIL_SKIP`); dự trữ để dành cho thư gửi khách (duyệt báo cáo, gia hạn) | `Tasks.js:sendMail_`, `Setup.js:308` |
| E3  | Hạn mức đọc một lần mỗi lượt chạy (`_MEMO._MAIL_LEFT`) rồi tự trừ                                                                                                                                                         | `Tasks.js:sendMail_`     |
| E4  | Thư dựng theo mẫu "Mẫu email thông báo" (`mnb_send_`): ba kiểu (hiện đại / gọn / văn bản thuần); tự đoán loại thông báo từ tiêu đề (`MNB_LOAI`: việc, hạn việc, tổng hợp việc, quy trình, nhắc tên, đề xuất, KPI, báo cáo, dự án…); từng loại bật/tắt, sửa tiêu đề, lời dẫn, chữ trên nút; loại bị tắt → không gửi | `Workflow.js:mnb_send_`, `mnb_guess_`, `mnb_build_` |
| E5  | Mẫu hỏng → gửi dạng văn bản thuần `[TenVietTat] <tiêu đề>` + chữ ký `APP_NAME`                                                                                                                                            | `Tasks.js:sendMail_`     |
| E6  | Mọi lỗi bị nuốt (trả `false`), không ghi nhật ký, không thử lại                                                                                                                                                           | `Tasks.js:sendMail_`     |

Nơi gọi `sendMail_` (thư cho nhân viên): giao việc / phối hợp / theo dõi (`Tasks.js:task_save_` dòng 423–432), tổng hợp việc hằng ngày
(`Tasks.js:task_dailyDigest_`), thông báo trong app có cờ email (`Workflow.js:tb_push_`), nhắc hẹn cơ hội (`Leads.js:ch_daily_`), hạn dự án
(`Projects.js` dòng 279, 303), báo cáo (`Reports.js` dòng 65, 187), gia hạn (`Sales.js:gh_daily_`), bàn giao (`StaffOps.js:bgnv_transfer_`),
báo cáo công việc (`StaffOps.js` dòng 188, 251), nhà cung cấp (`Supplier.js` dòng 187, 195), lead website (W29), tin Zalo khách mới
(Z46), chat của khách (`Chat.js` dòng 94), mở dịch vụ kế toán từ cổng (`Portal.js` dòng 111).
Hệ mới đã thay phần lớn bằng **thông báo trong app + push** (`common/thong-bao.ts`, S6i); `api-mapping.md` ghi `ch_daily_` → "thông báo trong app, không email".

### 2.2 Thư gửi khách gọi `MailApp` trực tiếp (không qua dự trữ E2 trừ khi ghi rõ)

| #   | Thư                                                                                         | Nguồn                         | Kiểm hạn mức                     |
| --- | ------------------------------------------------------------------------------------------- | ----------------------------- | -------------------------------- |
| E10 | Đề nghị khách duyệt báo cáo; gửi kết quả nộp                                                | `Reports.js:bc_sendKH_`, `bc_sendResult_` | không                    |
| E11 | Gửi chứng từ / tài liệu (đính kèm PDF)                                                      | `StaffOps.js:doc_send_`       | không                            |
| E12 | Gửi giới thiệu tài liệu kèm file upload                                                     | `Sales.js:gtd_send_`          | không                            |
| E13 | Thư gia hạn dịch vụ (gửi tay, hàng loạt, tự động theo mốc)                                  | `Sales.js:gh_sendMail_`, `gh_daily_` | có (đọc quota, dừng khi hết) |
| E14 | Cảm ơn & thông báo hoa hồng cho người giới thiệu                                            | `Sales.js:hh_thankMail_`      | không                            |
| E15 | Nhắc nợ tự động 7/15/30 ngày                                                                | `Finance.js:fin_nnDaily_`     | có (`EmailDuTru`) – **đã viết lại** ở S7-CN (`nhac-no.service.ts`) |
| E16 | Khảo sát hài lòng                                                                           | `Manage.js:ks_daily_`         | có (`EmailDuTru`)                |
| E17 | Tin nhắn chat gửi khách (khi khách không dùng Zalo)                                         | `Chat.js:chat_send_`          | không                            |
| E18 | Thông báo theo bảng kênh Zalo (mục 4.3)                                                     | `ZaloKH.js:zlkh_notify_`      | có, trừ loại tin "gấp"           |
| E19 | Email theo công việc (mục 2.3)                                                              | `MailKH.js:mk_sendCore_`      | tự động: có (`EmailCV_GiuLai`)   |
| E20 | Cảnh báo Admin khi tác vụ hằng ngày lỗi                                                      | `Setup.js:daily_alert_`       | dừng khi còn < 3                 |

Quy ước chung của thư gửi khách: người gửi hiển thị `TenCongTy`; tiêu đề `[TenVietTat] …`; **`replyTo` là email của nhân viên** phụ trách
hoặc người bấm gửi (khi có `@`), dự phòng `EmailCongTy`. Thân HTML tự dựng, chuỗi đã `esc_`.

### 2.3 Email gửi khách theo công việc (`MailKH.js`)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| E30 | Cấu hình theo **mẫu công việc** (`CH_MauCongViec`): `EmailKH` ∈ `Không` / `Nhân viên gửi` / `Tự động`; `EmailNgayGui` (ngày trong tháng tự gửi; trống = ngay khi sinh việc); `EmailTieuDe`, `EmailNoiDung` có biến `{{…}}` | chú thích đầu file            |
| E31 | Biến mẫu: `MK_VARS` (tên khách, MST, người đại diện, tên việc, kỳ, tháng, hạn, checklist còn lại, chứng từ chưa nhận, NV phụ trách và SĐT/email, công ty, link cổng khách, lần gửi, các biến "thông báo nộp" thuế/BHXH). Dòng `?{{Bien}} …` chỉ in khi biến có dữ liệu; `[…]` trong dòng điều kiện; dòng `- ` thành gạch đầu dòng | `MK_VARS`, `mk_fill_`, `mk_html_` |
| E32 | **Chống gửi trùng**: đếm thư đã gửi cho cùng khách + cùng mẫu việc (`MaKH|MaMau`; việc không có mẫu thì theo `MaCV`) trong **tháng dương lịch hiện tại** (bảng `CV_EmailKH`)                                                | `mk_key_`, `mk_logs_`, `mk_rule_` |
| E33 | Tự động chỉ gửi **lần 1** trong tháng; đã gửi rồi → bỏ qua                                                                                                                                                                | `mk_sendCore_`                |
| E34 | Gửi tay lần 2+ phải xác nhận (`xacNhan`); gửi lại khi chưa đủ `EmailCV_CachNgay` (3) ngày → cảnh báo mạnh; đạt `EmailCV_ToiDaThang` (3) → **chặn**, trừ Quản lý/Admin được xác nhận vượt. Lần ≥ 2: tiêu đề thêm "Nhắc lại (lần N): " | `mk_rule_`, `mk_status_`      |
| E35 | Người nhận mặc định `kh_mailTo_(kh)`; kiểm hợp lệ (`ux_validContact_`); tiêu đề và nội dung bắt buộc; `replyTo` = người gửi → NV thực hiện/phụ trách → `EmailCongTy`                                                       | `mk_sendCore_`                |
| E36 | **Mọi lần gửi ghi `CV_EmailKH`** (việc, khách, mẫu, tháng, lần, thời điểm, người gửi hoặc `TỰ ĐỘNG`, kiểu `Thủ công`/`Hàng loạt`/`Tự động`, gửi tới, tiêu đề ≤ 250, kết quả `Đã gửi` hoặc `Lỗi: …`), kể cả khi lỗi        | `mk_sendCore_`                |
| E37 | Gửi hàng loạt: tối đa **50** việc mỗi lần bấm, cần `CV_SUA`; lỗi "hạn mức" thì dừng phần còn lại                                                                                                                          | `mk_bulkSend_`                |
| E38 | Tự động 06:00 (`mk_daily_`): mẫu `Tự động` có nội dung, việc chưa xong, tạo trong **40 ngày**, đến `EmailNgayGui`; khách phải `Đang hợp tác` và có email; tối đa `EmailCV_TuDongMoiNgay` (40) thư; dừng khi hạn mức ≤ `EmailCV_GiuLai` (20) | `mk_daily_`, `mk_caiDat_`     |
| E39 | Hệ mới: dữ liệu `CV_EmailKH` → `ops.cong_viec_email_kh` và 4 cột `email_kh_*` của mẫu việc chuyển ở S7-M2; API gửi và bước tự động làm ở S63 (tự động tắt mặc định, `EmailCV_TuDong`) | ADR-008, ADR-010 mục 3 |

## 3. Zalo OA – kết nối, token, gọi API (`Zalo.js`, `ZaloNV.js` mục OAuth)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z1  | Bốn API: token `oauth.zaloapp.com/v4/oa/access_token`; thông tin OA và danh sách chat gần đây `openapi.zalo.me/v2.0`; gửi tin tư vấn và chi tiết người dùng `openapi.zalo.me/v3.0`; ZNS `business.openapi.zalo.me/message/template` | `ZALO_API`                    |
| Z2  | Cấu hình không bí mật trong `CH_DanhMuc` (`ZALO_MD`): tên OA, OA ID, App ID, số ngày cửa sổ `ZaloSoNgay` (7, cho phép 1–30), biên an toàn `ZaloAnToanGio` (12, cho phép 0–72), mẫu ZNS + JSON dữ liệu mẫu, `ZaloGiuKetNoi`, `ZaloDongBo`, `ZaloBat` (mặc định `Không`). 🐞 Tên OA và OA ID có **giá trị mặc định ghi cứng** trong mã | `ZALO_MD`, `zl_save_`         |
| Z3  | Bí mật (secret key, access token, refresh token) lưu **mã hóa** bằng `sec_enc_` trong Script Properties; màn hình chỉ hiện 4 ký tự cuối (`zl_mask_`). 🐞 Mã hóa tự chế, mất `SECRET_KEY` là mất (rủi ro #5)                  | `zl_cfg_`, `zl_public_`       |
| Z4  | Nhập tay access token → coi hạn **23 giờ**                                                                                                                                                                                | `zl_save_`                    |
| Z5  | **Kết nối một lần bấm** (OAuth v4 + PKCE): `code_verifier` 64 ký tự, `code_challenge = base64url(SHA-256(verifier))`, `state = 'zl' + 20 ký tự`; lưu tạm `{st, ver, exp: +20 phút, by}`; callback về `doGet?code&state=zl…&oa_id` (hoặc `ZaloCallbackUrl`), kiểm `state` và hạn, **xóa phiên tạm**, đổi `code` lấy token (`grant_type=authorization_code`, header `secret_key`), lưu token trong khóa, ghi OA ID nếu chưa có | `zl_oauthUrl_`, `zl_oauthCallback_` |
| Z6  | **Refresh token chỉ dùng được một lần**: mỗi lần làm mới lưu cả refresh token mới; hạn access = `expires_in` (mặc định 90.000 giây)                                                                                         | `zl_refresh_`                 |
| Z7  | Lấy token: còn hạn > 10 phút → dùng; không thì làm mới **trong khóa**, và trong khóa kiểm lại – tiến trình khác vừa làm mới thì dùng token đó (tránh hai tiến trình cùng tiêu refresh token)                               | `zl_token_`                   |
| Z8  | Gọi API: lỗi thuộc `ZALO_TOKEN_ERR` (−216, −124, −14014, −14011, −14012, −118) → làm mới token (ép) và **thử lại đúng một lần**                                                                                             | `zl_call_`                    |
| Z9  | Làm mới thất bại → ghi `ZaloLog` "Lỗi token" và báo Admin lấy refresh token mới                                                                                                                                           | `zl_refresh_`                 |
| Z10 | Tác vụ 06:00 bước `zalo`: khi Zalo bật, **ép làm mới token** mỗi ngày rồi chạy giữ kết nối                                                                                                                                | `Setup.js:chayHangNgay` (bước `zalo`) |
| Z11 | Mọi lần gửi / nhận / lỗi ghi `ZaloLog` (thời điểm, khách, kênh, uid, tên Zalo, nội dung ≤ 1000, kết quả ≤ 300, mã lỗi, người gửi); lỗi khi ghi bị nuốt                                                                       | `zl_log_`                     |
| Z12 | "Thời điểm hiện tại" theo ngày giả lập nếu bản chạy thử đổi ngày (`today_`)                                                                                                                                               | `zl_now_`                     |
| Z13 | Kiểm tra kết nối: gọi thông tin OA, trả tên + OA ID + hạn token                                                                                                                                                           | `zl_test_`                    |

## 4. Zalo gửi khách (`Zalo.js`, `ZaloKH.js`)

### 4.1 Cửa sổ tương tác

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z20 | Chưa liên kết (`ZaloUID` trống) → `linked=false`. Liên kết nhưng chưa có `ZaloTuongTacCuoi` → đóng                                                                                                                         | `zl_window_`                  |
| Z21 | Hết hạn = `ZaloTuongTacCuoi` (giờ +07:00) + `ZaloSoNgay` ngày. `conGio = floor((hếtHạn − ZaloAnToanGio giờ − now) / 1 giờ)`; **mở khi `conGio > 0`**                                                                         | `zl_window_`                  |
| Z22 | "Tương tác" chỉ tính khi **khách nhắn vào OA** (đồng bộ cập nhật); tin OA gửi đi không mở lại cửa sổ                                                                                                                       | `zl_sync_`, `ZaloNV.js` chú thích |
| Z23 | Gửi tin tư vấn lỗi **không phải lỗi token** → coi cửa sổ đã đóng: xóa `ZaloTuongTacCuoi` của người liên hệ (hoặc khách, liên kết kiểu cũ)                                                                                  | `zl_notify_`, `zlkh_notify_`  |
| Z24 | Trạng thái Zalo của một doanh nghiệp = **tốt nhất** trong các người liên hệ đã liên kết (ưu tiên đang mở và còn nhiều giờ nhất; không ai mở thì tương tác gần nhất), kèm số người đã liên kết / đang mở                      | `zlkh_status_`                |

### 4.2 Người nhận và loại tin

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z30 | Người nhận là **người liên hệ** của doanh nghiệp (`KH_LienHe` + người liên hệ chính `KhachHang.MaLH`), mỗi người có: vai trò/chức danh, kênh (`KenhTin`: trống / `Chỉ Email` / `Chỉ Zalo`), danh sách loại tin riêng (`LoaiTin`), cờ nhận thông báo 🔔 (`NhanTB`) | `zlkh_contacts_`              |
| Z31 | Bảng **loại tin × kênh** `ZLKH_LOAI` (11 loại, sửa được trong Cài đặt): mỗi loại có `zalo` (0/1), `email` (0 / 1 = gửi song song / `loi` = chỉ khi Zalo không gửi được), `zns` (`khong` / `loi`), `gap` (gấp = gửi ngay, không gộp), vai trò nhận mặc định, nhóm (`kh` khách / `dt` đối tác). Loại: duyệt báo cáo, đã nộp, chứng từ thiếu, thanh toán, gia hạn, cập nhật dịch vụ, chat, khác, giới thiệu khách, hoa hồng, đối chiếu | `ZLKH_LOAI`, `zlkh_matrix_`   |
| Z32 | Chọn người nhận (`zlkh_wants_`): có danh sách loại tin riêng → theo danh sách; không thì loại tin có vai trò → người có vai trò khớp (so chuỗi con, chữ thường; "giám đốc" khớp cả "chủ DN", "chủ doanh nghiệp", "đại diện"); **không ai khớp vai trò** → người chính hoặc người 🔔; loại tin không có vai trò → người chính, người 🔔, hoặc khi chỉ có một người | `zlkh_wants_`                 |
| Z33 | Không ai được chọn mà doanh nghiệp có người liên hệ → gửi người chính                                                                                                                                                      | `zlkh_notify_`                |

### 4.3 Thứ tự kênh khi gửi một thông báo (`zlkh_notify_`)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z40 | **(1) Zalo tư vấn** nếu Zalo bật và loại tin có `zalo`: mỗi `ZaloUID` một lần (trùng uid giữa người liên hệ thì gửi một); bỏ người `Chỉ Email` và người đang `ZaloUuTienEmail`; liên kết kiểu cũ (uid trên `KhachHang`) chỉ dùng khi không người liên hệ nào có uid. Cửa sổ đóng → ghi lý do, không gửi. Nội dung = text + `\n` + url, **cắt 2000 ký tự**; có `url` + `nut` → thêm nút `oa.open.url` (tiêu đề ≤ 35 ký tự) | `zlkh_notify_`                |
| Z41 | **(2) ZNS** chỉ khi **không gửi được tin tư vấn nào**, loại tin có `zns='loi'` và đã cấu hình mẫu: SĐT đầu tiên hợp lệ của người nhận → người liên hệ khác → khách; đổi về dạng `84…` (`zl_phone_`: lấy số đầu trong ô, bỏ ký tự không phải số, `0…` → `84…`, ≥ 9 số không có tiền tố → thêm `84`); dữ liệu mẫu = JSON cấu hình thay `{TenKH}`, `{MaKH}`, `{NoiDung}` (≤ 300 ký tự), `{Link}`, `{Ngay}`; `tracking_id = MaKH + '_' + thời điểm` | `zlkh_notify_`, `zl_phone_`   |
| Z42 | **(3) Email**: `email=1` → luôn gửi song song; `email='loi'` → chỉ khi Zalo và ZNS đều không gửi được; người gọi đã tự gửi email (`daEmail`) hoặc `emailFallback=false` → bỏ. Người `Chỉ Email`/ưu tiên email vẫn nhận email khi loại tin không tắt email. Địa chỉ: email hợp lệ của người nhận (bỏ người `Chỉ Zalo` trừ khi Zalo của họ lỗi hoặc chưa liên kết), loại trùng; không có → `kh_mailTo_` | `zlkh_notify_`                |
| Z43 | Email của loại tin **không gấp** + bật gộp → ghi `KH_ThuGop` (mỗi địa chỉ một dòng) để gửi **thư gộp** lúc `ZaloGopGio` (16:00); loại gấp → gửi ngay. Gửi ngay mà hạn mức ≤ `EmailDuTru` và tin không gấp → lỗi "sắp hết hạn mức" | `zlkh_notify_`                |
| Z44 | Kết quả `{ kenh: 'Zalo tư vấn (N người) + ZNS + Email…', ok, loi, zalo }`; `ok` khi có ít nhất một kênh                                                                                                                  | `zlkh_notify_`                |
| Z45 | Thư gộp (`zlkh_digest_`): một lần/ngày sau `ZaloGopGio`; mỗi địa chỉ một thư, nhóm theo doanh nghiệp, liệt kê loại tin + nội dung + link; hết hạn mức (chừa `EmailDuTru`) → đánh dấu "gửi lần gộp sau". `KH_ThuGop` **0 dòng** | `zlkh_digest_`                |
| Z46 | Khách nhắn Zalo mới → thông báo trong app cho NV phụ trách (chống lặp 10 phút/khách); NV chưa liên kết Zalo nhân viên → thêm email                                                                                         | `zl_sync_` (cuối hàm)         |

### 4.4 Giữ kết nối (keep-alive)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z50 | Chỉ khi `ZaloGiuKetNoi='Có'`. Khách `Đang hợp tác` có **việc cần phản hồi**: chứng từ `Chưa nhận`/`Thiếu`; báo cáo `Chờ KH duyệt`; công nợ còn lại > 0 có hạn ≤ hôm nay + 3 ngày                                                | `zlkh_keepAlive_`             |
| Z51 | Gom theo **người nhận (uid)**: một tin cho mọi doanh nghiệp người đó phụ trách. Chỉ gửi **08:00–20:00** (`ZaloKhGioTu`, `ZaloKhGioDen`); tối đa **1 tin/ngày/người**                                                         | `zlkh_keepAlive_`             |
| Z52 | Người liên hệ: tuổi cửa sổ ≥ 4 / 5 / 6 ngày → mốc 1 / 2 / 3; gửi khi số tin chưa phản hồi `ZaloKhongPH` < mốc. Lời mở đầu theo lần (thông báo / nhắc lại / "tin cuối trong tuần"); kết bằng lời mời trả lời và link app      | `zlkh_keepAlive_`             |
| Z53 | Gửi thành công → `ZaloNhacLuc`, `ZaloKhongPH + 1`; đạt `ZaloUuTienSau` (3) → `ZaloUuTienEmail='Có'` (ngừng Zalo, dùng email). Khách nhắn lại OA → đồng bộ đặt lại `ZaloKhongPH=0`, bỏ ưu tiên email                        | `zlkh_keepAlive_`, `zlkh_onMsg_` |
| Z54 | Liên kết kiểu cũ (uid trên `KhachHang`): một tin khi cửa sổ còn ≤ 30 giờ, một lần mỗi cửa sổ (`ZaloNhacGiuLuc ≥ ZaloTuongTacCuoi` → thôi)                                                                                  | `zlkh_keepAlive_`, `zl_keepAlive_` |

### 4.5 Liên kết khách ↔ Zalo

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z60 | Mã liên kết 6 số = 4 byte đầu của `HMAC-SHA256('zalo-<loại>:<mã>:<muối>', SECRET_KEY)` mod 10⁶. Người liên hệ `<Tiền tố>-LH-123456` (muối `ZaloMaMoi`, đổi muối = cấp mã mới); đối tác `-DT-`, người giới thiệu `-GT-`; mã cũ theo doanh nghiệp `<Tiền tố> 123456` (`'zalo-link:' + MaKH`) vẫn nhận | `zl_code_`, `zlkh_code_`      |
| Z61 | Tiền tố = `TenVietTat` viết hoa, chỉ giữ chữ và số (mặc định `DNL`). Nhận mã bằng regex không phân biệt hoa thường, cho phép ` - :` xen giữa                                                                                | `zl_prefix_`, `zlkh_onMsg_`   |
| Z62 | Khớp mã → gán `ZaloUID`, tên Zalo, `ZaloTuongTacCuoi` = lúc nhắn; **gỡ uid đó khỏi bản ghi khác cùng loại**; gửi tin xác nhận "Đã liên kết …"; ghi `ZaloLog` "Liên kết" **Hệ mới (S43):** không ghi đè Zalo đã liên kết của người liên hệ; phải gỡ trước. | `zlkh_onMsg_`, `zl_sync_`     |
| Z63 | Nhân viên gán tay (`TD_GUI`, kiểm phạm vi khách): uid 6–25 chữ số; uid đã gắn khách khác → yêu cầu xác nhận (một Zalo có thể nhận tin của nhiều doanh nghiệp); chuyển các tin "chưa liên kết" của uid vào `TraoDoi` của khách **Hệ mới (S43):** uid đang thuộc khách ngoài phạm vi người gán thì từ chối. (S67) Người liên hệ đích có khách ngoài phạm vi thì từ chối; xem mã, đổi mã, gỡ cũng vậy. | `zl_link_`, `zlkh_assign_`    |
| Z64 | 🐞 **Không giới hạn số lần thử mã**: ai cũng có thể nhắn mã ngẫu nhiên vào OA; xác suất trúng một người liên hệ bất kỳ ≈ số người liên hệ / 10⁶ mỗi lần thử, trúng là nhận thông báo (có số tiền nợ) của doanh nghiệp đó | `zlkh_onMsg_`                 |
| Z65 | Mã phụ thuộc `SECRET_KEY`: hệ mới không có khóa này (D12 đổi khóa) → **mọi mã chưa dùng sẽ đổi**; uid đã liên kết thì đã chuyển (`migration-mapping.md` 4.5, 4.6)                                                          | `zl_code_`                    |

### 4.6 Đồng bộ tin khách nhắn OA (polling)

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z70 | Trigger **10 phút** `zaloDongBo` (khi bật Zalo và `ZaloDongBo='Có'`), chạy trong khóa ghi; cài lại trigger mỗi lần lưu cấu hình                                                                                           | `zaloDongBo`, `zl_trigger_`   |
| Z71 | Đọc `listrecentchat` tối đa **10 trang × 10 tin**, dừng khi gặp tin ≤ `ZALO_LAST_SYNC`. 🐞 Hơn 100 tin trong một chu kỳ thì mất tin; chỉ thấy tin cuối của mỗi hội thoại (⚠ theo ngữ nghĩa API "recent chat")                  | `zl_sync_`                    |
| Z72 | Xử lý từ cũ đến mới; bỏ tin của OA (`src='0'` hoặc `from_id` = OA ID). Thứ tự: mã nhân viên (`zlnv_onMsg_`) → mã người liên hệ/đối tác (`zlkh_onMsg_`) → mã doanh nghiệp kiểu cũ → tin thường                                | `zl_sync_`                    |
| Z73 | Tin không phải chữ → thêm nhãn `[Ảnh/File/Sticker/Liên kết/Ghi âm/GIF gửi qua Zalo]` + url                                                                                                                                 | `zl_sync_`                    |
| Z74 | Uid đã liên kết → ghi `TraoDoi` cho **mỗi** doanh nghiệp của uid (khóa chống trùng `z:<message_id>@<MaKH>`), ghi `ZaloLog` "Nhận", cập nhật `ZaloTuongTacCuoi` lớn nhất. Uid chưa liên kết → `ZaloLog` "Nhận (chưa liên kết)" (chống trùng theo nội dung + thời điểm + uid) cho nhân viên gán | `zl_sync_`, `zl_unlinked_`    |
| Z75 | Cuối lượt: lưu `ZALO_LAST_SYNC` = thời điểm tin mới nhất; chạy thêm `zlnv_tick_` và `zlkh_tick_` (thư gộp, giữ kết nối)                                                                                                    | `zl_sync_`, `zaloDongBo`      |
| Z76 | D13 (đã duyệt): hệ mới dùng **webhook** thay polling                                                                                                                                                                      | `input/decisions.md`          |

## 5. Zalo cho nhân viên (`ZaloNV.js`) – `NV_Zalo`, `ZaloHangDoi` đều 0 dòng

| #   | Quy tắc                                                                                                                                                                                                                  | Nguồn                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| Z80 | Nhân viên tự liên kết bằng mã `<Tiền tố>-NV-123456`; một uid chỉ gắn một nhân viên                                                                                                                                        | `zlnv_onMsg_`                 |
| Z81 | Thông báo trong app được phân loại theo **tiêu đề** (regex) thành loại tin Zalo: dự án, việc mới, trả lại, tự nhận việc, khách nhắn Zalo; "Chờ bạn duyệt" để gộp theo giờ                                                     | `zlnv_kind_`                  |
| Z82 | Xếp `ZaloHangDoi`; ngoài giờ yên tĩnh (21:00–07:00) gửi ngay tối đa 4 tin/thao tác, còn lại gửi ở lần đồng bộ 10 phút (60 tin/lượt); quá 2 ngày → bỏ                                                                         | `zlnv_push_`, `zlnv_flush_`   |
| Z83 | Gửi: có uid và cửa sổ mở → Zalo (nút mở app `?go=<link>`); không thì email (nếu thông báo gốc chưa gửi email)                                                                                                             | `zlnv_deliver_`               |
| Z84 | Tin gộp theo giờ: việc quá hạn / đến hạn / ngày mai (`ZaloNV_HanGio`), việc chờ duyệt (`ZaloNV_DuyetGio`), chạy trong 3 giờ sau mốc, một lần/ngày/mốc                                                                       | `zlnv_slotsDue_`, `zlnv_digest_` |
| Z85 | Giữ kết nối nhân viên: không nhắn OA `ZaloNV_GiuNgay` (5) ngày → nhắc Zalo tối đa `ZaloNV_GiuLan` (3) lần (1/ngày) → email, CC quản lý trực tiếp                                                                            | `zlnv_keep_`, `zlnv_mail_`    |
| Z86 | Hệ mới đã có **push mobile** (S6i) cho cùng mục đích                                                                                                                                                                       | `notifications/push-sender.service.ts` |

## 6. Trong tác vụ hằng ngày và trigger

| Bước / trigger                | Việc                                                      | Nguồn                                    | Hệ mới                                    |
| ----------------------------- | --------------------------------------------------------- | ---------------------------------------- | ----------------------------------------- |
| `chayHangNgay` bước `zalo`    | Ép làm mới token, giữ kết nối khách                       | `Setup.js:chayHangNgay`                  | chưa có (lát e của S7-M3)                 |
| bước `emailKhach`             | `mk_daily_` (E38)                                         | `Setup.js:chayHangNgay`                  | chưa có (lát f)                           |
| bước `email`                  | `task_dailyDigest_` – tổng hợp việc cho nhân viên         | `Setup.js:chayHangNgay`                  | thay bằng thông báo trong app (quyết Q5)  |
| bước nhắc nợ                  | `fin_nnDaily_` (E15)                                      | `Finance.js:fin_nnDaily_`                | **đã có** `nhac_no`, chờ cổng SMTP        |
| `daily_alert_`                | Email Admin khi bước lỗi                                  | `Setup.js:daily_alert_`                  | Sentry (S6c)                              |
| `zaloDongBo` 10 phút          | Polling + hàng đợi nhân viên + thư gộp + giữ kết nối      | `Zalo.js:zaloDongBo`                     | webhook + vòng nền trong API (ADR-010)    |

## 7. Rủi ro và lỗi của hệ cũ trong phần tích hợp

| #   | Rủi ro                                                                                               | Nguồn                       | Hệ mới (ADR-010)                                             |
| --- | ---------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------ |
| R1  | Khóa HMAC website trả về trình duyệt, lưu dạng chữ trong Sheet                                       | W11                         | Khóa chỉ ở biến môi trường, không có API đọc                 |
| R2  | So chữ ký bằng `!==` (không hằng thời gian)                                                           | `web_handle_`               | `timingSafeEqual`                                            |
| R3  | Actor website và job là "Admin giả"                                                                   | W31                         | `defineSystemActor('web-connector', [quyền tối thiểu])`      |
| R4  | `track` lộ SĐT nhân viên, bước nội bộ, số tiền nợ; giới hạn IP phụ thuộc plugin gửi `ip`              | W41, W46                    | Quyết Q8                                                     |
| R5  | Token Zalo mã hóa tự chế, phụ thuộc `SECRET_KEY`                                                      | Z3                          | AES-256-GCM, khóa từ biến môi trường                         |
| R6  | Mã liên kết Zalo không giới hạn số lần thử                                                            | Z64                         | Giới hạn theo uid, mã 6 số có hạn dùng                       |
| R7  | Polling bỏ sót khi > 100 tin / 10 phút                                                                | Z71                         | Webhook (D13) + đối soát định kỳ                             |
| R8  | Lỗi gửi email bị nuốt, không thử lại, không nhật ký (trừ MailKH, Zalo)                                | E6                          | Hàng đợi có trạng thái, thử lại, nhật ký                     |
| R9  | Phân loại thông báo theo tiêu đề tiếng Việt (regex) – đổi chữ là hỏng                                 | Z81, E4                     | Loại thông báo là mã (`thong_bao.loai`, loại tin)            |
| R10 | Hai hệ cùng làm mới **một** refresh token Zalo → hệ chậm hơn mất kết nối                             | Z6                          | Quy trình chuyển hẳn Zalo (kế hoạch, lát h)                  |
| R11 | "Web nhanh" mở **toàn bộ API** qua `doPost`                                                           | W50                         | Bỏ                                                           |
| R12 | Không kiểm nguồn gọi website ngoài chữ ký (không ràng tên miền, không IP)                             | W14                         | Giữ (chữ ký là đủ), thêm giới hạn lượt theo IP thật của máy chủ WordPress |

## 8. Câu hỏi còn mở (không trả lời được từ mã)

1. V9: **đã xác minh một phần (S33)**: website là WordPress `mocongty.net`, plugin "DNL Connector" 1.2.0 đang bật và **cho đổi URL đích** (ô "Địa chỉ app"), gọi từ máy chủ qua `admin-ajax.php`; không thấy dấu vết "web nhanh" (không iframe tới Apps Script). Còn mở: plugin còn gửi lead thật không; ai quản trị WordPress; hai UX Block "Dự toán" gọi thẳng Apps Script riêng ghi vào Sheet nào (Q23).
2. V10: mẫu ZNS đã được Zalo duyệt chưa, tên tham số, giá mỗi tin; ai giữ quyền quản trị OA và App trên Zalo for Developers.
3. Số tin Zalo gửi / nhận mỗi ngày (ước từ `ZaloLog` 667 dòng – cần ngày đầu, ngày cuối) để chọn tần suất đối soát.
4. Số email gửi khách mỗi ngày ở ngày cao điểm (nhắc nợ + duyệt báo cáo + gia hạn) để chọn gói SMTP (Resend miễn phí 100 thư/ngày).
5. Có khách nào chỉ nhận tin qua liên kết kiểu cũ theo doanh nghiệp (uid trên `KhachHang`, không có người liên hệ) không – quyết có giữ nhánh này.
