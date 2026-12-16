# ADR-003: Lưu trữ file

- Trạng thái: **Chấp nhận** (D3 – duyệt 2026-11-27)
- Phiên: S0

## Bối cảnh
- Hệ thống cũ lưu chứng từ, hợp đồng, PDF báo giá, file khách tải lên trong Google Drive:
  - thư mục gốc `CRM_ChungTu` và thư mục riêng cho từng khách (`Business.js:root_folder_`, `kh_folder_`);
  - thư mục riêng tư `PRIV_FOLDER_ID`, thư mục sao lưu `CRM_SaoLuu`.
- Link file được ghi vào các cột kiểu `f` (`LinkFile`, `FileDinhKem`, `LinkChungTu`…). Ví dụ: HoSoChungTu có 1.538 dòng.
- Chia sẻ theo cài đặt `ChiaSeFile` (`Business.js:share_`; mặc định `hanche` = kế thừa quyền thư mục).
- Riêng file zip luôn chia sẻ công khai theo link (`Hoso.js:221`, `Reports.js:478`) và bị xóa sau 2 ngày (`Health.js:fs_zipCleanup_`).
- Dung lượng Drive thực tế: ⚠ chưa xác minh (V12).

## Quyết định
- **File cũ giữ nguyên trên Drive** trong giai đoạn pilot và các module đầu.
  - Bảng `file` trong DB lưu `storage = 'gdrive'` + `drive_file_id` (tách từ URL cũ lúc chuyển dữ liệu).
  - API cấp quyền truy cập qua **proxy có kiểm tra quyền**: backend dùng service account có quyền đọc thư mục gốc rồi stream file. Không phát link Drive công khai.
- **File mới** lưu vào object storage S3-compatible (ví dụ Cloudflare R2, Backblaze B2 hoặc MinIO tự host):
  - upload và download bằng presigned URL ngắn hạn (≤ 15 phút) do API cấp sau khi kiểm tra quyền;
  - bucket để private, bật versioning;
  - đặt tên khóa theo `khach_hang/<uuid>/<loai>/<uuid>.<ext>`, không dùng tên khách làm khóa.
- **Zip tải về**: tạo theo yêu cầu, lưu tạm tối đa 24 giờ, chỉ tải được qua presigned URL. Bỏ hẳn cách chia sẻ công khai theo link.
- **Chuyển file Drive sang storage mới**: để P7, có thể làm sau. Script chạy theo lô, ghi checksum, file Drive gốc giữ đến hết thời hạn rollback.

## Hệ quả
- Pilot không phụ thuộc vào việc chuyển hàng nghìn file.
- Backend cần một service account Google có quyền đọc Drive (chỉ đọc). Cần chủ Drive cấp quyền, nằm trong việc chuẩn bị S3/P2.
- Có hai nơi lưu file trong một thời gian; bảng `file` che đi khác biệt này.

## Mở
- ⚠ V12: dung lượng Drive, số file, chế độ `ChiaSeFile` thực tế.
- ~~Nhà cung cấp object storage~~: **Cloudflare R2**, kho loại Standard (chủ dự án chốt 2026-12-11).
  - Dữ liệu nằm ở nhà cung cấp nước ngoài: cần ý kiến pháp lý (Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP, thay Nghị định 13/2023 từ 01/01/2026; câu hỏi ở `docs/ghi-chu-phap-ly-r2.md`) trước khi đưa file khách thật lên. Staging chỉ dùng file giả.
  - ~~R2 có hỗ trợ versioning không~~: **không** (tài liệu R2 ghi `Get/PutBucketVersioning` chưa cài; kiểm 2026-12-11). Giữ phiên bản bằng khóa mới cho mỗi lần tải, không ghi đè.

## Bổ sung S8 (2026-12-11): file mới, phần API

Mã: `apps/api/src/tep`; quy tắc thuần trong `packages/domain/src/tep.ts`; bảng `sys.file` (migration 0013).

- **Luồng**: `POST /v1/files` (kiểm quyền, trả URL `PUT` 10 phút) → client `PUT` thẳng lên kho →
  `:complete` (máy chủ `HEAD` đối chiếu cỡ, loại) → đặt `tep:<id>` vào trường link của bản ghi. Xem qua
  `GET /v1/files/{id}/download-url` (URL 5 phút, ghi `audit_log`).
- **Tham chiếu `tep:<id>`** nằm chung trường với link Drive cũ, nên quy tắc sẵn có (bắt buộc file, trạng thái
  được sửa, người góp tay không duyệt, lịch sử phiếu) không đổi. Chỉ nhận file đã tải xong của đúng bản ghi.
  Nhận ở `link_file` (chứng từ), mọi trường file của báo cáo, `link_ban_ky` (hợp đồng).
- **Quyền** theo bản ghi đích, kiểm lại mỗi lần cấp URL: chứng từ `KH_XEM`/`HS_SUA`, báo cáo
  `KH_XEM`/`BC_LAP`, hợp đồng `HD_XEM`/`HD_SUA`; phạm vi khách và mảng như bản ghi. Ngoài phạm vi trả 404,
  kể cả khi id nằm trong body. Chỉ nhân viên.
- **Chữ ký URL `PUT`** gồm `content-length`, `content-type`, `content-disposition`, `if-none-match: *`: không
  gửi được nội dung khác cỡ đã khai, không ghi đè được. Loại nội dung suy từ đuôi file.
- **Đuôi và cỡ** theo hệ cũ (`AppHoso.html:ACCEPT`, `MAXB`): tài liệu, bảng tính, XML, file nén, ảnh;
  không `svg`, `html`; tối đa 20 MB. Nội dung file **không** được quét mã độc hay kiểm đúng định dạng.
- **Không xóa**: app không có thao tác xóa object hay dòng `sys.file`. Bỏ `tep:` khỏi bản ghi thì file vẫn
  còn trong danh sách phiên bản. File khai báo mà không tải xong ở lại trạng thái `cho_tai`.
- **Dev, CI**: S3 giả `versity/versitygw` trong `compose.yaml` (MinIO không còn image công khai). R2 thật kiểm
  bằng `node dist/cli.js check-storage` (runbook mục 16).

## Bổ sung S37 (2026-12-16): tệp công việc, dự án

- Loại đối tượng thêm `cong_viec`, `du_an`. Quyền: công việc xem `KH_XEM`, tải lên `CV_SUA`; dự án `DA_XEM` cho cả hai
  (ai mở được dự án thì gửi file trong trao đổi, như hệ cũ). Phạm vi theo đúng quy tắc đọc bản ghi.
- `tep:<id>` nhận ở `file_dinh_kem` của công việc và của bình luận công việc, dự án.
