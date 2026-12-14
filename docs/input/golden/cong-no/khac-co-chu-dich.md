# Khác có chủ đích: hệ mới cố ý khác hệ cũ (module công nợ)

Theo `docs/golden-test-cong-no.md` mục 6. Test golden của `@dnl/domain` đọc file này: vector có id ở đây được so với **số mới**,
mọi vector khác phải khớp hệ cũ tuyệt đối.

**Chỉ chủ dự án thêm hoặc sửa dòng trong file này.** Hai dòng đầu do phiên S7a tạo từ các quyết định Q đã chốt `Duyệt`
trong `docs/s07-cn-ke-hoach.md` mục 1 (2026-12-08). Dòng thứ ba **chưa có quyết định Q nào**: nó đến từ rà soát mã của S7a,
nên cần chủ dự án quyết khi duyệt PR (giữ lỗi của hệ cũ, hay chặn như đề xuất). Cả ba dòng cần chủ dự án xác nhận.

| id vector                       | Hàm            | Số cũ (hệ cũ)                                     | Số mới (hệ mới)                                        | Quyết định | Ngày duyệt |
| ------------------------------- | -------------- | ------------------------------------------------- | ------------------------------------------------------ | ---------- | ---------- |
| `phi-xnk-phuthu-0-roi-mac-dinh` | `tinh_phi`     | khách ghi `PhuThuXNK = 0` → rơi về mặc định 10%: phụ thu 100.000, tổng 1.188.000 | `0` nghĩa là **miễn phụ thu**: phụ thu 0, tổng 1.080.000 | Q7         | 2026-12-08 |
| `so-co-giam-tru`                | `so_chi_tiet`  | giảm trừ không có mặt trong sổ: chỉ 1 dòng PS 1.000.000, cuối kỳ 1.000.000 | thêm một dòng TT `Giảm trừ` 400.000; cuối kỳ 600.000 = `con_lai` | Q10        | 2026-12-08 |
| `ngay-nhap-khong-hop-le`        | `doc_ngay_nhap`, `doc_ky_no_cu` | `imp_date_` không kiểm tháng/ngày: `2024-13-05` → kỳ `2024-13`, `2024-02-30` → kỳ `2024-02`, `31/02/2024` → kỳ `2024-02` | ngày vô lý → `null`, dòng nợ cũ bị đẩy sang `issues.jsonl` của ETL | *(chưa có Q — S7a đề xuất)* | *(chờ)* |

Ghi chú:

- Q7: ETL (lát b) đổi `PhuThuXNK = 0` của dữ liệu cũ thành trống, nên **số của khách hiện tại không đổi**; chỉ hành vi khi
  người dùng nhập 0 từ nay là khác.
- Q10: sổ và biên bản đối chiếu phải khớp số còn nợ. Dòng công nợ đã lưu trữ (`CongNo_LT` của hệ cũ) ở hệ mới vẫn nằm trong
  cùng bảng `fin.cong_no` nên vẫn vào sổ; hệ cũ mất phần phát sinh sau khi lưu trữ.
- Các quyết định đã duyệt khác **không** làm lệch số: Q1 (làm tròn từng bước), Q2 (bậc thang giữ nguyên, chỉ thêm kiểm tra khi
  lưu cấu hình), Q3 (kỳ quý/năm), Q4 (giữ "Bằng phí tháng 12"), Q5 (chặn **khi lưu cấu hình** bậc thang chu kỳ năm, từ S23 chặn cả `goi`, `hai_lan`…`nam_lan`; `tinh_phi` giữ nguyên `cho_so_lieu` như hệ cũ),
  Q6 (chống trùng theo khách + mã dịch vụ + kỳ), Q8 (VAT theo
  khách), Q9 (cho phép `con_lai` âm), Q13 (mã quyền mới, không đổi số tiền).
- `ngay-nhap-khong-hop-le`: vector golden là `no-cu-doc-ky-khong-hop-le`. Hệ cũ lưu kỳ vào ô chữ của Sheet nên `2024-13`
  không gây lỗi gì ngay; hệ mới ghi `fin.cong_no.ky` có ràng buộc dạng `YYYY-MM` / `YYYY-Qn` / `YYYY`, nên một kỳ vô lý sẽ
  làm `load` của ETL dừng cả transaction. Vì vậy domain chặn ngay và trả `null`, để `transform` ghi dòng đó vào
  `issues.jsonl` cho người đối soát. **Nếu chủ dự án muốn giữ đúng hệ cũ**, bỏ hàm `ngay_hop_le` trong
  `packages/domain/src/cong-no.ts` và xóa dòng này; khi đó lát b phải tự chặn ở ETL.
- Q19 (lập lại tháng cũ khi dòng đã lưu trữ) **chưa chốt**: hàm `lap_cong_no_thang` nhận danh sách công nợ đã có từ phía gọi,
  nên quyết định này thuộc lát c, không tạo lệch nào trong bộ A.
