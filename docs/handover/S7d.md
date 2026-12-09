# S7d – Công nợ: web (2026-12-09, model Sonnet 5.5, effort medium)

## Mục tiêu

Lát d của S7-CN (`docs/s07-cn-ke-hoach.md`): màn hình web cho công nợ dùng API của S7c. Chỉ sửa `apps/web` và tài liệu.
Không sửa `packages/contracts`, `apps/api`, `packages/domain`, `apps/mobile`.

## Đã làm

Nhánh `s07-cn-d-web`, một PR vào `main` (chủ dự án duyệt và merge). Mã mới ở `apps/web/src/features/cong-no/`.

| Màn hình | Route / chỗ đặt | Quyền | File |
| --- | --- | --- | --- |
| Danh sách công nợ: lọc kỳ (`tu_thang`, `den_thang`), trạng thái, tuổi nợ, còn nợ, tìm; dòng tổng cả bộ lọc (`tong`); nhãn "Khách trả thừa" (Q9) | `/receivables`, menu "Công nợ" | CN_XEM | `index.tsx` |
| Chi tiết dòng: số tiền, phiếu thu đã phân bổ, **giảm trừ** (`:adjust`, `If-Match`, Idempotency-Key, xử lý 409) | `/receivables/[id]` | giảm trừ: CN_GIAMTRU; thu: CN_THU | `index.tsx` |
| Thẻ "Công nợ" trong khách 360: dòng còn nợ, **thu nhanh**, lập phí cho khách, tính lại | `/customers/[id]` | CN_XEM; thu CN_THU; lập/tính lại CN_LAP + CN_XEM | `the-khach.tsx` |
| **Thu nhanh**: chọn nhiều dòng của một khách, số tiền trống = thu hết, `useGhi` | hộp thoại | CN_THU | `form-thu.tsx` |
| **Lập phí tháng**: xem trước (không ghi, không key) rồi lập thật; danh sách `bo_qua` có lý do; chạy lại cho 0 dòng | nút trên danh sách và khách 360 | CN_LAP + CN_XEM | `form-lap-phi.tsx` |
| **Tính lại** một khách một kỳ: xem trước bảng cũ/mới, rồi áp dụng | thẻ công nợ của khách | CN_LAP + CN_XEM | `form-lap-phi.tsx` |
| **Hóa đơn tháng**: danh sách, nhập, sửa (PATCH chỉ trường đã đổi + `If-Match`), "Không phát sinh"; hiện tóm tắt `tinh_lai`, hoặc chỉ "đã tính lại" khi `tinh_lai = null` | thẻ trong khách 360 | xem KH_XEM, ghi HS_SUA | `hoa-don-thang.tsx` |
| **Bậc thang**: xem; sửa cả nhóm của một mã dịch vụ (`PUT`), kiểm lỗi nhập phía client, lỗi 422 `cau_hinh_bac_thang_loi` hiện nguyên văn từ API | `/fee-tiers` (nút "Bậc thang" trên danh sách) | xem CN_XEM, sửa CAIDAT | `bac-thang.tsx` |

Logic thuần có vitest: `quy-tac.ts` (tháng trước, tiền ô thu, tóm tắt tính lại, kiểm bậc thang, hóa đơn tháng) và `quy-tac.test.ts`.
Nút ẩn theo quyền. Menu: thêm "Công nợ" (CN_XEM) vào `components/khung.tsx`; `e2e/vai-tro.spec.ts` cập nhật danh sách menu.

### Test

- Vitest: `pnpm --filter @dnl/web test` (thêm `quy-tac.test.ts`).
- e2e `apps/web/e2e/cong-no.spec.ts` (API thật, dữ liệu giả): lập phí xem trước → lập thật → chạy lại 0 dòng; thu nhanh một phần rồi hết,
  kiểm số còn lại bằng API; giảm trừ; nhập, không phát sinh, sửa hóa đơn tháng và trùng tháng; bậc thang; hiển thị theo vai trò NV, TN, QL, AD theo
  `MA_TRAN_MAC_DINH`. a11y thêm `/receivables`, `/fee-tiers`.

## Chưa làm / để lại (lý do)

- Đối chiếu, nhắc nợ, gia hạn, rủi ro: lát e. Nhập nợ cũ, tạo dòng `nhap_tay`, điều chỉnh giá hàng loạt: Q20 để sau (không làm).
- Hủy phiếu thu công nợ (API chưa có route). Xóa hóa đơn tháng (API có `DELETE`, web chưa có nút).
- Hóa đơn tháng chỉ nằm trong khách 360 (không có trang riêng). Bậc thang riêng theo khách hoặc lĩnh vực: web chỉ sửa khung chung của mã dịch vụ
  (dòng `khach_hang_id = null`); khung theo khách vẫn lưu ở API.
- Tên dịch vụ trong bảng công nợ đang hiện mã (`ma_dv`); chỉ trang bậc thang ghép tên từ `/v1/services` (cần HD_XEM).

## Quyết định phát sinh

Không có ADR mới. Chọn: tính lại nhận kỳ gõ tay (`YYYY-MM`, `YYYY-Qn`, `YYYY`); lập phí chỉ nhận tháng. Lỗi nghiệp vụ lấy nguyên `detail` tiếng Việt của API.

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build
```

```powershell
pnpm e2e
```

(`pnpm e2e` cần cổng 3000 và 3001 trống.) Kết quả đã chạy: xem phần kiểm tra của PR.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **NV một mảng lưu hóa đơn tháng thì dòng mảng kia không được tính lại** (hành vi của API, rủi ro 5 trong S7c). Giao diện chỉ báo
   "đã tính lại"; chưa có cảnh báo riêng. Cần người đủ quyền gọi "Tính lại".
2. Sửa bậc thang không tự tính lại công nợ đã lập; trang bậc thang nhắc dùng "Tính lại" ở khách.
3. Danh sách công nợ lấy tối đa theo phân trang `Tải thêm`; thẻ khách 360 lấy 100 dòng còn nợ đầu tiên.
4. Bậc thang kiểm phía client chỉ ở mức kiểu và thứ tự; lỗ hổng, chồng lấn, thu theo năm do API kiểm (422).

## Phiên kế tiếp nên bắt đầu bằng

- Lát e-web (sau e-API): đối chiếu, nhắc nợ, gia hạn, rủi ro. Dùng lại `NhanCongNo`, `FormThu`, thẻ khách 360.
