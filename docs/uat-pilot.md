# Kịch bản kiểm thử UAT pilot DNL CRM

Tài liệu cho nhân viên thử hệ thống mới tại `https://crm.mocongty.net` (staging). Phần 1 dành cho người điều phối. Phần 2 trở đi dành cho người thử.

> Phiếu kiểm thử nghiệm thu U01–U07 và biên bản diễn tập khôi phục nằm ở [`uat-phieu-kiem.md`](uat-phieu-kiem.md). Làm phiếu đó trước, xong mới giao kịch bản chung dưới đây cho cả nhóm.
>
> Nhãn trong file này được đối chiếu với mã nguồn `main` tại commit `6208034` (14/12/2026), chưa gồm PR #67, chưa bấm thử trên trình duyệt. Nếu màn hình ghi khác, cứ làm theo màn hình rồi ghi chú chỗ lệch trong báo cáo.

## 1. Dành cho người điều phối (làm trước khi giao)

Đánh dấu từng mục trước khi gửi tài liệu cho ai.

- [ ] `verify` trên VPS đã chạy và thoát mã 0 (`docs/runbook-staging.md` mục 7.3; dùng dữ liệu giả thì xem mục 7.4). FAIL thì chưa giao.
- [ ] Nếu nạp dữ liệu ẩn danh: số dòng các bảng trên VPS khớp với database local dùng để chuẩn bị (câu truy vấn đếm ở cuối mục này).
- [ ] Dữ liệu trên VPS chỉ là dữ liệu ẩn danh hoặc giả. Thư mục `etl-data/anon` và `etl-data/transform` đã xóa khỏi VPS.
- [ ] Diễn tập khôi phục đã làm và có biên bản (`uat-phieu-kiem.md`, U07).
- [ ] Email ở chế độ `danh_sach` hoặc `tat` (`docs/runbook-staging.md` mục 17).
- [ ] Mỗi người thử có tài khoản riêng, đúng vai trò, đã đặt lại mật khẩu trên màn hình **Người dùng**. Gửi mật khẩu tạm qua kênh riêng, không gửi chung một tin. Tài khoản không dùng (nhất là AD, QL) đã khóa.
- [ ] **Không nạp lại dữ liệu (`load`) sau khi người thử bắt đầu.** `load` ghi đè vai trò, mảng, quản lý trực tiếp và trạng thái khóa của tài khoản có trong dữ liệu nguồn.
- [ ] Mã khách và mã đơn dùng trong kịch bản lấy từ **chính database VPS**, không lấy từ local.
- [ ] Đã quyết định người nhận báo cáo lỗi: ______ (tên và kênh liên lạc).
- [ ] Ghi nhận trước khi bắt đầu: Sentry, uptime check và smoke test (`docs/runbook-staging.md` mục 14) đã bật hay chưa. Nếu chưa thì lỗi chỉ biết qua báo cáo của người thử, vì vậy bắt buộc có ảnh chụp màn hình và các bước làm.

### Cách đếm số dòng để so hai bên

Chạy câu này trên cả hai database, so hai kết quả. Kết nối theo `.env` (local: `127.0.0.1:5433`).

```sql
select table_schema, table_name,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int as so_dong
from information_schema.tables
where table_schema in ('crm','sales','ops','fin','hr','sys') and table_type='BASE TABLE'
order by 1, 2;
```

Bảng ở schema `sys` (người dùng, phiên, nhật ký) có thể lệch vì mỗi bên được dùng khác nhau. Các bảng nghiệp vụ còn lại phải khớp.

## 2. Quy tắc cho người thử

1. Đây là bản thử. Dữ liệu là dữ liệu giả hoặc đã ẩn danh. **Không nhập thông tin thật** của khách vào bất kỳ ô nào: không số điện thoại thật, email thật, mã số thuế thật, CCCD thật.
2. Mỗi người chỉ dùng tài khoản của mình. Đổi mật khẩu ngay lần đăng nhập đầu. Không chia sẻ mật khẩu.
3. Dữ liệu bạn nhập có thể bị xóa khi hệ thống được nạp lại. Đừng coi đó là dữ liệu làm việc thật.
4. Gặp điều gì lạ, **dừng lại, chụp màn hình, ghi lại bước vừa làm** rồi mới làm tiếp. Đừng thử cho "qua".
5. Không gửi link báo giá cho khách thật. Chỉ mở link bằng cửa sổ ẩn danh của chính bạn.

## 3. Những điều đã biết (không cần báo lại)

- Email chỉ dùng cho nhắc nợ. Báo giá, báo cáo, đối chiếu gửi cho khách bằng link tự chép. Chưa gửi Zalo.
- Trên staging, email chỉ đến địa chỉ thử đã cấu hình, không đến người nhận thật.
- Tải file làm được trên web ở chứng từ, báo cáo, hợp đồng, sau khi bản ghi đã lưu. Ứng dụng di động chưa xem được các file này.
- Dịch vụ giá bậc thang không có giá gợi ý trong báo giá. PDF báo giá chỉ có một mẫu.
- Phí bậc thang chỉ lập cho dịch vụ thu hàng tháng; dịch vụ bậc thang thu theo năm hiện không lập được phí. Web chưa sửa được danh mục dịch vụ.
- Web chưa khai được phần mềm kế toán và tài khoản đối chiếu cho khách mới.
- Lịch nghĩa vụ và ngày nghỉ chưa được DNL rà soát; dòng ghi **Chưa rà soát** là đúng.
- Cổng cho khách và nhà cung cấp chưa mở. Đăng nhập bằng tài khoản khách thì chỉ thấy thông báo "chưa mở".

## 4. Kịch bản chung: từ cơ hội đến hoàn thành

Làm bằng tài khoản của bạn. Với mỗi bước, ghi **Đạt** hoặc **Lỗi** vào cột kết quả. Vai trò làm việc này: trưởng nhóm (TN). NV và QL làm cùng kịch bản để so sánh quyền ở mục 5.

| #   | Việc làm                                                                            | Mong đợi                                                             | Kết quả |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------- |
| 1   | Đăng nhập, đổi mật khẩu khi được yêu cầu                                            | Vào được trang tổng quan                                             |         |
| 2   | Tạo một cơ hội mới, kèm tạo hồ sơ khách (dữ liệu giả)                               | Cơ hội hiện ở cột đầu của bảng kanban                                |         |
| 3   | Ghi một hoạt động và đặt ngày hẹn tiếp                                              | Hoạt động hiện trong chi tiết cơ hội                                 |         |
| 4   | Đổi giai đoạn bằng kéo thả, rồi bằng ô chọn                                         | Cả hai cách đều chuyển được. Chọn "Thua" thì hệ thống hỏi lý do      |         |
| 5   | Ở cơ hội, bấm **Tạo báo giá**, chọn dịch vụ, **Lưu báo giá**                        | Giá gợi ý hiện ra (trừ dịch vụ bậc thang)                            |         |
| 6   | Bấm **Xem PDF**                                                                     | PDF mở được, tiếng Việt đúng dấu. Nếu lỗi, thông báo bằng tiếng Việt |         |
| 7   | Bấm **Gửi khách** để lấy link. Mở link bằng **cửa sổ ẩn danh** chưa đăng nhập       | Trang báo giá hiện ra, không cần đăng nhập                           |         |
| 8   | Trên trang đó, chọn **Đồng ý báo giá**, bấm **Gửi phản hồi**                        | Báo giá ghi khách đã đồng ý                                          |         |
| 9   | Quay lại bằng tài khoản của bạn, bấm **Chấp nhận**, điền rồi **Xác nhận chấp nhận** | Hệ thống tạo khách, đơn hàng và hợp đồng nháp                        |         |
| 10  | Vào đơn hàng, **Ghi nhận thu tiền** một phần                                        | "Đã thu" tăng, "Còn lại" giảm, trạng thái thanh toán là một phần     |         |
| 11  | Thu nốt phần còn lại                                                                | "Còn lại" bằng 0, trạng thái "Đã thanh toán"                         |         |
| 12  | Ở đơn hàng, bấm **Tạo dự án**                                                       | Các công việc được sinh ra theo mẫu                                  |         |
| 13  | Làm hết checklist, đổi trạng thái từng việc                                         | Công việc bước sau chỉ mở khi bước trước xong                        |         |
| 14  | Hoàn thành dự án, kiểm lại đơn hàng                                                 | Đơn chuyển sang hoàn thành                                           |         |
| 15  | Mở chuông thông báo                                                                 | Có thông báo cho các sự kiện ở trên                                  |         |

### Thử cố tình làm sai

| #   | Việc làm                                                     | Mong đợi                                                                             | Kết quả |
| --- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------- |
| S1  | Mở cùng một báo giá ở hai tab, sửa cả hai rồi lưu            | Tab lưu sau báo xung đột, không đè dữ liệu                                           |         |
| S2  | Bấm "Lưu" hai lần liên tiếp thật nhanh                       | Không tạo bản ghi trùng                                                              |         |
| S3  | Để máy nghỉ lâu hoặc đăng xuất ở tab khác, rồi thao tác tiếp | Về trang đăng nhập, không báo lỗi khó hiểu                                           |         |
| S4  | Nhập số tiền thu lớn hơn số còn lại                          | Hệ thống từ chối bằng thông báo tiếng Việt                                           |         |
| S5  | Nhập sai mật khẩu nhiều lần                                  | Tài khoản bị khóa tạm vài phút. Hãy dùng tài khoản thử, đừng làm với tài khoản chính |         |

## 5. Phân quyền: so sánh theo vai trò

Mỗi vai trò (NV, TN, QL) làm các việc dưới đây rồi điền bảng. Người điều phối tổng hợp lại.

| Việc kiểm                                                                 | Hiện/không hiện, thành công/bị từ chối |
| ------------------------------------------------------------------------- | -------------------------------------- |
| Các mục menu bạn thấy (liệt kê hết)                                       |                                        |
| Có menu "Người dùng" không                                                |                                        |
| Danh sách khách bạn thấy có bao nhiêu khách                               |                                        |
| Nút "Ghi nhận thu tiền" trên đơn có hiện không, bấm có thu được không     |                                        |
| Nút "Hoàn tiền" có hiện không                                             |                                        |
| Dán đường dẫn một khách không thuộc phạm vi của bạn (người điều phối đưa) |                                        |
| Có cột nào bị ẩn (ví dụ giá vốn, hoa hồng)                                |                                        |

Mong đợi theo thiết kế (ADR-004):

- Chỉ Admin thấy menu "Người dùng".
- Ghi nhận thu tiền trên đơn cần quyền sửa đơn và quyền thu công nợ. Hoàn tiền cần quyền quản lý thanh toán. Cả hai còn phải đúng phạm vi khách của bạn.
- NV chỉ thấy khách mình phụ trách. TN thấy thêm khách của nhóm. QL thấy theo cây quản lý.
- Mở đường dẫn của dữ liệu ngoài phạm vi phải bị từ chối, không được hiện nội dung.

**Báo ngay** nếu bạn thấy được dữ liệu mà đáng lẽ không thấy, hoặc làm được việc mà đáng lẽ không làm được. Nút hiện ra nhưng bấm bị từ chối chỉ là lỗi nhỏ.

## 6. Đối chiếu tiền trên đơn hàng

1. Mở danh sách đơn hàng. Lọc trạng thái "Đã thanh toán" và quét cột "Còn lại". Có đơn nào còn lại lớn hơn 0 không? Ghi mã đơn và số tiền.
2. Chọn 3 đơn: một đơn đã thanh toán, một đơn thanh toán một phần, một đơn chưa thu. Mở chi tiết, cộng tay các phiếu thu, so với "Đã thu" và "Còn lại" trên màn hình. Ghi mã đơn và độ chênh nếu có.
3. Không sửa dữ liệu. Chỉ ghi lại.

## 7. Báo cáo lỗi

Mỗi lỗi một dòng, gửi cho người điều phối. Mẫu:

| Mục                 | Nội dung                                  |
| ------------------- | ----------------------------------------- |
| Mã lỗi              | L01, L02... (đánh số tăng dần)            |
| Người báo, vai trò  |                                           |
| Giờ xảy ra          |                                           |
| Màn hình, đường dẫn |                                           |
| Bước đã làm         | Viết từng bước để người khác làm lại được |
| Mong đợi            |                                           |
| Thực tế             |                                           |
| Ảnh chụp màn hình   | Đính kèm. Che thông tin nhạy cảm nếu có   |
| Mức độ              | Chặn công việc / Khó chịu / Chỉ là góp ý  |

Quy ước mức độ:

- **Chặn công việc**: không làm tiếp được, mất dữ liệu, sai số tiền, lộ dữ liệu ngoài quyền.
- **Khó chịu**: làm được nhưng vòng vèo, chữ gây hiểu nhầm, màn hình chậm.
- **Chỉ là góp ý**: muốn khác đi nhưng không sai.

## 8. Khi nào dừng

Dừng thử và báo ngay cho người điều phối nếu:

- thấy dữ liệu có vẻ là của khách thật (tên, số điện thoại, email trông như thật);
- thấy được dữ liệu ngoài phạm vi của mình;
- số tiền sai mà bạn không giải thích được;
- hệ thống không vào được quá 10 phút.

## 9. Sau khi thử xong

Người điều phối tổng hợp bảng kết quả, bảng phân quyền, danh sách lỗi và số đơn lệch thành một báo cáo. Báo cáo này, cùng bảng tổng kết U01–U07 trong `uat-phieu-kiem.md`, là đầu vào cho việc quyết định sửa lỗi nào trước pilot.
