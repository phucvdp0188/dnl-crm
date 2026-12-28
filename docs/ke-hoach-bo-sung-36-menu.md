# Kế hoạch bổ sung theo đặc tả 36 menu

Phiên S34 (2026-12-16). Phần còn thiếu lấy từ [bảng đối chiếu](doi-chieu-36-menu.md). Chủ dự án đã chốt C1, C2, C3, C15, C20 ngày 2026-12-16 (mục 5.1); **phần còn lại chưa được duyệt.**
Số S là gợi ý: phiên khác (ví dụ nhánh `s33-zalo-loi`) có thể lấy số trước; khi mở phiên thì lấy số trống kế tiếp và giữ mã `Kxx`.

Quan hệ với tài liệu cũ: [`ke-hoach-hoan-thien.md`](ke-hoach-hoan-thien.md) xếp đề xuất, bàn giao, KPI, đối tác ở đợt 3; kế hoạch này giữ thứ tự đó và chia nhỏ thành phiên. Các lát tích hợp giữ nguyên như [`s07-m3-ke-hoach.md`](s07-m3-ke-hoach.md) mục 2.1.

## 1. Nguyên tắc chia phiên

- Mỗi phiên một mục tiêu, một nhánh `sNN-<tên>`, một PR, một handover. Bắt đầu bằng plan mode.
- **API và web tách phiên.** Chỉ phiên API sửa `packages/contracts`.
- **Tuần tự theo package:** tại một thời điểm chỉ một phiên mở PR chưa merge cho `apps/api` + `contracts` (kèm migration), và một cho `apps/web`. Một phiên API và một phiên web chạy song song được.
- Công thức tiền hoặc điểm (hoa hồng, lãi lỗ, KPI, lương): có golden test với bảng DNL đã duyệt **trước** khi làm web.
- Tab cũ cần chuyển dữ liệu thì ETL (`tools/migrate`) nằm trong phiên API của phần đó.
- Máy dev 12 GB: `pnpm test:int --concurrency=1`, không chạy khi phiên khác đang chạy vitest/playwright.

## 2. Danh sách phiên

### Phạm vi chuyển hẳn (chốt 2026-12-16, C20; sửa 2026-12-23: K33 làm sau; sửa 2026-12-24: K18–K21 bắt buộc)

| Nhóm | Menu | Phiên |
|---|---|---|
| **Bắt buộc trước chuyển hẳn** | 01–05, 08–10, 12, 13, 15, 16, 17, 22, 23, 27, **28–31**, 32, 34; lead website, email, Zalo gửi khách | K01–K21, lát c–g, rồi lát h |
| **Tạm làm tay (Excel)**, làm sau chuyển hẳn | 18, 19–21, 25, 26 (KPI và lương 19–21 làm tay vài tháng đầu) | K22–K27 |
| **Làm sau** | 06, 07, 11, 14, 24, 33, 35, 36 | K28–K31, K34, K35; phần menu 11 của K14, K15; màn trao đổi (24) của lát g; K33 (phần đọc tờ khai, C12, thông báo nộp của menu 22, rút khỏi bắt buộc 2026-12-23) |

Chốt 2026-12-24: công ty dùng thu chi, hoa hồng, đối tác, lương hằng ngày trên hệ cũ; chủ dự án chọn **xây K18–K21 trước ngày chuyển hẳn** (thay phần "tạm làm tay" của C20 cho menu 28–31); KPI và lương vẫn làm tay trước. Pilot trên staging không phải đợi.

K32 đã bỏ. Menu 23 đã gần đủ, không có phiên riêng: hai dòng 🟡 kiểm khi UAT. Lát d vẫn tạo `crm.trao_doi` tối thiểu như kế hoạch S7-M3.

Model theo `KE_HOACH` 7.3. `api` = `apps/api` + `packages/contracts`; `web` = `apps/web`; `dom` = `packages/domain`; `etl` = `tools/migrate`. Số trong ngoặc là menu.

### Đợt A – dùng hằng ngày (làm trước, bắt buộc trước chuyển hẳn)

| Mã | Số gợi ý | Phạm vi (menu) | Sửa | Phụ thuộc | Model |
|---|---|---|---|---|---|
| K01 | S35 | **API khách & liên hệ** (08, 10): trường chỉ DB; CRUD dịch vụ khách; mã quyền `KH_PHI` và quyền riêng theo user (đổi ADR-004); quan hệ khách–liên hệ (vai trò, nhận tin, kênh), một người gắn nhiều khách; cột danh sách | api, dom | C2, C3 đã chốt | Opus, high + `/security-review` (phân quyền, lập phí) |
| K02 | S36 | **Web khách & liên hệ** (08, 09, 10): form đủ trường, lọc đủ, dịch vụ/liên hệ sửa được; màn cấp/thu hồi quyền theo user (chỉ Admin); form cơ hội thêm DN, dịch vụ | web | K01 | Sonnet, medium |
| K03 | S37 | **API công việc, dự án** (16, 17): chuyển giao; việc sự vụ từ mẫu + lập phiếu BC theo kỳ; tệp công việc; hạn cam kết (ngày đủ hồ sơ); bình luận + etl `TraoDoiNB`, `DuAn_TraoDoi` | api, dom, etl | C4 | Opus, high |
| K04 | S38 | **Web công việc, dự án** (16, 17): form đủ trường, Kanban, chuyển giao, tệp, bình luận, dòng thời gian, xuất | web | K03 | Sonnet, medium |
| K05 | S39 | **Web Bảng việc & Lịch** (02, 03): lưới gọn, in, Excel lịch | web | — | Sonnet, medium |
| K06 | S40 | **API PMKT & chứng từ** (04, 05): thông tin phần mềm & phân quyền; tổng hợp Tháng/Năm/Nhân viên; lần tiếp nhận nhiều tệp + báo khách | api, dom | C5 | Sonnet, high |
| K07 | S41 | **Web PMKT & Nhận chứng từ** (04, 05): 4 tab, xuất; màn nhận nhanh, chụp camera trên trình duyệt điện thoại | web | K06 | Sonnet, medium |
| K08 | S42 | **API hồ sơ & dữ liệu** (22): nợ thuế, nợ BHXH/KPCĐ (chuyển kỳ), gói HĐĐT + etl `HoaDonDienTu`, `KH_CoQuan`; khách chưa nhập HĐ tháng; nhắc trong `jobs:daily` | api, dom, etl | C4 | Opus, high |
| K09 | S43 | **Web Hồ sơ & dữ liệu** (22): 6 tab (trừ Tài khoản đăng nhập), nhập/xuất | web | K08 | Sonnet, medium |
| K10 | S44 | **API Tổng quan** (01): chỉ số theo phạm vi/mảng/trạng thái/kỳ, đề xuất hoàn thành DV, cảnh báo hồ sơ, tìm toàn hệ thống | api, dom | K01, K08; C6 | Opus, high (phạm vi, định nghĩa chỉ số) |
| K11 | S45 | **Web Tổng quan** (01) | web | K10 | Sonnet, medium |

### Đợt B – bán hàng, tài chính

K12–K21 bắt buộc trước chuyển hẳn (riêng phần menu 11 làm sau; K18–K21 chốt 2026-12-24).

| Mã | Số gợi ý | Phạm vi (menu) | Sửa | Phụ thuộc | Model |
|---|---|---|---|---|---|
| K12 | S46 | **API cấu hình** (32, 34): CRUD dịch vụ & giá, mẫu dự án, phân mảng + etl `CH_MangNghiepVu`, sửa ma trận quyền, liên kết tài khoản khách/NCC, kỳ báo cáo, xem nhật ký | api, dom, etl | C7 | Opus, high + `/security-review` |
| K13 | S47 (làm ở S54) | **Web Cài đặt & Người dùng** (32, 34) | web | K12 | Sonnet, medium |
| K14 | S48 | **API bán hàng** (11, 12, 15): tổng quan bán hàng; tạo HĐ trực tiếp; phiên bản báo giá; mẫu văn bản + PDF HĐ + etl `CH_MauVanBan`; xuất | api, dom, etl | C8 | Opus, high |
| K15 | S49 | **Web bán hàng** (09, 11, 12, 15): màn tổng quan bán hàng, form đơn/báo giá đủ trường, nhập/xuất, hợp đồng | web | K14 | Sonnet, medium |
| K16 | S50 | **API công nợ còn thiếu** (27, 13): danh sách phiếu thu, lập nhiều tháng, QR/đề nghị thanh toán, nhập nợ cũ, hóa đơn đầu ra, đối chiếu hàng loạt; email gia hạn hàng loạt; lỗi nhắc ở S24 | api, dom | email thật cần Q22 của S7-M3 | Opus, high |
| K17 | S51 | **Web công nợ, gia hạn** (27, 13) | web | K16 | Sonnet, medium |
| K18 | S52 (làm ở S82) | **Đối tác & người giới thiệu – domain + API** (28, 29): danh mục, phải trả, hoa hồng, chốt kỳ; etl `DoiTac`, `NguoiGioiThieu`, `HoaHong`, `GioiThieuDT` | dom, api, etl | C10; golden | Opus, xhigh |
| K19 | S53 (làm ở S83) | **Web đối tác, người giới thiệu** (28, 29, 10) | web | K18 | Sonnet, medium |
| K20 | S54 | **Sổ thu chi & Lãi lỗ – domain + API** (30, 31): phiếu khác, hủy/điều chỉnh, dòng lãi lỗ | dom, api | K18; C11; golden | Opus, xhigh |
| K21 | S55 | **Web sổ thu chi, lãi lỗ** (30, 31) | web | K20 | Sonnet, medium |

### Đợt C – nội bộ, KPI, còn lại

Không phiên nào chặn chuyển hẳn: K22–K27 tạm làm tay, K28–K31 làm sau.

| Mã | Số gợi ý | Phạm vi (menu) | Sửa | Phụ thuộc | Model |
|---|---|---|---|---|---|
| K22 | S56 | **API đề xuất nội bộ** (18): 8 loại, duyệt, chi hộ → phải thu; etl `CH_LoaiDeXuat`, `DeXuat` | api, dom, etl | K20 (tạm ứng, chi); C12 | Opus, high |
| K23 | S57 | **API bàn giao, báo cáo công việc** (25, 26) + etl `BaoCaoNV`, `CH_MauBanGiao` | api, dom, etl | K03 (chuyển giao) | Sonnet, high |
| K24 | S58 | **Web đề xuất, bàn giao, BC công việc** (18, 25, 26) | web | K22, K23 | Sonnet, medium |
| K25 | S59 | **Domain KPI + golden** (19, 20, 21) | dom | C13 (đã chốt, mục 5.1) | Opus, xhigh |
| K26 | S60 | **API KPI** (19, 20, 21) + etl `CH_Luong3P`, `NV_CheDo`, `L3P_CongThang`, `KPI_Chot`, `CH_ThuLaoPL` | api, etl | K25 | Opus, xhigh + `/security-review` |
| K27 | S61 | **Web hiệu suất, KPI, lương** (19, 20, 21) | web | K26 | Sonnet, high |
| K28 | S62 | **API khảo sát** (14): link công khai, tự gửi, cộng điểm Bảng việc | api, dom, etl | C14; email thật | Opus, high + `/security-review` |
| K29 | S63 | **Web khảo sát** (14) | web | K28 | Sonnet, medium |
| K30 | S64 | **API hướng dẫn, sức khỏe hệ thống** (35, 36) | api | — | Sonnet, high |
| K31 | S65 | **Web hướng dẫn, sức khỏe** (35, 36) | web | K30 | Sonnet, medium |

### Nhánh nhạy cảm (làm riêng)

| Mã | Phạm vi | Sửa | Phụ thuộc | Model |
|---|---|---|---|---|
| K32 | ~~Tài khoản đăng nhập của khách (22)~~ **Bỏ** (2026-12-16): mật khẩu thuế, BHXH lưu trong trình quản lý mật khẩu, không đưa vào app | — | — | — |
| K33 | **Đọc tờ khai XML, nhập C12 PDF, Thông báo nộp & tạo việc** (22) | api, dom, web (2 PR) | K08; C16 (mẫu file giả) | Opus, high. Đã làm: S123, S124, S126 |

### Nhánh tích hợp (đã có kế hoạch S7-M3)

| Mã | Phạm vi (menu) | Ghi chú |
|---|---|---|
| Lát c | Website → cơ hội (09) | cần Q23, Q24 |
| Lát d, e | Zalo lõi, gửi khách, `trao_doi` (24, 10) | cần quyền quản trị OA |
| Lát f | Email khách theo công việc (16, 34) | |
| Lát g | Web tích hợp: cài đặt, trao đổi, hộp chưa liên kết (24, 34) | |
| K34 | **Khách sắp mất Zalo** (06): API + web | đã làm: S110 (API), S121 (web) |
| K35 | **Chiến dịch ZNS** (07): domain, API, web (2–3 PR) | đã làm: S120, S122, S125, S126 (chưa thử Zalo thật) |
| Lát h | Chuyển hẳn | sau cùng |

Cổng khách và cổng NCC không có menu riêng trong đặc tả (khảo sát bằng Admin): theo S7-M2 lát f, h và câu hỏi C18.

### Đường găng

- Đợt A: `K01 → K02`, `K03 → K04`, `K06 → K07`, `K08 → K09`, rồi `K10 → K11`. K05 chạy bất cứ lúc nào không có phiên web khác.
- Hàng đợi `apps/api` (tuần tự): K01 → K03 → K06 → K08 → K10; các lát tích hợp xen vào theo ưu tiên của chủ dự án (C19).
- Đợt B cần K01 xong. K20 sau K18 vì lãi lỗ cần giá vốn và hoa hồng.
- Đường găng tới chuyển hẳn: K01–K17, lát c–g, lát h. K18–K21 cũng nằm trên đường này (chốt 2026-12-24); K22–K31, K33, K34, K35 không nằm.
- Trước ngày chuyển hẳn: chủ dự án xuất bản mã hệ cũ mới (C1) và đối chiếu các dòng ghi "chưa đối chiếu".

## 3. Checklist chung (mọi phiên)

Trước khi code:

- [ ] Đọc `CLAUDE.md`, handover mới nhất, ADR liên quan, mục tương ứng trong bảng đối chiếu và đặc tả.
- [ ] Câu hỏi C chặn phiên đã có trả lời (ghi vào plan).
- [ ] Không có PR khác chưa merge cùng package.
- [ ] Quy tắc port từ hệ cũ có nguồn `File.js:hàm` (chỉ đọc); port theo 3.16.26 và ghi "chưa đối chiếu" với bản 3.16.28/29 (C1); chỗ 3.16.26 không có thì ghi "theo đặc tả, chưa đối chiếu".
- [ ] Plan được chủ dự án duyệt.

Trước khi mở PR:

- [ ] `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build` xanh.
- [ ] Phiên API: `pnpm generate` và `db:generate` không còn diff; `pnpm test:int --concurrency=1` xanh; route mới có khai báo quyền (`routes-declared`).
- [ ] Test phạm vi: người ngoài phạm vi nhận 404; cột nhạy cảm (giá nhập, hoa hồng, đối tác) bị ẩn đúng vai trò.
- [ ] Lệnh ghi: idempotency hoặc `If-Match`; chạy lại không nhân đôi.
- [ ] Phiên web: e2e xanh; xem được ở màn điện thoại; xuất file đúng bộ lọc và quyền, tổng khớp màn hình.
- [ ] Phiên có ETL: `transform`/`load`/`verify` chạy trên dữ liệu giả; `docs/migration-mapping.md` cập nhật.
- [ ] Chỉ dữ liệu giả hoặc ẩn danh; không gửi thư/Zalo thật.
- [ ] `docs/handover/SNN.md`; cập nhật trạng thái ✅/🟡/❌ trong bảng đối chiếu.

Sau merge (chủ dự án):

- [ ] Triển khai staging, `pnpm smoke:staging`.
- [ ] Bấm thử các dòng nghiệm thu của phiên bằng tài khoản Nhân viên, Trưởng nhóm, Quản lý, Admin.

## 4. Checklist riêng từng phiên

Đánh dấu khi đã kiểm trên app chạy thật, không chỉ test.

### Đợt A

**K01 – API khách & liên hệ** (xong ở S35, xem `handover/S35.md`)
- [x] Đủ trường đặc tả 08 đọc/ghi được, gồm đóng KPCĐ, hạn BHXH, giấy phép, đối tác gửi.
- [x] Thêm/sửa/kết thúc dịch vụ khách; lập phí tháng sau đó dùng đúng mức phí, kỳ thu, giảm giá; dòng đã lập không đổi.
- [x] Một người gắn hai DN; gỡ một quan hệ không mất quan hệ kia.
- [x] Trùng MST, trùng SĐT vẫn bị chặn (`kiemTrungSdt`); một người nhiều DN thì gắn một liên hệ vào nhiều khách, không tạo bản thứ hai; khách cá nhân chưa có DN tạo được.
- [x] Sửa mức phí, giảm giá, kỳ thu cần `KH_PHI` (mặc định Quản lý, Admin); thêm/sửa dịch vụ (ngày, người phụ trách) vẫn `KH_SUA`; có `KH_SUA` mà không có `KH_PHI` thì không đổi được giá.
- [x] Quyền hiệu lực = quyền vai trò + cấp − thu hồi; chỉ Admin cấp/thu hồi, chỉ cho nhân viên nội bộ; có nhật ký; phạm vi dữ liệu không đổi.
- [x] Giá mới chỉ áp cho kỳ chưa lập.
- [x] ADR-004 đã bổ sung; review bảo mật riêng đã chạy.

**K02 – Web khách & liên hệ** (xong ở S36, xem `handover/S36.md`)
- [x] Mọi trường của K01 nhập và xem được; trường ẩn/hiện theo loại khách.
- [x] Admin cấp và thu hồi quyền theo user trên màn hình; người không phải Admin không thấy và không gọi được.
- [x] Không có `KH_PHI` thì các ô phí, giảm giá, kỳ thu chỉ đọc.
- [x] Lọc tình trạng DN, lĩnh vực, kỳ, nguồn, NV; khách ngừng hợp tác còn nợ vẫn hiện nợ.
- [x] Cơ hội chọn được DN có sẵn và dịch vụ quan tâm.

**K03 – API công việc, dự án** (xong ở S37, xem `handover/S37.md`)
- [x] Chuyển giao cả hai tùy chọn; việc đã xong không đổi người.
- [x] Chọn lập phiếu BC mà thiếu kỳ → lỗi; có kỳ → đúng một phiếu; lỗi một bước thì không tạo nửa vời.
- [x] Ngày đủ hồ sơ → hạn cam kết đúng qua ngày nghỉ.
- [x] Số bình luận sau ETL khớp số dòng nguồn (dữ liệu giả).

**K04 – Web công việc, dự án** (xong ở S38, xem `handover/S38.md`)
- [x] Checklist 0/2 → 1/2 → 2/2 đúng trên danh sách và Bảng việc.
- [x] Kanban đổi trạng thái tuân quyền; tệp tải và xem được.
- [x] Dòng thời gian: mẫu có bước 3 đợi bước 1, 2.

**K05 – Bảng việc & Lịch** (xong ở S39, xem `handover/S39.md`)
- [x] Bản in và lưới gọn đúng bộ lọc đang chọn.
- [x] Excel lịch khớp danh sách; ngày cuối tháng, năm nhuận đúng.

**K06 – API PMKT & chứng từ** (xong ở S40, xem `handover/S40.md`)
- [x] Cùng một phiếu khách–kỳ giống nhau ở Tháng, Năm, Nhân viên.
- [x] Phiếu thiếu chứng từ, trả lại, gửi lại, khóa: lịch sử đủ.
- [x] Gửi lại cùng lần nhận không tạo trùng và không báo khách hai lần.

**K07 – Web PMKT & Nhận chứng từ** (xong ở S41, xem `handover/S41.md`)
- [ ] Chụp và tải từ điện thoại thật; tệp sai loại, quá 20 MB, mất mạng có thông báo rõ.
- [x] 4 tab PMKT, xuất đúng bộ lọc.

**K08 – API hồ sơ & dữ liệu**
- [x] Một khách nhiều nghĩa vụ/gói; còn nợ theo công thức đã đối chiếu mã cũ.
- [x] Chuyển kỳ sau chạy hai lần không nhân đôi.
- [x] Gói HĐĐT còn dưới 50 số và hết được cảnh báo một lần.

**K09 – Web Hồ sơ & dữ liệu**
- [x] 6 tab đúng trường đặc tả; nhập trùng được báo; khách ngừng, người ngoài phạm vi đúng. (S49; tab Chứng từ chỉ dẫn tới màn có sẵn, chưa nhập/xuất chứng từ và bảng kê hóa đơn tháng)

**K10 – API Tổng quan**
- [ ] Mỗi chỉ số có định nghĩa (nguồn, ngày ghi nhận, VAT, loại đơn hủy) ghi trong handover.
- [ ] Số trên thẻ bằng số dòng của danh sách mở từ thẻ.
- [ ] Kỳ trước bằng 0, hạn trống, hôm nay/7 ngày theo giờ Việt Nam.

**K11 – Web Tổng quan**
- [x] 4 bộ lọc; bấm tên NV lọc, bấm lại bỏ lọc; NV chỉ thấy phạm vi của mình.

### Đợt B

**K12 / K13 – Cấu hình, người dùng**
- [ ] Chỉ vai trò được phép sửa; mọi thay đổi có nhật ký trước/sau.
- [ ] Đổi giá sau kỳ đã lập không đổi dữ liệu cũ; Admin không tự khóa mất quyền quản trị.
- [ ] Đủ trường dịch vụ; tài khoản khách chỉ thấy đúng DN.

**K14 – API bán hàng**
- [ ] 3 đơn ở ranh giới hai kỳ (một hủy, một thu hai lần): doanh thu, đã thu đúng.
- [ ] Báo giá sửa sau yêu cầu giữ được bản cũ; HĐ tra đúng phiên bản.
- [ ] Văn bản cho DN, hộ KD dự kiến, cá nhân.

**K15 – Web bán hàng**
- [x] Đơn nhiều VAT, có giá vốn; vai trò không có `GIA_NHAP` không thấy giá nhập (cả file xuất). (S56; e2e `ban-hang-k15.spec.ts`)

**K16 / K17 – Công nợ, gia hạn**
- [ ] Nhập nợ cũ hai lần không nhân đôi; thu một phần phân bổ hai kỳ.
- [ ] Ghi số hóa đơn đầu ra không đổi số còn lại.
- [ ] Gia hạn chữ ký số xong thì kỳ sau vẫn được nhắc.
- [ ] QR đúng số tiền, nội dung; gửi email nhiều dòng thấy kết quả từng dòng (hộp thư giả).

**K18 / K19 – Đối tác, người giới thiệu**
- [ ] Golden: tỷ lệ %, số tiền cố định, đơn hủy sau chốt, khoản trả trước, hoàn.
- [ ] Chạy lại kỳ đã chốt không đổi số; trùng SĐT liên kết đúng người.

**K20 / K21 – Thu chi, lãi lỗ**
- [x] Một khoản chỉ vào sổ một lần (phiếu công nợ và phiếu khác). (S84)
- [x] Tiền thu không bị tính là doanh thu; so cùng kỳ đúng khi kỳ trống. (S84)
- [ ] Một tháng khớp bảng DNL đã duyệt.

### Đợt C

**K22 – Đề xuất**
- [x] 8 loại, thiếu trường bắt buộc bị chặn; duyệt lặp không ghi chi hộ hai lần; "không thu lại khách" không tạo nợ. (S88)

**K23 / K24 – Bàn giao, BC công việc**
- [x] Việc đổi sau khi gửi BC: số đã chụp không đổi; bàn giao hồ sơ khách không đổi chủ việc nội bộ. (S93, test API `bao-cao-ban-giao.int.test.ts`; web S99)

**K25–K27 – KPI**
- [x] Kết quả chuẩn theo C13 khớp từng cột, gồm làm tròn; NV không áp dụng 3P; nhóm việc không phát sinh.
- [x] Đổi đầu vào sau chốt không đổi kết quả; NV chỉ xem phiếu của mình. (web S106, `e2e/kpi.spec.ts`; chưa đối chiếu kỳ thật)

**K28 / K29 – Khảo sát**
- [x] Link hết hạn, trả lời hai lần, điểm thấp báo đúng người; không lộ dữ liệu khách khác. (API S108, web S111)

**K30 / K31 – Hướng dẫn, sức khỏe**
- [ ] Hai vai trò thấy đúng bài; nút ? mở đúng màn.
- [ ] Fixture liên kết sai, dữ liệu trống, tệp lệch được báo; không ghi dữ liệu nhạy cảm vào log.

### Nhánh nhạy cảm và tích hợp

**K33 – XML / C12**
- [x] File hỏng, sai khách, nhập lại không ghi trùng. (S123, S124; file giả, chưa thử file thật)

**K34 – Khách sắp mất Zalo**
- [x] Một người thuộc hai DN chỉ một dòng; khách phản hồi thì hạn làm mới và dòng rời danh sách.

**K35 – Chiến dịch ZNS**
- [ ] Người từ chối bị loại; vượt trần bị chặn; đổi danh sách sau duyệt không được gửi; chỉ kênh giả. (S122 có test cho từ chối và vượt trần; ý "đổi danh sách sau duyệt" chưa đối chiếu)

Lát c–h dùng điều kiện nghiệm thu ở `s07-m3-ke-hoach.md` mục 3.

## 5. Câu hỏi và quyết định

### 5.1 Đã chốt (2026-12-16)

| # | Quyết định |
|---|---|
| C1 | Xuất bản mã 3.16.28/29 để sau. Chỉ K34, K35 (menu 06, 07) chờ; phiên khác port theo 3.16.26 và ghi "chưa đối chiếu". Xuất bản mới trước ngày chuyển hẳn. |
| C2 | Mã quyền mới `KH_PHI` (mức phí, giảm giá, kỳ thu), mặc định Quản lý + Admin. Thêm bảng quyền riêng theo user (cấp thêm hoặc thu hồi); hiệu lực = quyền vai trò + cấp − thu hồi; chỉ Admin cấp/thu hồi, có nhật ký; chỉ cho nhân viên nội bộ; phạm vi dữ liệu giữ nguyên. Thêm/sửa dịch vụ (ngày, người phụ trách) vẫn `KH_SUA`. Giá mới chỉ áp cho kỳ chưa lập. API vào K01, màn cấp quyền vào K02; đổi ADR-004, cần review bảo mật riêng. |
| C3 | Chặn trùng SĐT (app đã chặn: `apps/api/src/crm/contacts.service.ts` `kiemTrungSdt`). Một người nhiều doanh nghiệp thì gắn một liên hệ vào nhiều khách (K01). |
| C5 | Mỗi lần nhận chứng từ tối đa **10 tệp**, **20 MB/tệp** (loại tệp theo `D/tep.ts`). Báo khách bằng **email** qua hàng đợi `sys.tin_di`, người gửi tự chọn ("Báo khách"), lưu kết quả, lỗi thì gửi lại; lỗi gửi không chặn lưu chứng từ; thêm Zalo sau lát e. Người nhận theo loại tin "Chứng từ": người được chọn nhận loại này hoặc vai trò Kế toán, không có thì người liên hệ chính, cuối cùng email hồ sơ doanh nghiệp. |
| C7 | Cho sửa ma trận quyền trên giao diện, chỉ Admin (K12). |
| C8 | Giữ cách đánh số của hệ cũ. Văn bản đã gửi muốn sửa thì tạo phiên bản mới; bản đã ký thì khóa, thay đổi bằng phụ lục. Chủ dự án gom mẫu đang dùng thật, xóa hết thông tin khách, để ngoài repo (K14). |
| C13 | Golden test KPI dùng cấu hình lương mặc định của mã cũ (`Kpi.js:l3p_mau_`) và nhân viên giả, chạy công thức cũ lấy kết quả chuẩn. Chỉ chứng minh tính giống mã cũ; trước khi dùng thật DNL đối chiếu một kỳ (K25). |
| C15 | Bỏ K32. Mật khẩu thuế, BHXH lưu trong trình quản lý mật khẩu, không đưa vào app. |
| C17 | Chiến dịch ZNS quảng bá (tốn phí): **có làm** (chủ dự án, 2026-12-26): công ty có dùng, làm ở K35 sau K34. Ngân sách mặc định như hệ cũ **1.000.000 đ/tháng**, sửa được (đổi 2026-12-28, S129: mặc định **0**, không chi cho tới khi đặt). Việc sửa Q14 S7-M3 (ZNS chỉ dự phòng) làm cùng K35. |
| C20 | Theo bảng "Phạm vi chuyển hẳn" ở mục 2 (sửa 2026-12-24: K18–K21 bắt buộc). |
| C21 | Sau khi gộp màn khóa sổ vào "Nhập liệu PMKT" (K07), tài khoản mảng Pháp lý **không còn xem, khóa hay mở khóa sổ** trên web: **chấp nhận** (chủ dự án, 2026-12-16; PR #92). |
| C22 | Menu 06 "Khách sắp mất Zalo": **một dòng mỗi người liên hệ**, liệt kê các doanh nghiệp của người đó trong dòng, không tách theo cặp người–doanh nghiệp như hệ cũ (chủ dự án, 2026-12-26). |

### 5.2 Còn mở

Cột "Đề xuất" là mặc định nếu chủ dự án đồng ý.

| # | Câu hỏi | Đề xuất | Chặn |
|---|---|---|---|
| C4 | T1, T3, T5 của [`ra-tab-cu.md`](ra-tab-cu.md): chuyển trao đổi dự án/việc, mẫu văn bản, HĐĐT, cơ quan quản lý, BC nhân viên? | **Đã chốt 2026-12-16: chuyển hết** | K03, K08, K14, K23 |
| C6 | Định nghĩa chỉ số Tổng quan: ngày ghi nhận doanh thu, kỳ so sánh, bộ lọc nào áp chỉ số nào? | **Chốt cách làm 2026-12-16:** chưa định nghĩa trước; K10 đọc mã cũ, đề xuất, chủ dự án duyệt | K10 |
| C9 | Đặc tả 33 có màn Sao lưu; kế hoạch cũ quyết không làm. Giữ? | **Chốt 2026-12-25:** giữ không làm màn; thêm sao lưu tệp R2 và cảnh báo lỗi (đã làm ở K30, S100) | — |
| C10 | Quy tắc hoa hồng NCC, người giới thiệu; ai duyệt tỷ lệ? | Theo mã cũ | K18 |
| C11 | Nguồn và cơ sở ghi nhận từng dòng lãi lỗ? | Theo mã cũ, DNL xác nhận một tháng mẫu. **Đã chốt 2026-12-25:** ba câu cách tính (giảm trừ công nợ không trừ doanh thu; đối tác hoàn tiền là "Thu khác"; hoàn phí công nợ vào chi phí "Chưa phân loại") giữ như hệ cũ | K20 |
| C12 | Đề xuất nội bộ (dữ liệu cũ 3 dòng) có dùng thật không? | Làm ở đợt C | K22 |
| C14 | Câu hỏi, thang điểm, cách tính NPS, khi nào gửi khảo sát? | Theo cài đặt hệ cũ | K28 |
| C16 | Có mẫu tờ khai XML, C12 PDF (dữ liệu giả) để viết bộ đọc không? | **Đã chốt 2026-12-28:** phiên tự tạo mẫu giả (S123); còn phải thử với file thật | — |
| C18 | Cổng khách, cổng NCC có trong phạm vi chuyển hẳn không? | Theo Q15 S7-M2: link công khai trước | đợt B |
| C19 | Thứ tự giữa đợt A và các lát tích hợp c–g (cùng chiếm hàng đợi `apps/api`)? | **K03 làm trước lát d** (chốt 2026-12-16); còn lại: K06 → lát e → K08 | lịch |

Còn treo từ trước: Q22–Q24 của S7-M3 (Q23, Q24 thêm ở PR S33), T1–T7 của `ra-tab-cu.md`, và các câu hỏi trong [`runbook-cutover.md`](runbook-cutover.md) (ở đó cũng đánh số C1–C12, **khác** bảng trên).
