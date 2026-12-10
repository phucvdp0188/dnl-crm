# S7e-web – Công nợ: đối chiếu, nhắc nợ, gia hạn, rủi ro trên web (2026-12-10, model Sonnet 5.5)

## Mục tiêu

Lát e-web của S7-CN (`docs/s07-cn-ke-hoach.md`): giao diện cho API của S7e-API và trang công khai `/doi-chieu/<token>`.
Chỉ sửa `apps/web` và `docs`; sau review sửa thêm đúng phần che token trong `packages/domain/src/an-du-lieu.ts`.
Không sửa `packages/contracts`, `apps/api`, `apps/mobile`.

## Đã làm

Nhánh `s07-cn-e-web`, một PR vào `main` (chủ dự án duyệt và merge). Mã ở `apps/web/src/features/cong-no/`.

Không thêm mục menu. Các trang công nợ có chung hàng liên kết **Phải thu · Đối chiếu · Nhắc nợ · Gia hạn · Rủi ro nợ**.

| Màn hình | Route | Quyền thao tác | File |
| --- | --- | --- | --- |
| Biên bản đối chiếu: danh sách, chi tiết, PDF, gửi (link + nội dung mẫu, gửi lại biên bản đã chốt), xử lý chênh lệch | `/reconciliations`, `/[id]` | CN_LAP | `doi-chieu.tsx`, `bang-so.tsx` |
| Nhắc nợ: hàng đợi, soạn thư nhắc, ghi nhật ký và hẹn trả, cấu hình tự động | `/dunning` | CN_THU; CAIDAT | `nhac-no.tsx` |
| Gia hạn: danh sách, chi tiết, duyệt, không duyệt, hủy | `/payment-extensions`, `/[id]` | theo `duoc_quyet_dinh`; không tự duyệt | `gia-han.tsx` |
| Rủi ro nợ: danh sách, hồ sơ, ghi kết quả, thông báo nợ, trình và duyệt tạm ngừng, khôi phục, thu tiền, cấu hình | `/debt-risk`, `/[id]` | CN_THU, CN_LAP, CN_DUYET, CAIDAT | `rui-ro.tsx` |
| Khách 360: lập biên bản (xem trước rồi lập), đề nghị gia hạn, hồ sơ rủi ro, nhật ký nhắc nợ | `/customers/[id]` | như trên | `the-khach.tsx` |
| Khách xác nhận: đồng ý hoặc báo chênh lệch, PDF; không đăng nhập, noindex, no-referrer | `/doi-chieu/[token]` | công khai | `features/public-reconciliation/` |

Khác: thông báo loại `cn` có biểu tượng 💰 và bấm vào mở đúng trang (`lib/lien-ket.ts`); trang công khai không gọi refresh phiên;
`an_du_lieu_su_kien` (domain) che token công khai ở mọi chuỗi của sự kiện Sentry, dùng chung cho api, web, mobile.

### Test

- Vitest: `quy-tac-van-hanh.test.ts`, bổ sung `tien-ich.test.ts` và `an-du-lieu.test.ts` (domain).
- e2e `apps/web/e2e/cong-no-van-hanh.spec.ts` (API thật, dữ liệu giả): đối chiếu hai vòng qua trang công khai, nhắc tay và hẹn trả,
  gia hạn (NV đề nghị, Admin duyệt), rủi ro (tạm ngừng chặn lập phí, thu đủ rồi khôi phục, hồ sơ khác tự đóng), nút theo vai trò.
- `a11y.spec.ts`: thêm bốn trang, chi tiết đối chiếu và gia hạn, hộp thoại, trang công khai.

## Chưa làm / để lại (lý do)

- **Nhắc nợ tự động qua hộp thư giả không có e2e web**: `jobs:daily` chạy từ CLI không có cổng gửi (chưa có SMTP). Test tích hợp của API đảm nhận.
- Trang sổ chi tiết riêng (`GET /v1/customers/{id}/ledger`): chưa làm; số liệu theo khoảng ngày xem được ở "Lập biên bản đối chiếu" (xem trước).
- Đính kèm file cho đề nghị gia hạn: `PaymentExtensionCreate` trong `openapi.yaml` không có `file_dinh_kem` (API nhận).
- Cài đặt `DC_HanXacNhanNgay`: chưa có route.

## Quyết định phát sinh

Không có ADR mới. Chọn: đường dẫn web trùng `link` của thông báo; nội dung gửi khách chỉ soạn và sao chép, hệ không tự gửi.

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

(`pnpm e2e` cần cổng 3000 và 3001 trống.) Đã chạy ngày 2026-12-10: lint, format:check, typecheck, test, build xanh;
e2e 56/56 đạt, a11y không lỗi serious.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Che token theo mẫu đường dẫn: thêm route công khai mới có token thì thêm vào `TOKEN_CONG_KHAI` (`an-du-lieu.ts`).
2. Tài khoản giới hạn mảng thấy câu 403 `can_mang_tat_ca` trên đối chiếu, nhắc nợ, rủi ro, kể cả thẻ nhật ký trong khách 360.
3. Hàng đợi nhắc nợ và danh sách rủi ro không phân trang: web lấy tối đa 500 dòng và báo khi chạm giới hạn.
4. Chưa có SMTP: bật "nhắc tự động" hoặc "gửi thông báo nợ" thì khách vẫn không nhận thư (giao diện có ghi chú).

## Phiên kế tiếp nên bắt đầu bằng

Nối SMTP cho `EmailSender`, rồi lát f (chạy song song, chuyển hẳn module công nợ).
