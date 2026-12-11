# S12 – Web tải và xem file (2026-12-11, model Claude Sonnet 5.5)

## Mục tiêu

Việc 1.2 của `docs/ke-hoach-hoan-thien.md`, phần web: tải và xem file thật ở chứng từ theo kỳ, báo cáo thuế và
bản ký hợp đồng (API ở `S8-tep-api.md`). Nghiệm thu theo U03.

## Đã làm

- `apps/web/src/lib/tai-len.ts`: khai báo → `PUT` → `:complete`; thử lại giữ Idempotency-Key; mở file bằng URL ngắn
  hạn.
- `apps/web/src/components/tep.tsx`: ô tải file (kèm ô link Drive cũ), tên file bấm được, danh sách phiên bản.
  Nút gửi form khóa khi còn file chưa tải xong hoặc tải lỗi.
- Gắn vào: chứng từ theo kỳ (thêm file khi "Chưa nhận" hoặc "Thiếu" thì form chọn sẵn "Đã nhận"), báo cáo thuế
  (sửa, gửi duyệt, khách trả lời, nộp, kết quả cơ quan, lịch sử), bản ký hợp đồng.
- e2e `apps/web/e2e/tep.spec.ts` (4 test, gồm U03).
- Ngoài `apps/web`, đã được duyệt trong kế hoạch: `compose.yaml` thêm `VGW_CORS_ALLOW_ORIGIN` cho S3 giả; job `e2e`
  của CI khởi động S3 giả.

## Chưa làm / để lại

- Form tạo mới (thêm mục chứng từ, lập báo cáo) chưa tải được file: API cần id bản ghi. Lưu rồi mở lại để tải.
- Khách (trang duyệt công khai, cổng khách) vẫn chỉ thấy số file. Mobile chưa hiểu `tep:`.
- Chưa thử trên điện thoại thật (chọn ảnh từ camera) và chưa chạy với R2 thật.

## Quyết định phát sinh

Không có ADR mới. File tải lên chỉ gắn vào bản ghi khi người dùng bấm lưu; đóng form giữa chừng thì file vẫn nằm
trong danh sách phiên bản.

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm typecheck; pnpm test; pnpm e2e
```

Chạy dev có tải file: chép các dòng `FILE_S3_*` từ `.env.example` vào `.env`.

Container Compose dùng chung giữa các worktree: nhánh chưa có thay đổi `compose.yaml` này chạy `pnpm db:up` sẽ dựng
lại S3 giả **không có CORS** (đã gặp trong phiên này). Muốn tách riêng:

```powershell
$env:S3_PORT='7071'; docker compose -p dnl-s12 up -d --wait s3; pnpm e2e
```

Kết quả trên máy ngày 2026-12-11: `pnpm typecheck`, `pnpm test` (web 115), `pnpm format:check` và ESLint trên
`apps/web` xanh; `pnpm e2e` đạt 83/83 (với S3 giả riêng ở cổng 7071), sau sửa cuối chạy lại 4 test file đạt. Chưa
chạy `test:int` (không đổi API). `pnpm lint` ở thư mục gốc vướng lỗi `tsconfigRootDir` do worktree (xem S10).
`/security-review` (agent đọc mã): không có lỗi mức cao hay trung bình; một lỗi thấp (tên file trong `aria-label`
của nút "Bỏ" lọt vào breadcrumb Sentry) đã sửa.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. API không có đường lấy file theo id: web tra theo bản ghi, nên mỗi dòng chứng từ có file là một lần gọi. Chậm thì
   phiên API thêm đường tra nhiều id.
2. Khi hai người sửa cùng một mục chứng từ và người sau bấm "Dùng bản mới nhất", cả trường file được ghi lại theo
   form của họ (như với link trước đây). File của người kia vẫn còn trong danh sách phiên bản.
3. Có sẵn từ trước, chưa sửa: `aria-label` ở `features/bang-viec/khoa-so.tsx` chứa tên khách, Sentry chép vào
   breadcrumb khi bấm (quy ước không gửi dữ liệu khách vào Sentry). Nên sửa ở một phiên web sau.
4. Staging: đặt CORS cho bucket R2 theo runbook mục 16 trước khi thử, rồi tải một file giả từ trình duyệt.

## Phiên kế tiếp nên bắt đầu bằng

Merge PR này; tạo bucket staging, chạy `check-storage` và thử tải một file giả trên trình duyệt.
