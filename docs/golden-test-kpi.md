# Golden test KPI, hiệu suất, lương và thù lao (K25)

**DNL đối chiếu một kỳ thật trước khi dùng (C13).** Số dưới đây do chính mã hệ cũ 3.16.30 tính ra trên nhân viên
và khách bịa, với cấu hình mặc định của mã cũ (`l3p_mau_`, `kpi_mauMacDinh_`, `KK_MD`). Golden chỉ chứng minh hệ
mới tính **giống mã cũ**, không chứng minh quy chế đúng.

Sinh lại: `TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-kpi/sinh.mjs` → [`input/golden/kpi/`](input/golden/kpi/).
Test `packages/domain/src/luong.golden.test.ts`, `hieu-suat-ke-toan.golden.test.ts` so **mọi cột** của phiếu.

| File vector | Mã cũ | Số vector |
|---|---|---:|
| `luong-3p.jsonl` | `Kpi.js:l3p_*`, `kpi_compute_` | 109 |
| `cong-doan.jsonl` | `Kpi.js:kpi_*` | 20 |
| `ke-toan.jsonl` | `Manage.js:kk_heSo_`, `kk_mucChuan_`, `kk_compute2_` | 34 |
| `hieu-suat.jsonl` | `Workflow.js:perf_stats_` | 8 |

## 1. Lương 3P, tháng 1/2027

`Phụ cấp` gồm mọi phụ cấp; `KPI` = thưởng chất lượng trừ khấu trừ lỗi. Đơn vị: đồng.

| Trường hợp | P1 | P2 | Phụ cấp | Chuyên cần | P3 | Tư vấn chốt | Đơn lẻ | KPI | Tổng | BHXH | Thuế | Thực lĩnh |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| NV004: công 24/26, đi trễ 2, 4 hồ sơ lỗi | 4.901.538 | 1.846.154 | 1.596.923 | 0 | 1.322.500 | 200.000 | 123.457 | −150.000 | 9.840.572 | 767.550 | 0 | 9.073.022 |
| NV005: thử việc, công 13,5, khấu trừ 10% | 2.343.548 | 0 | 898.268 | 0 | 347.500 | 50.000 | 0 | −50.000 | 3.589.316 | 0 | 321.028 | 3.268.288 |
| NV007: giữ Bậc 1, phụ cấp riêng, đi trễ 5 | 5.310.000 | 0 | 2.400.000 | 0 | 310.000 | 80.000 | 30.000 | 300.000 | 8.430.000 | 557.550 | 0 | 7.872.450 |
| NV008: phụ cấp xăng rất lớn (thử các bậc thuế), 2 NPT | 5.310.000 | 2.000.000 | 131.130.000 | 300.000 | 400.000 | 0 | 0 | 300.000 | 139.440.000 | 767.550 | 24.014.858 | 114.657.592 |
| NV011: khấu trừ 10%, không đóng BHXH | 5.310.000 | 1.000.000 | 1.730.000 | 300.000 | 150.000 | 0 | 0 | 300.000 | 8.790.000 | 0 | 806.000 | 7.984.000 |
| NV012: ngày công 0, vẫn đóng BHXH | 0 | 0 | 0 | 0 | 400.000 | 0 | 0 | 300.000 | 700.000 | 767.550 | 0 | **−67.550** |

Biến thể:

| Trường hợp (NV004) | Tổng | Thực lĩnh |
|---|---:|---:|
| Đã chốt, điều chỉnh +500.000 và −200.000 | 10.140.572 | 9.373.022 |
| Thưởng chốt theo % doanh thu | 10.165.572 | 9.398.022 |
| Đổi mức P1, nhóm P3, bậc P2 từ 2027-01 | 10.265.572 | 9.457.072 |
| Chạy thử song song tháng 10/2026 | 8.340.000 | 7.677.450 |

Vector cũng gồm phiếu của người không áp dụng 3P (gọi thẳng công thức); việc chọn 3P hay công đoạn nằm ở
`che_do_ap_dung` (44 vector `ap-*`).

## 2. Thù lao công đoạn

| Trường hợp | Hồ sơ | Vượt | CĐ 1–3 trả | CĐ 4 | Up-sell | % nhóm | Điều chỉnh | Tổng | BHXH | Thực lĩnh | Đợt 1 | Đợt 2 | Quỹ Tết | Đang giữ |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| NV004, 9/2026 | 22 | 7 | 970.000 | 615.000 | 0 | 0 | 0 | 8.895.000 | 557.550 | 8.337.450 | 7.722.450 | 615.000 | 158.500 | 1.060.000 |
| NV004, 9/2026 đã chốt, điều chỉnh | 22 | 7 | 970.000 | 615.000 | 0 | 0 | 250.000 | 9.145.000 | 557.550 | 8.587.450 | 8.022.450 | 565.000 | 158.500 | 1.060.000 |
| NV005, 9/2026 (up-sell, NCC thu trực tiếp) | 3 | 0 | 220.000 | 230.000 | 420.000 | 0 | 0 | 870.000 | 0 | 870.000 | 220.000 | 650.000 | 87.000 | 0 |
| NV003 trưởng nhóm 2%, 9/2026 | 0 | 0 | 0 | 0 | 0 | 249.556 | 0 | 12.249.556 | 840.000 | 11.409.556 | 11.160.000 | 249.556 | 0 | 0 |
| NV009 (đặt "Công đoạn"), 9/2026 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 9.000.000 | 630.000 | 8.270.000 | 8.270.000 | 0 | 0 | 0 |

## 3. KPI kế toán, tháng 12/2026

Cài đặt: 250.000 đ/hệ số khách, 1.500 đ/hóa đơn vượt 30 HĐ/khách, bật thưởng vượt A+. NV006 có 7 khách (tổng hệ số
10,1), 290 hóa đơn, mức chuẩn riêng 3.333.333 đ.

| Điểm | Xếp loại | Khối lượng | Hóa đơn | Thưởng KPI | Vượt A+ | Thù lao |
|---|---|---:|---:|---:|---:|---:|
| 97,5 | A | 2.525.000 | 120.000 | 3.333.333 | 333.333 | 6.311.666 |
| 98, có phiếu bị trả về | A | 2.525.000 | 120.000 | 3.333.333 | – | 5.978.333 |
| 82,4 | B | 2.525.000 | 120.000 | 2.833.333 | – | 5.478.333 |
| 60 | C | 2.525.000 | 120.000 | 2.000.000 | – | 4.645.000 |
| 12 | D | 2.525.000 | 120.000 | 0 | – | 2.645.000 |

Chưa cài đơn giá (mặc định mã cũ): chỉ có thưởng KPI theo vai trò (NV 3 triệu, TN 5 triệu, QL 6 triệu).

## 4. Chỗ mã cũ tính lạ, hệ mới giữ nguyên

DNL xem khi đối chiếu kỳ; muốn đổi thì quyết định riêng, sửa mã và vector.

1. **Thực lĩnh âm.** BHXH tính theo mức hợp đồng (P1 + P2), không theo ngày công: ngày công 0 ra −67.550 đ.
2. **"Không áp dụng"** ở ô cách tính lương vẫn ra phiếu công đoạn (chỉ không áp dụng 3P).
3. **Dự án treo** khi một bên chưa có ngày và bên kia xảy ra *sau* cuối kỳ: phiếu kỳ đó vẫn liệt kê "đang treo".
4. **Doanh thu dự án bằng 0** thì lấy doanh thu đơn, kể cả đơn đã hủy (dự án của đơn hủy vẫn bị loại khỏi P3).
5. **Đơn NCC thu trực tiếp** chưa có phiếu: coi như thu đủ vào ngày đăng ký đơn (chỉ ở lương 3P).
6. **Hiệu suất:** biểu đồ 6 tháng đếm mọi việc đã xong, không theo kỳ lọc; thời gian xử lý chung tính từ trung bình
   đã làm tròn của từng người.
7. **Ghi nhận muộn:** khoản phát sinh ở tháng đã chốt mà chưa vào bảng được cộng vào tháng đang tính (công đoạn:
   mọi tháng đã chốt; 3P: chỉ tháng 3P đã chốt từ tháng áp dụng chính thức).

## 5. Không port

`Manage.js:kk_compute_` (công thức KPI kế toán trước 2026-11). Tháng đã chốt theo công thức đó chuyển sang hệ mới
dưới dạng bản chụp (K26).
