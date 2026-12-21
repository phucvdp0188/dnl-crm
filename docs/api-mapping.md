# Ánh xạ action hệ cũ → endpoint mới

Hợp đồng chi tiết: `packages/contracts/openapi/openapi.yaml`. Mỗi phiên API cập nhật bảng này.
Action là tên trong `Api.js:api_dispatch_` của hệ cũ.

Trạng thái: ✓ xong · ◐ xong một phần · – chưa làm (ghi phiên dự kiến).

## Xác thực (S2)

| Action cũ                | Endpoint                             | Trạng thái |
| ------------------------ | ------------------------------------ | ---------- |
| đăng nhập (`auth_login_`) | `POST /v1/auth/login`                | ✓          |
| –                        | `POST /v1/auth/refresh`              | ✓          |
| đăng xuất                | `POST /v1/auth/logout`               | ✓          |
| `changePassword`         | `POST /v1/auth/change-password`      | ✓          |
| `me`                     | `GET /v1/me`                         | ✓          |

## Người liên hệ (S4a)

| Action cũ                                   | Hàm cũ                            | Endpoint                  | Quyền  | Trạng thái |
| ------------------------------------------- | --------------------------------- | ------------------------- | ------ | ---------- |
| `contacts`                                  | `lh_list_`                        | `GET /v1/contacts`        | CO_HOI | ◐ không có lọc "là người giới thiệu" |
| `contactGet`                                | `lh_get_`                         | `GET /v1/contacts/{id}`   | CO_HOI | ◐ không có phần giới thiệu, hoa hồng |
| `contactSave` (tạo)                         | `lh_save_`                        | `POST /v1/contacts`       | CO_HOI | ◐ không có ô "là người giới thiệu" |
| `contactSave` (sửa)                         | `lh_save_`                        | `PATCH /v1/contacts/{id}` | CO_HOI | ◐ như trên |
| `khLienHe`                                  | `lk_khList_`                      | phần `lien_he` của `GET /v1/customers/{id}` | KH_XEM | ◐ chỉ đọc |
| `khLienHeSave`, `khLienHeDel`               | `lk_khSave_`, `lk_khRemove_`      | –                         |        | – chưa xếp phiên |

## Cơ hội (S4a)

| Action cũ         | Hàm cũ                           | Endpoint                          | Quyền           | Trạng thái |
| ----------------- | -------------------------------- | --------------------------------- | --------------- | ---------- |
| `leads`           | `ch_list_`                       | `GET /v1/leads`                   | CO_HOI          | ✓ thêm `limit`, `cursor`, `giai_doan` (S6b-api); không `limit` thì trả cả bảng |
| `leadGet`         | `ch_get_`                        | `GET /v1/leads/{id}`              | CO_HOI          | ✓ |
| `leadSave` (tạo)  | `ch_save_`                       | `POST /v1/leads`                  | CO_HOI          | ✓ |
| `leadSave` (sửa)  | `ch_save_`                       | `PATCH /v1/leads/{id}`            | CO_HOI          | ◐ không nhận `lien_he` nhập trực tiếp khi sửa |
| `leadStage`       | `ch_stage_`                      | `POST /v1/leads/{id}:move-stage`  | CO_HOI          | ✓ |
| `leadActivity`    | `ch_activity_`                   | `POST /v1/leads/{id}/activities`  | CO_HOI          | ✓ |
| `leadConvert`     | `ch_convert_`                    | `POST /v1/leads/{id}:convert`     | CO_HOI + HD_SUA | ◐ không tạo thư mục Drive |
| `leadLink`        | `ch_link_`                       | `POST /v1/leads/{id}:link`        | CO_HOI          | ✓ kiểm quyền với đơn, dự án được gắn |
| `leadQuote`       | `ch_quote_`, `ch_onQuote_`       | `co_hoi_id` của `POST`/`PATCH /v1/quotes` | CO_HOI + HD_SUA | ◐ sự kiện chấp nhận làm ở phần B |
| (trigger)         | `ch_daily_`                      | lệnh `jobs:daily`                 |                 | ✓ thông báo trong app, không email |
| (website)         | `Web.js:web_lead_`               | –                                 |                 | – P7 (tích hợp) |

## Khách hàng (S4a)

| Action cũ                            | Hàm cũ       | Endpoint                   | Quyền  | Trạng thái |
| ------------------------------------ | ------------ | -------------------------- | ------ | ---------- |
| `customers`                          | `kh_list_`   | `GET /v1/customers`        | KH_XEM | ◐ không có công nợ, nợ thuế/BH, lọc theo dịch vụ/thời gian/mảng phục vụ, người giới thiệu |
| `customer360`                        | `kh_360_`    | `GET /v1/customers/{id}`   | KH_XEM | ◐ rút gọn: chỉ bảng pilot |
| `save` bảng `KhachHang` (tạo)        | `kh_save_`   | `POST /v1/customers`       | KH_SUA | ◐ không tạo thư mục Drive |
| `save` bảng `KhachHang` (sửa)        | `kh_save_`   | `PATCH /v1/customers/{id}` | KH_SUA | ◐ không sửa `ngt_code`, giấy phép, Zalo, bộ chứng từ |
| `khToDNInfo`, `khToDN`               | `kh_toDN_`   | –                          |        | – P7 |
| `khHtdvList`, `khHtdvApply`          | `kh_htdv*`   | –                          |        | – P7 |

## Báo giá, hợp đồng, dự án, công việc, thông báo (S4b)

| Action cũ | Hàm cũ | Endpoint | Quyền | Trạng thái |
| --------- | ------ | -------- | ----- | ---------- |
| `list`/`get` BaoGia | `api_list_` | `GET /v1/quotes`, `GET /v1/quotes/{id}` | HD_XEM | ✓ |
| `save` BaoGia | `quote_save_` | `POST /v1/quotes`, `PATCH /v1/quotes/{id}` | HD_SUA | ✓ |
| `quotePrice` | `quote_price_` | `POST /v1/quotes:price` | HD_SUA | ◐ dịch vụ bậc thang chưa gợi ý giá (chưa chuyển `CH_BacThang`) |
| `qoLink`, `qoSend` | `qo_linkApi_`, `qo_send_` | `POST /v1/quotes/{id}:send` | HD_SUA | ◐ không gửi email |
| (nút Từ chối) | `quote_save_` | `POST /v1/quotes/{id}:reject` | HD_SUA | ✓ |
| `publicQuote`, `publicQuoteDecide` | `qo_publicView_`, `qo_decideCore_` | `/v1/public/quotes/{token}`, `:decide` | token | ◐ đồng ý không tự chấp nhận |
| `docView` (báo giá) | `doc_render_` | `GET /v1/quotes/{id}/pdf` | HD_XEM | ◐ một mẫu cố định |
| `quoteAccept` | `quote_accept_`, `link_orderFromQuote_`, `da_onQuoteAccept_` | `POST /v1/quotes/{id}:accept` | HD_SUA | ✓ một transaction |
| `orders`, `orderGet` | `don_list_`, `don_get_` | `GET /v1/orders`, `GET /v1/orders/{id}` | DH_XEM | ✓ |
| `orderSave` | `don_save_` | `POST /v1/orders`, `PATCH /v1/orders/{id}` | DH_SUA | ◐ không chặn đơn trùng, không theo dõi chữ ký số / hóa đơn điện tử, không đổi người giới thiệu |
| `orderStatus` | `don_status_` | `POST /v1/orders/{id}:move-status` | DH_SUA | ✓ |
| `orderPay` | `don_pay_` | `POST /v1/orders/{id}/payments` | DH_SUA + CN_THU | ◐ một đơn mỗi lần, không upload chứng từ (chỉ link) |
| `orderRefund` | `don_refund_` | `POST /v1/orders/{id}:refund` | DT_QL | ✓ thêm kiểm phạm vi khách |
| `orderContract` | `link_orderContract_` | `POST /v1/orders/{id}:create-contract` | DH_XEM + HD_SUA | ✓ |
| (khi đóng dự án) | `da_onDoneDon_` | trong `POST /v1/projects/{id}:move-status` | | ✓ |
| `orderDelete`, `gtConfirm`, `gtReceive`, sổ quỹ | `Sales.js` | – | | – P7 |
| `list`/`get`/`save` HopDong | generic | `GET /v1/contracts…`, `PATCH` | HD_XEM / HD_SUA | ✓ không tạo tay |
| (sửa trạng thái tay) | – | `POST /v1/contracts/{id}:activate` | HD_SUA | ✓ |
| `contractLiquidate` | `link_liquidate_` | `POST /v1/contracts/{id}:liquidate` | HD_SUA | ✓ |
| `projects`, `projectGet`, `projectSave` | `da_*` | `/v1/projects`, `:move-status` | DA_XEM / DA_TAO | ◐ không có trao đổi, thư mục Drive, đổi đơn/báo giá gắn sau khi tạo |
| `projectTemplate` | `da_genTasks_` | `POST /v1/projects/{id}:generate-tasks` | quản lý dự án | ✓ |
| `list`/`get`/`save` CongViec | `task_save_` | `/v1/tasks`, `:move-status` | KH_XEM / CV_SUA / CV_GIAO | ◐ không có duyệt, báo cáo gắn việc, khóa sổ |
| `taskCheck` | `task_check_` | `POST /v1/tasks/{id}/checklist/{itemId}:check` | CV_SUA | ✓ |
| `tbList`, `tbRead` | `Workflow.js` | `/v1/notifications` | đăng nhập | ✓ |
| – | – | `GET /v1/services`, `/v1/users`, `/v1/project-templates` | | mới, cho form web |
| – | – | `GET /v1/health/ready` | công khai | mới (S6b-api): kiểm Postgres và Redis, 503 khi lỗi |
| – | – | `POST`, `DELETE /v1/me/push-tokens` | nhân viên đăng nhập | mới (S6b-api): lưu token Expo; S6i gửi push nền (không đổi API) |

## Công nợ, hóa đơn tháng, bậc thang (S7c)

`list`, `save`, `remove` là action chung theo bảng (`Api.js:api_dispatch_`, tham số `t`).

| Action cũ                         | Hàm cũ                        | Endpoint                                    | Quyền       | Trạng thái |
| --------------------------------- | ----------------------------- | ------------------------------------------- | ----------- | ---------- |
| `list` `t=CongNo`                 | `debt_view_`                  | `GET /v1/receivables`                       | CN_XEM      | ✓ thêm lọc `tuoi_no`, `con_no`, tổng cả bộ lọc |
| –                                 | –                             | `GET /v1/receivables/{id}`                  | CN_XEM      | ✓ kèm phiếu thu đã phân bổ |
| `quickPay`                        | `debt_quickPay_`              | `POST /v1/receivable-payments`              | CN_THU      | ✓ |
| `cnAdjust`                        | `cn_adjust_`                  | `POST /v1/receivables/{id}:adjust`          | CN_GIAMTRU  | ✓ quyền mới (Q13) |
| `generateDebts`                   | `debt_generate_`              | `POST /v1/receivables:generate`             | CN_LAP + CN_XEM | ✓ thêm `xem_truoc` |
| `recalcDebts`                     | `debt_recalc_`                | `POST /v1/receivables:recalculate`          | CN_LAP + CN_XEM | ✓ thêm `xem_truoc` |
| `list` `t=HoaDonThang`            | –                             | `GET /v1/monthly-invoices`                  | KH_XEM      | ✓ |
| `save`, `remove` `t=HoaDonThang`  | `api_save_` → `debt_recalc_`  | `POST/PATCH/DELETE /v1/monthly-invoices…`   | HS_SUA      | ✓ tính lại cùng transaction |
| `list` `t=CH_BacThang`            | –                             | `GET /v1/fee-tiers`                         | CN_XEM      | ✓ |
| `save` `t=CH_BacThang`            | –                             | `PUT /v1/fee-tiers/{maDv}`                  | CAIDAT      | ✓ thay cả nhóm, kiểm Q2, Q5 |
| hủy phiếu thu công nợ             | `tc_cnUndo_`                  | –                                           |             | – lát sau |
| `debtOldPreview`, `debtOldCommit` | nhập nợ cũ                    | –                                           |             | – Q20, để sau |
| đối chiếu, nhắc nợ, gia hạn, rủi ro | `Finance.js`                | xem mục S7e bên dưới                        |             | ✓ API lát e-API; giao diện lát e-web |

## Đối chiếu, nhắc nợ, gia hạn, rủi ro (S7e-API)

Đối chiếu, nhắc nợ và rủi ro là **ảnh chụp toàn bộ** công nợ của khách, nên người dùng bị giới hạn một mảng nghiệp vụ
nhận 403 `can_mang_tat_ca`; job không bị giới hạn. Gửi tay (biên bản, nhắc nợ, thông báo rủi ro) trả link và nội dung mẫu
như `quotes:send`; chỉ job tự động đi qua cổng `EmailSender` (chưa có SMTP: không có cổng thì job không gửi, không ghi là đã gửi).

| Hàm cũ | Endpoint | Quyền | Ghi chú |
| ------ | -------- | ----- | ------- |
| `fin_ledger_` | `GET /v1/customers/{id}/ledger` | CN_XEM | sổ chi tiết, có dòng giảm trừ và dòng lưu trữ |
| `fin_dcPreview_` | `POST /v1/reconciliations:preview` | CN_XEM | chỉ tính |
| `fin_dcCreate_` | `POST /v1/reconciliations` | CN_LAP | chụp số liệu; khóa chia sẻ các dòng công nợ của khách |
| `fin_dcSend_` | `POST /v1/reconciliations/{id}:send` | CN_LAP | link 30 ngày (`DC_HanXacNhanNgay`), thu hồi link cũ |
| `fin_dcResolve_` | `POST /v1/reconciliations/{id}:resolve` | CN_LAP | |
| `fin_dcByToken_`, `fin_dcRespond_` | `GET`, `POST /v1/public/reconciliations/{token}…` | công khai | giới hạn 60 lần/phút/IP; không tự "coi như đồng ý" khi hết hạn |
| `fin_nnQueue_` | `GET /v1/dunning/queue` | CN_XEM | gồm đơn hàng quá hạn |
| `fin_nnSend_`, `fin_nnLog_` | `POST /v1/customers/{id}/dunning:send`, `…/dunning-log` | CN_THU | |
| `fin_nnDaily_` | bước `nhac_no` của `jobs:daily` | – | mặc định tắt (`NhacNo_CauHinh.bat`) |
| cấu hình nhắc nợ | `GET/PUT /v1/settings/dunning` | CAIDAT | |
| `gh_create_`, `gh_decide_`, `gh_cancel_` | `/v1/payment-extensions…` | CN_XEM; duyệt theo `co_the_quyet_dinh_gia_han` | |
| `rr_need_`, `rr_notice_`, `rr_result_`, `rr_propose_`, `rr_decide_`, `rr_restore_` | `/v1/debt-risk…` | CN_XEM, CN_THU, CN_LAP, CN_DUYET | |
| `rr_daily_` | bước `rui_ro_no` của `jobs:daily` | – | mặc định tắt (`RuiRoNo_CauHinh.bat`) |
| cấu hình rủi ro | `GET/PUT /v1/settings/debt-risk` | CAIDAT | |

Khác hệ cũ: `rr_touchFlush_` (đồng bộ hồ sơ sau thu/giảm trừ) chỉ chạy khi cấu hình rủi ro bật, như hệ cũ; hệ mới chạy trong
cùng transaction với thu/giảm trừ. Danh sách rủi ro chỉ trả hồ sơ đã có (mở bằng job hoặc `POST /v1/debt-risk`), không
quét trực tiếp khi đọc.

## Gia hạn dịch vụ và chữ ký số (S18)

"Gia hạn" ở đây là gia hạn **hạn dùng** dịch vụ, khác `/v1/extensions` (gia hạn thanh toán). Đọc `KH_XEM` (chỉ nhân viên), ghi `TK_SUA`, màn nhắc `GH_XEM`; phạm vi khách như mọi route khách.

| Hệ cũ | Hệ mới |
|---|---|
| `cks_list_`, `cks_get_`, `cks_save_`, `cks_delete_` | `GET/POST /v1/digital-signatures`, `GET/PATCH/DELETE /v1/digital-signatures/{id}` |
| `cks_renew_` | `POST /v1/digital-signatures/{id}:renew` (`cach`: `cung` hoặc `moi`) |
| `cks_stop_`, dùng lại | `POST …/{id}:stop`, `POST …/{id}:resume` |
| `cks_review_`, `cks_bulk_` | `GET /v1/digital-signatures:review`, `POST /v1/digital-signatures:bulk-stop` |
| `DichVuCoHan` (lưu qua `crud`) | `GET/POST /v1/term-services`, `GET/PATCH/DELETE /v1/term-services/{id}` |
| `gh_list_` | `GET /v1/renewals` |
| `gh_mark_` | `POST /v1/digital-signatures/{id}:contact`, `POST /v1/term-services/{id}:contact` |
| cài đặt `GH_MocNhac`, hằng `CKS_WARN_DAYS` | `GET/PUT /v1/settings/renewals` (`CAIDAT`) |
| `cks_reminders_`, `gh_tasks_` | bước `nhac_gia_han` của `jobs:daily` (công tắc `NhacGiaHanTuDong`, mặc định tắt) |

Khác hệ cũ: ghi nhận liên hệ `da_gia_han`/`khong_gia_han` đóng luôn việc nhắc đang mở; việc nhắc ghi `ky = <mã>@<ngày hết hạn>`;
`doi_tac_code` ẩn khi thiếu `GIA_NHAP`; khách hàng đăng nhập không dùng các route này (cổng khách là việc 2.6).

## Báo cáo thuế (S7-M2 lát e)

Quy tắc chuyển trạng thái là hàm thuần ở `@dnl/domain` `bao-cao-thue.ts` (golden bộ A `G18`–`G22`). Mọi lệnh ghi cần
`Idempotency-Key` và `If-Match`, khóa advisory khóa sổ → việc → phiếu (ADR-008 mục 6). Lát e chỉ cho nhân viên; khách duyệt
trong app (`KH_DUYETBC`) và phát file có kiểm quyền là lát f.

| Hàm cũ (`Reports.js`) | Endpoint | Quyền | Ghi chú |
| --------------------- | -------- | ----- | ------- |
| `bc_detail_`, `bc_actions_` | `GET /v1/reports`, `GET /v1/reports/{id}` | KH_XEM | chi tiết kèm `lich_su`, `yeu_cau`, `thao_tac`, `muc_xac_nhan` |
| `bc_save_` | `POST /v1/reports`, `PATCH /v1/reports/{id}` | BC_LAP | sửa chỉ khi Nháp / Trả về |
| `bc_submit_` | `POST /v1/reports/{id}:submit` | BC_LAP | chốt cờ quy trình (`bc_rule_`, Q7); không xóa người duyệt cũ, như hệ cũ |
| `bc_approve_` | `POST /v1/reports/{id}:approve` | KH_XEM + `BC_DUYET1` / `BC_DUYET2` theo cấp | điểm kiểm soát 3: hai cấp hai người |
| `bc_reject_` | `POST /v1/reports/{id}:return` | như duyệt | `muc[]` bắt buộc, mỗi mục một yêu cầu bổ sung |
| `bc_resolve_` | `POST /v1/reports/{id}/requests/{requestId}:resolve` | BC_LAP | |
| `bc_sendKH_` | `POST /v1/reports/{id}:send-customer` | BC_LAP | trả link + nội dung mẫu, nhân viên tự gửi; hạn `BC_HanLinkNgay` (mặc định 14 ngày); thu hồi link cũ |
| `bc_khManual_` | `POST /v1/reports/{id}:customer-decision` | BC_LAP | nhân viên ghi thay: kênh, người xác nhận, file bằng chứng bắt buộc; thu hồi link |
| `bc_byToken_`, `bc_publicView_`, `bc_publicDecide_` | `GET`, `POST /v1/public/reports/{token}…` | công khai | 60 lần/phút/IP; xem tối thiểu, không link file; dùng một lần |
| `bc_filed_` | `POST /v1/reports/{id}:file` | BC_LAP | `lan_nop + 1`, xóa kết quả lần trước |
| `bc_accepted_` | `POST /v1/reports/{id}:authority-result` | BC_LAP | chưa ghi giấy phép ĐKDN vào khách (lát sau) |
| `bc_confirm_`, `bc_checklist_`, `bc_complete_` | `POST /v1/reports/{id}:confirm` | BC_XACNHAN | Trưởng nhóm không có quyền này |
| `bc_sendResult_` | `POST /v1/reports/{id}:send-result` | BC_LAP | trả nội dung mẫu + danh sách file |
| `bc_reminders_` | bước `nhac_bao_cao` của `jobs:daily` | – | mặc định tắt (`NhacBaoCaoTuDong`); chỉ thông báo trong app |
| `bc_zip_`, `bc_upMany_`, `bc_blobs_` | – | | – file vẫn là link; zip, upload để sau |
| `bc_customerDecide_`, `bc_notifyCustomerUsers_` | – | | – khách duyệt trong app ở lát f |

Khác hệ cũ: Admin không tự duyệt phiếu mình lập; việc **cần quản lý xác nhận** không bị luồng báo cáo đóng (đóng qua Xác nhận
trên Bảng việc), xem `docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md`.

## Quy tắc khác hệ cũ (S4b)

| Quy tắc | Hệ cũ | Hệ mới |
| ------- | ----- | ------ |
| Sửa báo giá | ghi đè cả bản ghi; client chèn được trạng thái, người lập | chỉ trường gửi lên; chỉ khi Nháp, Đã gửi, Yêu cầu sửa; trạng thái đổi bằng hành động riêng |
| `quotePrice` | không kiểm quyền | HD_SUA |
| Khách hàng cuối trên dòng báo giá | chỉ kiểm tồn tại | phải trong phạm vi |
| Link duyệt | dùng lại token, gia hạn không áp vào link cũ | `:send` thu hồi link cũ, cấp link mới; quá hạn trả 410 |
| Khách phản hồi | không biết báo giá có đổi sau khi mở trang | `:decide` gửi `version`, cũ thì 409 `bao_gia_da_thay_doi` |
| Khách đồng ý | tự chấp nhận nếu `BG_TuChuyenDon` | không tự chấp nhận, báo nhân viên |
| Số hợp đồng | quá 999 quay về 000 | số dài thêm |
| Kích hoạt hợp đồng | không kiểm | đủ khách, số không trùng, ngày ký, từ/đến ngày, giá trị |
| Sửa hợp đồng đã hiệu lực | mọi trường | chỉ ghi chú và đường dẫn file |
| Sinh việc mẫu | chạy lại nhân đôi | từ chối nếu đã sinh |
| Trạng thái việc | không kiểm | kiểm enum và bước trước; tick đầu mục đầu tiên cũng kiểm bước trước |
| Báo giá, hợp đồng, dự án, việc, đơn | khách hàng đăng nhập xem được một phần | chỉ nhân viên (cổng khách ở P7) |
| Chấp nhận báo giá | mọi trạng thái trừ Chấp nhận; không kiểm phạm vi; ghi từng bước, lỗi giữa chừng để lại dữ liệu dở | chỉ Nháp, Đã gửi, Khách đồng ý; kiểm phạm vi báo giá và khách; một transaction |
| Tạo đơn khi chấp nhận | tạm đóng vai Admin nếu thiếu DH_SUA, GIA_NHAP | quyền HD_SUA trên báo giá là đủ; giá nhập, NCC, hoa hồng NCC lấy đúng theo báo giá |
| Hoàn tiền | DT_QL, không kiểm phạm vi khách, không kiểm ngày | DT_QL và khách trong phạm vi; ngày không sau hôm nay |
| Hai người thu cùng lúc | khóa ghi chung của cả app | khóa dòng đơn; không thu vượt số còn lại |
| Tỷ lệ hoa hồng người giới thiệu | mặc định theo bảng người giới thiệu | chưa có bảng: mặc định 0, GIA_NHAP hoặc HH_QL sửa tay |
| Hoa hồng người giới thiệu trên phần NCC (`HHNGT_GT`) | tính lại theo cài đặt người giới thiệu | giữ giá trị đang lưu, không tính lại |
| Đơn hoàn thành theo dự án | đóng vai Admin để lưu đơn | quy tắc của việc đóng dự án, ghi nhật ký theo người đóng |
| Nhân viên giao đơn cho người khác | âm thầm đổi về chính mình | từ chối khi sửa; khi tạo vẫn tự phụ trách |

## Đổi tên trường

Tên trường API là tên cột mới (`docs/migration-mapping.md`), ví dụ `TenDN` → `ten_dn`, `MaKH` → `code`.
Tham chiếu dùng `id` (uuid), không dùng mã cũ: `MaLH` → `lien_he_id`, `NV_PhuTrach` → `nv_phu_trach`.
Enum trả mã không dấu (`Tư vấn` → `tu_van`); nhãn lấy từ `nhan_enum()` trong `@dnl/domain`.

## Quy tắc khác hệ cũ (S4a)

| Quy tắc | Hệ cũ | Hệ mới |
| ------- | ----- | ------ |
| Trùng MST | chỉ chặn khi tạo, so nguyên chuỗi | chặn cả khi sửa, bỏ dấu cách và dấu chấm |
| Gắn `lien_he_id` có sẵn | chỉ kiểm tồn tại | phải trong phạm vi (nhập SĐT trực tiếp vẫn gắn vào liên hệ đã có) |
| Gắn khách đã xóa | xóa cứng nên không gặp | khách xóa mềm bị từ chối |
| Giao người liên hệ | không kiểm | chỉ trong nhóm của mình; người được gán phải là nhân viên |
| Bỏ trống NV phụ trách khi sửa | cho phép | từ chối (khách, người liên hệ, cơ hội) |
| Hình thức chăm sóc nhập tay | mọi giá trị trong danh sách | không nhận "Đổi giai đoạn", "Báo giá" |
| Chọn mảng nghiệp vụ | sheet `CH_MangNghiepVu` | `GET/PUT /v1/business-areas` (bảng `sys.mang_nghiep_vu`; trống thì dùng bảng mặc định `mang_macDinh_` trong `@dnl/domain`) |
