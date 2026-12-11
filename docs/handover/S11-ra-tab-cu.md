# S11 – Rà tab hệ cũ và runbook chuyển hẳn (2026-12-11, model Sonnet 5.5)

## Mục tiêu

Phần tài liệu của `docs/ke-hoach-hoan-thien.md` mục 5 "Trước khi chuyển hẳn". Chỉ sửa trong `docs/`.

## Đã làm (kèm đường dẫn file / PR)

- `docs/ra-tab-cu.md`: đủ 78 tab, mỗi tab một lần. 39 đã chuyển (7.430 dòng), 31 chưa chuyển (1.499), 8 đề xuất không
  chuyển (3.374). Câu hỏi T1–T7.
- `docs/runbook-cutover.md`: điều kiện go/no-go, trình tự ngày chuyển, đối chiếu, diễn tập, quay lui. Mục chưa sẵn sàng
  B1–B8, câu hỏi C1–C12.
- `docs/ke-hoach-hoan-thien.md` mục 5: thay con số 37/78, trỏ tới hai tài liệu.

## Chưa làm / để lại (lý do)

- Không diễn tập chuyển hẳn trên staging, không viết `docs/rehearsal-NN.md`.
- Không xác minh các mục treo trong `verification-status.md`: cần chủ dự án xem hệ cũ.
- Gộp quay lui vào `runbook-cutover.md`, không tách `runbook-rollback.md` như kế hoạch mục 5.2 liệt kê.
- Không sửa mã. Việc phát hiện được nằm dưới đây.

## Quyết định phát sinh (→ ADR nào)

Không có. ADR-005 mục 4 ("chạy lại toàn bộ ETL cho mỗi module") không an toàn từ lần chuyển thứ hai (B2): cần bổ sung
ADR sau khi chủ dự án trả lời C1.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

- `pnpm format:check` đạt. `git diff --stat origin/main` chỉ có `docs/`.
- Đối chiếu bảng tab với `docs/input/headers.csv` và `spec.ts` bằng script tạm: đủ 78 tab, số dòng khớp, nhóm "đã
  chuyển" trùng `spec.ts` + `CH_PhanQuyen`.
- Trên database tạm (đã xóa), dữ liệu giả `--khach 40`: `load`, `verify --mau 100` PASS; khối lệnh xuất quay lui ra đúng
  một dòng cho một khách vừa sửa. Chưa thử qua `docker compose` của staging.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

Việc theo sau (mã, thuộc phiên khác):

1. **ETL chép bí mật trong `CH_DanhMuc` nhóm `CaiDat` sang `sys.cai_dat`**, `anonymize` không đụng tới (B5). Nếu staging
   đã nạp bộ ẩn danh từ export thật, nên kiểm `sys.cai_dat` ngay.
2. **ETL có thể bật sẵn job nhắc nợ, rủi ro nợ** vì trùng tên khóa với hệ cũ (B6). Trên staging, `rui_ro_no` bật thì
   job 06:00 tự mở hồ sơ và tạo việc.
3. `load` chưa chọn được module (B2), `export-since` chưa cài đặt (B3).

Câu hỏi: T1–T7 (`ra-tab-cu.md` mục 6), C1–C12 (`runbook-cutover.md` mục 1). Cần trả lời trước nhất: **C1** (một lần hay
từng module) và **C2** (nơi chạy production).

## Phiên kế tiếp nên bắt đầu bằng

Đọc `runbook-cutover.md` mục 0–1. Việc mã nên làm trước: lọc cài đặt khi `transform` (B5, B6).
