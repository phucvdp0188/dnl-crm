# DNL CRM: phân tích hệ thống Apps Script và kế hoạch xây dựng Web + Mobile

> Phạm vi: chỉ phân tích và lập kế hoạch. Không sửa mã nguồn, không push hay deploy Apps Script, không đọc dữ liệu khách hàng.
> Nguồn: 57 file trong `E:\Home_PC\DNL_CRM_v1` (khoảng 40.000 dòng, `APP_VERSION = 3.16.26`, `Config.js:12`). Google Sheet **chưa được mở**: cấu trúc dữ liệu bên dưới suy ra từ `SCHEMA` trong code.

## Context
DNL CRM là một ứng dụng nội bộ lớn cho công ty dịch vụ kế toán, pháp lý, thuế và đăng ký doanh nghiệp. Ứng dụng chạy trên Google Apps Script, dùng Google Sheets làm cơ sở dữ liệu (78+ bảng). Nó đã chạm các giới hạn của nền tảng:
- mọi lệnh ghi đi qua **một khóa chung** (`Db.js:withLock_`, chờ tối đa 30 giây);
- tác vụ hằng ngày bị giới hạn 6 phút (`Setup.js:chayHangNgay`, ngân sách 300 giây);
- Sheets giới hạn 10 triệu ô;
- phiên đăng nhập lưu trong Script Properties (giới hạn khoảng 500 KB);
- không có app mobile thật, không có PWA hay service worker.

Mục tiêu: xây backend, database và API chung, rồi làm web app và mobile app trên cùng API đó. Chuyển dữ liệu an toàn và thí điểm một luồng CRM hoàn chỉnh với 5 người trước khi mở rộng.

---

## 1. Bản đồ hệ thống hiện tại

### 1.1 Kiến trúc và entry point
| Thành phần | Căn cứ | Ghi chú |
|---|---|---|
| Web app | `appsscript.json` | `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`, V8, múi giờ Asia/Ho_Chi_Minh. Ứng dụng tự xác thực bằng token riêng. |
| `doGet` | `Api.js:doGet`, `page_html_`, `page_build_` | Dựng `Index.html` rồi include khoảng 14 file App*.html, cache HTML 6 giờ. Xử lý thêm `?code&state=zl…` (Zalo OAuth, `ZaloNV.js:zl_oauthCallback_`) và `?embed=1`. |
| `doPost` | `Web.js:doPost` | Ba nhánh: `k:'api'` (toàn bộ API cho "web nhanh" đặt ở hosting riêng), `k:'shell'` (`Bosung.js:wn_shell_`), và WordPress "DNL Connector" (`web_handle_`, ký HMAC-SHA256 + timestamp ±600 giây + chống gửi lặp). |
| Bộ điều phối API | `Api.js:api` → `api0_` → `api_dispatch_` | Client gọi `google.script.run.api(token, action, params)` qua hàm `y()` trong `AppCore.html:82`. Khoảng 230 action, cộng các map `BS_/WF_/KPI_/FIN_/MG_/CKS_/BV_/ZLNV_/ZLKH_ACTIONS`. Kết quả trả về dạng `{ok, data, error, auth}`. |
| Khóa ghi | `Api.js:133`, `API_READONLY` + các `*_READONLY` | Action không có trong danh sách readonly sẽ chạy trong `withLock_`. |
| Lớp DB | `Db.js` (`db_all_`, `db_insert_`, `db_update_`, `db_nextIds_`, `cache_bump_`, `log_`) | Ánh xạ cột theo tiêu đề. Bộ đếm mã lưu ở `seq_<bảng>` trong Script Properties. Cache ba tầng. Xóa là **xóa cứng**. Nhật ký thay đổi ghi vào `NhatKy`. |
| Schema | `Config.js:SCHEMA` (78 bảng), thêm cột/bảng lúc chạy qua `Bosung.js:bs_ensureCols_` và các hàm `*_ensure_` | Kiểu cột: s, n, d, e, u, k, f, t, j, p… |
| Cài đặt | `CH_DanhMuc` (Nhom=`CaiDat`, `GiaTri="Key=value"`), `Db.js:setting_` | Nhiều hành vi phụ thuộc vào đây. |

### 1.2 Màn hình (SPA trong `AppCore.html`, router hash, `window.CRM_EXT`)
- **Nhân viên** (`AppCore.html`): dashboard, customers/customer (360), tasks, records, ct-nhan, reports, chat, staffrep, debts, contracts, handover, users, backup, settings, me.
- **Màn hình do module thêm vào**:
  - AppProjects: leads (kanban), contacts, projects
  - AppSales: sales, orders, renewals, partners, referrers, cashbook
  - AppManage: pl, surveys, kpikt
  - AppKpi: kpi
  - AppWorkflow: requests, perf, gantt
  - AppBangViec: bangviec, pmkt, lich
  - Health/Help, AppFinance (tab debts: đối chiếu, nhắc nợ, hóa đơn ra, rủi ro), AppDocs (xem và in chứng từ, mẫu văn bản, QR), AppBosung, AppHoso
- **Cổng khách hàng**: kh-docs, kh-reports, kh-chat, kh-contracts, kh-projects (`AppPortal.html`), debts.
- **Cổng nhà cung cấp**: ncc-home, ncc-lines, ncc-ref, ncc-debt (`AppSupplier.html`, `Supplier.js:ncc_dispatch_`).
- **Trang công khai theo token, không cần đăng nhập** (`Api.js:105-116`):
  - duyệt báo cáo `?duyet` (`Reports.js:bc_publicDecide_`)
  - báo giá `?bgol` (`Manage.js:qo_publicDecide_`)
  - xác nhận công nợ `?dccn` (`Finance.js:fin_dcPublicDecide_`)
  - khảo sát `?ks`, file đính kèm, ký hồ sơ (`Hoso.js:bhs_publicSigned_`)
- **Mobile hiện tại**: chỉ là giao diện responsive (bottom nav `#bnav`, breakpoint 760px). Không có manifest hay service worker.

### 1.3 Luồng nghiệp vụ chính (có căn cứ)
| # | Nghiệp vụ | File:hàm | Trạng thái |
|---|---|---|---|
| 1 | Lead từ website | `Web.js:web_lead_`, `web_matchDV_` | Tạo LienHe + CoHoi (nguồn Website), báo NV nhận |
| 2 | Cơ hội (pipeline) | `Leads.js:ch_save_`, `ch_stage_`, `ch_activity_`, `ch_daily_` | Mới → Tư vấn → Báo giá → Đàm phán → Thắng / Thua (Thua bắt buộc ghi lý do) |
| 3 | Chuyển thành khách hàng | `Leads.js:ch_convert_` → `Business.js:kh_save_` (tạo thư mục Drive) | Chặn trùng MST |
| 4 | Báo giá | `Business.js:quote_save_`, `quote_price_`; `Manage.js:qo_send_`, `qo_decideCore_` | Nháp → Đã gửi → Khách đồng ý / Yêu cầu sửa / Từ chối → Chấp nhận; quá hạn → Hết hiệu lực (`contract_refresh_`) |
| 5 | Chấp nhận báo giá | `Business.js:quote_accept_` → `Links.js:link_orderFromQuote_` → `Sales.js:don_save_` | Tạo KH_DichVu (dịch vụ định kỳ), DonHang (dịch vụ một lần), HopDong **Nháp**, CoHoi = Thắng. Tự chạy khi `BG_TuChuyenDon` bật |
| 6 | Hợp đồng và phụ lục | `Business.js:contract_refresh_`, `PhuLuc.js:pl_*`, `Links.js:link_liquidate_` | Nháp → Hiệu lực (sửa tay, **code không kiểm soát**) → Sắp hết hạn → Hết hạn / Thanh lý |
| 7 | Đơn hàng và thu tiền | `Sales.js:don_save_`, `don_status_`, `don_pay_`, `don_refund_` | Mới / Đang xử lý / Chờ hồ sơ / Đã giao / Hoàn thành / Hủy. Trạng thái thanh toán tính lại từ ThanhToan |
| 8 | Dự án và công việc | `Projects.js:da_fromQuote_`, `da_fromOrder_`, `da_save_`, `da_genTasks_` (mẫu CH_MauDuAn); `Tasks.js:task_save_`; `Workflow.js:wf_onTaskDone_`, `cv_assertUnlocked_` | Dự án: Mới → Đang thực hiện → Chờ khách / Tạm dừng / Hoàn thành / Hủy. Hoàn thành dự án thì tự hoàn thành đơn (`da_onDoneDon_`) |
| 9 | Việc kế toán định kỳ | `Tasks.js:task_generate_` (CH_MauCongViec), `BangViec.js:bv_review_`, `pm_lock_` | Việc: Chưa bắt đầu → Đang làm → Chờ duyệt → Hoàn thành; khóa sổ theo tháng |
| 10 | Báo cáo thuế và duyệt nhiều cấp | `Reports.js:bc_*` (cấp 1/2, khách duyệt bằng link 14 ngày), `CH_QuyTrinhDuyet` | BaoCao + BaoCao_LichSu |
| 11 | Phí định kỳ và công nợ | `Billing.js:calcFee_`, `bestMatch_`, `priceTier_`, `debt_generate_`, `debt_quickPay_` | VAT: `SoTien = DonGia + PhuThu − GiamGia`, `TongTien = SoTien × (1 + VAT)`. `ConLai = TongTien − DaThu − GiamTru` |
| 12 | Công nợ nâng cao | `Finance.js:fin_reconcile_` (đối chiếu), `fin_nnDaily_` (nhắc nợ 7/15/30 ngày), `gh_request_` (gia hạn, ngưỡng 10 triệu / 60 ngày / 2 lần), `rr_scan_` (rủi ro 3/6/12 tháng) | |
| 13 | Đề xuất nội bộ | `Workflow.js:dx_act_`, `dx_finish_` (luồng duyệt QLTT, ROLE, PERM, ND…) | Chờ duyệt → Đã duyệt → Đã chi |
| 14 | Bàn giao | `Handover.js:bgkh_done_` (cho khách), `StaffOps.js:bgnv_transfer_` (nhân viên nghỉ) | |
| 15 | KPI và lương | `Kpi.js:kpi_amounts_`, `l3p_compute_` (lương 3P, thuế TNCN), `Manage.js:kk_compute_` | Rất nhiều công thức hard-code |
| 16 | Chứng từ | `Docs.js:doc_ctx_`, `doc_pick_`, `doc_render_` (mẫu trong CH_MauVanBan) → `StaffOps.js:doc_pdf_` (HTML→PDF) | Mẫu Google Docs cũ ở `Templates.js` |

### 1.4 Phân quyền
- **Vai trò** (`Config.js:ROLES`): Nhân viên, Trưởng nhóm, Quản lý, Admin, Khách hàng, Nhà cung cấp.
- **Quyền chức năng**: `Auth.js:can_` / `need_` tra sheet **CH_PhanQuyen**, mỗi vai trò một cột. Khoảng 45 mã quyền: KH_XEM, CO_HOI, HD_SUA, CN_THU, GIA_NHAP, CAIDAT… Giá trị mặc định nằm trong `PERMISSIONS`. Admin luôn qua; Nhà cung cấp luôn bị chặn và chỉ dùng được `NCC_ACTIONS`.
- **Phạm vi dữ liệu**:
  - `Auth.js:scopeUsers_`: chính mình cộng cấp dưới, đi đệ quy theo `QuanLyTrucTiep`.
  - `scopeCustomers_`: khách có NV_PhuTrach, TruongNhom hoặc NV_PhapLy nằm trong phạm vi trên.
  - `scopeFilterBase_`: lọc theo từng bảng.
  - `TABLE_ACL` (`Config.js:683`) và mảng nghiệp vụ `Mang` (`mang_filter_`).
- **Ẩn cột**: `sanitize_` (`HIDDEN_FOR_CUSTOMER`, `HIDDEN_NO_COST` cho người không có GIA_NHAP).
- **Xác thực**: `Auth.js:auth_login_`. PBKDF2 tự viết 1 khối, 3000 vòng, định dạng `pbkdf2$iter$hex`. Hash SHA-256 cũ tự nâng cấp. Khóa tạm tăng dần từ lần sai thứ 5. Phiên dài 6 giờ, gia hạn trượt, lưu ở `ss_<token>`.

### 1.5 Trigger và tác vụ tự động
| Trigger | Căn cứ | Lịch |
|---|---|---|
| `chayHangNgay` | `Setup.js:76, 87-130` | 06:00 hằng ngày, khoảng 30 bước: sinh việc, công nợ tháng trước, cập nhật hợp đồng, lưu trữ (`Archive.js:luuTruDuLieu`), các loại nhắc, Zalo keep-alive, dọn phiên, email digest, làm nóng cache |
| `khiSheetThayDoi` | `Setup.js:78`, `Db.js:87` | onChange của Sheet, bump phiên bản cache |
| `saoLuuTuDong` | `Backup.js:56` | Hằng ngày lúc `SaoLuu_Gio`: sao chép cả file, giữ lại `SaoLuu_GiuLai` bản |
| `zaloDongBo` | `Zalo.js:77` | 10 phút một lần, khi bật Zalo đồng bộ |
| Menu `onOpen` | `Setup.js:8` | caiDatHeThong, taoDuLieuMau, xem/khôi phục khóa mã hóa |

### 1.6 Tích hợp
- **Zalo OA** (`Zalo.js`, `ZaloKH.js`, `ZaloNV.js`): oauth.zaloapp.com (v4 + PKCE), openapi.zalo.me (tin tư vấn trong 7 ngày, lấy tin bằng polling vì **không có webhook**), business.openapi.zalo.me (ZNS). Thứ tự thử kênh: Zalo → ZNS → email.
- **Email**: chỉ `MailApp`, có dự trữ quota `EmailDuTru` (`Tasks.js:sendMail_`).
- **Drive**: thư mục `CRM_ChungTu` gốc và từng khách (`Business.js:kh_folder_`), `PRIV_FOLDER_ID`, `CRM_SaoLuu`. Chia sẻ theo `ChiaSeFile`.
- **Tra cứu MST**: api.vietqr.io (`TaxData.js:mst_lookup_`).
- **VietQR**: sinh tại chỗ (`Qr.js:vqr_payload_`), không gọi API ngân hàng.
- **Nhập dữ liệu**: XML tờ khai HTKK (`TaxData.js:tk_parse_`), danh sách hóa đơn GDT (`hd_import_`), thông báo C12-TS (`nb_c12Save_`), Excel/PDF phân tích phía client (cdnjs xlsx, pdf.js).
- **Website WordPress**: plugin "DNL Connector" (`Web.js`) và "web nhanh" (`DiaChiAppNhanh`).

### 1.7 Rủi ro trong code hiện tại (cần xử lý khi xây mới)
1. Mật khẩu admin mặc định hard-code (`Setup.js:62`).
2. Zip hồ sơ chia sẻ "anyone with link" (`Hoso.js:bhs_zip_` dòng 221, `Reports.js:bc_zip_`).
3. `Sales.js:don_refund_` thiếu kiểm tra phạm vi khách (`assertCustomer_`).
4. Nâng quyền bằng cách tạo bản sao user với VaiTro=Admin (`Links.js:link_sys_`, `Projects.js:da_onDoneDon_`, `Sales.js:gh_daily_`).
5. Mã hóa tự chế (`Assets.js:sec_enc_`). Mất `SECRET_KEY` thì không giải mã được mật khẩu khách và token Zalo.
6. `web_cfg_` trả khóa HMAC `WebKhoa` về trình duyệt.
7. Hợp đồng chuyển sang Hiệu lực mà không kiểm tra gì.

---

## 2. Cần đối chiếu thêm (⚠ = chưa xác minh)
| # | Hạng mục | Cách xác minh | Ai làm |
|---|---|---|---|
| V1 | ⚠ Bản deploy đang chạy (deployment ID, version, có phải HEAD không) và bản local có trùng bản đang chạy không | Apps Script → Deploy → Manage deployments; so `BUILD_` từng file với `BUILD_REQ` (`Api.js:23`) | Bạn, hoặc phiên sau đọc trang Deployments ở chế độ chỉ xem |
| V2 | ⚠ Trigger đang cài thật: chủ sở hữu, handler, có `zaloDongBo` không | Apps Script → Triggers (chỉ xem) | Bạn hoặc phiên sau |
| V3 | ⚠ Tên **khóa** trong Script Properties (`DB_ID` có trỏ đúng Sheet 1Lpug… không; `ROOT_FOLDER_ID`, số lượng `seq_*`, `ss_*`) | Project Settings → Script properties: chỉ ghi tên khóa, không chép giá trị bí mật | Bạn |
| V4 | ⚠ Tiêu đề thật của từng sheet so với `SCHEMA`: cột thêm lúc chạy, sheet `_LT`, bảng của Bosung | Xuất **chỉ dòng 1** của mọi tab (bạn tự chạy, hoặc tôi xem tên tab và dòng tiêu đề nếu bạn đồng ý), rồi diff với SCHEMA | Phiên P0 |
| V5 | ⚠ Số dòng mỗi bảng (để ước lượng migration và hiệu năng) | Chỉ đếm số dòng, không đọc nội dung | Phiên P0 |
| V6 | ⚠ Ma trận CH_PhanQuyen thật (có thể đã sửa khác mặc định) và cấu hình CH_DanhMuc/CaiDat | Xuất hai bảng cấu hình này (không phải dữ liệu khách) | Bạn duyệt |
| V7 | ⚠ Dữ liệu cấu hình nghiệp vụ: CH_DichVu, CH_BacThang, CH_MauCongViec, CH_MauDuAn, CH_LoaiDeXuat, CH_LienKetQT, CH_MauVanBan, CH_ThuLaoPL, CH_Luong3P | Xuất bảng cấu hình | Bạn duyệt |
| V8 | ⚠ Loại tài khoản Google chủ sở hữu (Workspace hay cá nhân): ảnh hưởng quota email, Drive, quyền chia sẻ | Bạn xác nhận | Bạn |
| V9 | ⚠ Có đang dùng "web nhanh" (`DiaChiAppNhanh`) và plugin WordPress không, hosting ở đâu | Bạn xác nhận | Bạn |
| V10 | ⚠ Cấu hình Zalo OA và mẫu ZNS đã duyệt, App ID, callback URL | Zalo Developers (chỉ xem) | Bạn |
| V11 | ⚠ `SECRET_KEY` đã được sao lưu chưa (cần để chuyển TaiKhoanKH và token Zalo) | Bạn xác nhận | Bạn |
| V12 | ⚠ Cấu trúc thư mục Drive, dung lượng, chế độ `ChiaSeFile` | Health check `hl_check_` (Admin chạy trong app) | Bạn |
| V13 | ⚠ Thói quen dùng thực tế: số user mỗi vai trò, ai dùng điện thoại, khách có đăng nhập cổng không | Phỏng vấn | Bạn |

---

## 3. Kiến trúc đề xuất

### 3.1 Tổng quan
```
 Web (Next.js/React)   Mobile (Expo React Native)   Cổng KH / trang token công khai
            \                    |                         /
             └──── REST API /v1 (OpenAPI 3.1, JWT) ───────┘
                          NestJS (TypeScript, monorepo)
     ┌──────────────┬──────────────┬───────────────┬──────────────┐
   PostgreSQL 16   Redis           Object storage   Hàng đợi job (BullMQ)
   (nguồn dữ liệu  (cache, rate    (S3-compatible;  cron hằng ngày, nhắc,
    chính)          limit, phiên)   giai đoạn đầu   email, Zalo, PDF
                                    giữ link Drive)
     Tích hợp: Zalo OA (adapter), SMTP/SES, VietQR (thư viện nội bộ), api.vietqr.io, Google Drive (đọc file cũ)
```
- **Monorepo** (pnpm + Turborepo):
  - `apps/api` (NestJS), `apps/web` (Next.js App Router), `apps/mobile` (Expo)
  - `packages/contracts`: OpenAPI, sinh type và client TypeScript, dùng chung cho web và mobile
  - `packages/domain`: các quy tắc tính toán chung (phí, VAT, công nợ, KPI), có unit test
  - `packages/ui-tokens`
  - `tools/migrate`: ETL từ hệ thống cũ
- **Port từng hàm nghiệp vụ**: mỗi công thức trong `Billing.js`, `Finance.js`, `Kpi.js` được viết lại thành hàm thuần trong `packages/domain`, kèm **bộ test golden** tạo từ kết quả của hệ thống cũ.

### 3.2 Database (PostgreSQL)
- Chuẩn hóa 78 bảng theo nhóm schema: `crm` (lien_he, co_hoi, co_hoi_hoat_dong, khach_hang, kh_lien_he), `sales` (bao_gia, bao_gia_dong, don_hang, chi_tiet_don, hop_dong, phu_luc), `ops` (du_an, cong_viec, mau_cong_viec, bao_cao…), `fin` (cong_no, thanh_toan, phan_bo_thanh_toan, doi_chieu…), `hr` (kpi, luong), `sys` (nguoi_dung, vai_tro, quyen, cai_dat, nhat_ky, file).
- **Khóa chính** là UUID. Mã nghiệp vụ cũ (MaKH, MaDon…) giữ lại thành cột `code` unique. Sequence tiếp tục từ `seq_<bảng>`.
- **Tách JSON trong cột ra bảng con**: `BaoGia.ChiTiet` thành dòng báo giá, `ThanhToan.DanhSachCN` thành bảng phân bổ, `CongViec.Checklist`, `BaoCao.BoHoSo`, `DeXuat.DuLieu` (giữ JSONB khi cấu trúc thay đổi theo loại).
- **Cột chuẩn**: `created_at/by`, `updated_at/by`, `deleted_at` (soft delete), `version` (khóa lạc quan, thay cho khóa ghi toàn cục).
- **Nhật ký thay đổi**: bảng `audit_log` ghi bằng interceptor, thay cho `NhatKy`.
- **Tiền** dùng `numeric(18,0)` (VND). **Ngày** dùng `date`. **Kỳ** dùng `char(7)` dạng YYYY-MM hoặc kiểu riêng.
- **Bí mật** (TaiKhoanKH.MatKhau, token Zalo): mã hóa AES-256-GCM theo kiểu envelope, khóa nằm trong secret manager. Không mang `sec_enc_` sang.

### 3.3 API chung cho Web và Mobile
- REST theo tài nguyên: `/v1/leads`, `/v1/contacts`, `/v1/customers`, `/v1/quotes`, `/v1/quotes/{id}:accept`, `/v1/orders/{id}/payments`, `/v1/projects`, `/v1/tasks`…
- Mỗi hành động chuyển trạng thái là một endpoint riêng, thay cho `save` chung.
- Phân trang bằng cursor. Lọc và tìm kiếm phía server.
- **Ghi**:
  - header `Idempotency-Key` cho các lệnh tạo và thu tiền, để mobile gửi lại khi mất mạng mà không bị trùng;
  - `If-Match: version` để chống ghi đè.
- **Lỗi** theo RFC 7807, giữ thông báo tiếng Việt.
- **Đồng bộ mobile**: `GET /v1/sync?since=` (cursor theo bảng) cho dữ liệu đọc offline, đặt sau P5.
- **Bảng ánh xạ action cũ sang endpoint mới** đặt trong `docs/api-mapping.md`, ví dụ `leadStage` → `POST /v1/leads/{id}:move-stage`.

### 3.4 Xác thực và phân quyền
- Đăng nhập username + mật khẩu.
  - **Chuyển hash cũ**: viết lại `pbkdf2_` / `hash_` trong Node theo đúng thuật toán để kiểm tra mật khẩu cũ. Lần đăng nhập đúng đầu tiên thì băm lại bằng argon2id, giống cơ chế `ok-upgrade` hiện có.
  - Access JWT 15 phút. Refresh token xoay vòng, lưu trong DB (thu hồi được). Web giữ refresh trong cookie httpOnly; mobile giữ trong SecureStore.
  - Tùy chọn sau: đăng nhập Google Workspace cho nhân viên, OTP Zalo/email cho khách.
- **RBAC**: các bảng `role`, `permission` (giữ nguyên ~45 mã cũ), `role_permission` (chuyển từ CH_PhanQuyen thật).
- **Phạm vi dữ liệu (ABAC)**: một `ScopeService` trả về điều kiện SQL theo vai trò, viết lại từ `scopeUsers_` và `scopeCustomers_`. Cây quản lý (`QuanLyTrucTiep`) truy vấn bằng recursive CTE. Mảng nghiệp vụ và ẩn cột (thay `sanitize_`) làm bằng serializer theo quyền.
- **Cổng khách và nhà cung cấp** dùng chung API, guard theo `actor_type`. Trang công khai dùng token ký, có hạn và chỉ cho một mục đích.
- **Bỏ hẳn** việc "sao chép user thành Admin". Tác vụ hệ thống dùng một `system actor` có quyền rõ ràng.

### 3.5 Lưu file
- Giai đoạn đầu: file cũ **giữ nguyên trên Drive**. Bảng `file` lưu `drive_file_id`, API trả link qua một proxy có kiểm tra quyền.
- File mới lưu vào S3-compatible (ví dụ Cloudflare R2, hoặc MinIO tự host), dùng presigned URL.
- Chuyển file cũ từ Drive sang storage mới là việc của P7, có thể làm sau.

### 3.6 Chuyển dữ liệu từ hệ thống cũ
1. **Extract** (chỉ đọc): một service account có quyền **Viewer** trên một **bản sao** của Sheet, đọc qua Sheets API vào bảng `staging.<sheet>` dạng text thô (gồm cả `_LT`). Chép kèm tên khóa và bộ đếm `seq_*`.
2. **Transform**: theo `docs/migration-mapping.md` (cột cũ → cột mới, chuẩn hóa ngày, số, giữ số 0 đầu ở MST, CCCD, SĐT). Tách JSON. Ghép quan hệ bằng mã cũ, dòng mồ côi đưa vào bảng `migration_issue`.
3. **Load** vào schema mới trong transaction. Chạy idempotent theo `legacy_code`.
4. **Đối soát tự động**:
   - số dòng từng bảng;
   - tổng tiền CongNo, ThanhToan, DonHang theo kỳ và theo khách;
   - chạy lại `calcFee_` / `debt_generate_` (bản port) trên dữ liệu đã chuyển, so với số cũ;
   - mẫu ngẫu nhiên 1% đối chiếu từng trường;
   - kiểm tra quyền: cùng user thì thấy cùng tập khách.
5. **Môi trường**: dev và staging dùng **dữ liệu đã ẩn danh** (script mask tên, SĐT, email, MST). Dữ liệu thật chỉ nạp vào production lúc cutover.
6. **Song song và cutover**: trong pilot, hệ thống cũ vẫn là nguồn chính. Module nào được nghiệm thu thì "đóng băng" bên cũ (khóa quyền ghi bằng CH_PhanQuyen), chạy delta migration, rồi chuyển hẳn. Không đồng bộ hai chiều.

### 3.7 Hạ tầng (đề xuất, cần duyệt)
- VPS hoặc cloud ở VN hay SG (ví dụ Docker Compose trên một VM, hoặc Render/Fly với Postgres managed).
- Backup PostgreSQL: PITR, cộng dump hằng ngày ra storage khác vùng.
- Sentry, log tập trung, uptime check.
- CI: GitHub Actions (lint, test, build, chạy migration lên staging).

---

## 4. Các giai đoạn (theo thứ tự phụ thuộc)

**Luồng CRM thí điểm (5 người)**: Lead hoặc Liên hệ → Cơ hội (kanban, hoạt động, hẹn tiếp) → Báo giá (tính giá từ CH_DichVu, PDF, link khách duyệt) → Chấp nhận (KhachHang + DonHang + HopDong Nháp) → Dự án + Công việc theo mẫu → Thu tiền đơn hàng → Hoàn thành.
**Ngoài phạm vi pilot**: phí định kỳ/bậc thang, công nợ tháng, KPI/lương, báo cáo thuế, Zalo, nhập XML/C12, sao lưu Sheet.

| GĐ | Đầu vào | Việc cần làm | Đầu ra | Kiểm thử | Nghiệm thu |
|---|---|---|---|---|---|
| **P0 Xác minh và chốt phạm vi** (1 tuần) | Mã nguồn này, các mục V1–V13, quyết định ở mục 6 | Chốt tech stack và hosting; diff tiêu đề Sheet với SCHEMA; xuất các bảng cấu hình; ghi ADR; viết `docs/legacy-map.md` (bản sạch của mục 1); chọn 5 người pilot | ADR-001…00n, legacy-map, danh sách V đã xác minh | Review chéo | Bạn ký duyệt các quyết định và phạm vi pilot |
| **P1 Nền tảng** (1–2 tuần) | P0 | Monorepo, CI, Docker dev, NestJS skeleton, Postgres + migration tool (Prisma hoặc Drizzle), auth (login, refresh, đổi mật khẩu, verify hash cũ), RBAC + ScopeService, audit_log, OpenAPI và sinh client | API `/v1/auth`, `/v1/me`, môi trường staging | Unit test hash cũ (dùng vector tạo từ thuật toán `Auth.js`), test quyền theo ma trận, e2e login | Đăng nhập được bằng user staging. Ma trận quyền mặc định qua 100% test |
| **P2 Mô hình dữ liệu và ETL lõi CRM** (2 tuần) | P1, V4–V7 | Schema cho các bảng pilot: NguoiDung, CH_*, LienHe, CoHoi(+HD), KhachHang, KH_LienHe, KH_DichVu, BaoGia, HopDong, DonHang, ChiTietDon, ThanhToan, DuAn, CongViec, CH_MauDuAn. Viết `tools/migrate` (extract từ bản sao, transform, load) và script ẩn danh | DB staging có dữ liệu ẩn danh, báo cáo đối soát | Đối soát số dòng và tổng tiền; test FK; chạy lại 3 lần ra kết quả như nhau | 0 lỗi nghiêm trọng. Lỗi mồ côi < ngưỡng đã thống nhất và có danh sách |
| **P3 API luồng CRM** (2–3 tuần) | P2 | Endpoint leads, contacts, customers, quotes (gồm tính giá, PDF, link công khai), quote accept (trong transaction), orders, payments, projects/tasks (sinh từ mẫu, phụ thuộc bước), notifications (in-app + email). Port `ch_stage_`, `quote_accept_`, `don_save_`, `don_ttStatus_`, `da_genTasks_`, `cv_assertUnlocked_` | OpenAPI v1-pilot **đóng băng** | Unit test domain; integration test từng state machine; test quyền cho mỗi endpoint (đúng và sai phạm vi); test đồng thời (2 người cùng sửa → 409) | Mọi chuyển trạng thái ở bảng 1.3 (#2–#8) có test. Coverage domain ≥ 85% |
| **P4 Web pilot** (2–3 tuần, chạy song song nửa sau P3 trên mock) | Contract P3 | Next.js: đăng nhập, dashboard tối giản, kanban cơ hội, liên hệ, khách 360 (rút gọn), báo giá (soạn, xem PDF, gửi link), đơn hàng và thu tiền, dự án và công việc, thông báo. Trang công khai duyệt báo giá | Web chạy trên staging | Playwright e2e cho toàn luồng; kiểm tra a11y cơ bản; responsive | Kịch bản E2E "Lead → Thu tiền → Hoàn thành" chạy xanh trên staging |
| **P5 Pilot nội bộ 5 người** (2 tuần) | P3, P4 | Đào tạo; dùng dữ liệu staging ẩn danh hoặc khách thử (tùy quyết định D7); thu feedback; sửa lỗi; theo dõi Sentry | Báo cáo pilot, backlog ưu tiên | Kịch bản UAT theo vai trò (NV, TN, QL, Admin, khách) | Không còn lỗi P1/P2 mở. ≥ 80% tác vụ UAT hoàn thành không cần hỗ trợ. 5/5 người đồng ý tiếp tục |
| **P6 Mobile v1** (3–4 tuần; phần A song song từ P3, phần B sau khi API đóng băng) | Contract P3 | **A (song song)**: Expo shell, điều hướng, design tokens, đăng nhập + SecureStore, client sinh từ OpenAPI chạy trên mock (MSW/Prism), màn hình chỉ đọc (danh sách cơ hội, khách, việc của tôi). **B (sau P5)**: ghi dữ liệu (ghi hoạt động, đổi giai đoạn, tick checklist, thu tiền), chụp ảnh chứng từ để upload, push notification (Expo/FCM), cache offline chỉ đọc + hàng đợi ghi có Idempotency-Key | Bản TestFlight / Internal testing | Detox/Maestro e2e cho luồng chính; test mất mạng; thử trên máy Android tầm thấp | 5 người pilot dùng mobile 1 tuần, không có lỗi mất hay trùng dữ liệu |
| **P7 Mở rộng theo module** (lặp, mỗi module 2–4 tuần) | P5 đạt | Thứ tự gợi ý: (1) Phí định kỳ + công nợ + đối chiếu + nhắc nợ (`Billing.js`, `Finance.js`, golden test bắt buộc); (2) Việc định kỳ + Bảng việc + Báo cáo thuế + cổng khách; (3) Tích hợp: Zalo adapter, email, WordPress (giữ nguyên giao thức HMAC của `Web.js` để plugin không phải đổi); (4) Đề xuất, bàn giao, chứng từ đầy đủ; (5) KPI và lương 3P; (6) Nhập XML/C12/hóa đơn, chuyển file Drive | Mỗi module có ADR, mapping, test | Golden test so số cũ và mới trên dữ liệu ẩn danh, cùng kỳ | Lệch số liệu = 0 (hoặc chênh do làm tròn đã được duyệt) |
| **P8 Cutover và tắt hệ thống cũ** | Các module cần thiết đạt | Diễn tập migration đầy đủ trên bản sao thật (2 lần); đóng băng ghi bên cũ; delta migration; DNS; chuyển trigger sang cron mới; Sheet cũ để chỉ đọc 90 ngày | Production | Theo checklist ở mục 5.3 | Đối soát sau cutover qua. Rollback đã diễn tập thành công |

**Phần mobile làm song song được**: shell, điều hướng, UI kit, đăng nhập, client sinh tự động, màn hình chỉ đọc trên mock, cấu hình build/EAS, push token.
**Phần phải chờ API ổn định (sau P3 đóng băng và P5)**: mọi màn hình ghi, state machine, upload file, sync offline, thông báo theo sự kiện.

---

## 5. Chia phiên Claude Code, bàn giao và kiểm thử phát hành

### 5.1 Chia phiên (mỗi phiên một mục tiêu, kết thúc bằng PR và file handover)
| Phiên | Nội dung | Ghi chú |
|---|---|---|
| S0 | P0: legacy-map, diff schema, ADR | Chỉ đọc |
| S1 | Monorepo + CI + Docker | |
| S2 | Auth + RBAC + Scope (P1) | Có test vector hash cũ |
| S3 | Schema pilot + migration tool + ẩn danh (P2) | |
| S4a, S4b | API CRM (P3): (a) leads/contacts/customers; (b) quotes/orders/payments/projects/tasks | Chạy tuần tự vì dùng chung domain |
| S5 | Web pilot (P4) | Chạy song song với S4b, dùng mock |
| S6a | Mobile shell (P6-A) | Song song từ S4a, worktree riêng |
| S6b | Mobile ghi dữ liệu (P6-B) | Sau P5 |
| S7.x | Mỗi module ở P7 một phiên | |
| S8 | Diễn tập migration, runbook cutover | |

Quy tắc: mỗi phiên làm trong worktree hoặc branch riêng. Hai phiên không sửa cùng một package cùng lúc. Contract OpenAPI chỉ sửa trong phiên API.

### 5.2 Tài liệu bàn giao (trong repo `docs/`)
- `CLAUDE.md`: quy ước code, lệnh chạy, cấm dùng dữ liệu thật, cách chạy test.
- `docs/legacy-map.md`: mục 1 của tài liệu này, có file:hàm.
- `docs/adr/NNN-*.md`: mỗi quyết định một file.
- `docs/api-mapping.md`: action cũ → endpoint mới → trạng thái.
- `docs/migration-mapping.md`: sheet và cột cũ → bảng và cột mới, quy tắc chuyển, đã xác minh hay chưa.
- `docs/handover/SNN.md` sau mỗi phiên: đã làm gì, chưa làm gì, quyết định phát sinh, lệnh kiểm tra, rủi ro, bước kế tiếp.
- `docs/test-plan.md`, `docs/runbook-cutover.md`, `docs/runbook-rollback.md`.

### 5.3 Kiểm thử migration, sao lưu, rollback trước phát hành
1. **Sao lưu trước mọi lần chạy**: tạo bản sao Sheet (File → Make a copy) có ghi thời gian; xuất tên khóa Script Properties; tải về bản mã Apps Script đang deploy (bản local này cộng deployment version). Ghi checksum.
2. **Diễn tập** trên staging: (a) dữ liệu ẩn danh, (b) bản sao thật trong môi trường cô lập có kiểm soát truy cập (chỉ khi D7 cho phép). Đo thời gian chạy và ghi lại.
3. **Đối soát tự động**: script `migrate verify` xuất báo cáo (số dòng, tổng tiền, FK, mẫu 1%, kiểm tra phạm vi quyền). Ngưỡng PASS ghi sẵn trong test-plan.
4. **UAT** theo kịch bản cho từng vai trò trên dữ liệu đã chuyển.
5. **Rollback**:
   - trước cutover, hệ thống cũ chỉ bị khóa ghi chứ không bị xóa;
   - rollback = mở lại quyền ghi trên CH_PhanQuyen, trỏ DNS và link về web app cũ, bật lại trigger cũ;
   - dữ liệu phát sinh trong cửa sổ rollback được xuất ra CSV từ hệ thống mới để nhập lại bằng tay;
   - cửa sổ rollback cho phép: 72 giờ;
   - diễn tập rollback ít nhất một lần.
6. **Backup hệ thống mới**: PITR Postgres; dump hằng ngày; thử khôi phục hằng tháng (restore test có ghi biên bản); sao lưu storage bằng versioning.
7. **Go / No-go checklist**: tất cả test xanh, đối soát PASS, rollback đã diễn tập, đã đào tạo, đã có kênh hỗ trợ, đã gửi thông báo cho khách (nếu link cổng đổi).

---

## 6. Quyết định bạn cần duyệt trước khi build
| # | Quyết định | Đề xuất của tôi |
|---|---|---|
| D1 | Tech stack | TypeScript toàn bộ: NestJS + PostgreSQL + Next.js + Expo (React Native), monorepo |
| D2 | Hosting và nơi lưu dữ liệu (yêu cầu lưu trữ tại VN? Luật 91/2025/QH15 và NĐ 356/2025 về dữ liệu cá nhân) | Cloud vùng Singapore hoặc VN; cần bạn xác nhận yêu cầu pháp lý |
| D3 | File: giữ Google Drive hay chuyển sang object storage | Giữ Drive cho file cũ; file mới vào S3-compatible |
| D4 | Đăng nhập: tiếp tục username/mật khẩu, thêm Google Workspace SSO cho NV, OTP cho khách? | Giữ username/mật khẩu (chuyển hash), thêm SSO ở P7 |
| D5 | Phạm vi pilot: đúng luồng ở mục 4 (Lead → Báo giá → Đơn/HĐ → Dự án/Việc → Thu tiền)? | Đồng ý; phí định kỳ và công nợ tháng để P7 |
| D6 | 5 người pilot gồm những vai trò nào | 2 NV sales/pháp lý, 1 Trưởng nhóm, 1 Quản lý, 1 Admin |
| D7 | Pilot dùng dữ liệu gì: ẩn danh, khách thử, hay dữ liệu thật của một nhóm khách | Ẩn danh + khách thử; dữ liệu thật chỉ khi đã có backup và rollback |
| D8 | Chiến lược chạy song song: hệ thống cũ là nguồn chính đến cutover từng module, không đồng bộ hai chiều | Đồng ý |
| D9 | Mobile cho ai: chỉ nhân viên, hay cả khách hàng (cổng KH trên app) | v1 chỉ nhân viên; khách dùng web responsive |
| D10 | Các rủi ro bảo mật ở mục 1.7: sửa trong hệ thống mới, có vá hệ thống cũ không (đặc biệt mật khẩu admin mặc định, zip công khai) | Không sửa hệ thống cũ trong kế hoạch này; khuyến nghị bạn tự kiểm tra 1.7#1 và #2 sớm |
| D11 | Cho phép phiên P0 xem tên tab, dòng tiêu đề và số dòng của Sheet (không đọc nội dung), và xuất các bảng cấu hình CH_* | Cần để xác minh V4–V7 |
| D12 | Quản lý `SECRET_KEY` và chuyển TaiKhoanKH (mật khẩu khách) sang mã hóa mới | Chuyển ở P7, trong phiên riêng, khóa lưu trong secret manager |
| D13 | Zalo: tiếp tục polling hay chuyển sang webhook ở hệ thống mới; ai giữ quyền OA | Webhook (backend mới có endpoint công khai) |
| D14 | Repo và quản lý mã nguồn (GitHub private?), ai review và merge PR | GitHub private; bạn duyệt merge |
| D15 | Ngân sách và tiến độ: khoảng 10–14 tuần đến hết pilot cộng mobile v1; P7 lặp thêm | Xác nhận để chia sprint |

## Verification (cho chính kế hoạch này)
- Mỗi trích dẫn file:hàm ở mục 1 đã được đối chiếu bằng cách đọc code (`Setup.js`, `Api.js`, `Web.js`, `Auth.js` đọc trực tiếp; các module khác qua khảo sát có trích dẫn).
- Các điểm ⚠ ở mục 2 phải chuyển thành "đã xác minh" trong P0 trước khi bắt đầu P1.

---

## 7. Hướng dẫn build từng bước trên Claude Code

### 7.1 Chuẩn bị một lần (trước S0)
1. **Thư mục**:
   - `E:\Home_PC\DNL_CRM_v1`: mã Apps Script cũ, **chỉ đọc**. Không mở phiên ghi code ở đây.
   - `E:\Home_PC\DNL_CRM_docs`: tài liệu, gồm file này.
   - `E:\Home_PC\dnl-crm`: repo mới (monorepo), tạo ở S1.
2. **Git**: tạo repo GitHub private `dnl-crm` (D14) và cài `gh`, chạy `gh auth login`. Nhánh chính là `main`; mỗi phiên làm một nhánh `sNN-<tên>`.
3. **Công cụ**: Node 22 LTS, pnpm, Docker Desktop, Git. Mobile cần thêm Expo Go trên điện thoại và tài khoản Expo (EAS).
4. **Cho Claude đọc mã cũ**: mở phiên trong repo mới rồi thêm thư mục `DNL_CRM_v1` vào phiên (Add folder), hoặc ghi đường dẫn tuyệt đối trong prompt. Luôn nhắc rõ là thư mục đó chỉ đọc.
5. **Dữ liệu**: không bao giờ đưa Sheet thật vào phiên. Chỉ dùng file ẩn danh do S3 tạo ra, lưu ngoài repo (`E:\Home_PC\dnl-data\anon\`, có trong `.gitignore`).

### 7.2 Quy trình chuẩn của mỗi phiên
1. Mở phiên mới ở `E:\Home_PC\dnl-crm`, chọn **model** và **effort** theo bảng 7.3 (ô chọn model trong app, hoặc `/model` trong terminal).
2. Bật **plan mode**, dán prompt ở mục 7.4. Đọc kế hoạch Claude đưa ra, sửa nếu cần, rồi duyệt.
3. Để Claude code trên nhánh hoặc worktree riêng (phiên chạy song song thì bắt buộc dùng worktree).
4. Khi Claude báo xong, bạn tự chạy `pnpm test` (cộng `pnpm e2e` nếu có) và xem diff.
5. Chạy `/code-review high`. Phiên auth, tiền hoặc chuyển dữ liệu thì review bằng Opus.
6. Yêu cầu Claude viết `docs/handover/SNN.md` (mẫu 7.5), commit và mở PR. Bạn duyệt và merge.
7. Phiên sau luôn bắt đầu bằng việc đọc `CLAUDE.md`, tài liệu bàn giao của phiên trước và ADR liên quan. **Không** dựa vào lịch sử chat.

Phiên quá dài (ngữ cảnh lớn) thì dừng lại: viết tài liệu bàn giao giữa chừng rồi mở phiên mới thay vì tiếp tục.

### 7.3 Model và effort cho từng phiên
| Phiên | Nội dung | Model chính | Effort | Subagent / review |
|---|---|---|---|---|
| S0 | Xác minh, legacy-map, ADR | Opus 5.5 | high | Haiku 5.5 đọc và đếm code cũ |
| S1 | Monorepo, CI, Docker | Sonnet 5.5 | medium | — |
| S2 | Auth, RBAC, Scope | Opus 5.5 | high | Review: Opus, `/security-review` |
| S3 | Schema pilot, ETL, ẩn danh | Opus 5.5 | high | Haiku lập bảng ánh xạ cột |
| S4a | API leads, contacts, customers | Sonnet 5.5 | medium | Review: Sonnet, high |
| S4b | API quotes, orders, payments, projects, tasks | Sonnet 5.5; Opus cho `quote_accept_` và thanh toán | high | Review: Opus |
| S5 | Web pilot (Next.js) | Sonnet 5.5 | medium | Playwright do Sonnet viết |
| S6a | Mobile shell (Expo) | Sonnet 5.5 | medium | — |
| S6b | Mobile ghi dữ liệu, offline | Sonnet 5.5; Opus cho hàng đợi offline và idempotency | high | Review: Opus |
| S7-CN | Phí định kỳ, công nợ, đối chiếu | Opus 5.5 | xhigh | Golden test bắt buộc |
| S7-KPI | KPI, lương 3P, thuế TNCN | Opus 5.5 | xhigh | Golden test bắt buộc |
| S7-khác | Báo cáo, bảng việc, Zalo, chứng từ… | Sonnet 5.5 | medium | Opus review riêng phần tích hợp |
| S8 | Diễn tập chuyển dữ liệu, runbook chuyển hẳn và rollback | Opus 5.5 | high | — |
| Sửa lỗi pilot | Lỗi nhỏ, UI | Sonnet 5.5 (lỗi chỉ đổi chữ: Haiku) | low/medium | — |

Nguyên tắc chung:
- **Opus 5.5** khi sai thì mất tiền, lộ dữ liệu hoặc khó sửa lại: thiết kế, auth, tiền, chuyển dữ liệu, đồng bộ offline.
- **Sonnet 5.5** cho việc làm theo đặc tả đã chốt.
- **Haiku 5.5** cho việc chỉ đọc, tìm kiếm, tổng hợp.
- Chỉ dùng effort `max` hoặc `/code-review ultra` khi bạn chủ động yêu cầu, vì chi phí cao.

### 7.4 Prompt cho từng phiên
Mọi prompt đều ngầm kèm phần **ràng buộc chung** sau (S1 sẽ ghi phần này vào `CLAUDE.md`):
> Không đọc hay ghi dữ liệu khách hàng thật. Thư mục `E:\Home_PC\DNL_CRM_v1` chỉ đọc: không sửa, không chạy clasp. Không push hay deploy gì lên Google. Làm trên nhánh riêng. Kết thúc phiên bằng `docs/handover/SNN.md` theo mẫu. Bắt đầu bằng plan mode và chờ tôi duyệt.

**S0. Xác minh và chốt phạm vi** (Opus, high; mở phiên tại `E:\Home_PC\DNL_CRM_docs`, thêm thư mục `DNL_CRM_v1`)
```text
Đọc KE_HOACH_DNL_CRM.md. Mục tiêu P0:
1. Tạo docs/legacy-map.md từ mục 1, kiểm tra lại từng trích dẫn file:hàm trong E:\Home_PC\DNL_CRM_v1 (chỉ đọc) và sửa chỗ sai.
2. Tạo docs/schema-legacy.md: liệt kê đầy đủ SCHEMA trong Config.js, cộng các cột và bảng thêm lúc chạy (bs_ensureCols_, *_ensure_ trong Bosung.js và các file khác). Ghi rõ nguồn của từng cột.
3. Tôi sẽ đặt file headers.csv (chỉ dòng tiêu đề và số dòng của từng tab) vào docs/input/. Diff file đó với schema-legacy và đánh dấu từng mục V1–V13: đã xác minh / chưa xác minh / sai khác.
4. Viết ADR-001 (tech stack), ADR-002 (hosting), ADR-003 (lưu file), ADR-004 (auth), ADR-005 (chiến lược chuyển dữ liệu) theo các quyết định D1–D15 tôi đã chốt trong docs/input/decisions.md.
Dùng subagent Haiku cho các việc đọc và đếm. Không mở Google Sheet hay Apps Script trên trình duyệt.
Xong khi: có legacy-map, schema-legacy, 5 ADR, bảng V1–V13 cập nhật và docs/handover/S0.md.
```
> Trước S0 bạn cần tự chuẩn bị `headers.csv` (chỉ tên tab, dòng 1 và số dòng) và `decisions.md` (câu trả lời D1–D15).

**S1. Nền tảng monorepo** (Sonnet, medium; mở phiên tại `E:\Home_PC\dnl-crm`)
```text
Đọc E:\Home_PC\DNL_CRM_docs\docs\adr\*.md và handover S0. Tạo monorepo pnpm + Turborepo:
apps/api (NestJS + Fastify), apps/web (Next.js App Router), apps/mobile (Expo, chỉ khung), packages/contracts (OpenAPI 3.1 + sinh client TS), packages/domain, packages/ui-tokens, tools/migrate.
Thêm Docker Compose cho Postgres 16 và Redis, ESLint, Prettier, Vitest, GitHub Actions (lint, typecheck, test, build).
Viết CLAUDE.md gồm ràng buộc chung, lệnh chạy và quy ước đặt tên (giữ thuật ngữ nghiệp vụ tiếng Việt không dấu trong domain, ví dụ co_hoi, bao_gia).
Chép docs từ DNL_CRM_docs vào docs/.
Xong khi: pnpm i && pnpm test && pnpm build chạy xanh, CI xanh trên PR, docs/handover/S1.md.
```

**S2. Auth, RBAC và phạm vi dữ liệu** (Opus, high)
```text
Đọc CLAUDE.md, docs/legacy-map.md mục 1.4, ADR-004, handover S1. Đọc (chỉ đọc) E:\Home_PC\DNL_CRM_v1\Auth.js, Config.js (ROLES, PERMISSIONS, TABLE_ACL, HIDDEN_*).
Làm trong apps/api:
- Bảng users, roles, permissions, role_permissions, refresh_tokens, audit_log (migration).
- Verify hash cũ theo đúng thuật toán Auth.js:pbkdf2_ (một khối, định dạng pbkdf2$iter$hex) và hash_ (SHA-256 salt|pw). Tạo test vector bằng chính thuật toán đó, không lấy hash thật. Lần đăng nhập đúng đầu tiên thì băm lại bằng argon2id.
- Khóa tạm từ lần sai thứ 5 như auth_lockWait_. Access JWT 15 phút, refresh xoay vòng.
- Seed khoảng 45 mã quyền và ma trận mặc định. PermissionGuard theo mã quyền.
- ScopeService viết lại scopeUsers_ (recursive CTE theo quan_ly_truc_tiep) và scopeCustomers_.
- Serializer ẩn cột như sanitize_.
- Không có cơ chế "đóng vai Admin". Tác vụ hệ thống dùng system actor riêng.
Test: bảng ma trận quyền (mỗi vai trò × mỗi quyền), test phạm vi với cây quản lý 3 cấp, e2e login, refresh, logout, đổi mật khẩu.
Cập nhật packages/contracts (/v1/auth/*, /v1/me). Xong khi: test xanh, /security-review không còn lỗi mức cao, docs/handover/S2.md.
```

**S3. Schema pilot, ETL và ẩn danh** (Opus, high)
```text
Đọc CLAUDE.md, docs/schema-legacy.md, ADR-005, handover S2.
1. Viết docs/migration-mapping.md cho các bảng pilot: NguoiDung, CH_PhanQuyen, CH_DanhMuc (CaiDat), CH_DichVu, LienHe, CoHoi, CoHoi_HoatDong, KhachHang, KH_LienHe, KH_DichVu, BaoGia (tách ChiTiet), HopDong, DonHang, ChiTietDon, ThanhToan (tách DanhSachCN), DuAn, CongViec (tách Checklist), CH_MauDuAn.
   Mỗi cột ghi: nguồn, đích, kiểu, quy tắc chuyển (ngày, số, giữ số 0 đầu ở MST, CCCD, SĐT).
2. Viết migration Postgres cho các bảng trên: UUID làm khóa chính, cột code giữ mã cũ (unique), version, deleted_at, created/updated_*.
3. tools/migrate: lệnh extract (đọc file .xlsx hoặc CSV export, KHÔNG gọi Google API), anonymize (mask tên, SĐT, email, MST, CCCD theo cách giữ được định dạng và tính duy nhất), transform, load (idempotent theo code), verify (số dòng, tổng tiền, FK, mẫu 1%). Lỗi ghi vào migration_issue.
4. Tạo bộ dữ liệu giả (faker, khoảng 200 khách) để test khi chưa có export ẩn danh.
Xong khi: chạy load 3 lần ra kết quả giống nhau, verify PASS trên dữ liệu giả, docs/handover/S3.md.
```

**S4a. API leads, contacts, customers** (Sonnet, medium)
```text
Đọc CLAUDE.md, legacy-map 1.3 (#1–#3), docs/api-mapping.md (tạo nếu chưa có), handover S3. Đọc (chỉ đọc) Leads.js, Business.js:kh_save_, kh_360_.
Viết endpoint /v1/contacts, /v1/leads (kanban, :move-stage, activities, :convert), /v1/customers (list có scope, 360 rút gọn, chặn trùng MST).
Chuyển trạng thái đúng như ch_stage_ và ch_activity_ (Thua bắt buộc lý do; ghi hoạt động đầu tiên thì Mới → Tư vấn).
Mỗi endpoint: kiểm tra quyền + scope, Idempotency-Key cho POST, If-Match/version cho PATCH, lỗi theo RFC 7807 tiếng Việt.
Test: integration từng endpoint, gồm cả trường hợp sai quyền và sai phạm vi. Cập nhật OpenAPI và api-mapping.
Xong khi: test xanh, docs/handover/S4a.md.
```

**S4b. API báo giá, đơn hàng, thanh toán, dự án, công việc** (Sonnet, high; nhờ Opus duyệt phần accept và thanh toán)
```text
Đọc CLAUDE.md, legacy-map 1.3 (#4–#8), handover S4a. Đọc (chỉ đọc) Business.js:quote_save_, quote_price_, quote_accept_; Manage.js:qo_*; Links.js:link_orderFromQuote_; Sales.js:don_save_, don_pay_, don_ttStatus_, don_refund_; Projects.js:da_*; Tasks.js:task_save_; Workflow.js:cv_assertUnlocked_, wf_onTaskDone_; Docs.js:doc_render_.
Viết:
- /v1/quotes (tính giá từ catalog, PDF, link công khai có token ký và hạn dùng, :send, :accept)
- /public/quotes/{token}
- /v1/orders (+ /payments, :refund kèm kiểm tra phạm vi khách mà bản cũ thiếu)
- /v1/contracts (bắt buộc kiểm tra khi Nháp → Hiệu lực)
- /v1/projects (sinh việc theo mẫu)
- /v1/tasks (checklist, phụ thuộc bước)
- /v1/notifications
:accept chạy trong một transaction: tạo customer, order, contract Nháp, đặt lead = Thắng.
Logic thuần đặt trong packages/domain, unit test coverage ≥ 85%. Có test đồng thời (2 người cùng thu tiền một đơn → không trùng).
Kết thúc: đóng băng OpenAPI v1-pilot (tag contracts-v1-pilot), docs/handover/S4b.md.
```

**S5. Web pilot** (Sonnet, medium; chạy song song với S4b, dùng mock rồi chuyển sang API thật)
```text
Đọc CLAUDE.md, packages/contracts, handover mới nhất, legacy-map 1.2.
apps/web (Next.js, TanStack Query, client sinh từ OpenAPI; dùng mock Prism hoặc MSW khi endpoint chưa có):
đăng nhập, dashboard tối giản, kanban cơ hội (kéo thả = move-stage), liên hệ, khách 360, soạn và gửi báo giá + xem PDF, trang công khai duyệt báo giá, đơn hàng + thu tiền, dự án + công việc, chuông thông báo.
Responsive, giao diện tiếng Việt, a11y cơ bản.
Playwright e2e cho kịch bản: Lead → Báo giá → Khách duyệt → Đơn → Thu tiền → Dự án hoàn thành.
Xong khi: e2e xanh trên API thật ở staging, docs/handover/S5.md.
```

**S6a. Mobile shell** (Sonnet, medium; worktree riêng, song song từ S4a)
```text
Đọc CLAUDE.md, packages/contracts. apps/mobile (Expo Router, TanStack Query, client sinh từ OpenAPI, mock khi cần):
đăng nhập + SecureStore + refresh, tab điều hướng (Việc của tôi, Cơ hội, Khách, Thông báo, Tôi), màn hình chỉ đọc cho danh sách và chi tiết, kéo để làm mới, trạng thái rỗng và lỗi, design tokens từ packages/ui-tokens, cấu hình EAS (development, preview).
Không làm màn hình ghi dữ liệu. Test: Maestro cho luồng đăng nhập và xem danh sách.
Xong khi: chạy được trên Expo Go và Android emulator, docs/handover/S6a.md.
```

**S6b. Mobile ghi dữ liệu và offline** (Sonnet, high; Opus cho hàng đợi offline; chỉ bắt đầu sau P5)
```text
Đọc handover S6a, S5 và báo cáo pilot P5. Thêm: ghi hoạt động cơ hội, đổi giai đoạn, tick checklist, đổi trạng thái việc, ghi nhận thu tiền, chụp ảnh chứng từ để upload (presigned URL), push notification (Expo Notifications, endpoint đăng ký token ở API).
Cache đọc offline (persist query) và hàng đợi ghi có Idempotency-Key, tự gửi lại khi có mạng, hiện rõ trạng thái "chờ đồng bộ".
Test: Maestro + kịch bản tắt mạng → ghi → bật mạng → không trùng, không mất.
Xong khi: bản preview (EAS) cho 5 người pilot, docs/handover/S6b.md.
```

**S7-x. Mẫu prompt cho mỗi module mở rộng** (model theo bảng 7.3)
```text
Đọc CLAUDE.md, legacy-map (mục liên quan), handover mới nhất. Module: <tên>. Mã cũ (chỉ đọc): <file:hàm>.
1. Bổ sung migration-mapping và api-mapping cho module.
2. Chuyển logic thuần vào packages/domain. Với công thức tiền, KPI hoặc thuế: viết golden test. Đầu vào và kết quả mong đợi lấy từ docs/input/golden/<module>.csv (tôi xuất từ hệ thống cũ, đã ẩn danh). Kết quả phải khớp từng đồng; chênh lệch do làm tròn phải liệt kê để tôi duyệt.
3. Viết API, web, mobile (nếu có) cho module.
4. Viết job thay cho bước tương ứng trong chayHangNgay (BullMQ, idempotent, có log).
Xong khi: golden test 100% khớp, test xanh, docs/handover/S7-<tên>.md.
```

**S8. Diễn tập chuyển dữ liệu và chuyển hẳn** (Opus, high)
```text
Đọc toàn bộ docs/handover, migration-mapping, test-plan. Viết docs/runbook-cutover.md và docs/runbook-rollback.md theo mục 5.3 (từng bước, ai làm, lệnh cụ thể, thời gian dự kiến, điểm dừng go/no-go).
Thêm vào tools/migrate: lệnh delta (theo thời điểm đóng băng), báo cáo đối soát HTML, lệnh export-rollback (xuất CSV dữ liệu phát sinh sau khi chuyển hẳn).
Diễn tập trên staging bằng dữ liệu ẩn danh: chạy toàn bộ, đo thời gian, chạy rollback, ghi biên bản vào docs/rehearsal-NN.md.
Không chạm vào production hay hệ thống cũ. Xong khi: 2 lần diễn tập PASS, docs/handover/S8.md.
```

### 7.5 Mẫu tài liệu bàn giao `docs/handover/SNN.md`
```markdown
# SNN – <tên phiên> (<ngày>, model <…>, effort <…>)
## Mục tiêu
## Đã làm (kèm đường dẫn file / PR)
## Chưa làm / để lại (lý do)
## Quyết định phát sinh (→ ADR nào)
## Cách kiểm tra (lệnh chạy, kết quả mong đợi)
## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án
## Phiên kế tiếp nên bắt đầu bằng
```

### 7.6 Thứ tự chạy và song song
```
S0 → S1 → S2 → S3 → S4a → S4b ──→ P5 pilot → S6b → S7-CN → S7-… → S8
                         ├─ S5 (bắt đầu từ giữa S4b, dùng mock)
                         └─ S6a (từ S4a, worktree riêng)
```
Mỗi phiên chỉ bắt đầu khi PR của phiên phụ thuộc đã merge. S5 và S6a không được sửa `packages/contracts`: cần đổi API thì ghi vào phần "Câu hỏi" trong file bàn giao để phiên API xử lý.
