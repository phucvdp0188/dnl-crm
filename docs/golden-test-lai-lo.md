# Golden test: Lãi lỗ và Sổ thu chi (K20)

**Chủ dự án đã duyệt ngày 2026-12-25 (câu C11): giữ như hệ cũ.** Dữ liệu dưới đây là dữ liệu bịa. Kết quả sinh bằng chính mã hệ cũ (`Manage.js:pl_report_`, `Sales.js:tc_source_`, `tc_save_`, `tc_delete_`) chạy trong `node:vm`, bản **3.16.26**. **Chưa đối chiếu với 3.16.28/29.**

- Sinh lại vector: `TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-thu-chi/sinh.mjs` → `docs/input/golden/thu-chi/vector.jsonl` (20 ca).
- Test: `packages/domain/src/thu-chi.golden.test.ts`.

## Tháng mẫu 10/2026

### Doanh thu: 5.610.000

| Dòng | Số tiền | Lấy từ đâu |
|---|---:|---|
| Kế toán | 2.000.000 | Công nợ phí tháng 10 (CN1) |
| Thuế | 1.000.000 | Công nợ phí quý 4 là 3.000.000, chia đều 3 tháng |
| Bảo hiểm | 100.000 | Công nợ phí năm 2026 là 1.200.000, chia đều 12 tháng |
| Khác | 500.000 | Công nợ CN4, dịch vụ chưa có nhóm. Giảm trừ 100.000 **không** bị trừ |
| Sản phẩm số | 1.500.000 | Dòng đơn DH1. Dòng "NCC thu trực tiếp" 1.000.000 và đơn đã hủy không tính |
| Thu khác – Thu khác | 250.000 | Phiếu thu khác có khoản mục "Thu khác" (PT11) |
| Thu khác | 140.000 | Đối tác hoàn tiền 80.000 (PT7) và phiếu thu không khoản mục 60.000 (PT12) |
| Hoa hồng từ NCC | 120.000 | Phiếu thu khoản mục "Hoa hồng giới thiệu" (PT6) |

Không vào doanh thu: nợ cũ nhập tay (CN5, 7.000.000); tiền khách trả công nợ (PT1) và trả đơn (PT2) vì đã ghi nhận ở trên; khách nộp tiền không gắn chứng từ (PT3, 300.000).

### Từ doanh thu tới lãi

| Chỉ tiêu | Số tiền | Ghi chú |
|---|---:|---|
| Doanh thu | 5.610.000 | |
| Giảm trừ | 100.000 | Hoàn tiền đơn cho khách (PT4) |
| Doanh thu thuần | 5.510.000 | |
| Giá vốn | 900.000 | Giá nhập dòng đơn DH1 |
| Lãi gộp | 4.610.000 | |
| Chi phí | 10.080.000 | Bảng dưới |
| **Lãi (lỗ)** | **−5.470.000** | Biên −99,3% |
| Tiền thu / chi trong sổ | 3.810.000 / 10.780.000 | Theo ngày phiếu, không phải lãi lỗ |

### Chi phí: 10.080.000

| Dòng | Số tiền | Lấy từ đâu |
|---|---:|---|
| Chi cho nhân viên | 5.000.000 | Phiếu chi cho nhân viên không khoản mục (PT15) |
| Chi KPI & thù lao | 3.000.000 | Phiếu chi từ bảng chốt lương, KPI (PT22) |
| Thuê văn phòng | 1.000.000 | Phiếu chi theo khoản mục (PT13) |
| Chi hoa hồng người giới thiệu | 450.000 | Phiếu chi từ bảng hoa hồng (PT20) |
| Đề xuất nội bộ | 350.000 | Hai phiếu chi từ đề xuất (PT21, PT26) |
| Chưa phân loại | 140.000 | Hoàn tiền phí công nợ cho khách 50.000 (PT5) và chi khác không khoản mục 90.000 (PT14) |
| Hoàn ứng | 70.000 | PT16 |
| Phí ngân hàng | 40.000 | PT9 (phiếu chi đối tác có khoản mục) |
| Hoa hồng giới thiệu | 30.000 | Phiếu **chi** cho đối tác mang khoản mục này (PT10) |

Không vào chi phí: trả nhà cung cấp không khoản mục (PT8, 600.000), đã tính ở giá vốn.

## Ba điểm đã chốt

Ngày 2026-12-25 chủ dự án chốt hệ mới làm **giống hệ cũ** ở cả ba điểm:

1. Giảm trừ công nợ không trừ vào doanh thu (CN4: vẫn ghi 500.000).
2. Đối tác hoàn tiền được tính là "Thu khác".
3. Hoàn tiền phí công nợ cho khách vào chi phí "Chưa phân loại", không phải giảm trừ doanh thu.

## Khác hệ cũ (có chủ ý)

- Phiếu hoa hồng NCC gắn đơn: hệ cũ coi là phiếu đơn hàng, cho sửa số tiền tại sổ nhưng kiểm trần sai. Hệ mới chỉ cho sửa ghi chú, chứng từ; đổi số thì hủy rồi nhận lại.
- Người không có `DT_QL` không thấy phiếu đối tác, hoa hồng, kể cả khi phiếu gắn khách của họ.
- Không nhận phiếu ghi ngày tương lai.
