# Đối chiếu app đang build với đặc tả 36 menu

Phiên S34 (2026-12-16). Đi cùng [kế hoạch bổ sung](ke-hoach-bo-sung-36-menu.md) (phiên, checklist, câu hỏi).

## Cách đọc

- **Đặc tả:** `DNL_CRM_Dac_ta_36_menu_V2.md` (ngoài repo; khảo sát app Apps Script ngày 2026-12-15, giao diện 3.16.28, máy chủ 3.16.29).
- **Mã đối chiếu:** `origin/main` tại `6ac1b93` (sau PR #82). Đối chiếu bằng cách **đọc mã**, không chạy app, không bấm thử, không đọc dữ liệu khách. Nhãn ✅ nghĩa là "có mã", chưa phải "đã nghiệm thu".
- **Cập nhật S80 (2026-12-24, `5afa5c3`):** sửa các dòng đã cũ (menu 02, 08, 10, 24, 34) và đếm lại bảng tổng hợp. Danh sách tính năng chưa làm và mức ảnh hưởng: [`ra-soat-truoc-van-hanh.md`](ra-soat-truoc-van-hanh.md).
- **Cập nhật S92 (2026-12-25, `8bda32b`):** các dòng menu 18, 28–31 đã được phiên S82–S90 ghi; sửa dòng menu 30 sau S90 và đếm lại số tổng. Menu 18 mới có API, web đang làm. Web menu 18 xong ở S95 (menu 18 lên "Phần lớn đã có", số tổng đã đếm lại).
- **Cập nhật S106 (2026-12-26):** menu 19–21 sau API (S105) và web (S106), đếm lại số tổng.
- **Trạng thái:** ✅ đã có · 🟡 một phần · ❌ thiếu. "Chỉ DB" = có bảng/cột (và ETL nếu tab cũ đã chuyển) nhưng chưa có API/web.
- **Viết tắt đường dẫn:**

| Tắt | Thư mục |
|---|---|
| `W/` | `apps/web/src/features/` |
| `A/` | `apps/api/src/` |
| `DB/` | `apps/api/src/db/schema/` |
| `D/` | `packages/domain/src/` |
| `OAS` | `packages/contracts/openapi/openapi.yaml` ("không có trong OAS" = không có endpoint) |

- **Lưu ý về nguồn hệ cũ:** bản mã tại `E:\Home_PC\DNL_CRM_v1` là **3.16.26**, cũ hơn app được khảo sát. Tìm trong `App*.html` không thấy màn `zalo-kh` (menu 06) và chiến dịch ZNS (menu 07). Hai menu này (và có thể một số chi tiết khác) cần bản mã mới trước khi port quy tắc (câu hỏi C1).
- Mobile (`apps/mobile`) chỉ có khách, cơ hội, việc, thông báo, công nợ đọc. Đặc tả mô tả bản web nên bảng dưới không chấm mobile.

## Tổng hợp

36 menu: **24 phần lớn đã có, 8 một phần, 4 chưa có**. Đếm theo dòng trong các bảng dưới: 156 ✅, 36 🟡, 24 ❌ (dòng to nhỏ khác nhau, không phải % khối lượng). "Phần lớn đã có" = ít nhất 60% số dòng là ✅.

| # | Menu | ✅ | 🟡 | ❌ | Mức |
|---|---|---:|---:|---:|---|
| 01 | Tổng quan | 12 | 2 | 1 | Phần lớn đã có |
| 02 | Bảng việc tháng | 9 | 0 | 0 | Phần lớn đã có |
| 03 | Lịch công việc năm | 6 | 1 | 0 | Phần lớn đã có |
| 04 | Theo dõi nhập liệu PMKT | 7 | 0 | 0 | Phần lớn đã có |
| 05 | Nhận chứng từ | 5 | 1 | 0 | Phần lớn đã có |
| 06 | Khách sắp mất Zalo | 0 | 0 | 3 | Chưa có |
| 07 | Chiến dịch ZNS | 0 | 0 | 5 | Chưa có |
| 08 | Khách hàng | 11 | 2 | 2 | Phần lớn đã có |
| 09 | Cơ hội | 4 | 1 | 2 | Một phần |
| 10 | Người liên hệ | 6 | 2 | 1 | Phần lớn đã có |
| 11 | Tổng quan bán hàng | 2 | 0 | 0 | Phần lớn đã có |
| 12 | Đơn hàng | 6 | 4 | 1 | Một phần |
| 13 | Gia hạn dịch vụ | 5 | 0 | 0 | Phần lớn đã có |
| 14 | Khảo sát hài lòng | 4 | 0 | 0 | Phần lớn đã có |
| 15 | Hợp đồng & báo giá | 9 | 1 | 0 | Phần lớn đã có |
| 16 | Công việc | 13 | 0 | 1 | Phần lớn đã có |
| 17 | Dự án | 5 | 3 | 0 | Phần lớn đã có |
| 18 | Đề xuất nội bộ | 2 | 1 | 0 | Phần lớn đã có |
| 19 | Hiệu suất | 0 | 2 | 0 | Một phần |
| 20 | KPI & thù lao | 1 | 1 | 0 | Một phần |
| 21 | KPI kế toán | 2 | 0 | 0 | Phần lớn đã có |
| 22 | Hồ sơ & dữ liệu | 6 | 3 | 3 | Một phần |
| 23 | Báo cáo & phê duyệt | 4 | 1 | 0 | Phần lớn đã có |
| 24 | Trao đổi với khách | 0 | 1 | 0 | Một phần |
| 25 | Báo cáo công việc (nhân viên) | 1 | 0 | 0 | Phần lớn đã có |
| 26 | Bàn giao | 1 | 1 | 0 | Một phần |
| 27 | Công nợ | 11 | 4 | 0 | Phần lớn đã có |
| 28 | Đối tác & phải trả | 1 | 2 | 0 | Một phần |
| 29 | Người giới thiệu | 1 | 1 | 0 | Một phần |
| 30 | Sổ thu chi | 3 | 0 | 0 | Phần lớn đã có |
| 31 | Lãi lỗ | 1 | 0 | 0 | Phần lớn đã có |
| 32 | Người dùng | 4 | 0 | 0 | Phần lớn đã có |
| 33 | Sao lưu dữ liệu | 1 | 3 | 0 | Một phần |
| 34 | Cài đặt | 10 | 2 | 2 | Phần lớn đã có |
| 35 | Hướng dẫn | 1 | 0 | 0 | Phần lớn đã có |
| 36 | Sức khỏe hệ thống | 2 | 0 | 0 | Phần lớn đã có |

## Nhóm Tổng quan & nghiệp vụ hằng ngày (01–07)

### 01. Tổng quan

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Bộ lọc phạm vi NV (được phép / của tôi / từng người) | ✅ | `W/dashboard/thanh-bo-loc.tsx` (S51): quản lý chọn NV trong cây, bấm tên NV ở bảng lọc, bấm lại bỏ lọc; nhân viên luôn "của tôi"; e2e `tong-quan.spec.ts` |
| Bộ lọc mảng, trạng thái khách, kỳ (hôm nay…khoảng tùy chọn) | ✅ | như trên; bộ lọc nằm trên URL (`bo-loc.ts`); thẻ mở màn đích kèm đúng bộ lọc (`/tasks`, `/receivables`, `/reports`, `/contracts` đọc `khach_tt`, `han_tu`, `han_den`, `qua_han`, `nguoi_thuc_hien`) |
| Khối Khách hàng tôi quản lý (tổng, đang hợp tác, tạm dừng, ngừng, hoàn thành; bảng theo NV, chưa phân công; liên kết theo tình trạng DN) | ✅ | `W/dashboard/khach-quan-ly.tsx` (S72): số trong ô, bảng theo NV và theo tình trạng DN bấm mở `/customers` đúng nhóm |
| Khối Đề xuất hoàn thành DV + nút Xem & duyệt | ✅ | `W/dashboard/de-xuat.tsx`: hộp thoại chọn nhiều, duyệt hàng loạt (tối đa 500), kết quả bỏ qua kèm lý do |
| Kết quả theo kỳ (doanh thu chưa VAT, tiền thu, đơn mới, khách mới, việc đúng hạn, báo cáo đúng hạn, % so kỳ trước) | ✅ | `W/dashboard/ket-qua.tsx`; kỳ trước bằng 0 hiện "—" |
| Công việc & báo cáo (quá hạn, hôm nay, 7 ngày, dự án trễ, đơn pháp lý chưa mở dự án, PMKT quá hạn, phiếu chờ, chứng từ chưa nhận, tin chưa đọc, BC nhân viên) | 🟡 | `the-chi-so.tsx` (S51, S72): đủ trừ BC nhân viên (hệ mới chưa có tính năng); thẻ PMKT, đơn pháp lý, tin chưa đọc chưa mở được danh sách khớp đúng số |
| Tài chính: phải thu, quá hạn, tuổi nợ | ✅ | `W/dashboard/khoi.tsx`, `A/cong-no/`; biểu đồ phí theo kỳ, tuổi nợ, cơ hội theo bộ lọc (`bieu_do`, S72) |
| Tài chính: chờ số liệu hóa đơn; nợ thuế, BHXH/KPCĐ | ✅ | thẻ `cong_no_cho_so_lieu`, `no_thue`, `no_bao_hiem`; thẻ nợ thuế/BH mở `/records` (K09) |
| Cảnh báo hồ sơ khách (HĐĐT hết/dưới 50 số, CKS <30 ngày, HĐ sắp hết) | ✅ | `W/dashboard/canh-bao.tsx`: HĐĐT, CKS, hợp đồng, chứng từ; dịch vụ có hạn ngoài CKS là thẻ riêng (S72) |
| Bảng Việc cần xử lý | ✅ | `W/dashboard/khoi.tsx` (KhoiViec) |
| Bảng Báo cáo chờ tôi duyệt/xác nhận | 🟡 | có thẻ số (bấm mở `/reports`); chưa có bảng danh sách phiếu chờ riêng |
| Bảng khối lượng việc theo NV | ✅ | `KhoiKhoiLuong` (quản lý) |
| Tìm toàn hệ thống | ✅ | `components/tim-nhanh.tsx` (Ctrl+K) và ô tìm trên Tổng quan dùng `GET /v1/search` (khách, đơn, báo giá, hợp đồng, báo cáo, việc, dự án, cơ hội, liên hệ) |
| Chuông thông báo | ✅ | `apps/web/src/components/chuong.tsx` |
| Trợ giúp theo ngữ cảnh (nút ?) | ❌ | xem menu 35 |

### 02. Bảng việc tháng

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Của tôi / Nhóm / Toàn công ty; chọn tháng | ✅ | `apps/web/src/app/(app)/work-board`, `A/bang-viec/` |
| Ma trận khách × nhóm việc, nhiều việc một ô, việc tồn | ✅ | `W/bang-viec/bang.tsx`, `D/bang-viec.ts` |
| Lọc còn việc/quá hạn, loại khách, tìm khách | ✅ | `W/bang-viec/bang.tsx` |
| Tổng đã xong/đúng hạn/đang làm/quá hạn, KPI tạm tính, việc ở khách người khác | ✅ | như trên |
| Cấu hình nhóm/cột việc | ✅ | `settings/work-board`, `sys.cau_hinh_bang_viec` |
| Chờ tôi duyệt, chốt điểm tháng | ✅ | `W/bang-viec/duyet.tsx`, `/v1/work-board:close-month` |
| Xuất Excel | ✅ | `W/bang-viec/xuat.ts` |
| Lưới gọn, In | ✅ | `W/bang-viec/luoi-gon.tsx`, nút In ở tab Bảng việc (S39; lưới gọn theo bản 3.16.26, chưa đối chiếu) |
| Nhóm "Thông báo nộp" (nợ thuế/BH) đủ nguồn | ✅ | API nợ thuế, BHXH/KPCĐ đã có (K08); `A/bang-viec/du-lieu-thang.ts` đọc cả hai (kiểm S80 bằng mã) |

### 03. Lịch công việc năm

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Chọn năm, mảng, loại pháp luật/nội bộ; theo tháng/bảng năm; tìm | ✅ | `W/viec-dinh-ky/lich.tsx`, `/v1/compliance-calendar` |
| Sắp đến hạn 30 ngày; In | ✅ | `lich.tsx` (`window.print`) |
| Excel | ✅ | `W/viec-dinh-ky/xuat.ts` (S39) |
| Trường: loại, mảng, tên, chu kỳ, tháng, ngày (`cuoi`), lùi ngày nghỉ, từ/đến năm, áp dụng cho, căn cứ, hướng dẫn, link, phụ trách | ✅ | `DB/ops.ts` `lich_nghia_vu` |
| Gắn mẫu tự giao việc | 🟡 | gắn từ phía mẫu việc (`W/viec-dinh-ky/mau-viec.tsx` "Dòng lịch nghĩa vụ"), form lịch chỉ hiển thị |
| Cảnh báo căn cứ chưa rà soát; rà soát | ✅ | `/v1/compliance-calendar/{id}:review` |
| Danh mục ngày lễ | ✅ | `settings/holidays` |

### 04. Theo dõi nhập liệu PMKT

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Tab Tháng: chọn tháng, tìm khách, lọc NV, trạng thái | ✅ | `W/bang-viec/khoa-so.tsx` |
| Cột Chứng từ, HĐ vào/ra, Tiến độ, Đối chiếu TK, Hạn | ✅ | `W/pmkt/thang.tsx` (S41) |
| Gửi duyệt, xác nhận, trả lại, đối chiếu TK | ✅ | `/v1/tasks/{id}`: `:submit`, `:confirm`, `:return`, `:reconcile` |
| Khóa / mở khóa sổ, lý do, nhật ký | ✅ | `/v1/period-locks`, `ops.khoa_so_nhat_ky` |
| Tab Năm, tab Nhân viên | ✅ | `W/pmkt/nam.tsx`, `nhan-vien.tsx` (S41) |
| Tab Phần mềm & phân quyền (phần mềm, hình thức, CSDL, hạn bản quyền, 5 quyền, ngày sao lưu, chế độ KT, tài khoản) | ✅ | `W/pmkt/phan-mem.tsx` (S41) |
| Excel/PDF | ✅ | cả 4 tab: Xuất Excel, In (lưu PDF bằng trình duyệt) |

### 05. Nhận chứng từ

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Chọn khách, kỳ, loại chứng từ, trạng thái, ngày nhận, ghi chú | ✅ | `W/viec-dinh-ky/chung-tu.tsx`, `/v1/document-checklists` |
| Tải ảnh/PDF/Excel/Word (≤ 20 MB, kiểm quyền) | ✅ | `components/tep.tsx`, `D/tep.ts`, `A/tep/` |
| Chụp bằng camera điện thoại | ✅ | `/document-receipts`, `capture` (S41); chưa thử máy thật |
| Màn "nhận" nhanh một bước (nhiều tệp một lần) | ✅ | `W/viec-dinh-ky/nhan-chung-tu.tsx` (tối đa 10 tệp) |
| Lưu & báo khách đã nhận, gửi lại khi lỗi | 🟡 | email, "Báo lại" (S41); Zalo sau lát e |
| Lịch sử từng lần nhận (tệp, nguồn, người nhận, lúc, kết quả báo) | ✅ | `/document-receipts` (S41) |

### 06. Khách sắp mất Zalo

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách Sắp đóng / Đã đóng theo cửa sổ 48 giờ | ❌ | không có API/web; `lien_he.zalo_tuong_tac_cuoi` chỉ DB |
| Lời nhắn soạn sẵn, gợi ý kênh, ghi đã nhắc | ❌ | quy tắc cửa sổ đã có ở `D/kenh-gui.ts`; chờ Zalo lõi (S7-M3 lát d) |
| Một người liên hệ thuộc nhiều DN không nhân dòng | ❌ | chưa có màn |

### 07. Chiến dịch ZNS

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Tạo chiến dịch: lọc, loại trừ, xem trước, ước phí, gửi thử | ❌ | không có bảng, API, web |
| Duyệt; gửi ngay / hẹn giờ / chia đợt | ❌ | hàng đợi `sys.tin_di` có enum `zns` nhưng chưa có kênh gửi |
| Ngân sách, trần ngày, giới hạn tần suất, chặn trùng mẫu, khung 08–20h | ❌ | chưa có |
| Từ chối quảng bá, ánh xạ tham số mẫu, nhánh OA khi còn cửa sổ | ❌ | chưa có |
| Báo cáo gửi/thành công/lỗi/phí/phản hồi/đơn 30 ngày/chi phí mỗi đơn | ❌ | chưa có |

## Khách hàng & bán hàng (08–15)

### 08. Khách hàng

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Tìm, lọc trạng thái hợp tác, NV phụ trách | ✅ | `W/customers/index.tsx` |
| Lọc tình trạng DN, lĩnh vực, kỳ kê khai, loại, nguồn, trưởng nhóm, NV pháp lý | ✅ | `W/customers/index.tsx` (S36) |
| Cột: mã, tên, MST, trạng thái, NV kế toán, việc mở/quá hạn | ✅ | như trên |
| Cột: lĩnh vực, kỳ, NV pháp lý, tình trạng DN, đang phục vụ, công nợ, nợ thuế/BH | ✅ | S36; cột nợ thuế/BH hiện trên web (`W/customers/index.tsx`, K09) |
| Kiểm trùng MST | ✅ | `A/crm/customers.service.ts` `kiemTrungMst` |
| Trên form web: tên, MST, loại khách, loại hình, lĩnh vực, địa chỉ, đại diện, chức vụ, SĐT, email, VAT, kỳ kê khai, trạng thái, 3 người phụ trách, ghi chú | ✅ | `FormKhach` |
| Mã định danh, XNK/phụ thu, có lao động, ngày bắt đầu, tình trạng DN, nguồn, CCCD/ngày/nơi cấp, tên DN dự kiến, đầu mối chính | ✅ | S36: `W/customers/form.tsx`, ẩn/hiện theo loại khách |
| Đóng KPCĐ, hạn BHXH/KPCĐ, giấy phép, người giới thiệu, đối tác gửi dịch vụ, đầu mối gửi yêu cầu, khách do đối tác gửi, thư mục Drive | 🟡 | S36, S83 (chọn người giới thiệu); giấy phép chỉ nhận link |
| Thông báo CQT, cơ quan thuế/BHXH quản lý (`KH_CoQuan`) | 🟡 | K08: bảng, API, ETL; web K09 |
| Thêm/sửa dịch vụ khách đang dùng (mức phí riêng, kỳ thu, giảm giá, hạn thu, trạng thái) | ✅ | S36: `W/customers/dich-vu.tsx` (giá cần `KH_PHI`) |
| Gắn/gỡ người liên hệ, vai trò, nhận thông báo | ✅ | S36: `W/customers/lien-he.tsx` |
| Nhập khách & dịch vụ, xuất Excel | ❌ | không có |
| Tra MST | ❌ | không có |
| Đề xuất hoàn thành DV | ✅ | `W/dashboard/de-xuat.tsx`, `/v1/overview/service-completion-proposals` (Tổng quan, S52/S72) |
| Hồ sơ 360 (dịch vụ, bán hàng, dự án, công nợ, chứng từ, CKS) | ✅ | `ChiTietKhach` |

### 09. Cơ hội

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Kanban/giai đoạn, tìm, lọc người phụ trách, tổng theo giai đoạn | ✅ | `W/leads/kanban.tsx`, `/v1/leads` |
| Form: liên hệ có sẵn hoặc mới, tên DN dự kiến, giá trị, nguồn, phụ trách, dự kiến chốt, hẹn tiếp, tên, ghi chú | ✅ | `W/leads/form.tsx` |
| Form: chọn DN có sẵn, dịch vụ quan tâm | ✅ | `W/leads/form.tsx` |
| Form: Zalo liên hệ, người giới thiệu | ❌ | `ngt_code` chỉ DB/lọc |
| Lọc thời gian thắng/thua | 🟡 | chỉ `dong_trong_ngay` |
| Lịch sử chăm sóc, lý do thua, gắn đơn/dự án, tạo hồ sơ khách, tạo báo giá | ✅ | `W/leads/chi-tiet.tsx` |
| Nhập/xuất | ❌ | S56 (K15) không làm: API chưa có nhập/xuất cơ hội; cần phiên API |

### 10. Người liên hệ

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, tìm, lọc người phụ trách | ✅ | `W/contacts/index.tsx`, `/v1/contacts` |
| Họ tên, điện thoại, email, chức danh, địa chỉ, ghi chú, NV chăm sóc | ✅ | `/v1/contacts` |
| Cờ người giới thiệu, lọc theo người giới thiệu | 🟡 | S83: nhãn trên danh sách, tên người giới thiệu ở chi tiết; S84: `/v1/contacts?la_ngt=&ngt_code=`; web chưa có ô lọc |
| Nhiều DN mỗi người (xem) | ✅ | mục Doanh nghiệp ở trang chi tiết |
| Sửa quan hệ theo DN (vai trò, nhận tin, loại tin, kênh) | ✅ | S36: ở hồ sơ khách; trang người liên hệ gắn thêm doanh nghiệp |
| Liên kết Zalo theo người, gửi mã từ hồ sơ | ✅ | `W/zalo/lien-he.tsx`, `/v1/contacts/{id}/zalo` (mã liên kết, đổi mã, gỡ); chưa thử với OA thật |
| Kiểm trùng điện thoại (chặn, báo người đang giữ số nếu xem được) | ✅ | `A/crm/contacts.service.ts` `kiemTrungSdt` |
| Xóa/gỡ người liên hệ | 🟡 | S36: gỡ khỏi doanh nghiệp; chưa xóa khỏi danh bạ |
| Nhập/xuất | ❌ | |

### 11. Tổng quan bán hàng

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Màn riêng, chọn kỳ, tạo đơn | ✅ | S56: `W/sales/index.tsx` (`/sales`, menu "Tổng quan bán hàng"), kỳ d0…y1 và tùy chọn |
| Doanh thu, nhóm DV, khách, nguồn/NV, khách nợ lớn, sắp/hết hạn, đơn giao trễ | ✅ | S56: thẻ số, so kỳ trước, 7 bảng; giá vốn/lợi nhuận chỉ khi có `GIA_NHAP` (API trả `null`) |

### 12. Đơn hàng

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, tìm, lọc trạng thái và thanh toán; 6 trạng thái | ✅ | `W/orders/index.tsx`, `D/enum-nghiep-vu.ts` `TT_DON` |
| Lọc "Đang mở", "Còn phải thu" | 🟡 | lọc theo trạng thái thanh toán |
| Excel | ✅ | `W/orders/index.tsx` |
| CSV, PDF, PDF lưu kho | 🟡 | S56: nút "Xuất CSV" ở danh sách đơn (`W/components/nut-xuat-csv.tsx`). Nút "Xem PDF" ở chi tiết đơn (`GET /v1/orders/{id}/pdf` dựng khi gọi, **không lưu kho**; PDF lưu kho cần API) |
| Đầu đơn: khách, ngày, NV, giao/hình thức/vận chuyển/vận đơn, ghi chú | ✅ | `W/orders/form.tsx` |
| Khách mới ngay trên đơn | ❌ | |
| Người giới thiệu, % hoa hồng | 🟡 | S56: sửa `% hoa hồng` khi có `GIA_NHAP`/`HH_QL` (đơn đã có người giới thiệu); API tạo đơn chưa nhận `ngt_code` |
| Dòng: DV, tên, SL, đơn giá, VAT, thời hạn, ngày bắt đầu, ghi chú, thêm/bỏ dòng | ✅ | `W/orders/form.tsx` |
| Dòng: cách bán, giá nhập, đối tác, hết hạn, serial, NCC, người dùng cuối, ngày hoàn thành DV | ✅ | S56: `W/orders/form.tsx`; giá nhập, đối tác, hoa hồng NCC chỉ hiện khi có `GIA_NHAP` |
| Thu, hoàn tiền, đổi trạng thái, tạo hợp đồng, tạo dự án, lợi nhuận | ✅ | `/v1/orders/{id}` và các hành động |
| Đơn → tự sinh công nợ / gia hạn theo DV | 🟡 | cần xác minh quy tắc; phí định kỳ lập từ `kh_dich_vu` |

### 13. Gia hạn dịch vụ

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách sắp đến hạn, tìm, lọc (hạn, loại, NV, NCC, trạng thái liên hệ), Excel | ✅ | `W/gia-han-dich-vu/sap-den-han.tsx`, `/v1/renewals` |
| Thêm: khách, DV, tên, NCC, serial, từ/hết hạn, ghi chú | ✅ | `W/gia-han-dich-vu/dich-vu.tsx`, `chu-ky-so.tsx` |
| Ghi liên hệ, nhắc gần nhất, gia hạn kỳ mới, ngừng, rà soát | ✅ | `:contact`, `:renew`, `:stop`, `/v1/digital-signatures:review` |
| Gửi email các dòng chọn, ghi kết quả từng dòng | ✅ | S57 API, S60 web `W/gia-han-dich-vu/gui-email.tsx`; chỉ xếp `sys.tin_di`, `EMAIL_CHE_DO` mặc định `tat` (Q22 chưa chốt) |
| Lỗi nghi ngờ: gia hạn cùng chứng thư không đặt lại trạng thái nhắc | ✅ | S57: mục 1–2 đã đúng từ trước, mục 3–5 sửa; test `cong-no-k16-email.int.test.ts` |

### 14. Khảo sát hài lòng

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, lọc trạng thái; gửi thủ công (khách, loại, hồ sơ, kênh) | ✅ | S108 API `/v1/surveys`; S111 web `W/khao-sat` (`/surveys`, nút ở trang khách); e2e `khao-sat.spec.ts` |
| Cài đặt tự gửi (độ trễ, chu kỳ, ngưỡng điểm, hạn link, mẫu) | ✅ | S108 `/v1/settings/surveys`, `jobs:daily`, tắt mặc định; S111 `/settings/surveys` |
| Link công khai, điểm, NPS, ý kiến, cảnh báo | ✅ | S108 `/v1/public/surveys/{token}`; S111 trang `/khao-sat/[token]` |
| Phần điểm khảo sát trong điểm Bảng việc | ✅ | S108 `bang-viec/du-lieu-thang.ts`, `khao-sat.int.test.ts` |

### 15. Hợp đồng & báo giá

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Báo giá: tìm, lọc 7 trạng thái, tạo/sửa, dòng DV, gửi link, khách quyết định, chấp nhận/từ chối, PDF | ✅ | `W/quotes/`, `/v1/quotes`, `/v1/public/quotes/{token}` |
| Xuất danh sách báo giá | ✅ | S56: nút "Xuất CSV" (`/v1/quotes:export`) |
| Form: tên/MST/địa chỉ, liên hệ, SĐT, email, VAT, hiệu lực, lời mở đầu, dòng DV, ghi chú | ✅ | `W/quotes/form.tsx` |
| Form: kiểu văn bản, loại khách, chức vụ, lĩnh vực, chọn khách, CCCD, tên DN dự kiến, thư đề xuất, thời gian thực hiện | ✅ | S56: `W/quotes/form.tsx` |
| Phiên bản báo giá khi khách yêu cầu sửa | ✅ | S56: `W/quotes/phien-ban.tsx` (nút "Tạo bản mới", lịch sử bản, bản cũ chỉ đọc; xem bản cũ qua lọc trạng thái Thay thế) |
| Hợp đồng: danh sách, lọc trạng thái, sửa số/loại/mẫu/ngày/giá trị/file/bản ký/"Xét rằng", kích hoạt, thanh lý | ✅ | `W/contracts/`, `/v1/contracts/{id}` |
| Tạo hợp đồng trực tiếp (không qua đơn/báo giá) | ✅ | S56: `W/contracts/tao-truc-tiep.tsx` |
| Lọc loại, khách; giá trị theo tháng/trọn gói | ✅ | S56: lọc loại, cách tính giá, cột "Cách tính", xuất CSV |
| Sinh văn bản HĐ từ mẫu (DN, hộ KD dự kiến), PDF | 🟡 | S56 web xong: `W/contracts/van-ban.tsx` (lập, sửa Nháp, gửi, bản mới, ký, xem PDF), quản lý mẫu ở Cài đặt → Mẫu văn bản. S71: PDF vẽ đủ khối của bộ mẫu mặc định hệ cũ (trừ 3 khối đối tác, logo); web chưa hiện `canh_bao`. **Chưa có mẫu thật**, mới kiểm bằng mẫu mặc định và dữ liệu giả |
| Phụ lục, nhiều bản ký | ✅ | S56: `TabPhuLuc` (lập, ký); văn bản đã ký khóa, đổi bằng phụ lục. `HopDong_PhuLuc` cũ chưa chuyển (handover S55) |

## Nghiệp vụ (16–26)

### 16. Công việc

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, tìm, lọc người/khách/trạng thái; đang mở, quá hạn, hôm nay, 7 ngày, của tôi, tất cả; Excel | ✅ | `W/tasks/index.tsx` |
| Thẻ Chờ duyệt kết quả, Đã xong | ✅ | lọc nhanh `W/tasks/index.tsx` (S38) |
| Kanban | ✅ | `W/tasks/kanban.tsx` (S38) |
| Email khách từ việc | ✅ | API S63 (`/v1/tasks/{id}/customer-email`, `/v1/task-emails`), S64 web `W/email-khach`; `EMAIL_CHE_DO` mặc định `tat` |
| Chuyển giao (từ NV → sang NV, kèm khách, BC nháp) | ✅ | `POST /v1/tasks:transfer` (S37), `W/tasks/chuyen-giao.tsx` (S38) |
| Thêm việc: tiêu đề, người làm, hạn, ưu tiên, checklist, ghi chú | ✅ | `W/tasks/form.tsx` |
| Thêm việc: mẫu sự vụ, loại phiếu báo cáo, kỳ (tháng/quý/năm/lần) | ✅ | `W/tasks/form.tsx` (S38) |
| Thêm việc: khách, dự án, danh mục, phối hợp, giám sát | ✅ | `W/tasks/form.tsx` (S38) |
| Link/tải tệp đính kèm | ✅ | tải tệp trong form sửa và trao đổi (S38) |
| Chi tiết: người giao, giám sát, phối hợp, ngày hoàn thành, mở dự án (có); loại, kỳ, ngày tạo (chưa hiện) | ✅ | `W/tasks/index.tsx` (S38) |
| 6 trạng thái, tick checklist, % tiến độ, việc chờ bước trước | ✅ | `:move-status`, `checklist/{itemId}:check` |
| Trình duyệt kết quả, trả lại | ✅ | `W/bang-viec/duyet.tsx` |
| Bình luận nội bộ trên việc | ✅ | `W/../components/trao-doi.tsx`, ETL `TraoDoiNB` (S37, S38) |
| Tự tạo việc khi quy trình xong (`CH_LienKetQT`) | ❌ | chưa chuyển |

### 17. Dự án

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, tìm, lọc trạng thái, của tôi; 6 trạng thái; tiến độ | ✅ | `W/projects/index.tsx` |
| Dòng thời gian (Gantt), rà dự án chưa gắn, xuất | 🟡 | dòng thời gian trong một dự án, xuất Excel (S38); chưa có Gantt nhiều dự án, rà dự án chưa gắn |
| Form: loại, tên, quản lý, hạn, mô tả | ✅ | `W/projects/form.tsx` |
| Form: khách, phối hợp, ngày bắt đầu, doanh thu + lý do, cam kết (số, đơn vị), báo giá/đơn | ✅ | `W/projects/form.tsx` (S38) |
| Ngày nhận đủ hồ sơ → hạn cam kết; phụ trách hồ sơ | 🟡 | API (S37), web (S38); chưa nhắc hằng ngày |
| Cột hạn cam kết, việc quá hạn, doanh thu, thu tiền | 🟡 | hạn cam kết, việc quá hạn, doanh thu (S38); chưa có thu tiền |
| Sinh việc theo mẫu, phụ thuộc bước | ✅ | `:generate-tasks`, `ops.mau_du_an` |
| Trao đổi và file trên dự án (`DuAn_TraoDoi`, 219 dòng) | ✅ | API, ETL (S37), web (S38) |

### 18. Đề xuất nội bộ

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| 8 loại đề xuất với trường riêng (điều chỉnh sổ, chi hộ, công tác, tạm ứng, hoàn ứng, mua sắm, nghỉ phép, khác) + đính kèm | 🟡 | API, ETL (S88), web `/requests` (S95); loại "điều chỉnh sổ" seed tạm đến khi chuyển dữ liệu |
| Luồng duyệt theo cấp, trả về, Excel | ✅ | duyệt, từ chối, trả về, chuyển tiếp, trao đổi: API (S88), web và xuất Excel (S95) |
| Chi hộ → ghi phải thu khách (không ghi trùng) | ✅ | `/v1/requests/{id}:pay`, `apps/api/test/de-xuat.int.test.ts` (S88) |

### 19. Hiệu suất

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Chọn kỳ, bảng theo NV, truy việc nguồn, Excel | 🟡 | `GET /v1/performance` (S105), web `/performance` (S106); chưa truy được việc nguồn (API không trả) |
| Giữ hạn gốc/hạn áp dụng, người làm tại mốc xong, số lần trả | 🟡 | có `so_lan_tra_lai`, `lich_su_duyet`; không lưu hạn gốc riêng |

### 20. KPI & thù lao

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Chấm công & lỗi; phiếu lương 3P; P1/P2/P3, phụ cấp, chuyên cần, đơn lẻ, KPI, gross, khấu trừ, thực lĩnh, treo | ✅ | API, ETL (S105), web `/pay-sheets`, `/settings/pay` (S106); chưa đối chiếu một kỳ thật (C13) |
| Chốt nhóm, khóa kỳ, phiên bản công thức, Excel | 🟡 | chốt, mở chốt, chi, xuất Excel (S105, S106); chưa hiện phiên bản công thức |

### 21. KPI kế toán

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Điểm theo nhóm việc, trọng số nhóm, chất lượng | ✅ | `/v1/accounting-kpi` (S105), web `/accounting-kpi` (S106); danh sách việc trễ, bị trả còn trống |
| Công thức thù lao, mức thưởng từng người, loại, thù lao, trạng thái, màn riêng | ✅ | như trên, cài đặt `/settings/accounting-kpi`; chưa đối chiếu một kỳ thật (C13) |

### 22. Hồ sơ & dữ liệu

| Tab | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Chứng từ cần lấy (tìm/lọc, 4 trạng thái) | ✅ | `W/viec-dinh-ky/chung-tu.tsx` |
| Chứng từ: nhập/xuất | ❌ | K09: tab chỉ dẫn tới màn có sẵn; API chưa có nhập hàng loạt chứng từ |
| Hóa đơn phát sinh tháng: thêm/sửa, không phát sinh, số HĐ, tiền, VAT, tờ khai XNK | ✅ | `W/cong-no/hoa-don-thang.tsx`, `/v1/monthly-invoices` |
| HĐ tháng: danh sách khách chưa nhập, đánh dấu hàng loạt, nhập bảng kê, nhập/xuất | 🟡 | `W/ho-so/hoa-don.tsx` (`/records?tab=hoa-don`): danh sách chưa nhập, chọn nhiều, "Không phát sinh" hàng loạt, xuất; còn thiếu nhập bảng kê CSV |
| Nợ thuế (loại, kỳ, phải/đã nộp, còn nợ, hạn, phạt, trạng thái, ghi chú) | ✅ | `W/ho-so/no-thue.tsx`, `/v1/tax-debts`; thêm/sửa/xóa, lọc, tổng còn nợ, nhập CSV (báo trùng), xuất; nợ thuế hiện trong danh sách khách |
| Đọc tờ khai XML; Thông báo nộp & tạo việc | ✅ | K33: `W/ho-so/to-khai.tsx`, `thong-bao-nop.tsx`, `/v1/debt-notices`; chưa thử tờ khai thật |
| Nợ BHXH & KPCĐ (đủ trường đặc tả) | ✅ | `W/ho-so/no-bao-hiem.tsx`, `/v1/insurance-debts`; đủ trường, chuyển kỳ sau, nhập CSV, xuất; nợ BHXH/KPCĐ hiện trong danh sách khách |
| Nhập C12 PDF; chuyển kỳ sau | ✅ | Chuyển kỳ sau: nút ở tab Nợ BHXH (`:carry-forward`, không tự cộng tiền); C12 PDF: `W/ho-so/c12.tsx` (S124); chưa thử PDF thật |
| Gói hóa đơn điện tử (NCC, mẫu số, số HĐ/gói, ngày, đã dùng, trạng thái, tệp) + cảnh báo | ✅ | `W/ho-so/goi-hddt.tsx`, `/v1/einvoice-packages`; mức cảnh báo, tệp hợp đồng, nhập CSV, xuất; nhắc trong `jobs:daily` (K08) |
| Chữ ký số: khách, NCC, tên, serial, gói, hiệu lực, người giữ token, ghi chú | ✅ | `W/gia-han-dich-vu/chu-ky-so.tsx` |
| Chữ ký số: tải file chứng thư/hợp đồng | 🟡 | ô chữ, chưa tải file |
| Tài khoản đăng nhập (loại, NCC, tên, mật khẩu mã hóa, link), Phiếu bàn giao, xuất | ❌ | `TaiKhoanKH` chưa chuyển; chỉ mã quyền `TK_XEM`. **Đã chốt 2026-12-16: không đưa vào app** (C15) |

### 23. Báo cáo & phê duyệt

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Lập phiếu (khách, loại, kỳ, tình trạng, hạn nộp, file, ghi chú) | ✅ | `W/bao-cao/`, `/v1/reports` |
| Luồng TN/GĐ/khách duyệt, trả về, nộp, chờ chấp nhận, xác nhận, gửi kết quả, lịch sử, link khách duyệt | ✅ | `W/bao-cao/thao-tac.tsx`, `A/bao-cao/` |
| Cấu hình tuyến duyệt theo loại | ✅ | `settings/approval-workflows` |
| Tìm/lọc | ✅ | `GET /v1/reports` |
| Tải file kết quả hàng loạt; "báo cáo phát sinh" | 🟡 | cần đối chiếu thao tác với hệ cũ |

### 24. Trao đổi với khách

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Hội thoại theo khách, chưa đọc, khách tôi phụ trách, tạo mới, gửi/đọc, đính kèm, báo NV | 🟡 | `W/trao-doi` (tab Trao đổi ở hồ sơ khách), `/v1/customers/{id}/conversations`, `/zalo-inbox` gán tin lạ; chưa có hộp thư chung mọi khách (S80) |

### 25. Báo cáo công việc (nhân viên)

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Lập theo NV–kỳ, Nháp/Đã gửi/Đã xem, tổng hợp việc, nhận xét | ✅ | `/v1/staff-reports` (S93); web `/staff-reports`, PDF, cài đặt `/settings/handover`, e2e `ban-giao.spec.ts` (S99). Theo quyết định S93 không gửi email, không Word |

### 26. Bàn giao

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Bàn giao NV nghỉ (giao/nhận/QL, lý do, ngày, khoảng việc, tài sản; Nháp→Chốt→Chuyển) | ✅ | `/v1/staff-handovers` (S93); web `/handovers`, `/staff-handovers/{id}`, PDF, file đã ký (S99) |
| Bàn giao hồ sơ cho khách (lý do, ngày, từ–đến kỳ, người nhận, chức vụ, SĐT) | 🟡 | `/v1/customer-handovers` (S93); web `/handovers?tab=ho-so`, `/customer-handovers/{id}`, mẫu ở `/settings/handover` (S99); chưa cho khách xem trên cổng |

## Tài chính (27–31)

### 27. Công nợ

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, lọc kỳ/trạng thái/tuổi nợ/còn nợ, Excel | ✅ | `W/cong-no/index.tsx` |
| Lập phí tháng, tính lại (xem trước) | ✅ | `W/cong-no/form-lap-phi.tsx`, `:generate`, `:recalculate` |
| Lập nhiều tháng (từ–đến, ≤ 36) | ✅ | `W/cong-no/lap-nhieu-thang.tsx`, `:generate-range` |
| Bậc thang phí; giảm trừ; gia hạn thanh toán | ✅ | `W/cong-no/bac-thang.tsx`, `gia-han.tsx` |
| Thanh toán nhanh, phân bổ nhiều khoản | ✅ | `W/cong-no/form-thu.tsx`, `/v1/receivable-payments` |
| QR / Đề nghị thanh toán | 🟡 | S60: `W/cong-no/de-nghi-thanh-toan.tsx`, `W/cai-dat/tai-khoan-nhan-tien.tsx`; mã QR chưa quét thử bằng app ngân hàng thật |
| Nhập nợ cũ (Excel/dán, tải mẫu) | ✅ | `W/cong-no/nhap-no-cu.tsx`, `/v1/receivables:import-old` |
| Tab Phiếu thu (danh sách, lọc khách) | ✅ | `W/cong-no/phieu-thu.tsx` (`/receipts`), `GET /v1/receipts` |
| Đối chiếu: xem số liệu, lập, gửi, khách phản hồi, xử lý, PDF | ✅ | `W/cong-no/doi-chieu.tsx` |
| Đối chiếu hàng loạt | ✅ | `W/cong-no/doi-chieu-hang-loat.tsx`, `/v1/reconciliations:bulk` (lập Nháp, chưa gửi, như API) |
| Nhắc nợ: hàng đợi, nhật ký, gửi, cấu hình tự động | ✅ | `W/cong-no/nhac-no.tsx` |
| Nhắc nợ: lọc NV trên web, "chạy ngay" | 🟡 | API có `nv`; chạy tự động qua `jobs:daily` |
| Hóa đơn đầu ra (chưa xuất, lọc, ghi số, nhập HĐ đã xuất) | 🟡 | S60: `W/cong-no/hoa-don-dau-ra.tsx`; chưa ghép "cộng nhiều kỳ" (API) |
| Rủi ro nợ (mức, NV, cấu hình, tạm ngừng) | ✅ | `W/cong-no/rui-ro.tsx` |
| Rủi ro: nút "Kiểm tra ngay" | 🟡 | mở hồ sơ tay `POST /v1/debt-risk`; quét toàn bộ qua `jobs:daily` |

### 28. Đối tác & phải trả

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh mục đối tác (tên, MST, địa chỉ, liên hệ, ngân hàng, nợ đầu kỳ, hoa hồng mặc định, trạng thái) | ✅ | S82: `/v1/partners`, ETL `DoiTac`; S83: `W/partners` (`features/doi-tac`) |
| Đơn NCC, xác nhận qua Zalo, phải trả, thanh toán, đối chiếu, nhập đơn cũ | 🟡 | S82 + S83: phải trả, chi trả, nhận hoa hồng NCC, xác nhận khách đã trả NCC, đối chiếu (xuất Excel), khách gửi đối tác (xem, sửa; S84 thêm API ghi nhận lượt, web chưa có nút); chưa có gửi Zalo/email cho đối tác, PDF, nhập đơn cũ từ file |
| Tài khoản vai trò Nhà cung cấp | 🟡 | S82: `users.doi_tac_id` chuyển từ `MaDT` và kiểm tồn tại; S83: chọn đối tác khi tạo, sửa tài khoản; chưa có cổng đối tác |

### 29. Người giới thiệu

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh mục (họ tên, SĐT, email, nghề, tỷ lệ, ngân hàng, trạng thái, tỷ lệ chờ duyệt, cách tính NCC thu trực tiếp) | ✅ | S82: `/v1/referrers` (thêm nhanh theo SĐT), ETL `NguoiGioiThieu`; S83: `W/referrers`, ô chọn trên đơn và khách |
| Tính hoa hồng, duyệt, chốt kỳ, lịch sử chi, nhập cũ | 🟡 | S82: `/v1/commissions`, ETL `HoaHong`; S83: `W/commissions` (chốt, điều chỉnh, chi, hủy chốt), duyệt tỷ lệ; chưa nhập cũ từ file |

### 30. Sổ thu chi

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Danh sách, lọc, Excel | ✅ | S84: `GET /v1/cash-entries`; S85: `W/cash-entries` (`features/thu-chi`): lọc, tổng thu/chi/tồn, Excel |
| Phiếu thu/chi khác (loại, số tiền, ngày, hình thức, đối tượng, khoản mục, tệp, nội dung) | ✅ | S84: API; S85: `W/cash-entries` lập phiếu, đính tệp. S90: chọn đối tượng "Nhân viên" không còn cần `ND_QL` |
| Hủy / điều chỉnh phiếu | ✅ | S84: `PATCH`, `:cancel`; S85: sửa, hủy theo `muc_sua`, `duoc_huy`, `can_ly_do` |

### 31. Lãi lỗ

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Từ tháng–đến tháng, cùng kỳ, CSV; doanh thu theo nhóm, giảm trừ, giá vốn, lợi nhuận gộp, chi phí theo khoản mục, lợi nhuận, dòng tiền | ✅ | S84: `GET /v1/profit-loss` (golden đã duyệt 2026-12-25); S85: `W/profit-loss`, xuất Excel thay CSV |

## Hệ thống (32–36)

### 32. Người dùng

| Tính năng / trường | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Tìm, lọc vai trò/trạng thái, thêm, sửa, khóa/mở, đặt lại mật khẩu, đăng nhập cuối | ✅ | `W/users/index.tsx`, `/v1/user-accounts` |
| Trường: tên đăng nhập, họ tên, vai trò, mảng, quản lý trực tiếp, SĐT, email (mật khẩu tạm do hệ sinh, giữ cách mới) | ✅ | như trên |
| Lọc theo mảng | ✅ | `W/users/index.tsx` (S54), API `?mang=` (S53) |
| Liên kết DN (tài khoản khách), nhà cung cấp (tài khoản NCC) | ✅ | `W/users/index.tsx`, `lib/nguoi-dung.ts` (S54): tạo và sửa liên kết, chỉ Admin; chọn đối tác từ danh sách (S83) |

### 33. Sao lưu dữ liệu

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Sao lưu DB theo lịch, giữ bản, mã hóa | ✅ | `ops/staging/backup-postgres.sh`, `dnl-backup.timer` |
| Sao lưu tệp (R2) | 🟡 | K30: `ops/staging/backup-files.sh`, `dnl-backup-files.timer` (runbook 9.1); chưa chạy với kho thật |
| Màn cấu hình, sao lưu ngay, phạm vi thời gian, lịch sử, cảnh báo lỗi | 🟡 | C9 (2026-12-25): không làm màn. K30: cảnh báo lỗi và quá hạn (healthchecks, thông báo cho Admin), lần sao lưu gần nhất ở `GET /v1/system-health`; S102: hiện và cảnh báo ở web `/system-health` |
| Diễn tập khôi phục | 🟡 | có quy trình `runbook-staging.md` mục 13; biên bản cần chủ dự án xác nhận |

### 34. Cài đặt

| Cấu hình | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Dịch vụ & bảng giá (toàn bộ trường) | ✅ | `W/settings/services` (`features/cai-dat/dich-vu.tsx`, S54): thêm, sửa, ngừng, xóa, đủ 30+ trường, giá riêng khách chỉ khi có `KH_PHI`; API S53 |
| Biểu phí bậc thang | ✅ | `/v1/fee-tiers` |
| Mẫu công việc | ✅ | `/v1/task-templates` |
| Mẫu công việc: phần email khách (gửi, ngày, tiêu đề, nội dung) | ✅ | API S63 (`/v1/task-templates` trường `email_kh_*`, `/v1/settings/task-emails`), S64 web `W/email-khach` |
| Email nhắc khách (mẫu) | ❌ | `CH_MauEmail` chưa chuyển |
| Kỳ báo cáo (từ/đến năm, theo lần) | ❌ | S53 không làm: không xác định được nghĩa trong mã cũ (`NamTu/NamDen` thuộc lịch nghĩa vụ đã có); chờ chủ dự án chỉ rõ |
| Quy trình duyệt | ✅ | `settings/approval-workflows` |
| Phân quyền | ✅ | `W/settings/permissions` (S54): Admin sửa từng ô, xác nhận trước khi đổi, ô khóa cứng có lý do; API S53, ADR-004 |
| Phân mảng | ✅ | `W/settings/business-areas` (S54), API `GET/PUT /v1/business-areas`, ETL `CH_MangNghiepVu` (S53) |
| Quy trình mẫu dự án | ✅ | `W/settings/project-templates` (S54): thêm loại, bước, kiểm `sau_buoc`, chặn xóa bước đang được chờ; API S53 |
| Zalo/Email: trạng thái, ngân sách, giới hạn, bảng kênh, lịch, người nhận | 🟡 | `/settings/email`, `/settings/zalo` (trạng thái, hạn mức, bảng kênh, người nhận; S61, S62, S64); chưa có ngân sách và lịch gửi (chiến dịch ZNS, menu 07) |
| Ngày lễ, cột Bảng việc, mốc gia hạn | ✅ | `settings/` |
| Nhật ký ai đổi cấu hình, lúc nào (xem trên giao diện) | ✅ | `W/settings/audit-log` (S54), chỉ Admin, lọc loại, đối tượng, người, ngày, xem trước/sau; API `GET /v1/audit-log` (S53) |
| Phiên bản phí/mẫu/quy trình áp cho dữ liệu cũ | 🟡 | cột Bảng việc có `tu_ky`; quy trình duyệt chốt cờ lúc gửi; phí/mẫu chưa có phiên bản |

### 35. Hướng dẫn

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Bài theo màn/vai trò, thêm mục, Có gì mới, nút ? | ✅ | API K30: `/v1/help`, `/v1/help-news`, bài mặc định ở `D/huong-dan.ts`; S102 web `/help` và nút ? |

### 36. Sức khỏe hệ thống

| Tính năng | TT | Bằng chứng · còn thiếu |
|---|---|---|
| Liveness/readiness, Sentry | ✅ | `/v1/health`, `/v1/health/ready` |
| Kiểm toàn vẹn dữ liệu (liên kết sai, trống, quyền tệp), chi tiết lỗi, sửa có log | ✅ | API K30: `/v1/system-health` và `/data-checks`, `/file-checks`, chỉ đọc (sửa ở màn thường, có nhật ký); S102 web `/system-health` |

## Yêu cầu dùng chung của đặc tả

| Yêu cầu | TT | Ghi chú |
|---|---|---|
| 1. Định danh, một người liên hệ nhiều khách | 🟡 | mô hình có, thiếu API ghi quan hệ |
| 2. Trạng thái và quyền, lịch sử trước/sau, phiên bản tệp | 🟡 | `audit_log`, quyền theo route; tệp không ghi đè; chưa chốt xóa/khôi phục theo đối tượng |
| 3. Ngày và kỳ, múi giờ, ngày nghỉ | ✅ | `D/ky.ts`, `D/lich-lam-viec.ts` |
| 4. Tiền, chống phát sinh lặp | 🟡 | phí định kỳ, idempotency đã có; hoa hồng/chi phí chưa làm |
| 5. Tệp và thông báo | 🟡 | tệp 3 loại; chưa có bản xuất dùng chung mọi danh sách |
| 6. Trình tự hoàn thiện | 🟡 | kế hoạch bổ sung bám theo |
| 7. Đối chiếu công thức, biểu mẫu con | ❌ | thành câu hỏi và việc đầu mỗi phiên |
