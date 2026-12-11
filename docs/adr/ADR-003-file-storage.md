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
  - Dữ liệu nằm ở nhà cung cấp nước ngoài: cần ý kiến pháp lý (Nghị định 13/2023) trước khi đưa file khách thật lên. Staging chỉ dùng file giả.
  - R2 có thể không hỗ trợ versioning kiểu S3 như mục Quyết định yêu cầu (⚠ chưa kiểm). Phiên cài đặt kiểm tra; nếu không có thì giữ phiên bản bằng khóa mới cho mỗi lần tải, không ghi đè.
