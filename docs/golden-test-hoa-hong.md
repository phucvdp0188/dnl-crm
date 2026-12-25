# Golden test đối tác, người giới thiệu, hoa hồng (K18)

**Chủ dự án duyệt bảng này trước khi làm K19.** Số dưới đây do chính mã hệ cũ 3.16.26 tính ra trên dữ liệu bịa
(`tools/legacy/golden-hoa-hong/sinh.mjs` → [`input/golden/hoa-hong/vector.jsonl`](input/golden/hoa-hong/vector.jsonl));
`packages/domain/src/hoa-hong.golden.test.ts` bắt hệ mới ra đúng số đó. **Chưa đối chiếu với 3.16.28/29.**

## 1. Hoa hồng trên đơn (`Sales.js:don_calc_`)

Đơn mẫu: một dòng công ty bán 1.234.567 đ (chưa VAT), một dòng NCC thu trực tiếp 1.000.001 đ, hoa hồng NCC trả công ty 150.005 đ.

| Trường hợp | Hoa hồng người giới thiệu |
|---|---:|
| Tỷ lệ 7,5% trên tiền hàng chưa VAT | 92.593 |
| Đơn không có người giới thiệu | 0 |
| NCC thu, chưa cài cách tính (theo tỷ lệ đơn 15%) | 207.686 (riêng phần NCC 22.501) |
| NCC thu: 33% hoa hồng công ty nhận | 49.502 |
| NCC thu: 2,5% giá NCC bán | 25.000 |
| NCC thu: 40.000 đ mỗi đơn | 40.000 |
| NCC thu: không tính | 0 |
| Phần NCC sửa tay 12.345 đ | 12.345 |
| Đơn hủy | 0 |

## 2. Chốt kỳ (`Sales.js:hh_base_`, `hh_close_`)

| Phiếu (kỳ 8) | Người | Cơ sở (bỏ VAT) | Tỷ lệ | Hoa hồng |
|---|---|---:|---:|---:|
| PT1 | GT0001 | 4.629.630 | 10% | 462.963 |
| PT2 | GT0001 | 1.143.118 | 7% | 80.018 |
| PT3 (phần NCC) | GT0002 | 100.001 | 30% | 30.000 |

| Thao tác | GT0001 | GT0002 |
|---|---:|---:|
| Chốt kỳ 8 | 542.981 | 30.000 |
| Chốt lại kỳ 8 | báo "không còn khoản" | |
| Chốt kỳ 9 (có hoàn tiền sau khi đã chốt) | 457.019 | −15.000 |
| Chốt riêng GT0001, điều chỉnh −20.000 | 522.981 | |

Chốt chung nhiều người thì bỏ qua số điều chỉnh.

## 3. Công nợ đối tác (`Sales.js:dt_debt_`)

| Kỳ xem | Đầu kỳ | Phát sinh | Đã trả | Còn lại | Hoa hồng NCC: phát sinh / đã nhận / còn |
|---|---:|---:|---:|---:|---|
| Mọi thời điểm | 2.000.000 | 2.900.000 | 3.200.000 | 1.700.000 | 450.000 / 350.000 / 100.000 |
| Tháng 8 | 2.500.000 | 800.000 | 2.500.000 | 800.000 | 350.000 / 180.000 / 170.000 |
| Đến hết tháng 7 | 2.000.000 | 1.500.000 | 1.000.000 | 2.500.000 | 100.000 / 100.000 / 0 |

## 4. Nhận hoa hồng NCC (`Sales.js:gt_receive_`), đơn DH2 còn phải thu 170.000 đ

| Số tiền nhận | Kết quả |
|---:|---|
| 100.000 | ghi vào DH2 |
| 170.000 | ghi đủ DH2 |
| 500.000 | chặn: lớn hơn hoa hồng còn phải thu |
| 500.000, cho phép dư | DH2 170.000 và 330.000 nhận trước, không gắn đơn |
| 0,4 | chặn: chưa nhập số tiền |

## 5. Trùng số điện thoại (`Leads.js:lk_ngtByPhone_`)

Số dạng `+84` và `0` là một; lấy người đầu tiên chưa gắn liên hệ; chỉ so số đầu tiên trong ô; số quá ngắn không khớp.

## 6. Mức hoa hồng NCC khi lập, sửa đơn (`Sales.js:don_save_`), thêm ở S90

Dòng "NCC thu trực tiếp" 1.000.000 đ, nhà cung cấp DT001. Thứ tự lấy mức: nhập tay → mức đang có của dòng (cùng dịch vụ,
cùng nhà cung cấp) → dịch vụ → đối tác.

| Trường hợp (nhập / dòng cũ / dịch vụ / đối tác) | Mức ghi trên dòng | Hoa hồng |
|---|---|---:|
| 12% / – / 10% / 7% | 12% | 120.000 |
| – / 15% (cùng NCC) / 10% / 7% | 15% | 150.000 |
| – / 15% (NCC khác) / – / 7% | 7% | 70.000 |
| – / trống / – / 7% | 7% | 70.000 |
| – / – / 10% / 7% | 10% | 100.000 |
| – / – / – / 7% | 7% | 70.000 |
| – / – / – / 150.000 | 150.000 | 150.000 |
| – / – / – / – | trống | 0 |
| – / – / – / "mười phần trăm" | chặn, báo ghi dạng 10% hoặc số tiền | |

## Hành vi giữ y hệ cũ, cần biết (C10)

- `Ngày đầu kỳ` của đối tác không tham gia phép tính công nợ.
- Hoàn tiền sau khi đã chốt tạo khoản âm ở lần chốt sau; bảng chốt có thể âm, chi ra phiếu âm (thu hồi).
- Chỉ phiếu thu gắn đơn mới sinh hoa hồng; phiếu thu phí định kỳ không sinh.
- Không lọc theo mảng: chỉ cần quyền `DT_QL` hoặc `HH_QL`.
