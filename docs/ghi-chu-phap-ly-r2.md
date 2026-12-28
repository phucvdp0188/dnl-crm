# Ghi chú pháp lý: lưu file khách trên Cloudflare R2

> **Đây không phải tư vấn pháp lý.** Ghi chú để chủ dự án mang đi hỏi luật sư. Lập ngày 14/12/2026.
>
> Lúc lập ghi chú: chưa có ý kiến luật sư thì **không đưa file khách thật lên R2**. Ý kiến nhận sau đó ở ngay dưới.
> Staging chỉ dùng file giả.

## Ý kiến đã nhận (chủ dự án báo lại, 15/12/2026)

"Đã tham khảo luật sư, được phép và tuân theo thoả thuận với khách hàng."

Được phép đưa file khách lên R2 với điều kiện tuân theo thỏa thuận với khách. Chín câu hỏi ở mục 5 chưa có trả lời ghi
riêng từng câu, gồm việc có phải lập và nộp hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài hay không (mục 3).
Dev và staging vẫn **chỉ dùng dữ liệu giả hoặc đã ẩn danh** (`CLAUDE.md`).

## Quyết định của chủ dự án về hồ sơ chuyển dữ liệu ra nước ngoài (28/12/2026)

Hỏi: có phải nộp hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài (R2) hay không. Chủ dự án trả lời: **"Không cần"**.

Đây là **quyết định của chủ dự án, không phải ý kiến luật sư** (ý kiến ngày 15/12 không trả lời riêng câu này). Mục 3 và
câu hỏi 2 ở mục 5 giữ nguyên để tra cứu lại nếu cần.

## 1. Văn bản đang áp dụng

- **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15**, hiệu lực 01/01/2026 [1].
- **Nghị định 356/2025/NĐ-CP**, hiệu lực 01/01/2026. Điều 42 khoản 2: **Nghị định 13/2023 hết hiệu lực** [2].
- Hồ sơ đánh giá tác động đã được cơ quan chuyên trách tiếp nhận theo NĐ 13 trước 01/01/2026 thì còn dùng tiếp; cập
  nhật theo luật mới (Luật Điều 39 khoản 2).
- Nghị định xử phạt riêng về dữ liệu cá nhân: **không tìm thấy** trong lần rà này.

Cả hai văn bản đã đọc trên bản Công báo.

## 2. Vì sao R2 chạm vào luật

- R2 là dịch vụ đám mây của nhà cung cấp nước ngoài. NĐ 356 Điều 17 khoản 1a coi việc đưa dữ liệu thu thập, lưu trữ
  tại Việt Nam lên **dịch vụ điện toán đám mây của nhà cung cấp ở nước ngoài** là chuyển dữ liệu cá nhân xuyên biên
  giới (cũng xem Luật Điều 20 khoản 1).
- R2 không có vùng pháp lý (jurisdiction) tại Việt Nam; chỉ có EU, US, FedRAMP, còn "location hint" như Châu Á – Thái
  Bình Dương chỉ là gợi ý [3]. Chọn vùng gần **không** làm mất tính xuyên biên giới.
- File khách của công ty kế toán – pháp lý thường có: ảnh CCCD, sổ phụ ngân hàng, bảng lương, hồ sơ BHXH (có thể có
  thông tin sức khỏe). NĐ 356 Điều 4 khoản 1 xếp **ảnh thẻ căn cước**, **tình trạng sức khỏe**, **dữ liệu thẻ và lịch
  sử giao dịch ngân hàng** vào dữ liệu **nhạy cảm** (mục ngân hàng viết theo dữ liệu tại tổ chức tín dụng; có áp cho bản
  sao DNL giữ hay không: hỏi luật sư).

Cùng lý do, cần rà cả các luồng khác đang hoặc sẽ đưa dữ liệu ra ngoài: **Google Drive** (đang chứa file khách của hệ
cũ), máy chủ và bản sao lưu nếu đặt ngoài Việt Nam (ADR-002), Resend (email), Sentry, thông báo đẩy Expo.

## 3. Nghĩa vụ chính và thời hạn

| Nghĩa vụ                                             | Nội dung                                                                                                                                                                              | Thời hạn                                                                                                                  | Căn cứ                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **Hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài** | Báo cáo (Mẫu 09); hợp đồng hoặc văn bản chuyển giao giữa bên gửi và bên nhận; chính sách, quy trình, biểu mẫu. Nộp 01 bản chính kèm Mẫu 01a/01b, trực tuyến, trực tiếp hoặc bưu chính | **60 ngày** từ ngày đầu chuyển. Cơ quan trả kết quả trong 15 ngày; hồ sơ chưa đạt phải hoàn thiện trong 30 ngày           | Luật Điều 20; NĐ 356 Điều 18                 |
| Cập nhật hai loại hồ sơ                              | Mục đích mới, hoặc đổi bên kiểm soát, bên xử lý, bên thứ ba: cập nhật định kỳ. Tổ chức lại, giải thể; đổi đơn vị dịch vụ bảo vệ dữ liệu; đổi ngành nghề liên quan: cập nhật ngay    | 06 tháng kể từ lần nộp đầu; trường hợp "ngay" là 10 ngày                                                                  | Luật Điều 22; NĐ 356 Điều 20 (Mẫu 03a/03b)   |
| Hồ sơ đánh giá tác động **xử lý** dữ liệu            | Mẫu 10, hợp đồng xử lý, chính sách. Kèm Mẫu 02a/02b                                                                                                                                  | 60 ngày từ ngày bắt đầu xử lý. **DNL đang xử lý dữ liệu, nên hạn có thể đã qua**                                          | Luật Điều 21; NĐ 356 Điều 19                 |
| Hợp đồng xử lý dữ liệu với khách                     | Bên xử lý chỉ được nhận dữ liệu sau khi có thỏa thuận, hợp đồng                                                                                                                       | Trước khi nhận dữ liệu                                                                                                    | Luật Điều 37                                 |
| Hợp đồng với nhà cung cấp đám mây                    | Cam kết theo luật Việt Nam, đầu mối bảo vệ dữ liệu, luồng xử lý và vai trò, biện pháp bảo mật, báo thay đổi, thời hạn xóa, quyền của chủ thể, phân quyền                             | Khi ký                                                                                                                    | NĐ 356 Điều 12 khoản 2                       |
| Mã hóa và phân quyền                                 | Dữ liệu trên đám mây phải mã hóa khi lưu và khi truyền, phân quyền chặt. R2 mã hóa AES-256 khi lưu, TLS khi truyền [4]; phân quyền của ứng dụng theo ADR-003 và ADR-004               | Luôn luôn                                                                                                                 | NĐ 356 Điều 12 khoản 4; Điều 4 khoản 2       |
| Bộ phận, người bảo vệ dữ liệu                        | Chỉ định người đủ điều kiện hoặc thuê dịch vụ                                                                                                                                         | Luôn luôn                                                                                                                 | Luật Điều 33 khoản 2; NĐ 356 Điều 13         |
| Báo vi phạm                                          | Vi phạm có thể gây hại cho an ninh hoặc cho tính mạng, sức khỏe, danh dự, tài sản chủ thể: báo cơ quan chuyên trách. Bên xử lý báo kịp thời cho bên kiểm soát                        | **72 giờ** từ khi phát hiện                                                                                               | Luật Điều 23                                 |
| Chịu kiểm tra, ngừng chuyển                          | Kiểm tra định kỳ tối đa 1 lần/năm hoặc đột xuất; cơ quan chuyên trách có thể yêu cầu ngừng chuyển khi liên quan quốc phòng, an ninh quốc gia                                          | —                                                                                                                         | Luật Điều 20 khoản 4, 5; NĐ 356 Điều 17      |

**Mức phạt tiền tối đa với tổ chức** (Luật Điều 8): chuyển dữ liệu xuyên biên giới trái quy định **5% doanh thu năm
trước** (hoặc 3 tỷ đồng nếu mức kia thấp hơn); vi phạm khác 3 tỷ đồng; cá nhân bằng một nửa.

## 4. Miễn trừ: đừng trông vào

- **Dữ liệu người lao động trên đám mây** được miễn hồ sơ chuyển ra nước ngoài (Luật Điều 20 khoản 6b), nhưng chỉ với
  người lao động **của chính đơn vị lưu**. Nhân viên của khách hàng DNL không thuộc diện này theo câu chữ.
- **Doanh nghiệp nhỏ, khởi nghiệp** được chọn không làm (đến hết 05 năm), **hộ kinh doanh, doanh nghiệp siêu nhỏ** được
  miễn: hồ sơ xử lý (Điều 21), cập nhật (Điều 22) và chỉ định người bảo vệ dữ liệu (Điều 33 khoản 2). **Mất miễn trừ**
  nếu kinh doanh dịch vụ xử lý dữ liệu cá nhân, **trực tiếp xử lý dữ liệu nhạy cảm**, hoặc tích lũy từ 100.000 chủ thể
  (Luật Điều 38; NĐ 356 Điều 41).
- Điều khoản miễn trừ đó **không nhắc Điều 20** (hồ sơ chuyển ra nước ngoài).
- Các trường hợp miễn khác ở NĐ 356 Điều 17 khoản 3 (quản lý nhân sự xuyên biên giới, hợp đồng vận chuyển, thanh
  toán…) không thấy khớp với việc lưu hồ sơ khách.

## 5. Câu hỏi cho luật sư

1. Với file kế toán, lương, BHXH, hồ sơ pháp lý của khách, DNL là **bên xử lý**, **bên kiểm soát**, hay cả hai? Với dữ
   liệu liên hệ trong CRM thì sao?
2. Đưa file khách lên R2 có bắt buộc lập hồ sơ chuyển ra nước ngoài không? Ai đứng tên nộp: DNL, khách hàng, hay cả
   hai? Một hồ sơ chung cho R2, Drive, email, Sentry được không?
3. DNL đã từng nộp hồ sơ theo NĐ 13/2023 chưa? Nếu chưa, file trên **Google Drive** hiện nay đang ở tình trạng nào,
   mốc 60 ngày tính từ đâu, khắc phục ra sao?
4. DNL có được miễn gì theo quy mô không, khi trực tiếp xử lý ảnh CCCD, sổ phụ ngân hàng, hồ sơ BHXH?
5. CRM và cổng khách (ADR-009) có khiến DNL rơi vào "dịch vụ xử lý dữ liệu cá nhân" (NĐ 356 Điều 21) và phải xin Giấy
   chứng nhận đủ điều kiện kinh doanh không?
6. Hợp đồng dịch vụ hiện tại với khách cần thêm điều khoản nào (xử lý dữ liệu, chuyển ra nước ngoài, nhà thầu phụ là
   Cloudflare)? Cần đồng ý của người lao động của khách không, hay khách chịu trách nhiệm?
7. Điều khoản chuẩn (DPA) của Cloudflare, chấp nhận trực tuyến, có đáp ứng NĐ 356 Điều 12 khoản 2 và Điều 18 khoản 2b
   không?
8. Ngoài luật dữ liệu cá nhân: Luật An ninh mạng, Luật Dữ liệu, quy định lưu trữ chứng từ kế toán hay nghĩa vụ bảo mật
   nghề (luật sư, kế toán) có hạn chế đặt hồ sơ khách ở nước ngoài không? (**Chưa rà** ở ghi chú này.)
9. Thời hạn giữ và xóa file: ứng dụng hiện không xóa file (ADR-003). Xử lý yêu cầu xóa của chủ thể thế nào?

## 6. Việc kỹ thuật có thể phát sinh (chưa làm, chờ luật sư)

- Quy trình xóa file theo yêu cầu (hiện app không có thao tác xóa).
- Chính sách giữ file và bucket lock (runbook mục 16.3) phải khớp với nghĩa vụ xóa.
- Mẫu biên bản và quy trình báo vi phạm trong 72 giờ.

## 7. Bản sao lưu file (thêm 2026-12-25, K30)

Bản sao file khách dự kiến đặt ở **nhà cung cấp thứ hai** ở nước ngoài (ví dụ Backblaze B2), mã hóa trước khi gửi
(`rclone crypt`, khóa do DNL giữ) và **giữ mãi**, khóa đích không có quyền xóa (runbook mục 9.1). Chưa bật. Hỏi thêm:

10. Nơi sao lưu thứ hai có phải kê khai thêm trong hồ sơ chuyển dữ liệu ra nước ngoài không, dù dữ liệu đã mã hóa?
11. Giữ mãi bản sao có trái nghĩa vụ xóa hoặc thời hạn lưu trữ không? Cần thời hạn giữ bao lâu?

## Nguồn

Truy cập ngày 14/12/2026.

1. [Luật 91/2025/QH15, Công báo số 971+972/2025][1]
2. [NĐ 356/2025/NĐ-CP, Công báo số 18/2026][2]
3. [Cloudflare R2: Data location][3]
4. [Cloudflare R2: Data security][4]

[1]: https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf
[2]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/356signed-1768638052103952849513.pdf
[3]: https://developers.cloudflare.com/r2/reference/data-location/
[4]: https://developers.cloudflare.com/r2/reference/data-security/
