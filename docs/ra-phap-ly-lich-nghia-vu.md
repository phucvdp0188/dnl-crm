# Rà căn cứ pháp lý 23 đầu việc của lịch nghĩa vụ (F02)

> **Đây không phải tư vấn pháp lý.** Đây là bản rà soát sơ bộ do trợ lý AI lập ngày **14/12/2026** để kế toán, luật sư
> của DNL kiểm lại và ký. Chưa ký thì không lấy hạn nào ở đây làm chuẩn. Tài liệu này **không** sửa lịch và **không**
> đánh dấu "Đã rà soát" trong hệ thống.

## 1. Phạm vi và cách đọc

- Danh sách lấy từ bản nạp sẵn của hệ cũ: `BangViec.js:lich_mau_` (`LICH_VER` 3.16.16). Có 33 dòng: 25 dòng **Pháp
  luật** và 8 dòng **Quản lý DNL**. "23 đầu việc" là 25 dòng pháp luật trừ 2 dòng đã hết áp dụng từ hết năm 2025
  (tạm nộp TNDN ngày 30; lệ phí môn bài). Số thứ tự dưới đây là `ThuTu` của hệ cũ nên nhảy qua 7 và 11.
- **Chưa đối chiếu với sheet `CH_LichNam` thật.** Thư mục dữ liệu ẩn danh không có sheet này. Nếu DNL đã sửa lịch trên
  hệ cũ, người rà phải so lại cột "Hạn trong lịch".
- Hạn của việc được giao thật sự lấy từ **mẫu công việc** (M02–M11), lịch chỉ để tra cứu và cảnh báo lệch (ADR-008).
  Sửa hạn thì sửa cả hai.
- Lịch tự lùi hạn rơi vào thứ Bảy, Chủ nhật, ngày lễ sang ngày làm việc kế tiếp. Với hồ sơ thuế, quy tắc này khớp
  NĐ 252/2026 Điều 3 khoản 7 [1]. Với báo cáo khác: **chưa kiểm được** căn cứ riêng.

**Mức chắc chắn:**

| Mức            | Nghĩa                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------- |
| **Cao**        | Đã đọc điều khoản trong bản Công báo hoặc bản ký số trên trang cơ quan nhà nước          |
| **Vừa**        | Bài đăng lại trên cổng chính thức, bản tóm tắt, hoặc bản sao văn bản ở trang bên thứ ba |
| **Thấp**       | Chỉ có nguồn thứ cấp (trang tư vấn, báo)                                                 |
| **Chưa kiểm**  | Không đọc được văn bản                                                                   |

## 2. Kết luận nhanh

| Loại phát hiện                        | Dòng                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| **Lệch hạn, cần sửa**                 | 19 (lao động nước ngoài: 05/6 và 05/12, không còn 05/7 và 05/01)                           |
| **Sắp lệch**                          | 18 (y tế lao động: từ 15/01/2027 có thông tư mới); 12, 13 (năm nhuận: 30/3 chứ không 31/3) |
| **Hạn khớp, căn cứ sai hoặc thiếu**   | 6, 20, 21, 22                                                                              |
| **Hạn khớp, ghi chú sai hoặc thiếu**  | 18 (nơi nhận), 22 (thiếu báo cáo 6 tháng)                                                  |
| **Chỉ kiểm được bằng nguồn yếu**      | 12, 13, 16, 17, 24                                                                         |
| **Khớp**                              | 1–5, 8–10, 14, 15, 23, 25                                                                  |

### Việc gần hạn (tính từ 14/12/2026)

- **21/12/2026** (20/12 là Chủ nhật): hồ sơ khai tháng 11. Cùng ngày là hạn **nộp tiền** GTGT tháng 6–9 của đơn vị
  được gia hạn theo NĐ 245/2026 [3].
- **30/12/2026**: hạn nộp tiền GTGT quý III và TNDN tạm nộp quý III của đơn vị được gia hạn theo NĐ 245/2026 [3].
- **11/01/2027** (10/01 là Chủ nhật): báo cáo năm tai nạn lao động (17) và y tế lao động (18).
- **15/01/2027**: báo cáo bảo vệ môi trường (24).

Lịch trong hệ thống **không** có khái niệm gia hạn nộp thuế. Kế toán phải tự rà từng khách xem có thuộc Phụ lục I của
NĐ 245/2026 không. Gia hạn chỉ áp cho **nộp tiền**; bài [3] không nói gia hạn nộp hồ sơ.

### "Trước ngày" khác "chậm nhất ngày"

Nhiều văn bản ghi "trước ngày X" (dòng 16–22, 24, 25) nhưng lịch đặt hạn đúng ngày X. Đề xuất: DNL coi ngày X là quá
muộn, đặt hạn nội bộ sớm hơn ít nhất một ngày làm việc. Người có chuyên môn quyết cách hiểu.

## 3. Bảng rà

Cột **DNL xác nhận** dành cho người rà: ghi Đồng ý / Sửa (kèm nội dung), ký tên, ngày.

### 3.1 Thuế

| #  | Việc                                  | Hạn trong lịch                | Căn cứ còn hiệu lực đến 14/12/2026                              | Kết quả                        | Đề xuất                                                                                                                               | Nguồn        | Chắc | DNL xác nhận |
| -- | ------------------------------------- | ----------------------------- | --------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---- | ------------ |
| 1  | Khai, nộp GTGT tháng                  | Ngày 20 tháng sau             | NĐ 252/2026 Điều 10 khoản 2; Luật QLT 108/2025 Điều 14 khoản 1a | Khớp                           | Ghi thêm điều khoản. Lưu ý gia hạn nộp tiền theo NĐ 245/2026                                                                          | [1] [2] [3]  | Cao  |              |
| 2  | Khai, nộp TNCN khấu trừ tháng         | Ngày 20 tháng sau             | Như dòng 1                                                      | Khớp                           | Ghi thêm điều khoản                                                                                                                   | [1] [2]      | Cao  |              |
| 3  | Khai, nộp TTĐB tháng                  | Ngày 20 tháng sau             | Như dòng 1                                                      | Khớp                           | Ghi thêm điều khoản                                                                                                                   | [1] [2]      | Cao  |              |
| 4  | Khai, nộp GTGT quý                    | Cuối tháng đầu quý sau        | NĐ 252/2026 Điều 10 khoản 3; Luật 108 Điều 14 khoản 1a          | Khớp                           | Ghi thêm điều khoản. Lưu ý gia hạn nộp tiền quý III/2026                                                                              | [1] [2] [3]  | Cao  |              |
| 5  | Khai, nộp TNCN khấu trừ quý           | Cuối tháng đầu quý sau        | Như dòng 4                                                      | Khớp                           | Ghi thêm điều khoản                                                                                                                   | [1] [2]      | Cao  |              |
| 6  | Tạm nộp TNDN quý                      | Cuối tháng đầu quý sau        | NĐ 252/2026 **Điều 24** khoản 2, 3; Luật 108 Điều 14 khoản 1a   | Hạn khớp, **căn cứ thiếu**     | Thay căn cứ "Luật 108 Điều 14 khoản 1" bằng NĐ 252 Điều 24. Ghi chú: tổng 4 quý không thấp hơn **80%** số quyết toán                  | [1] [2] [3]  | Cao  |              |
| 8  | Quyết toán TNDN năm                   | Cuối tháng 3                  | NĐ 252/2026 Điều 10 khoản 5a                                    | Khớp                           | Ghi thêm điều khoản. Giải thể, chia, sáp nhập…: 45 ngày (khoản 5b), lịch không thể hiện                                               | [1]          | Cao  |              |
| 9  | Quyết toán TNCN năm (tổ chức trả)     | Cuối tháng 3                  | Như dòng 8                                                      | Khớp                           | Ghi thêm điều khoản                                                                                                                   | [1]          | Cao  |              |
| 10 | Cá nhân tự quyết toán TNCN            | Cuối tháng 4                  | NĐ 252/2026 Điều 10 khoản 5c                                    | Khớp (30/4 nghỉ lễ thì lùi)    | Ghi thêm khoản 5c                                                                                                                     | [1]          | Cao  |              |

### 3.2 Kế toán, kiểm toán

| #  | Việc                  | Hạn trong lịch | Căn cứ còn hiệu lực                                                                                       | Kết quả                               | Đề xuất                                                                                                                                                                                                  | Nguồn | Chắc                              | DNL xác nhận |
| -- | --------------------- | -------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------------------------------- | ------------ |
| 12 | Nộp BCTC năm          | Cuối tháng 3   | Luật Kế toán 88/2015 (đã sửa đổi) Điều 29; TT 99/2025 Điều 25: **90 ngày** kể từ khi hết kỳ kế toán năm   | **Lệch năm nhuận**                    | BCTC 2027: 90 ngày là **30/3/2028**. Đổi hạn thành ngày 30 tháng 3, hoặc ghi chú. Kiểm riêng: DN tư nhân, công ty hợp danh (có thể ngắn hơn, chưa kiểm được); khách theo TT 133 (chưa kiểm điều khoản) | [4]   | Thấp (chưa đọc được Điều 25 gốc)  |              |
| 13 | Kiểm toán BCTC năm    | Cuối tháng 3   | Luật Kiểm toán độc lập 67/2011 (đã sửa đổi); NĐ 17/2012, NĐ 90/2025                                      | Theo hạn BCTC, cùng lệch năm nhuận    | Sửa cùng dòng 12. Đối tượng bắt buộc kiểm toán: **chưa kiểm**                                                                                                                                           | —     | Chưa kiểm (đối tượng, văn bản)    |              |

### 3.3 Bảo hiểm, lao động

| #  | Việc                                  | Hạn trong lịch    | Căn cứ còn hiệu lực                                                                                | Kết quả                                              | Đề xuất                                                                                                                                                                                              | Nguồn    | Chắc                             | DNL xác nhận |
| -- | ------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------- | ------------ |
| 14 | Đóng BHXH, BHYT, BHTN tháng           | Cuối tháng sau    | Luật BHXH 41/2024 Điều 34 khoản 4a                                                                 | Khớp                                                 | Bổ sung căn cứ BHYT, BHTN (**chưa kiểm**). Báo chí có nhắc luật sửa BHXH hiệu lực 01/3/2027 (**chưa kiểm**), rà lại trước ngày đó                                                                     | [5]      | Cao (BHXH)                       |              |
| 15 | Đóng kinh phí công đoàn 2%            | Cuối tháng sau    | NĐ 105/2026 (hiệu lực 16/5/2026), mục thời hạn đóng                                                | Khớp                                                 | Số Điều "4 khoản 2 điểm a" **chưa kiểm được** (bản ký là ảnh quét)                                                                                                                                   | [6]      | Vừa                              |              |
| 16 | Báo cáo thay đổi lao động             | 05/6, 05/12       | NĐ 145/2020 Điều 4 khoản 2 (sửa bởi NĐ 35/2022)                                                    | Khớp ("trước ngày 05")                               | NĐ 129/2025 quy định nơi nhận: chưa đọc bản gốc                                                                                                                                                      | [7]      | Thấp                             |              |
| 17 | Báo cáo tai nạn lao động              | 05/7, 10/01       | NĐ 39/2016 Điều 24                                                                                 | Khớp theo nguồn thứ cấp                              | Có nguồn nêu mốc 15/7 và 25/01 theo NĐ 129/2025. **Phải đọc bản gốc** trước khi ký. Bộ Nội vụ đang dự thảo thay NĐ 39                                                                                | [8]      | Thấp                             |              |
| 18 | Báo cáo y tế lao động                 | 05/7, 10/01       | TT 19/2016/TT-BYT Điều 10, đến hết 14/01/2027; sau đó TT 58/2026/TT-BYT                            | Khớp đến kỳ 2026. **Sắp lệch. Nơi nhận sai**         | TT 19 ghi nơi nhận là **Trung tâm y tế huyện**, không phải Sở Y tế (cấp huyện đã bỏ: nơi nhận hiện nay **chưa kiểm**). TT 58: còn **một** báo cáo, trước **15/01** năm sau; thêm dòng mới, chốt chuyển tiếp | [9] [10] | Cao (TT 19), Thấp (TT 58)        |              |
| 19 | Báo cáo sử dụng lao động nước ngoài   | 05/7, 05/01       | **NĐ 393/2026** Điều 37 khoản 6 điểm đ (hiệu lực 05/12/2026); NĐ 219/2025 hết hiệu lực             | **Lệch**                                             | Đổi thành trước **05/6** và **05/12**, căn cứ NĐ 393. Không phải báo cáo phần dữ liệu đã có trong CSDL người lao động nước ngoài. Đọc PDF gốc để xác nhận điều khoản                                  | [11]     | Vừa                              |              |

### 3.4 Đầu tư, doanh nghiệp

| #  | Việc                              | Hạn trong lịch         | Căn cứ còn hiệu lực                                                               | Kết quả                                     | Đề xuất                                                                                                                                                                                                  | Nguồn         | Chắc                  | DNL xác nhận |
| -- | --------------------------------- | ---------------------- | --------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------- | ------------ |
| 20 | Báo cáo dự án đầu tư quý          | Ngày 10 tháng đầu quý  | **NĐ 96/2026 Điều 94 khoản 2**; mẫu theo TT 55/2026                               | Hạn khớp ("trước ngày 10"), **căn cứ sai**  | Bỏ "NĐ 19/2026" (là nghị định về thẩm định, giám sát đầu tư), thay bằng NĐ 96/2026. Số mẫu I.3.1 chưa kiểm được                                                                                         | [12] [13]     | Cao                   |              |
| 21 | Báo cáo dự án đầu tư năm          | Cuối tháng 3           | NĐ 96/2026 Điều 94 khoản 3; TT 55/2026                                            | Khớp, **căn cứ thiếu**                      | Thêm NĐ 96. Số mẫu I.3.2 chưa kiểm được                                                                                                                                                                  | [12] [13]     | Cao                   |              |
| 22 | Báo cáo giám sát, đánh giá đầu tư | 10/02                  | **NĐ 19/2026** Điều 94 khoản 11a (sửa bởi NĐ 96/2026 Điều 99); TT 44/2026         | Hạn khớp ("trước ngày 10/02"), căn cứ thiếu | Thêm NĐ 19/2026. Thiếu **báo cáo 6 tháng trước 10/7**. Luật sư xác định khách nào thuộc diện phải báo cáo. Mẫu 13 chưa kiểm được                                                                        | [12]          | Cao (hạn)             |              |
| 23 | Báo cáo khoản vay nước ngoài      | Ngày 5 tháng sau       | TT 12/2022/TT-NHNN Điều 41 khoản 1 (sửa bởi TT 80/2025, hiệu lực 25/01/2026)      | Khớp ("chậm nhất ngày 05")                  | Ghi thêm TT 80/2025                                                                                                                                                                                      | [14]          | Cao                   |              |

Luật Đầu tư 143/2025 đã được sửa bởi Luật 24/2026/QH16, hiệu lực **01/3/2027** [15]. Rà lại dòng 20–22 trước ngày đó.

### 3.5 Môi trường, hóa chất

| #  | Việc                               | Hạn trong lịch | Căn cứ còn hiệu lực                                                            | Kết quả | Đề xuất                                                                                                              | Nguồn     | Chắc                                  | DNL xác nhận |
| -- | ---------------------------------- | -------------- | ------------------------------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------- | ------------ |
| 24 | Báo cáo bảo vệ môi trường năm      | 15/01          | TT 02/2022/TT-BTNMT Điều 66 (sửa bởi TT 07/2025, TT 09/2026/TT-BNNMT)          | Khớp    | Thêm hai thông tư sửa đổi vào căn cứ. Chủ hạ tầng khu, cụm công nghiệp: trước 20/01 (lịch đã ghi chú)                | [16] [17] | Thấp (hạn), Cao (TT 09 sửa nơi nhận)  |              |
| 25 | Báo cáo hoạt động hóa chất năm     | 15/02          | Luật Hóa chất 69/2025; NĐ 26/2026 Điều 27 khoản 3b                             | Khớp    | Nộp bằng cách cập nhật vào CSDL chuyên ngành hóa chất                                                                | [18]      | Vừa (bản sao ở trang bên thứ ba)      |              |

### 3.6 Dòng không thuộc 23 đầu việc

- **Hết áp dụng** (giữ `NamDen` = 2025): tạm nộp TNDN ngày 30 (ThuTu 7); lệ phí môn bài (ThuTu 11). Việc bãi bỏ lệ
  phí môn bài từ 01/01/2026 theo Nghị quyết 198/2025/QH15: **chưa kiểm được**.
- **8 dòng Quản lý DNL** là quy trình nội bộ, không cần căn cứ pháp luật; không rà ở đây.

### 3.7 Mẫu công việc liên quan

M02, M04, M08 (ngày 20); M03, M09 (cuối tháng đầu quý); M10, M11 (31/3) khớp các dòng tương ứng. **M06** (BCTC, 31/3)
cùng lệch năm nhuận với dòng 12. Hạn theo tờ khai XML (`tk_han_` của hệ cũ) không rà ở đây.

## 4. Ngày nghỉ lễ (phần còn lại của F02)

Danh mục `NgayLe` trong bản dữ liệu ẩn danh chỉ có 01/9/2026, 02/9/2026, 01/01/2027. Thiếu ngày lễ thì hạn **không**
được lùi.

| Ngày cần có trong danh mục (2027) | Dịp                                                                                                  | Chắc | DNL xác nhận |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- | ---- | ------------ |
| 01/01 (đã có)                     | Tết Dương lịch                                                                                       | Vừa  |              |
| 04/02 – 10/02                     | Tết Đinh Mùi (lịch công chức)                                                                        | Vừa  |              |
| 16/4                              | Giỗ Tổ Hùng Vương                                                                                    | Vừa  |              |
| 30/4, 03/5                        | 30/4; nghỉ bù 01/5 (thứ Bảy)                                                                         | Vừa  |              |
| 27/7                              | Ngày Thương binh, Liệt sĩ, **mới** từ 2027. Bài lịch 2027 [19] không liệt kê, **phải xác nhận**       | Vừa  |              |
| 02/9, 03/9                        | Quốc khánh                                                                                           | Vừa  |              |
| 24/11                             | Ngày Văn hóa Việt Nam, **mới** (đã nghỉ từ 2026)                                                     | Vừa  |              |

- Quốc hội thông qua ngày **21/11/2026** luật sửa Bộ luật Lao động, thêm 27/7 và 24/11 [20]; báo ghi hiệu lực
  01/3/2027. **Số hiệu luật chưa kiểm được.** 24/11/2026 được nghỉ theo nghị quyết của Quốc hội về phát triển văn hóa
  [21] (số nghị quyết chưa kiểm được).
- Lịch Tết và Quốc khánh 2027 theo Thông báo 11483/TB-BNV ngày 09/10/2026 (đọc qua bài trên cổng Chính phủ [19], chưa
  đọc bản gốc). Đơn vị ngoài khu vực công được chọn ngày nghỉ; hạn với cơ quan nhà nước theo lịch của cơ quan nhà nước.
- Sau 14/12/2026 không còn ngày lễ nào trong năm 2026.

## 5. Ký xác nhận

| Phần                         | Người rà | Chức danh | Ngày | Chữ ký |
| ---------------------------- | -------- | --------- | ---- | ------ |
| Thuế (1–10)                  |          |           |      |        |
| Kế toán, kiểm toán (12, 13)  |          |           |      |        |
| Bảo hiểm, lao động (14–19)   |          |           |      |        |
| Đầu tư (20–23)               |          |           |      |        |
| Môi trường, hóa chất (24–25) |          |           |      |        |
| Ngày nghỉ lễ (mục 4)         |          |           |      |        |

Ký xong mới sửa lịch, mẫu việc, ngày lễ trên hệ thống và bấm **Đã rà soát** cho đúng những dòng đã ký.

### Ghi nhận của chủ dự án (trả lời trong chat, 15/12/2026)

- Căn cứ pháp lý: "Xác nhận, đã đối chiếu, sẽ kiểm tra cập nhật nếu có trong thời gian tới".
- Ngày nghỉ Tết và 03/09 năm 2027: "Xác nhận theo thông tin chung từ cơ quan chức năng".

Đây **không** thay cho chữ ký từng dòng: cột **DNL xác nhận** và bảng ký ở trên vẫn trống, lịch và mẫu việc chưa sửa.
Còn để mở:

- Dòng 19 vẫn lệch hạn (đề xuất 05/6 và 05/12). Dòng 12, 13 (năm nhuận) và 18 (thông tư mới) chưa sửa.
- 27/7/2027 chưa được xác nhận riêng. Theo phép đếm, 13 ngày đã nhập trên staging không gồm ngày này.

## Nguồn

Truy cập ngày 14/12/2026.

1. [NĐ 252/2026/NĐ-CP, Công báo số 401][1] (bản PDF tải từ trang này)
2. [Luật Quản lý thuế 108/2025/QH15, Công báo số 38/2026][2]
3. [Bài về NĐ 245/2026 gia hạn nộp thuế, cổng Chính phủ][3]
4. [TT 99/2025/TT-BTC, bản tiếng Anh trên LuatVietnam][4] (thứ cấp; chỉ thấy qua trích đoạn tìm kiếm)
5. [Luật BHXH 41/2024/QH15, Công báo][5]
6. [Toàn văn NĐ 105/2026 đăng trên cổng Chính phủ][6]
7. [Báo cáo sử dụng lao động, LuatVietnam][7] (thứ cấp)
8. [Báo cáo tai nạn lao động, Thư viện Pháp luật][8] (thứ cấp; chỉ thấy qua trích đoạn tìm kiếm)
9. [TT 19/2016/TT-BYT, vanban.chinhphu.vn][9]
10. [So sánh TT 58/2026 và TT 19/2016, LuatVietnam][10] (thứ cấp)
11. [NĐ 393/2026/NĐ-CP, Cổng Pháp luật quốc gia][11] (phần Điều 36–37 đọc qua bản tóm tắt)
12. [NĐ 96/2026/NĐ-CP, Công báo số 215/2026][12]
13. [TT 55/2026/TT-BTC, bản ký số trên cổng tỉnh Bắc Ninh][13]
14. [TT 80/2025/TT-NHNN, Cổng Pháp luật quốc gia][14]
15. [Luật 24/2026/QH16, vanban.chinhphu.vn][15]
16. [TT 09/2026/TT-BNNMT, datafiles.chinhphu.vn][16]
17. [Báo cáo bảo vệ môi trường 2026, LuatVietnam][17] (thứ cấp)
18. [NĐ 26/2026/NĐ-CP, bản sao trên trang bên thứ ba][18]
19. [Lịch nghỉ Tết, nghỉ lễ 2027, cổng Chính phủ][19]
20. [Bổ sung 2 ngày nghỉ lễ, cổng Chính phủ][20]
21. [Ngày Văn hóa Việt Nam 24/11, cổng Chính phủ][21]

[1]: https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-252-2026-nd-cp-469958.htm
[2]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/24/108signed-17692413914281416017170.pdf
[3]: https://xaydungchinhsach.chinhphu.vn/nghi-dinh-245-2026-nd-cp-gia-han-thoi-han-nop-thue-tien-thue-dat-trong-nam-2026-119260627180925528.htm
[4]: https://english.luatvietnam.vn/circular-no-99-2025-tt-btc-dated-october-27-2025-of-the-ministry-of-finance-providing-guidance-on-the-enterprise-accounting-regime-417085-doc1.html
[5]: https://datafiles.chinhphu.vn/cpp/files/vbpq/2024/9/41-2024-qh15.pdf
[6]: https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-dinh-105-2026-nd-cp-ve-quy-dinh-huong-dan-thi-hanh-tai-chinh-cong-doan-119260414115729178.htm
[7]: https://luatvietnam.vn/lao-dong-tien-luong/bao-cao-tinh-hinh-su-dung-lao-dong-cuoi-nam-562-116598-article.html
[8]: https://thuvienphapluat.vn/phap-luat-doanh-nghiep/bai-viet/cach-lam-bao-cao-tai-nan-lao-dong-nam-2025-17423.html
[9]: https://vanban.chinhphu.vn/?pageid=27160&docid=186904
[10]: https://luatvietnam.vn/lao-dong-tien-luong/da-co-bang-so-sanh-thong-tu-58-2026-tt-byt-va-thong-tu-19-2016-tt-byt-ve-quan-ly-ve-sinh-lao-dong-562-117082-article.html
[11]: https://phapluat.gov.vn/legal-documents/c65f2050-d8b1-11f1-b668-93562429f484
[12]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/4/15/469246-1776231901_v1_1776237499_signed.pdf
[13]: https://www.bacninh.gov.vn/documents/1375467/0/55-2026-TT-BTC.pdf/812f893e-0c79-c111-95b3-b88b00671a4b?t=1779785976929
[14]: https://phapluat.gov.vn/legal-documents/186131
[15]: https://vanban.chinhphu.vn/?pageid=27160&docid=219356
[16]: https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/02/09-bnnmt.pdf
[17]: https://luatvietnam.vn/linh-vuc-khac/bao-cao-cong-tac-bao-ve-moi-truong-nam-phai-nop-truoc-15-01-2027-trong-truong-hop-nao-883-116875-article.html
[18]: https://cdn4226.cdn4s7.io.vn/media/tin-tuc-phap-ly/nghi-dinh-so-26-2026-nd-cp-qlhc-va-hc-nguy-hiem.pdf
[19]: https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-nghi-le-2027-119261115134738791.htm
[20]: https://xaydungchinhsach.chinhphu.vn/bo-sung-2-ngay-nghi-le-duoc-huong-nguyen-luong-119261121140345748.htm
[21]: https://xaydungchinhsach.chinhphu.vn/ngay-24-11-hang-nam-la-ngay-van-hoa-viet-nam-nguoi-lao-dong-duoc-nghi-huong-nguyen-luong-119260113152642414.htm
