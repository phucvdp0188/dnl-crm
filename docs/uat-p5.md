# Kịch bản UAT – Pilot nội bộ P5

Tài liệu cho **5 người dùng thử** và **người điều phối pilot** (chủ dự án). UAT là kiểm thử do chính người dùng
làm trên tác vụ thật. Căn cứ: `docs/KE_HOACH_DNL_CRM.md` (mục P5, D7), `docs/handover/S5.md`, `S5f.md`, `S6a.md`,
ma trận quyền ở `packages/domain/src/phan-quyen.ts`.

> **Quy tắc dữ liệu:** chỉ dùng dữ liệu ẩn danh hoặc khách thử trên staging (D7). Không nhập thông tin khách thật.
> Mọi mật khẩu tạm gửi qua kênh riêng, không dán vào nhóm chat chung.

## 1. Phạm vi

**Có trong pilot** (đã có màn hình): đăng nhập và đổi mật khẩu; tổng quan; cơ hội (kanban) và người liên hệ; khách hàng 360;
báo giá (soạn, gửi link, PDF, chấp nhận, từ chối); trang duyệt báo giá của khách (không cần đăng nhập); đơn hàng, thu tiền,
hoàn tiền, tạo hợp đồng, tạo dự án; dự án và công việc (checklist, trạng thái); thông báo; quản lý người dùng (Admin);
mobile chỉ đọc (Việc của tôi, Cơ hội, Khách, Thông báo, Tôi).

**Chưa có, đừng báo là lỗi:** cổng khách hàng và nhà cung cấp (đăng nhập sẽ báo "chưa mở"); gửi email tự động; sửa, kích hoạt,
thanh lý hợp đồng (chỉ xem); tạo, sửa dòng đơn thủ công; sửa dự án và công việc (chỉ đổi trạng thái, checklist); mọi thao tác
ghi trên mobile; báo cáo thuế, KPI, lương, công nợ định kỳ, Zalo (thuộc P7).

## 2. Vai trò và ai làm gì

Gợi ý phân công 5 người (chủ dự án chốt lại theo nhân sự thật):

| Người | Vai trò | Mục đích kiểm |
| ----- | ------- | ------------- |
| U1, U2 | NV (nhân viên) | Việc hằng ngày; **chỉ thấy dữ liệu của mình** |
| U3 | TN (trưởng nhóm) | Thấy dữ liệu cả nhóm; giao việc, tạo dự án |
| U4 | QL (quản lý) | Thấy lợi nhuận, giá nhập; quyền rộng nhất sau Admin |
| U5 | Admin | Quản lý người dùng; kiểm tra chéo |

Khác biệt quyền cần kiểm (theo ma trận mặc định):

| Việc | NV | TN | QL | AD |
| ---- | -- | -- | -- | -- |
| Xem khách, cơ hội, báo giá, đơn, dự án | Có | Có | Có | Có |
| Thêm, sửa khách; đổi NV phụ trách (`KH_SUA`) | Không | Có | Có | Có |
| Giao việc (`CV_GIAO`) | Không | Có | Có | Có |
| Tạo dự án (`DA_TAO`) | Không | Có | Có | Có |
| Lập công nợ (`CN_LAP`) | Không | Có | Có | Có |
| Xem giá nhập, lợi nhuận đơn (`GIA_NHAP`) | Không | Không | Có | Có |
| Hoàn tiền (`DT_QL`) | Không | Không | Có | Có |
| Quản lý người dùng (`ND_QL`) | Không | Không | Không | Có |

Phạm vi dữ liệu: NV chỉ thấy bản ghi của mình; TN và QL thấy cả cây cấp dưới; Admin thấy tất cả.
Nút không có quyền phải **ẩn**; nếu gọi được bằng cách khác, hệ thống phải từ chối (403 hoặc 404).

## 3. Chuẩn bị (người điều phối, 1 lần)

1. Staging chạy, đã nạp dữ liệu ẩn danh (`docs/runbook-staging.md` mục 5 đến 7).
2. Tạo 5 tài khoản trên web: menu **Người dùng** > **Thêm người dùng** (mục 6.1 runbook). Chép mật khẩu tạm ngay khi hiện
   (chỉ hiện một lần), gửi riêng từng người. Mỗi tài khoản bị buộc đổi mật khẩu ở lần đăng nhập đầu.
3. Gán dữ liệu thử cho từng người: ít nhất **3 khách**, **3 cơ hội**, **3 việc** cho mỗi NV/TN để có thứ để xem
   (khách: đổi NV phụ trách; việc: chọn người thực hiện; cơ hội: người phụ trách). Chuẩn bị thêm **1 khách ngoài phạm vi**
   của U1 để kiểm phân quyền (kịch bản N-05).
4. Mobile (tùy chọn): cần bản cài (`eas build`, chưa làm, xem handover S6a) hoặc Expo Go trên máy dev trong buổi đào tạo.
5. Mở bảng ghi kết quả (mục 7) và kênh nhận phản hồi.

## 4. Cách làm một kịch bản

Mỗi kịch bản có mã, các bước, **kết quả mong đợi**. Người dùng tự làm theo, **không hỏi hỗ trợ trừ khi kẹt hơn 5 phút**
(đo tiêu chí "không cần hỗ trợ"). Ghi mỗi kịch bản một trong:

- **Đạt**: làm được một mình, kết quả đúng.
- **Đạt có hỗ trợ**: phải hỏi người khác mới xong (ghi người hỏi gì).
- **Không đạt**: không xong hoặc kết quả sai (ghi lỗi, chụp màn hình).

Mức độ lỗi: **P1** chặn việc hoặc mất, sai dữ liệu hoặc tiền, lộ dữ liệu ngoài phạm vi; **P2** làm được nhưng khó hoặc sai
trình bày đáng kể, có đường vòng; **P3** chữ, màu, góp ý nhỏ.

## 5. Kịch bản chung (mọi vai trò)

| Mã | Bước | Kết quả mong đợi |
| -- | ---- | ---------------- |
| C-01 | Mở địa chỉ web staging, đăng nhập bằng mật khẩu tạm | Bị buộc đổi mật khẩu; chọn mật khẩu mới ≥ 8 ký tự |
| C-02 | Nhập sai mật khẩu 5 lần liên tiếp (dùng một tài khoản thử, không phải của mình đang dùng) | Báo bị khóa tạm kèm thời gian chờ; sau khi hết hạn đăng nhập được lại |
| C-03 | Đăng nhập đúng, xem **Tổng quan** | Hiện số liệu việc, cơ hội, đơn; không báo lỗi |
| C-04 | Đóng tab, mở lại trong cùng ngày | Vẫn đăng nhập (phiên giữ được), không phải nhập lại |
| C-05 | Bấm **Đăng xuất**, bấm nút Back của trình duyệt | Về màn hình đăng nhập, không xem được dữ liệu cũ |
| C-06 | Thu nhỏ cửa sổ hoặc mở trên điện thoại bằng trình duyệt | Giao diện gọn lại, bảng thành thẻ, không bị tràn ngang |
| C-07 | Bấm chuông thông báo | Mở danh sách; thông báo mới nhất ở trên; bấm một thông báo đi tới đúng bản ghi |
| C-08 | Mất mạng giữa chừng (tắt Wi-Fi) rồi bấm làm mới | Báo lỗi tiếng Việt, không treo; có mạng lại thì tải được |

## 6. Kịch bản theo vai trò

### 6.1 Nhân viên (NV): U1, U2

| Mã | Bước | Kết quả mong đợi |
| -- | ---- | ---------------- |
| N-01 | Vào **Cơ hội**: xem kanban, mở một cơ hội, đọc hoạt động | Chỉ hiện cơ hội của mình; mở được chi tiết, hoạt động, báo giá |
| N-02 | Ghi một **hoạt động** cho cơ hội (ví dụ gọi điện, hẹn tiếp ngày mai) | Hoạt động hiện đầu danh sách; ngày hẹn hiện ở thẻ cơ hội |
| N-03 | Kéo một cơ hội sang giai đoạn kế (hoặc dùng ô chọn) | Cơ hội đổi cột; mở lại vẫn ở cột mới. Chọn **Thua** thì bắt nhập lý do |
| N-04 | Tạo **hồ sơ khách** từ một cơ hội (chuyển thành khách) | Có khách mới, gắn đúng cơ hội; kiểm tra trùng MST, SĐT cảnh báo khi trùng |
| N-05 | **Phạm vi:** tìm khách hoặc cơ hội của **người khác** (người điều phối đưa tên) | Không thấy trong danh sách; mở link trực tiếp thì báo không tìm thấy, không lộ nội dung |
| N-06 | **Quyền:** tìm nút sửa thông tin khách, đổi NV phụ trách | Không có nút (NV không có `KH_SUA`) |
| N-07 | Soạn **báo giá** cho một khách: thêm dòng dịch vụ, xem giá gợi ý, lưu | Báo giá nháp lưu được; tổng tiền đúng |
| N-08 | **Gửi** báo giá: tạo link, mở **PDF** | Link hiện một lần; PDF đúng nội dung, đúng số tiền, tiếng Việt có dấu |
| N-09 | Mở link báo giá trong **cửa sổ ẩn danh** (như khách) và bấm duyệt hoặc từ chối | Không cần đăng nhập; phản hồi ghi lại, báo giá đổi trạng thái; NV nhận thông báo |
| N-10 | **Chấp nhận** báo giá (khi khách đã đồng ý) | Tạo đơn hàng đúng tổng tiền; báo giá khóa không sửa nữa |
| N-11 | Ở **đơn hàng**, ghi nhận **thu tiền** một phần rồi phần còn lại | "Đã thu", "Còn lại" đổi đúng sau mỗi lần; đủ tiền thì trạng thái thanh toán là đã thanh toán |
| N-12 | Bấm đúp nhanh nút **Thu tiền** (hoặc bấm lại khi mạng chậm) | Chỉ ghi **một** phiếu thu (không trùng) |
| N-13 | Mở **Việc của tôi** (web): xem danh sách, mở một việc | Chỉ việc của mình hoặc việc dự án mình tham gia |
| N-14 | Trong một việc: tick checklist, đổi trạng thái (Đang làm > Chờ duyệt) | Tick lưu ngay; trạng thái đổi; việc quá hạn có dấu hiệu rõ |
| N-15 | **Mobile:** đăng nhập, xem 5 tab, mở chi tiết việc, cơ hội, khách, kéo làm mới | Dữ liệu khớp với web; không có nút ghi nào; tắt mạng thì báo lỗi kèm nút Thử lại |

### 6.2 Trưởng nhóm (TN): U3

Làm lại **N-01 đến N-14** với quyền TN, thêm:

| Mã | Bước | Kết quả mong đợi |
| -- | ---- | ---------------- |
| T-01 | Xem cơ hội, khách, việc của **nhân viên cấp dưới** | Thấy cả của cấp dưới; **không** thấy của nhóm khác |
| T-02 | **Giao việc** cho một NV cấp dưới | Việc hiện ở "Việc của tôi" của NV đó, NV nhận thông báo |
| T-03 | **Sửa khách**, đổi NV phụ trách sang người khác | Lưu được; khách chuyển sang danh sách của NV mới, NV cũ không còn thấy (nếu không phụ trách) |
| T-04 | Tạo **dự án** từ đơn hàng, chọn quản lý và thành viên | Dự án sinh việc theo mẫu; thành viên thấy dự án |
| T-05 | Tìm giá nhập, lợi nhuận trên đơn hàng | **Không** thấy (TN không có `GIA_NHAP`) |
| T-06 | Hai người cùng sửa một khách: người 1 lưu trước, người 2 lưu sau | Người 2 nhận báo **dữ liệu đã bị người khác sửa** (xung đột phiên bản), không ghi đè âm thầm |

### 6.3 Quản lý (QL): U4

Làm lại **T-01 đến T-06** (trừ T-05), thêm:

| Mã | Bước | Kết quả mong đợi |
| -- | ---- | ---------------- |
| Q-01 | Mở một đơn hàng: xem **giá nhập, lợi nhuận** | Có hiển thị (QL có `GIA_NHAP`); NV, TN không thấy cùng đơn đó |
| Q-02 | **Hoàn tiền** một phiếu thu | Số "Đã thu" giảm đúng; không hoàn vượt số đã thu |
| Q-03 | Hoàn tiền cho khách **ngoài phạm vi** (nếu có) | Bị từ chối, thông báo rõ |
| Q-04 | Tạo **hợp đồng** từ đơn hàng; xem danh sách hợp đồng | Hợp đồng tạo được; chỉ **xem**, không có nút sửa, kích hoạt, thanh lý |
| Q-05 | Thử vào menu **Người dùng** | Không có menu (QL không có `ND_QL`); gõ thẳng `/users` thì báo không có quyền |

### 6.4 Admin (AD): U5

| Mã | Bước | Kết quả mong đợi |
| -- | ---- | ---------------- |
| A-01 | Menu **Người dùng**: xem danh sách, tìm, lọc theo trạng thái và vai trò | Thấy mọi tài khoản |
| A-02 | **Thêm người dùng** (NV mới) | Hiện mật khẩu tạm **một lần** có nút Chép; đóng hộp thì không xem lại được |
| A-03 | Đăng nhập tài khoản mới đó (cửa sổ ẩn danh) | Bị buộc đổi mật khẩu; đổi xong vào được |
| A-04 | **Khóa** tài khoản đó; thử đăng nhập lại, thử dùng phiên đang mở | Phiên đang mở bị đăng xuất ngay; không đăng nhập được |
| A-05 | **Mở khóa**, rồi **Đặt lại mật khẩu** | Đăng nhập lại được bằng mật khẩu tạm mới; mật khẩu cũ mất hiệu lực |
| A-06 | Thử **khóa chính mình** hoặc **đặt lại mật khẩu của mình** | Không có nút hoặc bị chặn có lý do (chặt hơn hệ cũ, có chủ đích) |
| A-07 | Thử hạ vai trò **Admin cuối cùng** hoặc khóa Admin cuối cùng | Bị chặn: luôn còn ít nhất một Admin hoạt động |
| A-08 | Thử gán quản lý trực tiếp tạo thành vòng (A quản lý B, B quản lý A) | Bị chặn có thông báo |
| A-09 | **Kiểm chéo phân quyền:** đăng nhập lần lượt U1 (NV), U3 (TN), U4 (QL) và so với bảng mục 2 | Đúng từng dòng bảng; sai dòng nào ghi P1 |

### 6.5 Kịch bản toàn trình (làm cùng nhau một lần, đây là tiêu chí e2e của dự án)

Một người đóng vai NV, một người đóng vai khách (cửa sổ ẩn danh), một người đóng vai QL/TN:

1. **E-01 Lead:** NV tạo cơ hội mới.
2. **Báo giá:** NV tư vấn, soạn báo giá, gửi link.
3. **Khách duyệt:** "khách" mở link, duyệt.
4. **Đơn hàng:** NV chấp nhận báo giá > có đơn hàng.
5. **Thu tiền:** NV thu đủ tiền; QL kiểm số tiền khớp.
6. **Dự án:** TN tạo dự án từ đơn, giao việc cho NV.
7. **Hoàn thành:** NV tick hết checklist, chuyển việc xong; TN đóng dự án.

Kết quả mong đợi: mỗi bước thành công, số tiền khớp từ báo giá tới phiếu thu, thông báo gửi đúng người ở các bước 2, 3, 6, 7.

## 7. Bảng ghi kết quả

Mỗi người một bản (bảng tính hoặc file này).

| Mã | Người | Ngày | Kết quả (Đạt / Đạt có hỗ trợ / Không đạt) | Mức lỗi (P1/P2/P3) | Mô tả, ảnh chụp |
| -- | ----- | ---- | ----------------------------------------- | ------------------ | --------------- |
|    |       |      |                                           |                    |                 |

**Phiếu ghi một lỗi** (gửi vào kênh phản hồi): màn hình đang ở đâu; làm gì; mong đợi gì; thấy gì;
vai trò đang dùng; thời điểm (để tra nhật ký); ảnh chụp. **Không dán mật khẩu hay dữ liệu khách thật.**

## 8. Lịch 2 tuần

| Thời gian | Việc |
| --------- | ---- |
| Ngày 0 | Điều phối chuẩn bị (mục 3); họp đào tạo 60 phút: đăng nhập, đổi mật khẩu, cách ghi kết quả |
| Ngày 1 đến 3 | Mỗi người làm kịch bản chung và kịch bản vai trò của mình |
| Ngày 4 | Làm kịch bản toàn trình (6.5) cùng nhau, có điều phối viên theo dõi |
| Ngày 5 đến 9 | Dùng cho việc thật trên dữ liệu thử (đã ẩn danh); ghi mọi vướng mắc; sửa lỗi P1, P2 theo từng phiên sửa lỗi pilot |
| Ngày 10 | Làm lại các kịch bản đã **Không đạt** sau khi sửa |
| Ngày 11 đến 12 | Họp tổng kết, khảo sát 5 người; viết báo cáo pilot |

## 9. Điều kiện đạt P5

(Theo kế hoạch.) Cả ba cùng đúng:

1. Không còn lỗi **P1 hoặc P2** đang mở.
2. Từ **80% trở lên** kịch bản hoàn thành ở mức **Đạt** (không cần hỗ trợ). Tính: số kịch bản "Đạt" chia tổng số kịch bản đã giao.
3. **5 trên 5** người đồng ý tiếp tục dùng.

Khảo sát cuối pilot (mỗi người trả lời): (a) có sẵn sàng thay hệ cũ trong công việc hằng ngày không; (b) ba việc khó dùng nhất;
(c) ba tính năng thiếu nhất theo thứ tự ưu tiên (đầu vào cho P7 và S6b); (d) nếu dùng mobile: có cần ghi dữ liệu trên điện thoại không, và cần thao tác nào nhất.

## 10. Lưu ý đã biết (đừng báo trùng)

Theo các handover, những điểm sau đã được ghi nhận:

- Một số đơn trong dữ liệu giả hiện "Đã thanh toán" nhưng vẫn còn số "Còn lại" (ví dụ `DH000108`); web hiện đúng số API trả và cho thu tiếp.
  Chưa rõ do bộ dữ liệu giả hay dữ liệu cũ thật cũng vậy: **người điều phối đối chiếu trên bản ẩn danh trước pilot**.
- Thu tiền: bấm lại ngay thì không trùng, nhưng **đóng hộp thoại rồi mở lại** là phiếu mới; thu một phần có thể ghi hai lần. Xem danh sách phiếu trước khi thu lại.
- Link duyệt báo giá chỉ hiện lúc gửi; muốn xem lại phải gửi lại, link cũ bị thu hồi.
- Tổng quan đếm tối đa 200 dòng mỗi ô (hiện "200+"). Ô "Đơn chưa thu tiền" chưa gồm đơn thu một phần.
- Danh sách báo giá, đơn, dự án chỉ lọc được theo trạng thái (chưa có ô tìm).
- Mobile: tab rỗng là bình thường nếu tài khoản chưa được gán dữ liệu; đóng hẳn Expo Go rồi mở lại phải tải bundle lại.

Mọi lỗi **ngoài** danh sách trên đều cần ghi lại.
