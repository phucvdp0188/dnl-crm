# Runbook chuyển hẳn và quay lui

> Bản nháp S11 (2026-12-11) theo ADR-005 mục 4–5 và `KE_HOACH_DNL_CRM.md` mục 5.3; cập nhật ở S69 (2026-12-23) theo mã tại
> `b4aceaa` (email, website, Zalo; migration `0029`); cập nhật ở S128 (2026-12-28, môi trường production). **Chưa diễn tập lần nào.**
> Đã thử trên máy dev (S11, dữ liệu giả): `fake` → `extract` → thay `CH_PhanQuyen.csv` → `transform` → `load` →
> `verify --mau 100` → `seed-he-thong-tk`, câu SQL xem công tắc và khối lệnh xuất ở mục 7.3. **Chưa thử:** các lệnh
> `docker compose` production, câu SQL ghi cài đặt ở mục 4.2–4.3, các bước trên hệ cũ, website thật, Zalo thật, thư thật tới khách.
> Phạm vi tab nào được chuyển: [`ra-tab-cu.md`](ra-tab-cu.md). Cài đặt máy chủ: [`runbook-production.md`](runbook-production.md)
> (chuyển VPS staging thành production, sao lưu, thử gửi), [`runbook-staging.md`](runbook-staging.md).
> Câu hỏi ở mục 1 là quyết định của chủ dự án; runbook không tự chốt. Chỗ ghi "đề xuất" chỉ là đề xuất.
>
> Dữ liệu thật chỉ do chủ dự án (hoặc người được giao) xử lý. **Phiên Claude không đọc dữ liệu thật, không chạm hệ cũ,
> không chạy lệnh trên production.**

**Ai làm** trong các bảng: **CDA** = chủ dự án; **VH** = người vận hành máy chủ (người thật, CDA chỉ định); **Phiên** = phiên
Claude Code (chỉ mã và tài liệu, dữ liệu giả, trước ngày chuyển).

Trình tự: chuẩn bị (mục 3) → chuyển dữ liệu và **Go** (mục 4, bảng T0) → ba đợt tích hợp **Website → Email → Zalo** → bật job
(bảng T+). Mỗi đợt tích hợp quay lui riêng được. Runbook viết theo cách **chuyển một lần vào database trắng** (đề xuất của C1,
chưa chốt); chuyển từng module thì ETL chưa làm được (B2).

## 0. Chưa sẵn sàng để chuyển hẳn

| # | Thiếu | Hệ quả | Cần làm | Ai |
|---|---|---|---|---|
| B1 | Có mã và runbook (S128: `compose.production.yaml`, `ops/production/`, [`runbook-production.md`](runbook-production.md)), **chưa chạy trên VPS** | Không có nơi để chuyển tới cho đến khi làm runbook | `runbook-production.md` mục 1–4, 8 | CDA |
| B2 | `load` luôn nạp **mọi bảng** và ghi đè theo `code` | Nạp lại sẽ đè dữ liệu đã sửa trên hệ mới | C1. Nếu chuyển từng module: thêm tùy chọn chọn module cho `load` | CDA |
| B3 | Lệnh `export-since` chưa cài đặt | Quay lui phải xuất bằng SQL (mục 7.3) và nhập tay | Làm lệnh, hoặc chấp nhận SQL | CDA |
| B4 | Email: **mã đã xong** (lát a, b, f), chưa gửi thật lần nào từ hệ mới tới khách. CDA báo đã tạo Resend và DNS (2026-12-23); khóa SMTP, SPF/DKIM/DMARC và thư thử **chưa kiểm** | Không nhắc nợ, không gửi khách | Mục 9; thư thử trên staging (`runbook-staging.md` mục 17) | CDA |
| B5 | Đã sửa (S14): ETL chỉ chuyển cài đặt trong danh sách cho phép | Database nạp bằng ETL cũ còn bí mật | Staging: `runbook-staging.md` mục 7.5 | VH |
| B6 | Đã sửa (S14): công tắc job nạp ở trạng thái tắt | Muốn dùng job phải bật tay (mục 4.2) | Xem G1 | VH |
| B7 | File vẫn trên Drive; V12 chưa xác minh | Người dùng cần giữ quyền Drive | V12 | CDA |
| B8 | UAT pilot chưa nghiệm thu | Nhóm chưa dùng được hằng ngày | [`uat-pilot.md`](uat-pilot.md), [`uat-phieu-kiem.md`](uat-phieu-kiem.md) | CDA + nhóm pilot |
| B9 | Đã giải quyết (2026-12-23): **K33** (đọc tờ khai XML, nhập C12 PDF, thông báo nộp) **rút khỏi** phạm vi bắt buộc trước chuyển hẳn, làm sau (M1) | Sau chuyển hẳn, ba việc này chưa có trên hệ mới | Không chặn Go | — |
| B10 | Khối mẫu hệ cũ trong PDF: S71 đã vẽ các khối của báo giá, xác nhận đơn, hợp đồng, phụ lục, đề nghị thanh toán; còn 3 khối mẫu đối tác (`BANG_KHACH_CUOI`, `DOI_SOAT`, `TT_DOI_TAC`) và logo (G10) | Văn bản gửi đối tác thiếu nội dung (PDF in dòng đỏ, API trả `canh_bao`) | Vẽ thêm nếu mẫu đối tác đang dùng, hoặc CDA ký chấp nhận (M4) | CDA + Phiên |

## 1. Câu hỏi còn mở chặn chuyển hẳn

Đánh số **C1–C12 ở đây là của runbook**, khác bảng C1–C21 của `ke-hoach-bo-sung-36-menu.md`.

| Câu | Nội dung | Trạng thái | Chặn |
|---|---|---|---|
| C1 | Chuyển một lần hay từng module? ADR-005 ghi từng module, nhưng xem B2. Đề xuất: **một lần** | Mở | Toàn bộ |
| C2 | Production chạy ở đâu, tên miền nào, ai quản trị? | **Đã chốt 2026-12-28:** VPS staging hiện tại (4 vCPU / 8 GB), **thay hẳn staging**, `crm.mocongty.net`, chủ dự án vận hành (ADR-002 bổ sung) | — |
| C3 | Đóng băng hệ cũ: (a) tắt bản triển khai web app: chặn mọi đường ghi, không ai xem app cũ (vẫn xem Sheet); **form website cũng lỗi** tới khi đổi URL; (b) khóa quyền ghi trong `CH_PhanQuyen`: còn xem được, nhưng **Admin vẫn ghi được** (`Auth.js:can_`), trang công khai và form website vẫn ghi vào Sheet cũ | Mở | T0 |
| C4 | Gỡ trigger `chayHangNgay` thì mất mọi bước của hệ cũ, gồm phần hệ mới chưa có (khảo sát, cam kết dự án, thư tổng hợp cho nhân viên, sao lưu trữ). Chấp nhận nhắc tay? | Mở | T0 |
| C5 | Bật job tự động nào, từ ngày nào (mục 4.2)? | Mở | T+ |
| C6 | Ngày chuyển. Đề xuất: ngoài hạn nộp thuế và đầu tháng lập phí, tối thứ Sáu | Mở | T0 |
| C7 | Cửa sổ quay lui có giữ 72 giờ (ADR-005) không, ai quyết quay lui, ngưỡng nào? | Mở | T0 |
| C8 | Mật khẩu: dùng tiếp mật khẩu cũ (D4) hay bắt đổi lần đầu? Ai giữ tài khoản Admin? | Mở | T0 |
| C9 | Số liệu lệch công thức (`lech_cong_thuc_don`, `lech_cong_thuc_cn`) có phải sửa hết trước không? ETL có được sửa `tien_vat` cho khớp tổng không; giữ mã `gui_van_ban` không? | Mở | T0 |
| C10 | Cài đặt cũ | **Đã chốt (S14):** chỉ chuyển danh sách cho phép (`migration-mapping.md` mục 4.3). Hệ quả: G2 | — |
| C11 | Link khách đang chờ (báo giá, xác nhận công nợ, duyệt báo cáo) không dùng được trên hệ mới. Ai gửi lại, có báo trước khách không? | Mở | T0 |
| C12 | Phần chưa chuyển ([`ra-tab-cu.md`](ra-tab-cu.md)): tab nào chặn việc chuyển hẳn? | Một phần: phạm vi menu chốt ở C20 (kế hoạch bổ sung); M1 đã chốt: K33 làm sau | T0 |
| Q22 | Email khách qua nhà cung cấp nước ngoài (Luật 91/2025/QH15, NĐ 356/2025) | **Hoãn** 2026-12-22; phải trả lời **trước khi bật gửi email thật** | Đợt Email |
| Q23 | Hai khối "Dự toán" trên website gọi thẳng Apps Script riêng | **Đã chốt 2026-12-23: (c)** gửi qua plugin "DNL Connector", giữ phần tính dự toán. Còn phải làm: T10 | Go |
| V1, V2, V3, V11, V12, sheet `*_LT` | [`verification-status.md`](verification-status.md). V3: giao diện mới của Script Properties không hiện `seq_*`; không lấy được thì chấp nhận bộ đếm = mã lớn nhất + 1 | Mở | T0 |
| V9 | Plugin còn gửi lead thật không (số cơ hội `NguonKhach='Website'` 30 ngày) | Mở | Đợt Website |
| V10 | OA, App Zalo; mẫu ZNS đã được duyệt chưa. Chưa có mẫu thì **để trống `ZaloZNS_Template`** (Q14) | Mở | Đợt Zalo |
| M1 | K33: làm trước chuyển hẳn hay rút khỏi phạm vi bắt buộc (B9)? | **Đã chốt 2026-12-23:** "Rút, làm sau" | — |
| M2 | Hệ cũ có đang đặt `GH_TuDongGuiKhach='Có'` không? Nếu có, hệ mới **không** tự gửi email gia hạn cho khách (G7); ai gửi tay? | Mới (S69) | Đợt Email |
| M3 | Link "cổng khách" trong thư trỏ về trang đăng nhập nhân viên (G9). Sửa mẫu thư trước khi bật, hay chờ cổng khách? | Mới (S69) | Đợt Email |
| M4 | Mẫu văn bản thật đang dùng khối nào? Thiếu khối ở PDF (B10) thì vẽ thêm, sửa mẫu, hay tạm xuất văn bản ngoài hệ? | Mới (S69) | Go |

## 2. Điều kiện trước (go / no-go)

Thiếu một dòng thì **không chuyển**.

- [ ] B1–B10 đã xử lý hoặc CDA ký chấp nhận từng mục; câu chặn "Toàn bộ", "T0", "Go" ở mục 1 đã trả lời.
- [ ] CI xanh trên đúng commit sẽ triển khai.
- [ ] Đã diễn tập mục 6 trên bản ẩn danh mới nhất: `verify` PASS, quay lui chạy được, có biên bản.
- [ ] `verification-status.md`: V1, V2, V3, V11, V12 và sheet `*_LT` đã xác minh.
- [ ] Production đã sao lưu được **và khôi phục thử được**.
- [ ] Người dùng đã được hướng dẫn, có kênh báo lỗi trong ngày chuyển.
- [ ] Golden bộ C (so tháng N giữa hai hệ) đạt cho công nợ và việc định kỳ: chênh 0 đồng, khớp số việc, hạn, người làm.

Riêng từng đợt tích hợp (không chặn T0; chưa đạt thì hoãn đợt đó):

- [ ] **Website:** T10 đã xong (hai khối "Dự toán" gửi qua plugin); có người quản trị WordPress trong ngày; biết `https://<hostname>/v1/integrations/wordpress`.
- [ ] **Email:** Q22, M2, M3 đã trả lời; tên miền gửi của production `Verified` (SPF, DKIM, DMARC); gói gửi đủ cho ngày cao điểm.
- [ ] **Zalo:** hai người giữ quyền quản trị OA và App có mặt; callback và webhook URL đã biết; CDA chấp nhận mã liên kết chưa
  dùng sẽ đổi (Q16).

## 3. Trước ngày chuyển (T-14 đến T-1)

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| T1 | CDA | — | Trả lời mục 1; đếm lại số dòng từng tab, tab trong `ra-tab-cu.md` mục 3–4 có thêm dữ liệu thì xem lại phân loại | Biên bản có câu trả lời và số dòng | — |
| T2 | CDA | — | Ghi lại trigger đang cài (tên hàm, lịch, chủ sở hữu), deployment ID và version, **tên** các khóa Script Properties, mốc `ZALO_LAST_SYNC`. Xuất bản mã mới của hệ cũ ([`so-tay-van-hanh.md`](so-tay-van-hanh.md) mục 7) | Có trong biên bản | — |
| T3 | CDA | — | Chép giá trị các cài đặt **không được ETL chuyển** (bảng mục 4.3) từ màn cài đặt hệ cũ. Không chép khóa, token, mật khẩu | Bảng 4.3 đã điền | — |
| T4 | CDA | V3 | Lấy `seq.csv` (`khoa,gia_tri`). Không lấy được thì ghi vào biên bản | File, hoặc ghi chú | — |
| T5 | CDA | C2 | Tài khoản, DNS, khóa theo mục 9 | Mục 9 đủ | — |
| T6 | VH | B1 | Database production **trắng** (`runbook-production.md` mục 8): `migrate`, rồi `seed`. **Không tạo tài khoản hay bản ghi nào trước khi nạp**, kể cả mẫu văn bản bằng `nap-mau-van-ban` (trùng mã làm `load` dừng). Env: `EMAIL_CHE_DO=tat`, `ZALO_CHE_DO=tat`, `WEB_KET_NOI_KHOA` trống; timer `jobs:daily` tắt | API healthy; `GET /v1/health/ready` đạt | Xóa database, làm lại |
| T7 | VH | T6 | Sao lưu production và **khôi phục thử** | Khôi phục được | — |
| T8 | Phiên | M4 | Việc mã hoặc tài liệu còn lại theo quyết định ở mục 1 | PR merge, CI xanh, VH build đúng commit | Giữ commit trước |
| T9 | CDA | C11 | Báo nhân viên (và khách nếu cần) giờ ngừng, giờ mở | Đã gửi | Gửi tin hoãn |
| T10 | CDA + Phiên | Có mã plugin "DNL Connector" (repo không có); quyền sửa UX Block | **Trước Go:** đổi nút "Xác nhận & Gửi" của hai UX Block "Dự toán phí mở công ty" và "Dự toán chi phí thay đổi giấy phép kinh doanh" để gửi qua plugin, giữ phần tính dự toán (chi tiết dưới bảng). Lưu bản mã cũ của hai khối | Gửi thử từng khối: cơ hội có đủ họ tên, SĐT hoặc email và nội dung dự toán. Trước W3 cơ hội vào **hệ cũ** | Dán lại mã cũ của khối |

**Về T10.** Chưa xem mã plugin, nên **chưa chắc** action `dnlc_lead` của `admin-ajax.php` nhận được dữ liệu từ JavaScript riêng của
khối (có thể cần nonce, hoặc plugin chỉ bắt sự kiện của các plugin form). Phải xem mã rồi mới chọn cách: gọi `dnlc_lead`, thêm
một đoạn PHP nhận dữ liệu, hoặc đưa kết quả dự toán vào trường ẩn của một form plugin đang hỗ trợ.
**Kiểm trang công khai 2026-12-23** (plugin 1.2.0, chưa gửi thử, chưa đọc mã PHP): form của plugin gửi `FormData` tới
`/wp-admin/admin-ajax.php` với `action=dnlc_lead`, các trường `ten`, `sdt`, `email`, `dichVu[]`, `noiDung`, `website` (bẫy bot,
để trống), `t0` (mốc mở form, ms), không có nonce. Vậy có thể chỉ đổi đoạn `fetch` của hai khối; phần máy chủ kiểm gì thêm thì
phải gửi thử mới biết. **Không** đặt khóa kết nối
vào JavaScript trên trình duyệt: chỉ máy chủ WordPress được ký. API `lead` hiện nhận `ten`, `sdt`, `email` (bắt buộc SĐT hoặc
email), `congTy`, `dichVu` (tối đa 400 ký tự), `noiDung` (1500), `sanPham` (20 dòng), nên chi tiết dự toán gửi được trong
`noiDung` hoặc `sanPham`. Sau khi đổi, Sheet mà hai script cũ ghi vào không nhận thêm: báo người đang theo dõi Sheet đó.

## 4. Ngày chuyển (T0)

Ghi giờ bắt đầu và kết thúc từng bước vào biên bản. Dừng ngay khi một bước không đạt. Trước bước 11 (Go), quay lui là: làm mục
7.2; database production bỏ đi, lần sau dựng trắng.

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| 1 | CDA | T1–T9 | Sao lưu hệ cũ: *File → Make a copy* có ghi thời gian; tải bản mã đang triển khai | Có bản sao, mở được | — |
| 2 | CDA | 1 | Xuất riêng tab `CH_PhanQuyen` ra `CH_PhanQuyen.csv` (trước khi khóa quyền) | Có file | — |
| 3 | CDA | 2 | **Tắt Zalo hệ cũ trước khi đóng băng** (cần còn ghi được): màn Zalo OA đặt `ZaloBat = Không`, lưu. Từ đây hệ cũ không gửi Zalo và không làm mới token (R10). Tin khách nhắn vẫn nằm trong OA | Trang Triggers không còn `zaloDongBo` | Bật lại `ZaloBat` |
| 4 | CDA | 3, C3 | Đóng băng ghi; thông báo nhân viên ngừng nhập. Ghi giờ `T_DB` | Thử ghi bằng tài khoản thường: bị chặn | Mục 7.2 |
| 5 | CDA | 4, C4 | Gỡ trigger `chayHangNgay` | Trang Triggers không còn hàm này | Chạy `caiDatTrigger` |
| 6 | CDA | 5 | Tạo bản sao mới **sau khi đóng băng**, tải `.xlsx` về `E:\Home_PC\dnl-data\raw\<ngày>\`, đặt `seq.csv` cạnh file | File có cả sheet `_LT` nếu có | — |
| 7 | CDA | 6 | `extract`, thay `CH_PhanQuyen.csv`, `transform` (mục 4.1) | 0 lỗi mức `loi`; đã đọc `issues.jsonl` | Sửa rồi chạy lại |
| 8 | VH | 7 | Chép `extract` và `transform` lên production (kênh mã hóa), `load`. Kiểm bốn ô tiền ở Cài đặt → ZNS đang là **0** (`load` không chuyển ngân sách ZNS) | In `Load xong` | Dựng lại database trắng |
| 9 | VH | 8 | `verify`, rồi `seed-he-thong-tk`, xóa schema `staging` | `Verify PASS` (mục `cai_dat` PASS) | Như bước 8 |
| 10 | VH + CDA | 9 | Nhập tay các cài đặt ở mục 4.3 | Đọc lại trên màn cài đặt, khớp bảng | Sửa lại |
| 10a | VH + CDA | 9 | Nạp bộ mẫu văn bản (mục 4.4): xem trước, CDA quyết có `--ghi-de` không, rồi chạy | Không có lỗi; Cài đặt → Mẫu văn bản đúng ý | Xóa hoặc sửa mẫu trong app |
| 11 | CDA + trưởng nhóm | 10, 10a | Đối chiếu tay (mục 5), xuất thử PDF báo giá, xác nhận đơn, hợp đồng từ **mẫu thật** (B10), rồi **Go / No-go**. Go: ghi giờ mở `T_MO`, sao lưu database, mở link hệ mới | Mọi dòng đạt, có `T_MO` | Mục 7 |

**Đợt Website** (làm ngay sau Go để thu hẹp khoảng mất khách):

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| W1 | VH | 11; T10 | `openssl rand -hex 32` → `WEB_KET_NOI_KHOA` trong env production, khởi động lại `api` | `node dist/cli.js web:ky-thu ping` trong container `api` trả `{"ok":true,…}` (production chỉ gọi địa chỉ nội bộ) | Để trống khóa |
| W2 | CDA | W1 | Cài đặt → Website: người nhận, công tắc đang **bật** (`WebBat` mặc định bật) | "Đang nhận", đúng người nhận | Tắt công tắc |
| W3 | CDA | W2 | Ghi lại URL và khóa cũ của plugin vào trình quản lý mật khẩu; đổi **cùng lúc** "Địa chỉ app" và "Khoá kết nối" trong plugin "DNL Connector" | Nút kiểm tra kết nối đạt | Trả URL và khóa cũ |
| W4 | CDA | W3 | Gửi một form, một đơn WooCommerce và một lượt ở mỗi khối "Dự toán"; thử trang tra cứu tiến độ bằng hồ sơ nội bộ | Cơ hội thử xuất hiện, người nhận có thông báo; xóa bản thử | Trả URL và khóa cũ |
| W5 | CDA | W4 | Nhập tay vào hệ mới khách từ website ghi vào **Sheet cũ sau `T_DB`** (C3(b)), hoặc form bị lỗi trong khoảng đó (C3(a), xem thư báo của WordPress) | Số cơ hội khớp | — |

**Đợt Email:**

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| E1 | VH | 11; Q22, M2, M3 | Env production: `EMAIL_CHE_DO=that`, `EMAIL_XAC_NHAN_GUI_THAT=gui-that-toi-khach-hang`, `SMTP_*`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `EMAIL_GIOI_HAN_NGAY`; không đặt `MOI_TRUONG=staging`. Khởi động lại `api` | API lên được (cấu hình sai thì không khởi động) | `EMAIL_CHE_DO=tat` |
| E2 | VH | E1 | `node dist/cli.js email:thu <email CDA>` | Thư tới, SPF, DKIM, DMARC đều `PASS` | `EMAIL_CHE_DO=tat` |
| E3 | CDA | E2 | Rà Cài đặt → Email (hạn mức, dự trữ), mẫu thư công việc (chế độ `tự động`, link cổng khách), cấu hình nhắc nợ | Đúng ý; mẫu `tự động` là mẫu đang gửi ở hệ cũ | Sửa mẫu |
| E4 | CDA | E3; bước 5 đã gỡ trigger cũ | Gửi tay một thư công việc cho một khách nội bộ; xem Cài đặt → Tin đi | Trạng thái `Đã gửi` | `EMAIL_CHE_DO=tat` |

**Đợt Zalo** (thứ tự bắt buộc: refresh token chỉ dùng một lần):

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| Z1 | CDA | Bước 3 đã làm | Kiểm lại hệ cũ: `ZaloBat = Không`, không có `zaloDongBo` | Đúng | — |
| Z2 | CDA | Z1 | developers.zalo.me: **Callback URL** `https://<hostname>/v1/integrations/zalo/oauth/callback`, **Webhook URL** `https://<hostname>/v1/integrations/zalo/webhook`, bật `user_send_*`; ghi lại giá trị cũ | Đã lưu | Trả giá trị cũ |
| Z3 | VH | Z2 | Env: `ZALO_CHE_DO=that`, `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_SECRET`, `TICH_HOP_KHOA` (cất một bản trong trình quản lý mật khẩu). Khởi động lại `api` | API lên được | `ZALO_CHE_DO=tat` |
| Z4 | CDA | Z3 | Cài đặt → Zalo → **Kết nối Zalo OA** (OAuth, tài khoản quản trị OA) | "Thành công"; `node dist/cli.js zalo:test` in tên OA | Như Z6 |
| Z5 | CDA | Z4 | Người nội bộ nhắn vào OA, gán hoặc liên kết bằng mã, trả lời một tin. Đợi ít nhất 30 phút cho lần đối soát đầu, xem Hộp Zalo chưa liên kết | Tin đến và đi được; không có webhook 401 trong log; đã đọc các tin đối soát đưa vào (G6) | Như Z6 |
| Z6 | VH, CDA | Khi phải quay lui | `ZALO_CHE_DO=tat`, khởi động lại `api`; trên hệ cũ bấm "Kết nối lại Zalo OA" (token mới), bật `ZaloBat`; trả webhook URL cũ hoặc để trống (hệ cũ dùng polling) | Hệ cũ gửi được tin thử | — |

**T+ (bật job):**

| # | Ai | Điều kiện trước | Việc | Đạt khi | Quay lui |
|---|---|---|---|---|---|
| J1 | VH | 11 | Bật timer `jobs:daily` (mọi công tắc còn tắt). Cần cho cả việc làm mới token Zalo hằng ngày | Log job chạy, không có `…_loi: true` | Tắt timer |
| J2 | VH + CDA | J1, C5, bước 5; công tắc liên quan email/Zalo chỉ sau đợt đó | Bật từng công tắc (mục 4.2), mỗi lần một cái, xem log lần chạy kế | Số việc, thư đúng mong đợi | Tắt công tắc |

### 4.1 Lệnh ETL

Bước 7, trên máy giữ dữ liệu thật (PowerShell, `pnpm --filter @dnl/migrate build` trước). Thay `<ngày>`.

```powershell
pnpm --filter @dnl/migrate start extract --in E:\Home_PC\dnl-data\raw\<ngày>\crm.xlsx --out E:\Home_PC\dnl-data\raw\<ngày>\extract
```

Bước đóng băng kiểu C3(b) đã sửa quyền trong Sheet, mà ETL đặt quyền hệ mới **đúng bằng** sheet. Thay bằng bản chụp ở bước 2:

```powershell
Copy-Item E:\Home_PC\dnl-data\raw\<ngày>\CH_PhanQuyen.csv E:\Home_PC\dnl-data\raw\<ngày>\extract\CH_PhanQuyen.csv
```

```powershell
pnpm --filter @dnl/migrate start transform --in E:\Home_PC\dnl-data\raw\<ngày>\extract --out E:\Home_PC\dnl-data\raw\<ngày>\transform --cho-phep-du-lieu-that
```

Bước 8–9, trên production. `<compose>` là `compose.production.yaml`; dữ liệu đặt ở `/opt/dnl-crm/etl-data`, mount vào `/data`.

```bash
docker compose -f <compose> --profile etl run --rm migrate load --in /data/transform --nguon /data/extract --cho-phep-du-lieu-that
```

```bash
docker compose -f <compose> --profile etl run --rm migrate verify --in /data/transform --nguon /data/extract --mau 100
```

`--mau 100` so từng trường trên toàn bộ dòng (dữ liệu nhỏ).

```bash
docker compose -f <compose> exec api node dist/cli.js seed-he-thong-tk
```

`load --nguon` tạo schema `staging` chứa bản chép nguyên dữ liệu cũ, kể cả hash mật khẩu. Xóa sau khi `verify` PASS:

```bash
docker compose -f <compose> exec -T postgres psql -U dnl -d dnl_crm -c 'drop schema if exists staging cascade;'
```

### 4.2 Công tắc job

`verify` mục `cai_dat` FAIL nếu một trong **bảy** công tắc đầu đang bật (chạy `verify` sau khi đã bật cũng FAIL).

| Khóa | Thiếu khóa = | Cách bật | `verify` kiểm |
|---|---|---|---|
| `NhacNo_CauHinh` (`bat`) | Tắt | Màn Công nợ → nhắc nợ, hoặc `PUT /v1/settings/dunning` | Có |
| `RuiRoNo_CauHinh` (`bat`) | Tắt | Màn Công nợ → rủi ro, hoặc `PUT /v1/settings/debt-risk` | Có |
| `LapPhiTuDong` | Tắt | Cài đặt → Việc tự động (`PATCH /v1/settings/jobs`) | Có |
| `SinhViecTuDong` | Tắt | Cài đặt → Việc tự động (`PATCH /v1/settings/jobs`) | Có |
| `NhacBaoCaoTuDong` | Tắt | Cài đặt → Việc tự động (`PATCH /v1/settings/jobs`) | Có |
| `NhacGiaHanTuDong` | Tắt | Cài đặt → Việc tự động (`PATCH /v1/settings/jobs`) | Có |
| `NhacHddtTuDong` | Tắt | Cài đặt → Việc tự động (`PATCH /v1/settings/jobs`) | Có |
| `EmailCV_TuDong` | Tắt | Cài đặt → Email khách (`PATCH /v1/settings/task-emails`) | Không |
| `ZaloGiuKetNoi` | Tắt | Cài đặt → Zalo (`PATCH /v1/integrations/zalo`) | Không |
| `ZaloNhacNo` | Tắt | Cài đặt → Zalo | Không |
| `WebBat` | **Bật** (được chuyển từ hệ cũ) | Cài đặt → Website | Không |

Quyền `CAIDAT`. Xem công tắc:

```bash
docker compose -f <compose> exec -T postgres psql -U dnl -d dnl_crm -c "select ten, gia_tri from sys.cai_dat where ten in ('NhacNo_CauHinh','RuiRoNo_CauHinh','LapPhiTuDong','SinhViecTuDong','NhacBaoCaoTuDong','NhacGiaHanTuDong','NhacHddtTuDong','EmailCV_TuDong','ZaloGiuKetNoi','ZaloNhacNo','WebBat') and deleted_at is null;"
```

Năm công tắc từ `LapPhiTuDong` đến `NhacHddtTuDong` bật ở Cài đặt → Việc tự động (S101; tài khoản có `CAIDAT`, bật có
hỏi xác nhận, được ghi nhật ký `cai_dat.cong_tac_job`). Câu SQL dưới đây chỉ còn dùng
cho khóa không có API (mục 4.3), thay cả hai chỗ tên khóa và giá trị, và ghi vào biên bản vì không có nhật ký:

```bash
docker compose -f <compose> exec -T postgres psql -U dnl -d dnl_crm -c "insert into sys.cai_dat (code, ten, gia_tri) values ('<KHOA>','<KHOA>','<GIA_TRI>') on conflict (code) do update set gia_tri = excluded.gia_tri, deleted_at = null, version = sys.cai_dat.version + 1, updated_at = now();"
```

`load` lại sẽ **tắt lại** nhắc nợ và rủi ro nợ: bật lại sau mọi lần nạp.

### 4.3 Cài đặt ETL không chuyển (nhập tay ở bước 10)

ETL chỉ chuyển khóa trong `tools/migrate/src/mapping/cai-dat.ts` (G2). Chép giá trị cũ ở T3; thiếu thì hệ mới dùng mặc định.

| Cài đặt hệ cũ | Mặc định hệ mới | Nhập ở | Giá trị cũ |
|---|---|---|---|
| `ZaloKenhKH` (bảng kênh theo loại tin) | Bảng mặc định trong mã | Cài đặt → Zalo | |
| `ZaloSoNgay`, `ZaloAnToanGio`, `ZaloUuTienSau`, `ZaloKhGioTu`, `ZaloKhGioDen` | Theo mã; ưu tiên 3; 08:00–20:00 | Cài đặt → Zalo | |
| `ZaloGiuKetNoi` (hệ cũ mặc định **bật**) | Tắt | Cài đặt → Zalo, ở bước J2 | |
| `ZaloZNS_Template`, `ZaloZNS_DuLieu` | Trống (không gửi ZNS) | Cài đặt → Zalo, chỉ sau khi thử mẫu (V10) | |
| `ZNS_NganSach`, `ZNS_TuDong`, `ZNS_ChienDich`, `ZNS_TranNgay` | 0 (không chi) | Cài đặt → ZNS, chỉ khi quyết định bật ZNS | |
| `EmailCV_ToiDaThang`, `EmailCV_CachNgay`, `EmailCV_TuDongMoiNgay`, `EmailCV_GiuLai` | 3, 3, 40, 20 | Cài đặt → Email khách | |
| `EmailDuTru` | 30 | Cài đặt → Email | |
| `KhGiayPhep_SoNgay` | 30 | Không có màn: SQL như mục 4.2 | |
| `KPCD_TyLe` | 2 | Không có màn: SQL như mục 4.2 | |

`GH_MocNhac`, `WebBat`, `WebNguoiNhan` được chuyển. `WebKhoa` và cấu hình token Zalo **không** chuyển (cấp mới ở W1, Z3–Z4).

### 4.4 Bộ mẫu văn bản (bước 10a)

Chỉ chạy **sau** `verify` PASS. Cần bản mã trên máy chủ có `docs/mau-van-ban` (image không chứa `docs`). Xem trước:

```bash
docker compose -f <compose> run --rm -v <thư mục mã>/docs/mau-van-ban:/mau:ro api node dist/cli.js nap-mau-van-ban /mau --xem-truoc
```

Chạy thật là lệnh trên bỏ `--xem-truoc`. Mẫu đang dùng nạp từ hệ cũ được giữ nguyên và vẫn là mặc định; muốn thay bằng bộ
mới thì CDA quyết rồi thêm `--ghi-de`. Ý nghĩa từng dòng kết quả: [`runbook-staging.md`](runbook-staging.md) mục 20.
**Không** dùng `--chua-nap-du-lieu-cu` trên production.

## 5. Kiểm đối chiếu

**Tự động.** `verify` phải PASS (số dòng, tổng tiền, khóa ngoại, mẫu, phạm vi khách, phân quyền, trùng mã, việc định kỳ;
`migration-mapping.md` mục 7). Cảnh báo không làm FAIL nhưng **phải đọc**, đặc biệt: `enum_la` (trạng thái thành trống),
`bo_phan_tu`, `phan_bo_mo_coi`, `lech_cong_thuc_don`, `lech_cong_thuc_cn`, `lech_trang_thai_cn`, `checklist_lech_buoc`,
`quy_trinh`. Có `BangViec_Diem.csv` (điểm hệ cũ) đặt trong thư mục nguồn thì `verify` so cả điểm.

**Bằng tay**, trên bản sao Sheet đã đóng băng (cộng cả sheet `_LT`):

| Kiểm | Cách | Đạt khi |
|---|---|---|
| Tổng còn nợ phí | Tổng `CongNo.ConLai` ↔ màn Công nợ | Chênh 0 đồng, hoặc giải thích được bằng cảnh báo đã ghi |
| Thu trong tháng | `ThanhToan` tháng hiện tại theo loại | Chênh 0 đồng |
| Đơn còn phải thu | Tổng `DonHang.ConLai` | Chênh 0 đồng |
| 10 khách | 5 khách lớn, 5 ngẫu nhiên: thông tin, dịch vụ, nợ, hợp đồng, việc đang mở | Khớp |
| Phạm vi | Đăng nhập 1 nhân viên, 1 trưởng nhóm, 1 quản lý: số khách thấy được | Bằng hệ cũ |
| Mảng | Một người mảng Kế toán, một người mảng Pháp lý | Thấy đúng như hệ cũ (T2) |
| Bảng việc | Tháng hiện tại của 2 nhân viên: số việc, quá hạn, điểm | Khớp (điểm trừ phần khảo sát) |
| Mã mới | Tạo thử rồi xóa một liên hệ | Mã nối tiếp mã lớn nhất cũ |

Dòng "Mã mới" làm **sau cùng**, ngay trước Go.

**Ngưỡng dừng (đề xuất, C7):** `verify` FAIL; chênh tiền không giải thích được; người dùng thấy khách ngoài phạm vi; không
đăng nhập được.

## 6. Diễn tập (bắt buộc, ít nhất một lần)

Staging không còn (C2). Diễn tập trên production **lúc còn trống, trước mục 9 của `runbook-production.md`**, **chỉ dữ liệu ẩn
danh**, `EMAIL_CHE_DO=tat`, `ZALO_CHE_DO=tat`; xong thì xóa về trắng (`runbook-production.md` mục 8). Chỗ ghi "staging"
trong bảng đọc là production đang trống:

| # | Ai | Việc | Đạt khi |
|---|---|---|---|
| D1 | CDA | Xuất `.xlsx` mới, `extract` → `anonymize` → `transform` (`runbook-staging.md` mục 7.1). Sau `verify`, xóa schema `staging` và thư mục `etl-data` | 0 lỗi `loi` |
| D2 | VH | Sao lưu database staging (mục 9 của runbook staging), tạo database trắng, `migrate`, `seed` | Sao lưu giải mã được |
| D3 | VH + CDA | Bước 8–11 (không cần cờ `--cho-phep-du-lieu-that`), mục 4.3, mục 5, J1, bật thử một công tắc (mục 4.2) rồi tắt | `verify` PASS trước khi bật |
| D4 | VH | Website: `WEB_KET_NOI_KHOA` tạm (bỏ sau diễn tập); `web:ky-thu ping`. **Không** trỏ website thật | `{"ok":true,…}` |
| D5 | VH + CDA | Email: `EMAIL_CHE_DO=danh_sach` (mọi thư về hộp CDA), thư thử và một thư công việc (`runbook-production.md` mục 6), rồi `tat` | SPF, DKIM, DMARC `PASS` |
| D6 | CDA | Zalo: đã thử riêng ở `runbook-production.md` mục 7. Đọc to đợt Zalo và Z6 trên giấy | Ghi rõ trong biên bản |
| D7 | CDA + VH | Tạo vài bản ghi trên hệ mới, rồi làm mục 7 (bước trên hệ cũ đọc to và đánh dấu) | Xuất được dữ liệu phát sinh |

Điền biên bản vào `docs/rehearsal-NN.md`:

```markdown
# Diễn tập NN – <ngày>, commit <sha>, người làm <vai trò>
| Bước | Bắt đầu | Kết thúc | Kết quả | Ghi chú |
|---|---|---|---|---|
verify: PASS/FAIL. Số lỗi / cảnh báo theo mã:
Quay lui: xuất được bao nhiêu bảng, bao nhiêu dòng:
Việc phải sửa trước khi chuyển thật:
```

Không ghi tên, MST, số tiền của khách vào biên bản.

## 7. Quay lui

Trong cửa sổ đã chốt (C7). Hệ cũ chỉ bị khóa, không bị xóa, nên dữ liệu trước `T_MO` còn nguyên. Chỉ một đợt tích hợp hỏng thì
quay lui riêng đợt đó (cột "Quay lui" ở mục 4), không cần quay lui cả hệ.

### 7.1 Chặn hệ mới

| # | Ai | Việc | Đạt khi |
|---|---|---|---|
| R1 | CDA | Báo nhân viên ngừng nhập trên hệ mới | Đã báo |
| R2 | VH | `EMAIL_CHE_DO=tat`, `ZALO_CHE_DO=tat` (thư, tin đang chờ nằm lại; **bật lại trong hạn thì vẫn đi**: email 48 giờ, Zalo 24 giờ) | Biến đã đổi |
| R3 | CDA | Trả URL và khóa cũ trong plugin WordPress | Nút kiểm tra kết nối đạt (sau R6) |
| R4 | VH | Tắt timer, dừng `web` và `api` (Postgres vẫn chạy) | Container đã dừng |
| R5 | VH | Sao lưu database (`runbook-staging.md` mục 9) | Có bản sao |

```bash
sudo systemctl disable --now dnl-jobs-daily.timer
```

```bash
docker compose -f <compose> stop web api
```

(Unit production cùng tên, ở `ops/production/`.)

### 7.2 Mở lại hệ cũ (CDA)

| # | Việc | Đạt khi |
|---|---|---|
| R6 | Bỏ đóng băng: bật lại bản triển khai, hoặc khôi phục `CH_PhanQuyen` theo bản chụp ở bước 2 | Tài khoản thường ghi được |
| R7 | Trong trình soạn Apps Script chạy `caiDatTrigger` (`Setup.js`), so với danh sách đã ghi ở T2 | Trigger khớp |
| R8 | Zalo (nếu đã qua bước 3): làm Z6 | Hệ cũ gửi được |
| R9 | **Trước 06:00 đầu tiên:** đối chiếu Cài đặt → Tin đi (hoặc bảng `sys.tin_di`) với hệ cũ. Hệ cũ không biết thư nhắc nợ, thư công việc hệ mới đã gửi: ghi lại tay, hoặc tạm tắt `fin_nnDaily_`/mẫu tự động trong cài đặt hệ cũ để khách không nhận hai thư | Đã đối chiếu |
| R10 | Báo nhân viên làm việc lại trên hệ cũ | Đã báo |

### 7.3 Xuất dữ liệu phát sinh trên hệ mới (VH)

Thay cho `export-since` (B3). `T_MO` là giờ ghi ở bước 11. File xuất ra **là dữ liệu thật**: thư mục quyền 700, xóa sau khi
nhập lại xong.

```bash
export T_MO='2027-01-01 20:00:00+07' C=<compose>
install -d -m 700 ~/xuat-quay-lui
q() { docker compose -f "$C" exec -T postgres psql -U dnl -d dnl_crm "$@" < /dev/null; }
for t in $(q -Atc "select table_schema||'.'||table_name from information_schema.columns where column_name='updated_at' and table_schema in ('crm','sales','ops','fin','sys') and table_name not in ('users','push_token','code_sequence') order by 1"); do
  q -c "copy (select * from $t where updated_at > '$T_MO' or created_at > '$T_MO') to stdout with (format csv, header)" > ~/xuat-quay-lui/$t.csv
done
q -c "copy (select code, username, ho_ten, status, created_at, updated_at, deleted_at from sys.users where updated_at > '$T_MO') to stdout with (format csv, header)" > ~/xuat-quay-lui/sys.users.csv
q -c "copy (select at, actor_name, action, entity, entity_id, before, after from sys.audit_log where at > '$T_MO' order by at) to stdout with (format csv, header)" > ~/xuat-quay-lui/sys.audit_log.csv
q -c "copy (select code, kenh, loai, den, khach_hang_id, trang_thai, created_at, lan_cuoi from sys.tin_di where created_at > '$T_MO' or lan_cuoi > '$T_MO' order by created_at) to stdout with (format csv, header)" > ~/xuat-quay-lui/sys.tin_di.csv
wc -l ~/xuat-quay-lui/*.csv
```

Đọc kết quả:

- File chỉ có dòng tiêu đề = không phát sinh.
- Dòng có `deleted_at` = đã xóa trên hệ mới.
- Dòng con bị xóa hẳn (ví dụ bước checklist) chỉ thấy trong `sys.audit_log.csv`.
- `users.updated_at` cũng đổi khi đăng nhập hoặc đổi mật khẩu: đối chiếu với nhật ký trước khi coi là sửa tài khoản.
- Khách từ website: `crm.web_lead.csv` và `crm.co_hoi.csv`. Tin Zalo: `crm.zalo_su_kien.csv`, `crm.trao_doi.csv`.
- Thư và tin đã gửi: `sys.tin_di.csv` (bảng không có `updated_at` nên xuất bằng lệnh riêng; không gồm nội dung). Chưa chạy thử.

### 7.4 Nhập lại vào hệ cũ (CDA)

Nhập **tay**, theo thứ tự: khách và liên hệ → báo giá, hợp đồng, đơn → phiếu thu chi → công việc, báo cáo. Hệ cũ cấp mã riêng,
có thể **khác mã** đã cấp trên hệ mới: lập bảng đối chiếu mã cũ ↔ mã mới trong khi nhập, và sửa lại mọi chứng từ đã gửi khách
mang mã của hệ mới.

### 7.5 Trước lần chuyển sau

Không nạp lại lên database đã dùng (dòng tạo trên hệ mới làm `load` dừng vì trùng mã, và B2). Dựng database trắng.

## 8. Sau khi chuyển (T+1 đến T+90)

- Hằng ngày trong cửa sổ quay lui: log lỗi, log `jobs:daily`, tin đi `loi` / `khong_ro`, webhook Zalo 401, lần gọi cuối của
  website, bản sao lưu đêm, phản ánh của người dùng.
- Hết cửa sổ: xóa thư mục dữ liệu thật ở `E:\Home_PC\dnl-data\raw\` và `/data` trên máy chủ.
- Giữ Sheet cũ **chỉ đọc 90 ngày** (kế hoạch P8). Không xóa Drive: hệ mới vẫn trỏ link vào đó.
- Xoay các bí mật từng nằm trong hệ cũ (khóa website, cấu hình Zalo), mật khẩu admin mặc định nếu còn (D10).

## 9. Việc phải chuẩn bị (tài khoản, DNS, khóa)

Chỉ ghi **tên** biến. Giá trị do CDA hoặc VH tự điền trên máy chủ (quyền 600), không gửi qua chat, không commit.

| Việc | Chi tiết | Ai |
|---|---|---|
| Máy chủ production | VPS staging hiện tại, thay hẳn (C2); `compose.production.yaml`, `ops/production/`, [`runbook-production.md`](runbook-production.md) | CDA |
| DNS và TLS | Bản ghi A cho hostname production; TLS qua Caddy. `WEB_BASE_URL`, `CORS_ORIGINS` = `https://<hostname>` | CDA |
| Bí mật riêng của production (`.env.production`) | `POSTGRES_PASSWORD`, `DATABASE_URL`, `REDIS_PASSWORD`, `REDIS_URL`, `JWT_ACCESS_SECRET`; passphrase sao lưu cất nơi khác bản dump | VH |
| Sao lưu vùng khác | `BACKUP_RCLONE_REMOTE`, 30 bản ngày + 12 bản tháng (ADR-002); diễn tập khôi phục mỗi tháng | VH |
| Kho file R2 | Bucket và token riêng, `FILE_S3_*`, CORS cho hostname production. File khách thật: được phép theo ý kiến luật sư (chủ dự án báo 15/12/2026), phải tuân theo thỏa thuận với khách ([`ghi-chu-phap-ly-r2.md`](ghi-chu-phap-ly-r2.md)) | CDA |
| Email (CDA báo đã tạo Resend + DNS; khóa SMTP, thư thử **chưa kiểm**) | Tài khoản Resend, gói đủ ngày cao điểm (miễn phí 100 thư/ngày), tên miền gửi `Verified`, TXT `_dmarc`, khóa riêng production; `EMAIL_*`, `SMTP_*`; hộp `EMAIL_REPLY_TO` có người đọc | CDA |
| Website | Quyền quản trị WordPress; `WEB_KET_NOI_KHOA` (mới, khác staging) | CDA + VH |
| Zalo (CDA báo đã có OA; cấu hình ứng dụng Zalo **chưa kiểm**) | Quyền quản trị OA và App cho ít nhất hai người; `ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_OA_SECRET`, `TICH_HOP_KHOA` (`openssl rand -base64 32`); OA thử nghiệm (tùy chọn) | CDA + VH |
| Theo dõi | `SENTRY_DSN`, uptime monitor gọi `/v1/health/ready` | CDA + VH |
| Hệ cũ | Xuất bản mã mới để đối chiếu (hiện 3.16.26, app đang chạy 3.16.28/29) | CDA |

## 10. Lỗ hổng tìm thấy (S69, đọc mã; chưa sửa)

| # | Lỗ hổng | Ảnh hưởng | Tạm xử lý | Gợi ý |
|---|---|---|---|---|
| G1 | Đã sửa phần API (S87): `GET`/`PATCH /v1/settings/jobs`, có nhật ký. Đã sửa phần web (S101): Cài đặt → Việc tự động | — | Mục 4.2 | — |
| G2 | ETL không chuyển `Zalo*`, `EmailCV_*`, `EmailDuTru`, `KhGiayPhep_SoNgay`, `KPCD_TyLe`. ADR-010 (S43) và `gui-khach/cau-hinh.ts` ghi bảng kênh `ZaloKenhKH` "đã chuyển dữ liệu", không đúng | Hành vi gửi khác hệ cũ mà không ai biết | Nhập tay (mục 4.3) | Thêm khóa vào `cai-dat.ts`, hoặc sửa ADR |
| G3 | `verify` không kiểm `EmailCV_TuDong`, `ZaloGiuKetNoi`, `ZaloNhacNo`; `migration-mapping.md` mục 4.3 còn ghi "bốn công tắc" | Thấp (ETL không chuyển các khóa này) | Câu SQL xem công tắc | Sửa tài liệu |
| G4 | Kế hoạch lát h (mục 2.4) không nói khách từ website giữa lúc chụp bản sao và lúc đổi URL | Mất khách | Bước W5 | — |
| G5 | Đã giải quyết (2026-12-23, M1): K33 rút khỏi phạm vi bắt buộc; kế hoạch bổ sung mục 2 và `so-tay-van-hanh.md` mục 8 đã khớp | — | — | — |
| G6 | Đối soát Zalo lần đầu **không** nhận mốc `ZALO_LAST_SYNC` như kế hoạch 2.4 mô tả: chạy nền sau 30 phút, lấy chat gần đây. Tin trùng nhận theo uid, nội dung, giờ; tin cũ đã xóa nội dung (quá 90 ngày) có thể vào lại như tin mới | Vài tin cũ hiện như mới | Đọc ở Z5 | Lọc theo thời điểm kết nối |
| G7 | Hệ cũ có thể tự gửi email gia hạn (`Sales.js:gh_daily_`, `GH_TuDongGuiKhach`); hệ mới chỉ tạo việc và thông báo trong app | Khách không còn nhận thư gia hạn tự động | M2: gửi từ màn Gia hạn | Lát b của S16 |
| G8 | `ZALO_CHE_DO=gia` bị từ chối khi `NODE_ENV=production` (`config/env.ts:kiemZalo`), mà staging đặt `NODE_ENV=production`. `runbook-staging.md` mục 18 và `.env.staging.example` ghi staging dùng được `gia`: **đặt là API không khởi động** | Không diễn tập Zalo trên staging được | Để `tat`; thử `gia` trên máy dev | Sửa hàng rào hoặc sửa tài liệu |
| G9 | Chưa có cổng khách; `{{LinkCongKhach}}` và link trong tin giữ kết nối là `WEB_BASE_URL` (trang đăng nhập nhân viên) | Khách bấm vào không xem được gì | M3: sửa mẫu thư | ADR-009 |
| G10 | Sau S71 còn chưa vẽ: `BANG_KHACH_CUOI`, `DOI_SOAT`, `TT_DOI_TAC` (mẫu đối tác), logo đầu trang, biến riêng của biên bản thanh lý. Chưa xem mẫu thật (`CH_MauVanBan`) ([`handover/S71.md`](handover/S71.md)) | Văn bản đối tác, biên bản thanh lý thiếu nội dung | Sau `load`, mở từng mẫu ở Cài đặt → Mẫu văn bản và bấm kiểm (`POST /v1/document-templates:check`): `canh_bao` liệt kê khối chưa vẽ | Một phiên mã theo mẫu thật (M4) |
| G11 | Hệ cũ 3.16.30 giới hạn ZNS (ngân sách, trần ngày, giờ 08–20, tối đa 4 tin/khách/tháng); hệ mới gửi ZNS dự phòng **không giới hạn chi phí** ([`doi-chieu-ma-3-16-30.md`](doi-chieu-ma-3-16-30.md) A10) | Bật ZNS thì có thể tốn tiền ngoài dự tính | **Không cấu hình mẫu ZNS** trên hệ mới trước K35 (ETL không chuyển `ZaloZNS_Template` nên mặc định không gửi) | K35 |
| G12 | Giữ kết nối Zalo: hệ cũ gửi kịch bản ngày 5, 6, 7 kể cả khi không còn việc chờ; hệ mới bỏ qua doanh nghiệp không có việc, và tắt mặc định (A11) | Khách dễ hết cửa sổ nhắn tin Zalo hơn hệ cũ | Lát h quyết có bật giữ kết nối hay không | Một phiên mới |
| G13 | Hệ cũ gửi giới thiệu qua Zalo có nút, đối tác tự cập nhật trạng thái và được nhắc; hệ mới chỉ "Ghi nhận" (A12) | Đối tác không còn tự cập nhật được | Báo đối tác trước ngày chuyển; nhân viên gửi và chọn trạng thái tay | Một phiên mới, sau chuyển hẳn |
| G14 | Hệ cũ gửi đối chiếu công nợ cho đối tác (email, Zalo) và báo hoa hồng đã chuyển qua Zalo; hệ mới chưa có (A13) | Phải gửi tay | In bản đối chiếu và gửi tay; báo hoa hồng bằng tin nhắn tay | Một phiên mới, sau chuyển hẳn |

## 11. Rủi ro đã biết

- **Zalo với người liên hệ dùng chung (S67):** quyền chỉ kiểm lúc thao tác, không kiểm lúc gắn khách. Liên kết, hoặc mã đã lấy,
  **từ trước khi người liên hệ được gắn thêm khách ngoài phạm vi vẫn còn hiệu lực**: Zalo đó nhận tin của cả khách mới gắn. Mã
  không hết hạn đến khi đổi mã. Liên kết chuyển từ hệ cũ cũng vậy. Giảm nhẹ: trước đợt Zalo, rà người liên hệ gắn nhiều khách
  có Zalo; khi gắn thêm khách, đổi mã hoặc gỡ liên kết.
- Thông báo "Zalo khác nhắn mã… gỡ liên kết cũ" có thể đến người không gỡ được (cần người thấy mọi khách đó: quản lý chung
  hoặc Admin).
- Mã liên kết Zalo chưa dùng đổi sau chuyển hẳn (Q16): gửi lại mã mới cho khách đang dở.
- `POST /v1/outbox/{id}:retry` gửi lại thư công việc mà không xét lại giới hạn tháng (S63). Tin `khong_ro` có thể đã tới khách.
- Người có `CV_SUA` gõ được người nhận, tiêu đề, nội dung tùy ý và gửi từ tên miền công ty (như hệ cũ).
- Hệ cũ còn lỗ: form website điền SĐT, email vào người liên hệ đã gắn khách (`Web.js`, S65); hệ mới đã chặn. Dữ liệu chuyển
  sang có thể đã bị điền từ trước.
- Hai khối "Dự toán" (chờ T10) và các Google Form nhúng trên website chưa đi qua plugin: đổi URL plugin không đổi chúng (Q23, Q24
  đã chốt đưa về plugin, chưa làm).
