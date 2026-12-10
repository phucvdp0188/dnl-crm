# S7-M2-c – Việc định kỳ, lịch nghĩa vụ, chứng từ theo kỳ: API (2026-12-10, model Sonnet 5.5; rà diff bằng Opus 5.5)

## Mục tiêu

Lát c của S7-M2 (`docs/s07-m2-ke-hoach.md`): API `/v1` cho mẫu việc, lịch nghĩa vụ, xem trước và sinh việc định kỳ,
chứng từ theo kỳ; bước `sinh_viec_dinh_ky` trong `jobs:daily` (tắt mặc định); 5 quyền `BV_*`. Không sửa `apps/web`.
Không có migration mới.

## Đã làm

Nhánh `s07-m2-c-api`, PR vào `main`.

- `apps/api/src/viec-dinh-ky/` (chỉ nhân viên):

  | Route | Quyền |
  | --- | --- |
  | `GET /v1/task-templates`, `/{id}` | đăng nhập; `chi_khach` chỉ trả cho `CAIDAT` |
  | `POST`, `PATCH /v1/task-templates` | `CAIDAT`; không xóa, tắt bằng `kich_hoat` |
  | `GET /v1/compliance-calendar?nam=` | đăng nhập |
  | `POST`, `PATCH`, `DELETE`, `POST …:review` | `LICH_SUA` |
  | `POST /v1/recurring-tasks:preview`, `:generate` | `CAIDAT`, tài khoản không giới hạn mảng |
  | `GET /v1/document-checklists`, `/{id}` | `KH_XEM`, theo phạm vi khách; mảng Pháp lý không thấy |
  | `POST`, `PATCH /v1/document-checklists` | `HS_SUA` |

- `sinh-viec.ts` dùng chung cho xem trước, chạy tay và job: ghi việc (`mau_cong_viec_id`, `ngay_dau_ky`), checklist,
  phiếu báo cáo nháp nối hai chiều (`bao_cao_id`), hồ sơ chứng từ. Chạy lại không thêm dòng.
- `jobs:daily`: bước `sinh_viec_dinh_ky`, chỉ chạy khi cài đặt `SinhViecTuDong` bật.
- Quyền 44 → 49; tiền tố mã `M`, `LN`, `CT`, `BC`, `HT` trong `code-sequence.ts`.
- Lệnh `seed-he-thong-tk` (`db/he-thong-tk.ts`): 123 tài khoản TT 133, 114 tài khoản TT 99.
- `packages/domain`: thêm `doc_quy_tac_chung_tu` (cài đặt `BoChungTu`).
- `openapi.yaml` và client sinh; `CLAUDE.md`, `docs/runbook-staging.md`.

## Chưa làm / để lại

- Duyệt nhập liệu, khóa sổ (lát d); luồng báo cáo (lát e).
- **Lát d phải chặn**: API công việc hiện tại vẫn cho đóng thẳng việc định kỳ, kể cả việc nhập liệu cần duyệt.
- Seed `mau_tk`; tải file chứng từ lên (lát cổng khách); xóa mẫu việc và mục chứng từ.
- Từ review: `openapi.yaml` chưa ghi min/max cho vài trường số của mẫu và lịch (API vẫn kiểm, trả 400).

## Quyết định phát sinh

1. Danh mục TT 133 / TT 99 là lệnh riêng, không nằm trong `db:seed`: chạy trước `load` sẽ trùng mã và làm ETL dừng.
2. Bật `sinh_ho_so_chung_tu` ở một mẫu thì tự gỡ ở mẫu đang giữ; chỉ mẫu chu kỳ tháng được bật.
3. Việc sinh tự động không ghi `nguoi_giao` (hệ cũ ghi chuỗi "HỆ THỐNG") và không gửi thông báo.
4. Sinh việc đòi tài khoản không giới hạn mảng vì đụng mọi mảng của khách.

## Cách kiểm tra

Cần `pnpm db:up`. Kết quả ngày 2026-12-10 trên nhánh này:

| Lệnh | Kết quả |
| --- | --- |
| `pnpm build`, `typecheck`, `lint`, `format:check` | Xanh |
| `pnpm test` | Chạy chung đỏ `health`, `routes-declared` của API vì hết thời gian chờ; chạy riêng `@dnl/api` 153/153. Các gói khác xanh (web 74, mobile 166, domain 826) |
| `pnpm test:int` | API 599/599, ETL 15/15, chạy với `--maxWorkers=3` và thời gian chờ dài (xem dưới) |

Trên máy dev đang tải nặng, `pnpm test:int` với cấu hình mặc định đỏ vì hook quá 60 giây. Lệnh đã dùng cho API:

```powershell
pnpm --filter @dnl/api exec vitest run --config vitest.int.config.ts --maxWorkers=3 --hookTimeout=600000 --testTimeout=180000
```

Không chạy e2e (không đổi web; mã quyền mới chỉ thêm vào enum, typecheck và test web xanh).

## Sửa theo review PR #44 (2026-12-10)

- Đọc mẫu nhập liệu và tháng bắt đầu từ `sys.cau_hinh_bang_viec.so` theo cả hai dạng khóa: `pmkt_mau`, `pmkt_tu`
  (ETL ở PR #43) và `pmktMau`, `pmktTu` (ETL đang trên `main`).
- Bật cờ sinh chứng từ: lấy khóa `mau_cong_viec.ho_so` trước khóa dòng để hai lệnh đồng thời không deadlock.

Sau sửa: `viec-dinh-ky.int.test.ts` 14/14, typecheck API, lint API, `format:check` xanh; không chạy lại toàn bộ bộ test.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Trước khi bật `SinhViecTuDong` phải tắt trigger sinh việc của hệ cũ, nếu không hai hệ cùng sinh.
- Một lần sinh giữ khóa mã `ops.cong_viec` đến hết transaction: tạo việc tay phải chờ. Chấp nhận ở vài trăm việc một
  tháng.
- Chưa chạy trên dữ liệu ẩn danh từ dữ liệu thật.

## Phiên kế tiếp nên bắt đầu bằng

Merge PR lát c, rồi lát d (duyệt nhập liệu, khóa sổ) hoặc b2. Web của module này chưa có.
