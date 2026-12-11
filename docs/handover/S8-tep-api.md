# S8 – API tải và xem file (2026-12-11, model Sonnet 5.5, effort medium)

## Mục tiêu

Việc 1.2 của `docs/ke-hoach-hoan-thien.md`, phần API: tải và xem file thật có kiểm quyền (ADR-003) trên
Cloudflare R2, cho chứng từ theo kỳ, file báo cáo thuế và bản ký hợp đồng.

## Đã làm

- Route `/v1/files`, `/v1/files/{id}:complete`, `/v1/files/{id}/download-url` (`apps/api/src/tep`).
- Bảng `sys.file` (migration `0013_file.sql`); quy tắc đuôi, cỡ, tham chiếu trong
  `packages/domain/src/tep.ts`.
- Trường link nhận `tep:<id>`: `link_file` (chứng từ), mọi trường file của báo cáo, `link_ban_ky` (hợp đồng).
  Link Drive cũ giữ nguyên.
- Người tải lên một file đang nằm trong `file_dinh_kem` được tính là người sửa file, nên không tự duyệt phiếu
  đó (`bao-cao/nguoi-tham-gia.ts`).
- Che chữ ký presigned URL trước khi gửi Sentry (`an-du-lieu.ts`).
- Hợp đồng API và client sinh lại; env `FILE_S3_*`; S3 giả trong `compose.yaml` và CI; lệnh `check-storage`;
  runbook mục 16; ADR-003 (gồm bản chốt R2 lấy từ nhánh `s08-ke-hoach-hoan-thien`) và mục bổ sung.

## Chưa làm / để lại

- **Web** (phiên sau). Cần: nút tải file (khai báo → `PUT` → `:complete` → đặt `tep:` vào trường), hiển thị
  `tep:` thành tên file bấm được (hiện web coi trường link là chữ, ô chứng từ có thể từ chối dòng `tep:`),
  và danh sách phiên bản.
- Khách xem file trên trang công khai `/duyet-bao-cao/{token}` và trong cổng khách (lát f). Khách vẫn chỉ thấy
  số file.
- Proxy cho file Drive cũ, zip tải về (ADR-003).
- File của công việc, công nợ, đơn hàng, yêu cầu gia hạn vẫn là link chữ.
- Dọn file khai báo mà không tải xong (`cho_tai`).
- CORS của S3 giả cho trình duyệt: phiên web kiểm khi chạy e2e tải file.

## Quyết định phát sinh

ADR-003 "Bổ sung S8": tham chiếu `tep:<id>` trong trường link; ngoài phạm vi trả 404 kể cả id nằm trong body;
đuôi và cỡ theo hệ cũ (20 MB); không xóa, không ghi đè; R2 không có versioning.

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test
```

```powershell
pnpm test:int
```

Muốn chạy API dev có tải file: chép các dòng `FILE_S3_*` từ `.env.example` vào `.env`.

Kết quả trên máy ngày 2026-12-11: lint, format:check, typecheck và test đơn vị xanh (domain 873, api 153,
migrate 341, web 101, mobile 166). `test:int`: lần chạy mặc định có 7 file API hỏng vì hết giờ khởi tạo
(`Hook timed out in 60000ms`, máy chậm khi 22 file chạy song song); chạy lại với `--maxWorkers=3
--hookTimeout=300000` đạt 657/658, test hỏng duy nhất là một ca viết sai đã bỏ, chạy lại `files` và `bao-cao`
đạt 33/33; ETL 16/16. Chưa chạy `pnpm build` cho web và `pnpm e2e` trên máy (web không đổi); CI chạy đủ.
`/security-review` (rà tĩnh bằng agent độc lập): không có lỗi mức cao hay trung bình.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **Chưa chạy với R2 thật** (chưa có bucket). Sau khi điền khóa trên staging, chạy `check-storage`
   (runbook mục 16); bảy dòng phải `ĐẠT`. S3 giả không chứng minh được R2 cư xử giống hệt.
2. **Không quét mã độc, không kiểm nội dung đúng định dạng.** Đuôi `xlsm` (có macro) và file nén được nhận như
   hệ cũ. Có cần chặn không?
3. **Pháp lý** (Nghị định 13/2023) trước khi đưa file khách thật lên R2.
4. Sao lưu database không gồm file trên R2. Production nên bật bucket lock cho `khach_hang/` (bạn quyết).
5. Không giới hạn số file hay tổng dung lượng mỗi người; chỉ nhân viên gọi được và mỗi lần tải có nhật ký.

## Phiên kế tiếp nên bắt đầu bằng

Merge PR này; tạo bucket staging và chạy `check-storage`. Sau đó phiên web cho tải và xem file (U03).
