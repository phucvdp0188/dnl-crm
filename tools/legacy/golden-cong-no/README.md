# Harness golden công nợ (S7-CN lát a)

Chạy lại **chính mã cũ** (`Billing.js`, `Finance.js` và các hàm dùng chung) trong `node:vm` để sinh vector golden cho
`@dnl/domain`. Theo `docs/golden-test-cong-no.md` mục 3.

## Ràng buộc

- **Chỉ đọc** thư mục mã cũ (`LEGACY_DIR`, mặc định `E:/Home_PC/DNL_CRM_v1`): mở `O_RDONLY`, không chép file vào repo,
  không sửa, **không chạy `clasp`**, không gọi Google API.
- Không mở Sheet, không gửi thư: mọi bảng nằm trong bộ nhớ, `doc_send_`, `tb_push_`, `file_upload_`… chỉ ghi lại lời gọi.
- Bắt buộc `TZ=Asia/Ho_Chi_Minh` (mã cũ dùng giờ máy trong `parseDate_`, `ymd_`, `getDay`); harness tự đặt và kiểm,
  thoát nếu lệch múi giờ.
- Thư mục này nằm ngoài lint và build (`eslint.config.mjs`, `.prettierignore`), như `tools/legacy` nói chung.

## Lệnh

```powershell
# sinh lại bộ A (vector tay) vào docs/input/golden/cong-no
node tools/legacy/golden-cong-no/sinh.mjs

# tự kiểm trên bộ C đã ẩn danh (chỉ máy chủ dự án, dữ liệu ngoài repo)
$env:GOLDEN_DIR="E:\Home_PC\dnl-data\anon\golden\cong-no"; node tools/legacy/golden-cong-no/tu-kiem.mjs
```

CI **không** chạy harness: test của `@dnl/domain` chỉ đọc file `.jsonl` đã commit.

## File

| File              | Việc                                                                                                |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `nguon.mjs`       | Đọc chỉ đọc 10 file mã cũ, tính `sha256`, lấy `BUILD_` để ghi vào dòng đầu file vector              |
| `moi-truong.mjs`  | Dựng `vm.Context` + stub `db_*`, `withLock_`, `setting_`, `Utilities`, dịch vụ Apps Script          |
| `bo-a/chung.mjs`  | Hàm dựng dòng dữ liệu giả (tên cột như sheet cũ)                                                    |
| `bo-a/phi.mjs`    | G1–G4: bậc thang, giá cố định, `calcFee_` 4 nhánh, XNK, giảm giá quý, VAT, làm tròn                 |
| `bo-a/ky-han.mjs` | G5–G6: kỳ thu, tháng của kỳ, ngày đầu kỳ, hạn thanh toán, hạn thu quý, ngày làm việc                |
| `bo-a/lap.mjs`    | G7–G8: `debt_generate_`, `debt_recalc_` (kèm danh sách thao tác ghi)                                |
| `bo-a/thu.mjs`    | G9–G12: trạng thái, thu nhanh, giảm trừ, đọc kỳ và tiền nợ cũ                                       |
| `bo-a/so.mjs`     | G13: sổ chi tiết, số liệu đối chiếu                                                                 |
| `bo-a/nhac.mjs`   | G14–G17: quá hạn, chọn mốc nhắc, cấp duyệt gia hạn, quét rủi ro                                     |
| `sinh.mjs`        | CLI sinh vector; từ chối `GOLDEN_DIR` nằm trong repo; sắp khóa JSON để hai lần sinh cho file giống nhau |
| `tu-kiem.mjs`     | Tự kiểm bộ C: `calcFee_` so với số `CongNo` đang lưu, in tỷ lệ khớp                                 |

## Những gì harness **không** mô phỏng

Quyền và phạm vi (`need_`, `assertCustomer_`, `mang_assert_`, `scopeFilter_` cho qua: đã port và kiểm ở ADR-004),
nội dung thư và HTML biên bản, QR, nhật ký, việc tự tạo, thông báo — theo dòng "Không so" của `golden-test-cong-no.md` mục 1.
`fin_nnMail_` được stub (trả tổng tiền, không dựng HTML) nên vector G15 chỉ so **quyết định gửi**.
