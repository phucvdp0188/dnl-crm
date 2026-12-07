# S6d – e2e web theo vai trò và kiểm a11y (2026-12-07, model Sonnet 5.5, effort medium)

## Mục tiêu

Trước pilot nội bộ 5 người (NV, TN, QL), kiểm bằng Playwright trên API thật: menu và nút ẩn đúng theo `me.permissions`,
phạm vi dữ liệu, 403 khi gọi trái quyền, thu và hoàn tiền; thêm kiểm a11y tự động. Chỉ sửa `apps/web` (e2e) và docs.
Không sửa `packages/contracts`, `apps/api`.

## Đã làm

Nhánh `s06d-web-e2e-vai-tro`, PR vào `main` (chủ dự án duyệt và merge).

- `apps/web/e2e/ho-tro.ts`: `UNG_VIEN` (tài khoản giả theo cây quản lý của `tools/migrate fake`: QL `nv002–003`, TN `nv004–006`,
  NV `nv007–014`, mật khẩu giả chung), `dangNhapBang`, lớp `Api` gọi API trực tiếp bằng Bearer (đăng nhập, `goi`, `tatCa` theo `next_cursor`).
- `apps/web/e2e/vai-tro.spec.ts` (12 test), mong đợi lấy từ `MA_TRAN_MAC_DINH` của `@dnl/domain`:
  - menu và `me.permissions` của NV, TN, QL, AD khớp ma trận; "Người dùng" chỉ Admin, các vai trò khác vào `/users` thấy "Bạn không có quyền";
  - nút theo quyền: Thêm khách hàng và Sửa (KH_SUA), Tạo báo giá (HD_SUA), Tạo dự án (DA_TAO), Ghi nhận thu tiền (DH_SUA + CN_THU),
    Hoàn tiền (DT_QL, trên đơn đã thu tiền);
  - 403: NV, TN, QL gọi `/v1/user-accounts` (GET, POST); NV, TN hoàn tiền; NV sửa khách (PATCH) và tạo dự án;
  - phạm vi: danh sách khách của NV là tập con thật sự của Admin; khách ngoài phạm vi trả 404 (không lộ tên hay mã), tham chiếu khách
    ngoài phạm vi trong body trả 403, đơn của khách đó 404, trang web chỉ báo lỗi chung và DOM không có tên hay MST; TN ≥ NV, QL ≥ TN về số khách;
  - thu tiền bằng web do NV (không có nút Hoàn tiền, API hoàn trả 403); QL thấy nút Hoàn tiền và hoàn được (`da_thu` giảm đúng số tiền).
- `apps/web/e2e/a11y.spec.ts` với `@axe-core/playwright` (WCAG 2.0/2.1 A và AA): `/login`, `/leads`, `/customers`, `/quotes`, `/orders`,
  `/projects`, `/tasks`, `/users`, chi tiết khách, chi tiết đơn. Fail khi có serious hoặc critical; mức thấp hơn chỉ in ra.
- `apps/web/package.json`, `pnpm-lock.yaml`: thêm devDependency `@axe-core/playwright`.

## Kết quả

- **Mâu thuẫn ADR-004 với hành vi thực tế: không phát hiện.** Mọi kỳ vọng ở trên đều khớp API thật.
- **a11y: không có vi phạm serious hoặc critical** trên các trang trên (Admin, dữ liệu giả), nên không phải sửa mã web.
  Vi phạm moderate hoặc minor nếu có sẽ in ở log e2e với tiền tố `[a11y nhẹ]`; lần chạy này không có.

## Chưa làm / để lại (lý do)

- Không quét a11y ở trạng thái mở hộp thoại, kanban kéo thả, trang công khai `/bao-gia/[token]`, đổi mật khẩu; không quét bằng vai trò khác Admin.
  Axe chỉ bắt khoảng một phần ba lỗi a11y; chưa thử thủ công với trình đọc màn hình hoặc chỉ dùng bàn phím.
- Không kiểm tài khoản KH, NCC (cổng chưa mở, P7).
- Không kiểm vai trò với ma trận quyền tùy biến (chỉ ma trận mặc định).
- Test chọn tài khoản theo dữ liệu thực tế của bộ giả seed 42 (`UNG_VIEN`); đổi cây người dùng của `tools/migrate fake` có thể cần sửa danh sách này.
- Màn hình hợp đồng, dự án, công việc, gắn đơn vào cơ hội: ngoài phạm vi.

## Quyết định phát sinh

Không có ADR mới.

## Cách kiểm tra

```powershell
pnpm db:up
pnpm --filter @dnl/web exec playwright install chromium   # lần đầu
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build; pnpm e2e
```

Mong đợi: tất cả xanh; cổng 3000, 3001 phải trống. Riêng hai file mới: `pnpm --filter @dnl/web exec playwright test e2e/vai-tro.spec.ts e2e/a11y.spec.ts`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Hai test ghi dữ liệu trong `dnl_e2e` (thu tiền, hoàn 1 ₫); database được tạo lại mỗi lần chạy nên không ảnh hưởng nơi khác.
- Thời gian e2e tăng thêm khoảng 3 phút do đăng nhập nhiều tài khoản (workers = 1). Máy yếu cần khởi động API lâu: `webServer` chờ tối đa 300 giây.
- Cần thử bằng tay trên staging với 5 tài khoản pilot thật (dữ liệu ẩn danh) vì e2e chạy bằng dữ liệu giả.

## Phiên kế tiếp nên bắt đầu bằng

Kịch bản UAT của P5 (`docs/` p05) trên staging; sau đó mở rộng a11y sang hộp thoại, kanban và trang báo giá công khai nếu pilot phát hiện vấn đề.
