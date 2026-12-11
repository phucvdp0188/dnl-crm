# S8 – Kế hoạch hoàn thiện sau rà soát (2026-12-11, model Sonnet 5.5, effort medium)

## Mục tiêu

Đối chiếu file rà soát giao diện Apps Script ↔ web (2026-12-11) với mã trên `main`, chốt thứ tự việc còn lại. Chỉ tài liệu.

## Đã làm (kèm đường dẫn file / PR)

- `docs/ke-hoach-hoan-thien.md`: đính chính file rà soát, rà lại mục 02, 04, 14, ba đợt việc, việc trước khi chuyển hẳn.
- `docs/adr/ADR-003-file-storage.md`: chốt Cloudflare R2.
- `docs/uat-pilot.md`: kịch bản UAT pilot viết từ trước, nay đưa vào git (không sửa nội dung).

## Chưa làm / để lại (lý do)

- Rà bằng cách đọc mã; chưa chạy ứng dụng, test hay bấm thử trên trình duyệt.
- `docs/uat-pilot.md` mục 3 ("những điều đã biết") viết trước các PR phí, công nợ, việc định kỳ: cần cập nhật trước khi giao cho người thử.

## Quyết định phát sinh (→ ADR nào)

- Nơi lưu file mới: Cloudflare R2, Standard (→ ADR-003).

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

`pnpm format:check` đạt. Không đổi mã.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- R2 có thể không hỗ trợ versioning như ADR-003 yêu cầu (chưa kiểm).
- Cần ý kiến pháp lý trước khi đưa file khách thật lên R2.

## Phiên kế tiếp nên bắt đầu bằng

Đọc `docs/ke-hoach-hoan-thien.md` mục 2. Việc 1.2 (tải file) đã có phiên riêng; việc web chờ nhánh `s07-m2-g3-web` merge.
