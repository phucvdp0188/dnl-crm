# S8 – Sửa lỗi ô chọn tháng ghi đè năm đang gõ (11/12/2026, model Sonnet 5.5, effort medium)

## Mục tiêu

Hết lỗi chập chờn ở e2e "ô chọn tháng: gõ bằng phím không nhảy qua năm dở dang" (đỏ ở PR #53, PR chỉ đổi
tài liệu): kỳ vọng `ky=2025-03`, nhận `ky=2026-03`.

## Đã làm (kèm đường dẫn file / PR)

- **Nguyên nhân** (lỗi thật của giao diện, không riêng của test): gõ xong tháng thì `ChonThang` đổi URL ngay
  (`2026-03`). Nếu URL đổi chậm, prop `ky=2026-03` tới khi người dùng đang gõ năm và `setNhap(ky)` ghi đè phần
  đang gõ. Người dùng mạng chậm cũng gặp.
- `apps/web/src/features/bang-viec/chung.tsx`: ô nhớ các tháng nó đã gửi mà URL chưa đuổi kịp. `ky` quay về
  thuộc danh sách đó thì không ghi đè ô; `ky` đổi từ nơi khác (menu, tab) vẫn ghi đè. Rời ô thì xóa danh sách.
  Áp dụng cho cả ba trang dùng ô này (bảng của tôi, nhóm / toàn công ty, khóa sổ).
- `apps/web/e2e/bang-viec.spec.ts`: thêm test giữ điều hướng `ky=2026-03` lại 600 ms để tái hiện chắc chắn.
  Trước khi sửa test này đỏ đúng như CI; test cũ giữ nguyên.

## Chưa làm / để lại (lý do)

- Không đổi cách đổi tháng: vẫn đổi URL ngay khi đủ `YYYY-MM`, nên lúc đi từ tháng sang năm trang vẫn tải
  tạm tháng của năm cũ.

## Quyết định phát sinh (→ ADR nào)

- Không có.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

```
pnpm db:up
pnpm e2e
pnpm --filter @dnl/web exec playwright test bang-viec -g "ô chọn tháng" --repeat-each=30
```

Kết quả trên máy dev (Node 26; CI dùng Node 22):

- Hai test ô chọn tháng lặp 30 lượt: 60/60 xanh.
- Toàn bộ e2e: 79/79 xanh. `pnpm lint`, `typecheck`, `test`, `format:check`: đạt.
- Cổng 3000/3001 đang có tiến trình khác dùng, nên e2e chạy ở cổng 3100/3101 với database `dnl_e2e_tam` bằng
  cấu hình tạm (đã xóa, không commit).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Cổng và tên database e2e đang cố định, nên hai phiên không chạy e2e cùng lúc được. Có thể cho đặt bằng biến
  môi trường nếu cần.
- Database `dnl_e2e_tam` (dữ liệu giả) còn trong Postgres dev; xóa lúc nào cũng được.

## Phiên kế tiếp nên bắt đầu bằng

- Sau khi PR này merge: cập nhật PR #53 với `main` để CI chạy lại.
