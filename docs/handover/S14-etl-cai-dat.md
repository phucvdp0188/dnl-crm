# S14 – ETL không chép bí mật, không tự bật job (2026-12-11, model Sonnet 5.5)

## Mục tiêu

Sửa B5, B6 của `docs/runbook-cutover.md`: ETL chép bí mật trong cài đặt cũ vào `sys.cai_dat`, và có thể bật sẵn job
nhắc nợ, rủi ro nợ.

## Đã làm (kèm đường dẫn file / PR)

- `tools/migrate/src/mapping/cai-dat.ts`: danh sách cho phép, che giá trị, công tắc job.
- `extract`, `anonymize`, `load --nguon`: dòng cài đặt ngoài danh sách chỉ còn `Ten=`. `transform` bỏ dòng, không ghi
  giá trị vào issue, ép `bat: false` cho `NhacNo_CauHinh`, `RuiRoNo_CauHinh`.
- `load`: xóa hẳn dòng `sys.cai_dat` do bản ETL cũ nạp mà khóa ngoài danh sách. `verify`: mục mới `cai_dat`.
- `fake`: thêm bí mật giả và hai công tắc đang bật.
- Tài liệu: `migration-mapping.md` mục 4.3, 7; `runbook-cutover.md`; `runbook-staging.md` mục 7.5; `ra-tab-cu.md`;
  `verification-status.md` V7.

## Chưa làm / để lại (lý do)

- Không kiểm, không sửa staging: người vận hành làm theo `runbook-staging.md` mục 7.5.
- `load` chọn module (B2) và `export-since` (B3) vẫn chưa có.
- Dòng `CLAUDE.md` mô tả `verify` chưa nêu mục cài đặt (ngoài phạm vi phiên).

## Quyết định phát sinh (→ ADR nào)

C10 chốt khi duyệt kế hoạch: chỉ chuyển danh sách cho phép, khóa lạ mặc định không chuyển. Không có ADR mới.

## Cách kiểm tra (lệnh chạy, kết quả mong đợi)

```powershell
pnpm turbo run test typecheck --filter=@dnl/migrate
```

```powershell
pnpm db:up
```

```powershell
pnpm turbo run test:int --filter=@dnl/migrate
```

Kết quả ngày 2026-12-11 (máy dev, Node 26; CI chạy Node 22):

- Unit 356 test đạt; typecheck, ESLint, Prettier đạt.
- Integration: lần chạy đầy đủ 18/19 đạt, một test mới viết sai (đối soát với thư mục nguồn khác); sửa test rồi chạy
  lại riêng nhóm đó: 3/3 đạt. Không chạy lại cả 19 sau khi sửa.
- Chuỗi CLI `fake` (40 khách) → `extract` → `anonymize` → `transform` → `load` → `verify --mau 100` trên database tạm
  (đã xóa): PASS; không còn bí mật giả trong ba thư mục ra; hai cấu hình có `"bat": false`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Hệ mới đọc thêm khóa của hệ cũ mà quên thêm vào danh sách thì dữ liệu chuyển sang thiếu khóa đó. Không có test bắt
  việc này (danh sách nằm ngoài `apps/api`).
- Thông tin công ty (tài khoản ngân hàng, người đại diện) vẫn đi vào bộ ẩn danh: không phải bí mật, in trên chứng từ.
- Staging đã nạp bằng bản cũ thì bí mật còn trong database **và các bản sao lưu**; nếu nguồn là export thật, nên đổi
  khóa website trên hệ cũ.

## Phiên kế tiếp nên bắt đầu bằng

Hỏi người vận hành đã làm `runbook-staging.md` mục 7.5 chưa.
