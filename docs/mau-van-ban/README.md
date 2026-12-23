# Bộ mẫu văn bản (S73)

Mười mẫu tiếng Việt theo cú pháp mẫu của hệ mới, viết lại từ mẫu mặc định của hệ cũ (`Docs.js:doc_mauMacDinh_`). **Chủ dự án đã tự duyệt bộ mẫu ngày 2026-12-23.** Các căn cứ pháp luật và số điều ở cuối file vẫn chưa đối chiếu với văn bản gốc. Công ty chưa có mẫu Word/PDF đang dùng (chủ dự án trả lời 2026-12-23), nên bộ này là cơ sở. Bản đã chỉnh trong sheet `CH_MauVanBan` của hệ cũ, nếu có, vẫn chưa được xem.

## Danh sách

| File        | Tên khi tạo trong app      | Loại văn bản               | Áp dụng cho nhóm DV    | Mặc định |
| ----------- | -------------------------- | -------------------------- | ---------------------- | -------- |
| `bg.txt`    | Báo giá dịch vụ            | Báo giá                    |                        | Có       |
| `xn.txt`    | Xác nhận đơn hàng dịch vụ  | Xác nhận đơn hàng          |                        | Có       |
| `hd.txt`    | Hợp đồng dịch vụ           | Hợp đồng                   |                        | Có       |
| `hd-kt.txt` | Hợp đồng dịch vụ kế toán   | Hợp đồng                   | Kế toán, Thuế, Bảo hiểm | Không    |
| `pl.txt`    | Phụ lục hợp đồng           | Phụ lục hợp đồng           |                        | Có       |
| `tt.txt`    | Giấy đề nghị thanh toán    | Đề nghị thanh toán         |                        | Có       |
| `tl.txt`    | Biên bản thanh lý hợp đồng | Biên bản thanh lý hợp đồng |                        | Có       |
| `tu.txt`    | Giấy đề nghị tạm ứng       | Đề nghị tạm ứng            |                        | Có       |
| `bg-tv.txt` | Thư đề xuất dịch vụ        | Báo giá                    |                        | Không    |
| `uq.txt`    | Giấy ủy quyền              | Giấy ủy quyền              |                        | Có       |

Chưa có mẫu đối tác (ba khối `BANG_KHACH_CUOI`, `DOI_SOAT`, `TT_DOI_TAC` chưa vẽ được).

## Nạp vào hệ

Dùng lệnh `nap-mau-van-ban` (S76). Lệnh đặt đúng mã gốc (`ma_goc`: `BG`, `XN`, `HD`, `HD_KT`, `PL`, `TT`, `TL`, `TU`,
`BG_TV`, `UQ`), nên kiểu mẫu chọn trên báo giá, hợp đồng lấy đúng mẫu.

- Staging: [`runbook-staging.md`](../runbook-staging.md) mục 20. Chuyển hẳn: [`runbook-cutover.md`](../runbook-cutover.md) mục 4.4.
- Máy dev (dữ liệu giả, database không nạp dữ liệu cũ; đường dẫn tính từ `apps/api`):

```powershell
pnpm --filter @dnl/api nap-mau-van-ban ../../docs/mau-van-ban --chua-nap-du-lieu-cu
```

Thêm `--xem-truoc` để xem mà không ghi. Mẫu đã có (nạp từ dữ liệu cũ, dán tay cùng loại và tên, hoặc đã sửa trong app)
được giữ nguyên; `--ghi-de` mới thay. Sửa bảng ở trên thì sửa cả `BO_MAU` trong
`apps/api/src/sales/nap-mau-van-ban.ts` (test so hai bên).

Vẫn có thể thêm tay ở **Cài đặt → Mẫu văn bản** (quyền `CAIDAT`), nhưng mẫu tạo tay không có mã gốc.

Khi một đơn có dịch vụ thuộc nhóm Kế toán, Thuế hoặc Bảo hiểm, hệ tự chọn hợp đồng kế toán, kể cả khi có thêm dịch vụ khác. Đơn gộp nhiều nhóm thì chọn tay mẫu hợp đồng.

## Cài đặt cần điền trước

`TenCongTy`, `TenVietTat`, `DiaChiCongTy`, `MSTCongTy`, `SDTCongTy`, `EmailCongTy`, `NguoiDaiDienCongTy`, `ChucVuDaiDien`, `DiaDanh`, `SoTK`, `NganHang`, `NganHang_BIN`, `ChuTaiKhoan` (mã QR), `HanThanhToanNgay`, `HanNopChungTu`, `TamUngPhanTram` nếu có tạm ứng, `PhatViPhamPhanTram` (mặc định 8).

Sửa trong app (quyền `CAIDAT`): **Cài đặt → Công ty** (thông tin công ty, logo, hạn và tỷ lệ) và **Cài đặt → Tài khoản nhận tiền** (`SoTK`, `NganHang_BIN`, `ChuTaiKhoan`; `NganHang` ghi theo ngân hàng đã chọn).

## Biến phải nhập tay

Nhập ở ô **"Điền hoặc ghi đè biến"** khi sửa văn bản còn ở trạng thái Nháp, mỗi dòng `Tên=Giá trị`. Xem lại PDF trước khi gửi.

| Mẫu        | Biến                                      | Ghi chú                                                                 |
| ---------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| Ủy quyền   | `NoiDungUQ`                               | **Bắt buộc**: thiếu thì dòng nội dung ủy quyền bỏ trống                  |
| Ủy quyền   | `PhamViUQ`, `ThoiHanUQ`                   | Tùy chọn                                                                |
| Ủy quyền   | `NguoiDuocUQ`, `CCCDNguoiDuocUQ`          | Tùy chọn: người được cử đi làm thủ tục                                  |
| Thanh lý   | `LyDoTL`, `KhoiLuongTL`                   | Tùy chọn (hệ chưa tự lấy lý do thanh lý đã ghi trên hợp đồng)           |
| Thanh lý   | `GiaTriTL`, `GiaTriTLChu`                 | Giá trị thực tế thực hiện                                               |
| Thanh lý   | `DaThanhToanTL`, `ConPhaiTT`, `HoanTraTL` | Số tiền viết sẵn dạng `1.000.000`; điền đúng một trong các tình huống    |
| Thanh lý   | `HanTTTL`                                 | Hạn thanh toán hoặc hoàn trả, `dd/mm/yyyy`                              |
| Thanh lý   | `HetNo=1`                                 | Khi hai bên không còn nghĩa vụ tài chính                                |
| Tất cả     | `GhiChuDuyet=1`                           | In kèm ghi chú **CẦN DUYỆT** cho người duyệt; không bật khi gửi khách   |

## Nội dung cần người chuyên môn duyệt

Số trong ngoặc khớp ghi chú in trên PDF khi đặt `GhiChuDuyet=1`.

| Mã      | Mẫu               | Câu hỏi                                                                                   |
| ------- | ----------------- | ----------------------------------------------------------------------------------------- |
| D01     | Báo giá           | Mục đích xử lý dữ liệu cá nhân và cách lấy sự đồng ý                                     |
| D02     | Báo giá           | Khách ký xác nhận báo giá có giá trị đến đâu                                              |
| D03     | Xác nhận đơn      | Tính phí khi khách hủy đơn (mẫu đối tác cũ giữ tối thiểu 30%)                            |
| D04     | Hợp đồng          | Rà lại theo luật sửa đổi Luật Thương mại (bãi bỏ Chương VII từ 01/01/2028)                |
| D05     | Hợp đồng          | Nghiệm thu: 05 ngày, im lặng là chấp nhận                                                |
| D06     | Hợp đồng          | Mức phạt, quan hệ phạt và bồi thường, giới hạn trách nhiệm                               |
| D07     | Hợp đồng          | Vai trò kiểm soát/xử lý dữ liệu cá nhân, thời hạn bảo mật                                |
| D08     | Hợp đồng          | Đơn phương chấm dứt, các thời hạn 15 ngày, hoàn phí                                      |
| D09     | Hợp đồng kế toán  | Điều kiện kinh doanh dịch vụ kế toán theo luật sửa đổi hiệu lực 01/3/2027                |
| D10     | Hợp đồng kế toán  | Giữ và dùng chữ ký số, tài khoản thuế của khách                                          |
| D11     | Hợp đồng kế toán  | Giới hạn bồi thường 12 tháng phí                                                          |
| D12     | Hợp đồng kế toán  | Dữ liệu lương, căn cước của người lao động (dữ liệu nhạy cảm)                            |
| D13     | Phụ lục           | Sửa đổi hợp đồng bằng phụ lục                                                             |
| D14     | Thanh lý          | Từ bỏ khiếu nại, sai sót thuế phát hiện sau thanh lý                                     |
| D15     | Thư đề xuất       | Từng câu cam kết lấy từ cài đặt và danh mục dịch vụ                                      |
| D16     | Thư đề xuất       | Giá trị của xác nhận trực tuyến                                                           |
| D17     | Ủy quyền          | Công chứng, mẫu riêng của cơ quan tiếp nhận, thời hạn                                    |

Ngoài các mục trên, người duyệt nên xem lại toàn bộ câu chữ, gồm cả câu cam kết hoàn phí lấy từ cài đặt `TV_CamKet`, công ty có được phép cung cấp dịch vụ pháp lý nêu trên hợp đồng hay không, và ngành nghề đăng ký.

## Căn cứ pháp luật

Tra ngày **23/12/2026** bằng kết quả tìm kiếm web và trang tổng hợp, **chưa đối chiếu với văn bản gốc trên Công báo**.

| Văn bản                                    | Tình trạng theo tra cứu                                                                              | Nguồn                                                                                                                                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bộ luật Dân sự 91/2015/QH13                | Còn hiệu lực; không thấy bộ luật thay thế được thông qua                                             | [luatvietnam](https://luatvietnam.vn/dan-su/bo-luat-dan-su-moi-nhat-hien-nay-la-bo-luat-nao-568-99164-article.html)                                                                      |
| Luật Thương mại 36/2005/QH11               | Còn hiệu lực. Luật sửa đổi thông qua 13/11/2026: phần lớn từ 01/07/2027, bãi bỏ Chương VII từ 01/01/2028. Số hiệu 27/2026/QH16 **chưa xác minh** | [justeps](https://justepslegal.com/luat-sua-doi-luat-thuong-mai-luat-canh-tranh-2026), [vietnamplus](https://www.vietnamplus.vn/thong-qua-luat-sua-doi-bo-sung-mot-so-dieu-cua-luat-thuong-mai-luat-canh-tranh-luat-quan-ly-ngoai-thuong-luat-bao-ve-quyen-loi-nguoi-tieu-dung-post1148125.vnp) |
| Luật Kế toán 88/2015/QH13                  | Còn hiệu lực, đã sửa bởi 56/2024/QH15; thêm luật sửa đổi 62/2026/QH16 hiệu lực 01/3/2027             | [luatvietnam](https://luatvietnam.vn/ke-toan/luat-so-62-2026-qh16-sua-doi-luat-ke-toan-luat-kiem-toan-doc-lap-459850-d1.html)                                                            |
| Luật Quản lý thuế 108/2025/QH15            | Hiệu lực 01/07/2026, thay Luật 38/2019                                                               | [thuvienphapluat](https://thuvienphapluat.vn/ma-so-thue/phap-luat-thue/chinh-thuc-luat-quan-ly-thue-2019-het-hieu-luc-tu-01072026-theo-luat-quan-ly-thue-2025-216925.html)                |
| Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP | Hiệu lực 01/01/2026                                                                                  | [PwC](https://www.pwc.com/vn/vn/publications/legal-news-brief/20260128-new-rules-personal-data-protection.html)                                                                          |
| Luật Giao dịch điện tử 20/2023/QH15        | Nêu trong ghi chú duyệt, **chưa tra lại**                                                            |                                                                                                                                                                                        |

Các số điều của Bộ luật Dân sự (156, 386, 393, 403, 418, 520, 563, 565) và Điều 301 Luật Thương mại được viết theo hiểu biết chung, **chưa đối chiếu với văn bản gốc**. Hai điểm thay đổi so với mẫu cũ: không còn viện dẫn Luật Quản lý thuế 2019, và điều khoản bất khả kháng không còn hoàn cố định 50% phí.
