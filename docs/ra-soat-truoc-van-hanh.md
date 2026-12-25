# Rà soát trước khi đưa DNL CRM vào sử dụng (S80, 2026-12-24)

## Kết luận

- Các luồng hằng ngày đã có chạy được trên máy dev với dữ liệu giả. Quét màn theo vai trò không gặp lỗi máy chủ (5xx).
- Chưa thể chuyển hẳn: chưa có production, chưa diễn tập, chưa UAT, email và Zalo thật chưa thử (mục 2.1).
- Để **pilot trên staging** (dữ liệu giả) chỉ cần: deploy bản mới, nhập thông tin công ty, giao tài khoản và quyết định
  chuyện mảng của kế toán (việc C3).

## 1. Đã kiểm thế nào, chưa kiểm gì

Đã kiểm, trên máy dev, database riêng, 200 khách giả, email và Zalo ở chế độ `gia`:

- `pnpm test` và `pnpm e2e` (181 kịch bản đạt).
- Bấm thật: đăng nhập, hồ sơ khách, soạn và gửi báo giá, khách nhận báo giá qua link, hợp đồng, lập văn bản từ mẫu,
  thu nhanh công nợ, `jobs:daily` với năm công tắc bật (chạy hai lần, không bước nào lỗi).
- Mở các màn danh sách và chi tiết với Admin, Quản lý, Trưởng nhóm, Nhân viên, tài khoản mảng Kế toán, mảng Pháp lý,
  Khách hàng, Nhà cung cấp. Lượt quét này chỉ đọc, không bấm nút ghi.
- Màn hẹp 390px với vai Nhân viên: không trang nào tràn ngang.
- So `openapi.yaml` với lời gọi ở web để tìm API không có màn.

**Chưa kiểm:** email thật, Zalo OA/ZNS thật, kho R2 thật, website WordPress thật, staging, app mobile (không chạy máy
ảo), nội dung từng file PDF, quét mã VietQR, màn 390px của vai khác Nhân viên.

## 2. Việc còn lại

Công sức: **S** không quá 1 giờ, **M** nửa phiên, **L** từ một phiên trở lên.

### 2.1 Chặn đưa vào dùng

| # | Việc | Tái hiện / căn cứ | Vai | Công | Loại |
|---|---|---|---|---|---|
| C1 | Chưa có production (máy chủ, tên miền, lịch job, sao lưu khác vùng). Staging cấm dữ liệu thật | [`runbook-cutover.md`](runbook-cutover.md) B1, câu C2 | Chủ dự án, VH | L | Hạ tầng |
| C2 | Chưa diễn tập chuyển dữ liệu theo runbook, chưa UAT pilot | B8; [`uat-pilot.md`](uat-pilot.md) | Chủ dự án, nhóm pilot | L | Vận hành |
| C3 | Tài khoản bị giới hạn mảng (ví dụ kế toán đặt mảng "Kế toán") **không lập được biên bản đối chiếu, không nhắc nợ, không mở hồ sơ rủi ro** | Đăng nhập tài khoản mảng Kế toán, vào Công nợ. Trước S80 ba tab hiện ra rồi báo lỗi; nay đã ẩn | Kế toán | S | Quyết định: đặt mảng "Tất cả" cho người làm công nợ (không cần sửa mã), hoặc đổi luật (API) |
| C4 | Email thật chưa thử lần nào; chặn nếu muốn nhắc nợ, gửi báo giá, báo cáo bằng email từ ngày đầu | B4; [`runbook-staging.md`](runbook-staging.md) mục 17 | Chủ dự án | S | Vận hành |
| C5 | Câu hỏi mở của runbook: C1–C9, C11, C12, M2–M4 (C2 đã tính ở việc C1) | `runbook-cutover.md` mục 1 | Chủ dự án | — | Quyết định |
| C6 | Mẫu đối tác (hợp đồng nguyên tắc, đối tác) nếu đang dùng: PDF thiếu ba khối và logo, in dòng đỏ | G10, B10 | Kinh doanh | M | API |
| C7 | Hai khối "Dự toán" trên website còn gọi Apps Script riêng | Q23, T10. Cần mã plugin "DNL Connector" | Khách website | M | Plugin |

C6, C7 chỉ chặn chuyển hẳn, không chặn pilot.

### 2.2 Nên sửa sớm

| # | Việc | Tái hiện | Vai | Công | Loại |
|---|---|---|---|---|---|
| N1 | Soạn báo giá không chọn được nhà cung cấp: dịch vụ cách bán "Giới thiệu – NCC thu trực tiếp" mà chưa có NCC mặc định thì lưu báo lỗi "chọn nhà cung cấp…". S87: API đã có NCC mặc định (`dich_vu.doi_tac_code`, ô "Mã đối tác" ở Cài đặt → Dịch vụ; câu "không có ô" trước đây sai) và nay kiểm mã đối tác. Còn thiếu ô chọn trên dòng báo giá | Báo giá mới → thêm dịch vụ loại này chưa có NCC mặc định → Lưu. Tạm xử lý: đặt "Mã đối tác" ở dịch vụ | Kinh doanh | S | Web |
| N2 | Năm công tắc job (lập phí, sinh việc định kỳ, nhắc báo cáo, nhắc gia hạn, nhắc hóa đơn điện tử): S87 đã có API `/v1/settings/jobs` có nhật ký; còn thiếu màn | G1; [`handover/S87.md`](handover/S87.md) | Admin | S | Web |
| N3 | Web không hiện cảnh báo `canh_bao` khi lập văn bản còn thiếu khối hoặc biến | Lập văn bản từ mẫu có khối chưa vẽ | Kinh doanh | S | Web |
| N4 | Chỉ lập văn bản từ màn hợp đồng; chín thiếu sót của bộ dựng PDF | [`handover/S73.md`](handover/S73.md) | Kinh doanh | L | API + web |
| N5 | Chưa xuất Excel danh sách khách | Khách hàng: không có nút xuất | Quản lý | M | API + web |
| N6 | Chưa nhập hàng loạt chứng từ; nhập bảng kê hóa đơn tháng lớn còn chậm | K09 | Kế toán | L | API + web |
| N7 | Không tạo khách ngay trên đơn, không nhập đơn từ file, không chọn người giới thiệu | K15, [`handover/S56.md`](handover/S56.md) | Kinh doanh | L | API + web |
| N8 | ETL không chuyển cài đặt `Zalo*`, `EmailCV_*` và vài khóa khác: hành vi gửi có thể khác hệ cũ | G2 | VH | M | ETL |
| N9 | Link "cổng khách" trong thư trỏ về trang đăng nhập nhân viên | G9, M3: sửa mẫu thư trước khi bật gửi | Khách | S | Cài đặt |
| N10 | API có mà không có màn: xóa hóa đơn tháng nhập sai, xóa cơ quan quản lý của khách | Hồ sơ → Hóa đơn; thẻ cơ quan trên khách: không có nút xóa | Kế toán | S | Web |

### 2.3 Điều chỉnh khi vận hành

| # | Việc | Ghi chú | Công | Loại |
|---|---|---|---|---|
| V1 | Nhật ký hệ thống hiện mã thô (`auth.password_upgraded`) và UUID | Cài đặt → Nhật ký, chỉ Admin | M | Web |
| V2 | Sổ công nợ của khách (`/v1/customers/{id}/ledger`) chưa có màn | Màn đối chiếu đã xem được số dư | M | Web |
| V3 | Soạn báo giá và vài màn đặc thù chưa chia nhóm biểu mẫu | S70, S74 | M | Web |
| V4 | Hàng chờ nhắc nợ, rủi ro chỉ hiện 500 dòng đầu | Lọc theo người phụ trách | S | API |
| V5 | Đối soát Zalo lần đầu có thể đưa vài tin cũ vào như tin mới | G6 | S | API |
| V6 | `verify` không kiểm ba công tắc mới; tài liệu ánh xạ còn ghi "bốn công tắc" | G3 | S | ETL |

## 3. Đã sửa ngay ở S80

| Lỗi | Sửa |
|---|---|
| Tổng quan bán hàng so kỳ trước sai: lấy phần trăm làm số kỳ trước, doanh thu giảm về 0 vẫn báo "Tăng 100%" | `features/sales` |
| Công nợ (sổ, đối chiếu, PDF) in mã `chuyen_khoan` thay vì "Chuyển khoản" | `cong-no/doi-chieu-pdf.ts` |
| Tài khoản giới hạn mảng thấy tab và nút đối chiếu, nhắc nợ, rủi ro rồi nhận lỗi | `features/cong-no` |
| Trang khách xem qua link (báo giá, đối chiếu, báo cáo) hiện dòng "Chưa có: Mã số thuế." | `components/ui.tsx` và ba trang công khai |
| Ô tìm nhanh trên Tổng quan liệt kê cả menu khi chưa gõ | `components/tim-nhanh.tsx` |
| "Báo giá chuẩn" xuất hiện hai lần trong ô Kiểu văn bản | `features/quotes/form.tsx` |
| Cột tên khách trong bảng bị bóp, vỡ nhiều dòng trên máy tính | `app/globals.css` |
| Runbook staging thiếu bước `seed`; ghi sai rằng staging dùng được `ZALO_CHE_DO=gia` | `runbook-staging.md`, `.env.staging.example` |
| Bảng đối chiếu 36 menu còn dòng cũ (menu 02, 08, 10, 24, 34) | `doi-chieu-36-menu.md` |

## 4. Tính năng trong đặc tả chưa làm

Theo [`doi-chieu-36-menu.md`](doi-chieu-36-menu.md) (đã sửa dòng cũ; các dòng khác chưa kiểm lại từng dòng). S80 không
làm mục nào.

**Ảnh hưởng ngay khi đưa vào dùng** (phải tiếp tục làm ngoài hệ mới):

| Menu | Thiếu | Trong lúc chờ |
|---|---|---|
| 30 Sổ thu chi, 31 Lãi lỗ | Phiếu thu chi khác, sổ quỹ, lãi lỗ. Thu tiền theo đơn và công nợ thì **đã có** | Sổ ngoài (Excel, phần mềm kế toán) |
| 29 Người giới thiệu | Danh mục, tính và chi hoa hồng | Tính tay |
| 28 Đối tác & phải trả | Đơn NCC, phải trả, đối chiếu NCC | Theo dõi ngoài |
| 19–21 KPI, lương | Chấm công, lương 3P, KPI, thù lao | Giữ bảng tính hiện tại |
| 18 Đề xuất nội bộ | Tạm ứng, hoàn ứng, chi hộ, nghỉ phép | Giấy hoặc chat; chi hộ khách phải nhập tay vào công nợ nếu cần đòi |

Chủ dự án trả lời ngày 2026-12-24: công ty **có dùng** thu chi, hoa hồng, đối tác và lương trên hệ cũ. Chưa chọn xây các phần
này trước khi chuyển hẳn hay làm tay ngoài hệ; thứ tự phiên ở mục 5 và phạm vi chuyển hẳn chưa đổi (câu C12 của runbook).

**Chưa thấy cản việc hằng ngày:** 06 khách sắp mất Zalo, 07 chiến dịch ZNS, 14 khảo sát hài lòng, 25 báo cáo công việc
nhân viên, 26 bàn giao (làm khi có người nghỉ), 35 hướng dẫn trong app, 36 kiểm toàn vẹn dữ liệu, 22 đọc tờ khai XML và
thông báo nộp (K33 đã rút khỏi phạm vi bắt buộc), cổng khách hàng và nhà cung cấp.

## 5. Đề xuất chia phiên sửa

Mỗi lúc một phiên API và một phiên web, không sửa cùng một package.

| Đợt | Phiên API | Phiên web | Gồm |
|---|---|---|---|
| 1 (trước pilot) | — | Web-1 | N1 (phần web), N3, N10 |
| 2 | API-1: công tắc job, NCC mặc định | Web-2: màn công tắc | N1, N2 |
| 3 (trước Go) | API-2: khối mẫu đối tác, ETL cài đặt | Hạ tầng: production, sao lưu | C1, C6, N8 |
| 4 | API-3: xuất khách, nhập chứng từ | Web-3 | N5, N6 |
| 5 | API-4: đơn hàng (K15) | Web-4 | N7 |

Phản hồi của pilot nên được xếp chen vào các đợt này.

## 6. Việc chỉ chủ dự án làm được, theo thứ tự

1. Merge PR của S80, deploy lại staging (build `api`, `web`; `db:migrate`, `seed` theo runbook staging).
2. Trên staging: Cài đặt → Công ty (thông tin, logo), Người đại diện và chức vụ, `DiaDanh`; tải thử báo giá và từng mẫu
   hợp đồng, quét mã VietQR bằng app ngân hàng.
3. Quyết định mảng của người làm công nợ (C3) và ai giữ tài khoản Admin (C8 của runbook).
4. Chạy UAT pilot theo phiếu kiểm; gom phản hồi.
5. Chọn xây trước hay làm tay cho thu chi, hoa hồng, đối tác, lương (đã xác nhận đang dùng, 2026-12-24). Trả lời: đề xuất
   nội bộ (menu 18) có đang dùng không; C1–C7, C9, C11, C12, M2–M4; mẫu đối tác có đang dùng không.
6. Sửa DMARC `_dmarc.thongbao.mocongty.net` (`v=MARC1` thành `v=DMARC1`), gửi một thư thử trên staging; trả lời Q22
   trước khi bật gửi thật cho khách. Zalo OA: xác nhận mẫu ZNS đã duyệt.
7. Website: đưa mã plugin "DNL Connector"; xác nhận giá chữ ký số trong khối "Dự toán".
8. Xuất bản mã mới của hệ cũ (3.16.28/29) để đối chiếu công thức; nhờ người có chuyên môn rà mẫu văn bản.
9. Dựng production, thử sao lưu và khôi phục, diễn tập runbook, rồi mới chọn ngày chuyển.
