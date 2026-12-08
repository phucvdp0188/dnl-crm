# S6i – `pnpm dev` của API tự nạp `.env` (2026-12-08, model Sonnet 5.5, effort medium)

## Mục tiêu

Máy dev mới hoặc cửa sổ terminal mới chạy `pnpm dev` thì API thoát ngay với "Cấu hình môi trường không hợp lệ: DATABASE_URL, REDIS_URL,
JWT_ACCESS_SECRET undefined", dù đã có `.env` ở thư mục gốc. Mục tiêu: `pnpm db:up` rồi `pnpm dev` là API lên, không phải nạp biến thủ công.
Chỉ sửa các script `dev` và lệnh CLI của `apps/api` và docs. Không sửa `packages/contracts`, `turbo.json`, code TypeScript.

## Nguyên nhân

- Script `dev` của `@dnl/api` chạy `node --watch dist/main.js`; `loadEnv()` chỉ đọc `process.env`, nên `.env` chỉ có tác dụng với Docker Compose.
- Qua `pnpm dev` (turbo 2, chế độ strict) tác vụ `dev` không khai báo biến nào, nên turbo còn lọc bỏ cả biến đã đặt trong shell.

## Đã làm

Nhánh `s06i-api-dev-nap-env`, PR vào `main` (chủ dự án duyệt và merge).

- `apps/api/package.json`: tiến trình `node` của script `dev` thêm `--env-file-if-exists=../../.env`
  (`node --watch --env-file-if-exists=../../.env dist/main.js`). Đường dẫn tính từ `apps/api`.
  - Không có `.env` thì bỏ qua êm; API vẫn báo lỗi thiếu biến như cũ.
  - Biến đã đặt trong shell được ưu tiên hơn giá trị trong file.
  - Chạy được qua turbo vì chính tiến trình `node` đọc file, không cần turbo truyền biến.
  - Cờ có từ Node 22.9; `engines` của repo là `>=22.13`.
- Cùng cờ cho 5 lệnh CLI (chủ dự án đồng ý mở rộng): `db:migrate`, `db:seed`, `create-admin`, `reset-password`, `jobs:daily`
  (`node --env-file-if-exists=../../.env dist/cli.js <lệnh>`). CI vẫn đặt biến bằng env nên không đổi; file không có thì bỏ qua.
- `CLAUDE.md`: mục "API cần env" ghi rõ `pnpm dev` và các lệnh CLI nạp `.env`, còn `start` thì không.

## Chưa làm / để lại (lý do)

- `start` không nạp `.env` (production và staging lấy env từ Compose, image chạy `node dist/...` trực tiếp).
- Không sửa `turbo.json`: không cần khi `node` tự đọc file.

## Quyết định phát sinh (→ ADR nào)

Không có ADR mới. Chọn cờ có sẵn của Node thay vì thêm `dotenv` hoặc khai báo `passThroughEnv` cho `dev` trong turbo, vì không thêm phụ thuộc
và không phải liệt kê từng biến.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

Đã kiểm trên máy dev (Windows, Node 26.1.0, `.env` sao chép từ `.env.example` kèm `JWT_ACCESS_SECRET`):

- Shell không có `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`; `pnpm --filter @dnl/api dev` → `GET /v1/health` trả 200 sau vài giây,
  `/v1/health/ready` trả `database: ok, redis: ok`. Không có lỗi "Cấu hình môi trường".
- Đặt `JWT_ACCESS_SECRET=ngan` trong shell (file có khóa đúng) → API báo lỗi khóa quá ngắn: biến shell thắng file.
- Trỏ cờ vào file không tồn tại → API báo "Cấu hình môi trường không hợp lệ: DATABASE_URL…" (không lỗi về file thiếu).
- Chưa chạy `pnpm dev` đầy đủ (API + web qua turbo) vì cổng 3000 đang do web của chủ dự án giữ. Cần chạy lại khi merge.
- Lệnh CLI: shell sạch biến, `pnpm --filter @dnl/api db:migrate` chạy xong không lỗi cấu hình (xem kết quả ở PR).
- Gợi ý khi merge: dừng tiến trình dev cũ, mở terminal mới, `pnpm db:up`, `pnpm dev`, mở `http://localhost:3001/v1/health`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Máy đang dùng Node 26.1.0 trong khi `.nvmrc` là 22 (`engines` `>=22.13`). Thử trên Node 26 chạy được, nhưng nên dùng Node 22 để khớp CI và staging.
- Các lệnh CLI giờ đọc `.env` gốc nếu có: trên máy dev có `.env` trỏ nhầm DB thì `db:migrate`, `jobs:daily` sẽ chạy trên DB đó. `.env` mẫu chỉ trỏ Compose dev (`127.0.0.1:5433`); đừng đặt DB staging hay thật vào `.env` gốc.

## Phiên kế tiếp nên bắt đầu bằng

Tiếp tục theo ưu tiên UI/chức năng đã hoãn hạ tầng.
