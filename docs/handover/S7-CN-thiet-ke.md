# S7-CN-thiet-ke – Thiết kế module phí định kỳ, công nợ, đối chiếu, nhắc nợ (2026-12-08, model Sonnet 5.5 lập plan, Opus 5.5 viết tài liệu)

## Mục tiêu

Chuẩn bị cho module P7 đầu tiên (`Billing.js`, `Finance.js`): bản đồ nghiệp vụ có nguồn `File.js:hàm`, ADR mô hình dữ liệu, kế hoạch golden test,
danh sách quyết định cho chủ dự án, lát cắt cài đặt, rủi ro. **Chỉ tài liệu**: không sửa `apps`, `packages`, `tools`, không migration
(phiên chạy song song với phiên web phần B).

## Đã làm

Nhánh `s07-cn-thiet-ke` cắt từ `main` (`df2b216`), PR vào `main` (chủ dự án duyệt và merge).

- `docs/legacy-map-cong-no.md`: quy tắc tính phí (`calcFee_` 4 nhánh, `bestMatch_`, `priceTier_` gồm bậc `0–0` và vượt mức, "Bằng phí tháng 12",
  phụ thu XNK, giảm khi thu theo quý, VAT), kỳ thu và hạn (`billingKy_`, `quyDue_`, `nextWorkday_`), lập công nợ (`debt_generate_`, chạy bù mỗi ngày),
  tính lại, trạng thái, giảm trừ, thu nhanh, nợ cũ, sổ chi tiết và đối chiếu, nhắc nợ, gia hạn, rủi ro 3 mức, quyền, lưu trữ; ví dụ số tự bịa;
  🐞 các chỗ nghi lỗi; mục 13 liệt kê 10 điểm chưa xác minh được từ mã.
- `docs/adr/ADR-007-cong-no-phi-dinh-ky.md` (**Đề xuất**): `sales.bac_thang`, `fin.hoa_don_thang`, `fin.cong_no` (FK `kh_dich_vu_id` thay `[DVK…]`
  trong văn bản, kỳ giữ `YYYY-MM`/`YYYY-Qn`/`YYYY` + `ngay_dau_ky`, `con_lai` là cột sinh, `da_thu_khi_lap`), FK mới ở `fin.phan_bo_thanh_toan`,
  `fin.doi_chieu` (link qua `sys.public_link`), `fin.nhac_no`, `fin.gia_han_tt` (+ bảng con), `fin.rui_ro_no` (+ nhật ký); job, quyền, ETL, phương án loại.
- `docs/golden-test-cong-no.md`: 18 nhóm số so (G1–G18), 3 bộ dữ liệu (A vector tay, B dữ liệu giả, C ẩn danh ngoài repo), harness `node:vm` chạy mã cũ
  **chỉ đọc** với stub (không `clasp`, không Google), ca biên bắt buộc, "khác có chủ đích", nghiệm thu.
- `docs/s07-cn-ke-hoach.md`: 20 quyết định Q1–Q20 có lựa chọn và khuyến nghị, lát cắt a–f (package, model, phụ thuộc), điều kiện nghiệm thu, rủi ro, ngoài phạm vi.
- `docs/legacy-map.md`: dòng 11, 12 trỏ sang bản đồ mới; ghi rõ `TienVAT` làm tròn về đồng.

Nguồn đã đọc (chỉ đọc): `Billing.js`, `Finance.js`, `Setup.js:72-134`, `Db.js` (hàm ngày, tiền, cài đặt), `Archive.js`, `Sales.js:tc_cnAlloc_`, `tc_cnUndo_`,
`Api.js:618-645`, `Config.js` (enum, `TABLE_ACL`). Không mở dữ liệu khách; `E:\Home_PC\dnl-data\anon` chỉ liệt kê tên file.

## Chưa làm / để lại (lý do)

- Không viết mã, không sinh vector golden: thuộc lát a, b (`s07-cn-ke-hoach.md` mục 2).
- Chưa đọc mã các module khác chỉ đọc `CongNo` (`BangViec.js`, `Business.js`, `Docs.js`, `Kpi.js`) ngoài mức tìm tham chiếu: ghi ở "ngoài phạm vi".
- Chưa xác minh 10 điểm ở bản đồ mục 13 (cần chủ dự án xem bản thật hoặc xuất bảng cấu hình).

## Quyết định phát sinh

- ADR-007 (Đề xuất). Q1–Q20 ở `s07-cn-ke-hoach.md` mục 1 chờ chủ dự án chốt; lát a và b chỉ nên bắt đầu khi Q1–Q10, Q13 đã chốt và ADR-007 được duyệt.
- Q3 (khuyến nghị) là ngoại lệ có ghi của quy ước kỳ `YYYY-MM` trong CLAUDE.md, chỉ cho `fin.cong_no.ky`.

## Cách kiểm tra

```powershell
pnpm format:check
git diff origin/main --stat
```

Mong đợi: format xanh; diff chỉ có file dưới `docs/`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Chốt Q1–Q20 (★ nên hỏi kế toán công nợ: Q2 vượt mức bậc thang, Q4 "Bằng phí tháng 12", Q14 kênh nhắc nợ, Q16 tạm ngừng, Q17 khách tạm dừng).
2. Xem trên bản thật (chỉ xem, không chép dữ liệu khách): trigger `chayHangNgay` (V2), các cài đặt `HanThanhToanNgay`, `HanThuQuyNgay`, `PhuThuXNK_MacDinh`,
   `NhacNo_CauHinh`, `RuiRoNo_CauHinh`; sheet `CongNo_LT` có tồn tại không.
3. Xuất bảng cấu hình `CH_BacThang`, `CH_DichVu` (D11 đã cho phép) để bộ vector A có ca theo cấu hình thật.
4. Rủi ro lớn nhất khi chạy song song: hai hệ cùng lập phí hoặc cùng gửi thư cho khách; thiết kế để job tắt mặc định trên hệ mới.
5. Nghi lỗi hệ cũ quan trọng: sổ đối chiếu bỏ giảm trừ và dòng đã lưu trữ (Q10); khóa chống trùng không nhìn `CongNo_LT` (Q19).

## Phiên kế tiếp nên bắt đầu bằng

Sau khi chốt quyết định: mở song song **S7-CN-a** (domain + harness + vector bộ A; Opus 5.5 xhigh; chỉ `packages/domain`, `tools/legacy`, `docs/input/golden`)
và **S7-CN-b** (schema + ETL; Opus 5.5 high; `apps/api/src/db`, `tools/migrate`). Prompt theo mẫu `KE_HOACH` 7.4 "S7-x", đọc thêm ba file tài liệu của phiên này.
