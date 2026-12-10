# DNL CRM – Bản đồ hệ thống cũ (legacy map)

> Nguồn: `E:\Home_PC\DNL_CRM_v1` (57 file, `APP_VERSION = 3.16.26`, `Config.js:12`). Chỉ đọc code, không đọc dữ liệu khách hàng.
> Phiên S0, 2026-11-27. Thay thế mục 1 của `KE_HOACH_DNL_CRM.md` (mục 1 giữ nguyên để tham chiếu lịch sử).
> Cấu trúc bảng chi tiết: [`schema-legacy.md`](schema-legacy.md). Đối chiếu Sheet thật: [`input/headers-diff.md`](input/headers-diff.md).

## Kiểm chứng trích dẫn (S0)
- Script kiểm tra 104 trích dẫn `File:hàm` trong mục này với định nghĩa thật trong mã nguồn: **104/104 hàm tồn tại**.
- 6 trích dẫn ghi file mơ hồ/sai đã sửa: `Web.js:web_handle_`, `Db.js:withLock_`, `Business.js:contract_refresh_`, `Projects.js:da_onDoneDon_`, `Auth.js:mang_filter_`, `Auth.js:assertCustomer_`.
- Đã đọc trực tiếp để xác nhận các phát hiện bảo mật ở mục "Rủi ro trong code hiện tại" (kèm số dòng).
- Sửa số liệu: số mã quyền mặc định là 42 (không phải ~45).
- 2 trích dẫn dạng nhóm không kiểm từng hàm: `PhuLuc.js:pl_*` (8 hàm), `Reports.js:bc_*` (36 hàm).

## Bản đồ hệ thống

### 1 Kiến trúc và entry point
| Thành phần | Căn cứ | Ghi chú |
|---|---|---|
| Web app | `appsscript.json` | `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`, V8, múi giờ Asia/Ho_Chi_Minh. Ứng dụng tự xác thực bằng token riêng. |
| `doGet` | `Api.js:doGet`, `page_html_`, `page_build_` | Dựng `Index.html` rồi include khoảng 14 file App*.html, cache HTML 6 giờ. Xử lý thêm `?code&state=zl…` (Zalo OAuth, `ZaloNV.js:zl_oauthCallback_`) và `?embed=1`. |
| `doPost` | `Web.js:doPost` | Ba nhánh: `k:'api'` (toàn bộ API cho "web nhanh" đặt ở hosting riêng), `k:'shell'` (`Bosung.js:wn_shell_`), và WordPress "DNL Connector" (`Web.js:web_handle_`, ký HMAC-SHA256 + timestamp ±600 giây + chống gửi lặp). |
| Bộ điều phối API | `Api.js:api` → `api0_` → `api_dispatch_` | Client gọi `google.script.run.api(token, action, params)` qua hàm `y()` trong `AppCore.html:82`. Khoảng 230 action, cộng các map `BS_/WF_/KPI_/FIN_/MG_/CKS_/BV_/ZLNV_/ZLKH_ACTIONS`. Kết quả trả về dạng `{ok, data, error, auth}`. |
| Khóa ghi | `Api.js:133`, `API_READONLY` + các `*_READONLY` | Action không có trong danh sách readonly sẽ chạy trong `Db.js:withLock_` (ScriptLock, chờ tối đa 30 giây). |
| Lớp DB | `Db.js` (`db_all_`, `db_insert_`, `db_update_`, `db_nextIds_`, `cache_bump_`, `log_`) | Ánh xạ cột theo tiêu đề. Bộ đếm mã lưu ở `seq_<bảng>` trong Script Properties. Cache ba tầng. Xóa là **xóa cứng**. Nhật ký thay đổi ghi vào `NhatKy`. |
| Schema | `Config.js:SCHEMA` (78 bảng), thêm cột/bảng lúc chạy qua `Bosung.js:bs_ensureCols_` và các hàm `*_ensure_` | Kiểu cột: s, n, d, e, u, k, f, t, j, p… |
| Cài đặt | `CH_DanhMuc` (Nhom=`CaiDat`, `GiaTri="Key=value"`), `Db.js:setting_` | Nhiều hành vi phụ thuộc vào đây. |

### 2 Màn hình (SPA trong `AppCore.html`, router hash, `window.CRM_EXT`)
- **Nhân viên** (`AppCore.html`): dashboard, customers/customer (360), tasks, records, ct-nhan, reports, chat, staffrep, debts, contracts, handover, users, backup, settings, me.
- **Màn hình do module thêm vào**:
  - AppProjects: leads (kanban), contacts, projects
  - AppSales: sales, orders, renewals, partners, referrers, cashbook
  - AppManage: pl, surveys, kpikt
  - AppKpi: kpi
  - AppWorkflow: requests, perf, gantt
  - AppBangViec: bangviec, pmkt, lich
  - Health/Help, AppFinance (tab debts: đối chiếu, nhắc nợ, hóa đơn ra, rủi ro), AppDocs (xem và in chứng từ, mẫu văn bản, QR), AppBosung, AppHoso
- **Cổng khách hàng**: kh-docs, kh-reports, kh-chat, kh-contracts, kh-projects (`AppPortal.html`), debts. Chi tiết: `legacy-map-viec-dinh-ky.md` mục 6.
- **Cổng nhà cung cấp**: ncc-home, ncc-lines, ncc-ref, ncc-debt (`AppSupplier.html`, `Supplier.js:ncc_dispatch_`).
- **Trang công khai theo token, không cần đăng nhập** (`Api.js:105-116`):
  - duyệt báo cáo `?duyet` (`Reports.js:bc_publicDecide_`)
  - báo giá `?bgol` (`Manage.js:qo_publicDecide_`)
  - xác nhận công nợ `?dccn` (`Finance.js:fin_dcPublicDecide_`)
  - khảo sát `?ks`, file đính kèm, ký hồ sơ (`Hoso.js:bhs_publicSigned_`)
- **Mobile hiện tại**: chỉ là giao diện responsive (bottom nav `#bnav`, breakpoint 760px). Không có manifest hay service worker.

### 3 Luồng nghiệp vụ chính (có căn cứ)
| # | Nghiệp vụ | File:hàm | Trạng thái |
|---|---|---|---|
| 1 | Lead từ website | `Web.js:web_lead_`, `web_matchDV_` | Tạo LienHe + CoHoi (nguồn Website), báo NV nhận |
| 2 | Cơ hội (pipeline) | `Leads.js:ch_save_`, `ch_stage_`, `ch_activity_`, `ch_daily_` | Mới → Tư vấn → Báo giá → Đàm phán → Thắng / Thua (Thua bắt buộc ghi lý do) |
| 3 | Chuyển thành khách hàng | `Leads.js:ch_convert_` → `Business.js:kh_save_` (tạo thư mục Drive) | Chặn trùng MST |
| 4 | Báo giá | `Business.js:quote_save_`, `quote_price_`; `Manage.js:qo_send_`, `qo_decideCore_` | Nháp → Đã gửi → Khách đồng ý / Yêu cầu sửa / Từ chối → Chấp nhận; quá hạn → Hết hiệu lực (`Business.js:contract_refresh_`) |
| 5 | Chấp nhận báo giá | `Business.js:quote_accept_` → `Links.js:link_orderFromQuote_` → `Sales.js:don_save_` | Tạo KH_DichVu (dịch vụ định kỳ), DonHang (dịch vụ một lần), HopDong **Nháp**, CoHoi = Thắng. Tự chạy khi `BG_TuChuyenDon` bật |
| 6 | Hợp đồng và phụ lục | `Business.js:contract_refresh_`, `PhuLuc.js:pl_*`, `Links.js:link_liquidate_` | Nháp → Hiệu lực (sửa tay, **code không kiểm soát**) → Sắp hết hạn → Hết hạn / Thanh lý |
| 7 | Đơn hàng và thu tiền | `Sales.js:don_save_`, `don_status_`, `don_pay_`, `don_refund_` | Mới / Đang xử lý / Chờ hồ sơ / Đã giao / Hoàn thành / Hủy. Trạng thái thanh toán tính lại từ ThanhToan |
| 8 | Dự án và công việc | `Projects.js:da_fromQuote_`, `da_fromOrder_`, `da_save_`, `da_genTasks_` (mẫu CH_MauDuAn); `Tasks.js:task_save_`; `Workflow.js:wf_onTaskDone_`, `cv_assertUnlocked_` | Dự án: Mới → Đang thực hiện → Chờ khách / Tạm dừng / Hoàn thành / Hủy. Hoàn thành dự án thì tự hoàn thành đơn (`Projects.js:da_onDoneDon_`) |
| 9 | Việc kế toán định kỳ | `Tasks.js:task_generate_` (CH_MauCongViec), `BangViec.js:bv_review_`, `pm_lock_` | Việc: Chưa bắt đầu → Đang làm → Chờ duyệt → Hoàn thành; khóa sổ theo tháng. Chi tiết: `legacy-map-viec-dinh-ky.md` |
| 10 | Báo cáo thuế và duyệt nhiều cấp | `Reports.js:bc_*` (cấp 1/2, khách duyệt bằng link 14 ngày), `CH_QuyTrinhDuyet` | BaoCao + BaoCao_LichSu. Chi tiết: `legacy-map-viec-dinh-ky.md` |
| 11 | Phí định kỳ và công nợ | `Billing.js:calcFee_`, `bestMatch_`, `priceTier_`, `debt_generate_`, `debt_quickPay_` | VAT: `SoTien = DonGia + PhuThu − GiamGia`, `TongTien = SoTien × (1 + VAT)`. `TienVAT` làm tròn về đồng (`money_`). `ConLai = TongTien − DaThu − GiamTru`. Chi tiết: `legacy-map-cong-no.md` |
| 12 | Công nợ nâng cao | `Finance.js:fin_reconcile_` (đối chiếu), `fin_nnDaily_` (nhắc nợ 7/15/30 ngày), `gh_request_` (gia hạn, ngưỡng 10 triệu / 60 ngày / 2 lần), `rr_scan_` (rủi ro 3/6/12 tháng) | Chi tiết: `legacy-map-cong-no.md` |
| 13 | Đề xuất nội bộ | `Workflow.js:dx_act_`, `dx_finish_` (luồng duyệt QLTT, ROLE, PERM, ND…) | Chờ duyệt → Đã duyệt → Đã chi |
| 14 | Bàn giao | `Handover.js:bgkh_done_` (cho khách), `StaffOps.js:bgnv_transfer_` (nhân viên nghỉ) | |
| 15 | KPI và lương | `Kpi.js:kpi_amounts_`, `l3p_compute_` (lương 3P, thuế TNCN), `Manage.js:kk_compute_` | Rất nhiều công thức hard-code |
| 16 | Chứng từ | `Docs.js:doc_ctx_`, `doc_pick_`, `doc_render_` (mẫu trong CH_MauVanBan) → `StaffOps.js:doc_pdf_` (HTML→PDF) | Mẫu Google Docs cũ ở `Templates.js` |

### 4 Phân quyền
- **Vai trò** (`Config.js:ROLES`): Nhân viên, Trưởng nhóm, Quản lý, Admin, Khách hàng, Nhà cung cấp.
- **Quyền chức năng**: `Auth.js:can_` / `need_` tra sheet **CH_PhanQuyen**, mỗi vai trò một cột. 42 mã quyền mặc định trong `Config.js:PERMISSIONS` (KH_XEM, CO_HOI, HD_SUA, CN_THU, GIA_NHAP, CAIDAT…; đủ danh sách trong `schema-legacy.md`). Các hàm nâng cấp (`Setup.js:nangCapDuLieu_`, `Kpi.js:45`, `Workflow.js:42`, `BangViec.js:787`) chỉ bổ sung mã còn thiếu từ `PERMISSIONS`. ✓ Đã xác minh (V6, 2026-11-27): sheet CH_PhanQuyen có 48 dòng = 42 mã mặc định + 6 dòng **trùng lặp** (DX_TAO, DX_XEM, DX_CHI, HQ_XEM, KPI_XEM, KPI_CHOT; cùng giá trị). Ma trận thực tế **trùng hoàn toàn** với `PERMISSIONS`. Bản trùng nhiều khả năng do các hàm `*_ensure_` chạy đồng thời; `db_find_` lấy dòng đầu nên không ảnh hưởng. Admin luôn qua; Nhà cung cấp luôn bị chặn và chỉ dùng được `NCC_ACTIONS`.
- **Phạm vi dữ liệu**:
  - `Auth.js:scopeUsers_`: chính mình cộng cấp dưới, đi đệ quy theo `QuanLyTrucTiep`.
  - `scopeCustomers_`: khách có NV_PhuTrach, TruongNhom hoặc NV_PhapLy nằm trong phạm vi trên.
  - `scopeFilterBase_`: lọc theo từng bảng.
  - `TABLE_ACL` (`Config.js:683`) và mảng nghiệp vụ `Mang` (`Auth.js:mang_filter_`).
- **Ẩn cột**: `sanitize_` (`HIDDEN_FOR_CUSTOMER`, `HIDDEN_NO_COST` cho người không có GIA_NHAP).
- **Xác thực**: `Auth.js:auth_login_`. PBKDF2 tự viết 1 khối, 3000 vòng, định dạng `pbkdf2$iter$hex`. Hash SHA-256 cũ tự nâng cấp. Khóa tạm tăng dần từ lần sai thứ 5. Phiên dài 6 giờ, gia hạn trượt, lưu ở `ss_<token>`.

### 5 Trigger và tác vụ tự động
| Trigger | Căn cứ | Lịch |
|---|---|---|
| `chayHangNgay` | `Setup.js:76, 87-130` | 06:00 hằng ngày, khoảng 30 bước: sinh việc, công nợ tháng trước, cập nhật hợp đồng, lưu trữ (`Archive.js:luuTruDuLieu`), các loại nhắc, Zalo keep-alive, dọn phiên, email digest, làm nóng cache |
| `khiSheetThayDoi` | `Setup.js:78`, `Db.js:87` | onChange của Sheet, bump phiên bản cache |
| `saoLuuTuDong` | `Backup.js:56` | Hằng ngày lúc `SaoLuu_Gio`: sao chép cả file, giữ lại `SaoLuu_GiuLai` bản |
| `zaloDongBo` | `Zalo.js:77` | 10 phút một lần, khi bật Zalo đồng bộ |
| Menu `onOpen` | `Setup.js:8` | caiDatHeThong, taoDuLieuMau, xem/khôi phục khóa mã hóa |

### 6 Tích hợp
- **Zalo OA** (`Zalo.js`, `ZaloKH.js`, `ZaloNV.js`): oauth.zaloapp.com (v4 + PKCE), openapi.zalo.me (tin tư vấn trong 7 ngày, lấy tin bằng polling vì **không có webhook**), business.openapi.zalo.me (ZNS). Thứ tự thử kênh: Zalo → ZNS → email.
- **Email**: chỉ `MailApp`, có dự trữ quota `EmailDuTru` (`Tasks.js:sendMail_`).
- **Drive**: thư mục `CRM_ChungTu` gốc và từng khách (`Business.js:kh_folder_`), `PRIV_FOLDER_ID`, `CRM_SaoLuu`. Chia sẻ theo `ChiaSeFile`.
- **Tra cứu MST**: api.vietqr.io (`TaxData.js:mst_lookup_`).
- **VietQR**: sinh tại chỗ (`Qr.js:vqr_payload_`), không gọi API ngân hàng.
- **Nhập dữ liệu**: XML tờ khai HTKK (`TaxData.js:tk_parse_`), danh sách hóa đơn GDT (`hd_import_`), thông báo C12-TS (`nb_c12Save_`), Excel/PDF phân tích phía client (cdnjs xlsx, pdf.js).
- **Website WordPress**: plugin "DNL Connector" (`Web.js`) và "web nhanh" (`DiaChiAppNhanh`).
- Chi tiết email, Zalo, website: `legacy-map-tich-hop.md` (S7-M3).

### 7 Rủi ro trong code hiện tại (cần xử lý khi xây mới)
1. Mật khẩu admin mặc định hard-code (`Setup.js:62`).
2. Zip hồ sơ chia sẻ "anyone with link" (`Hoso.js:221` trong `bhs_zip_`, `Reports.js:478` trong `bc_zip_`), bất kể cài đặt `ChiaSeFile`. Giảm nhẹ: `Health.js:fs_zipCleanup_` chuyển zip quá 2 ngày vào thùng rác (bước `xoaZipTam` của tác vụ hằng ngày). Ngoài ra `Business.js:share_` chia sẻ link công khai cho mọi chứng từ khi `ChiaSeFile = link` (mặc định `hanche`).
3. `Sales.js:don_refund_` thiếu kiểm tra phạm vi khách (`Auth.js:assertCustomer_`): chỉ kiểm `need_(user,'DT_QL')` rồi ghi phiếu chi (`Sales.js:331-342`).
4. Nâng quyền bằng cách tạo bản sao user với VaiTro=Admin (`Links.js:18-22` `link_sys_`, `Projects.js:695` trong `da_onDoneDon_`) hoặc user hệ thống giả VaiTro=Admin (`Sales.js:1176` trong `gh_daily_`, `Web.js:14` `WEB_SYS`).
5. Mã hóa tự chế (`Assets.js:sec_enc_`). Mất `SECRET_KEY` thì không giải mã được mật khẩu khách và token Zalo.
6. `Web.js:web_cfg_` (dòng 27) trả khóa HMAC `WebKhoa` về trình duyệt cho người có quyền CAIDAT.
7. Hợp đồng chuyển sang Hiệu lực mà không kiểm tra gì.
