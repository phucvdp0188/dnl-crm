# ADR-002: Hosting, môi trường và sao lưu

- Trạng thái: **Chấp nhận** (D2, D15 – duyệt 2026-11-27)
- Phiên: S0

## Bối cảnh
- Chủ dự án xác nhận: hiện **chưa có quy định nội bộ hoặc hợp đồng nào bắt buộc lưu dữ liệu tại Việt Nam**.
- Dữ liệu nhỏ (khoảng 12.300 dòng), số người dùng ít (18). Ngân sách hạ tầng dự kiến vài chục USD/tháng.
- Dữ liệu có thông tin cá nhân và tài chính của khách (MST, CCCD, SĐT, công nợ).

## Quyết định
- **Vùng**: Singapore, hoặc nhà cung cấp có trung tâm dữ liệu tại VN nếu giá tương đương. Chọn nhà cung cấp cụ thể ở S1.
- **Môi trường**:
  | Môi trường | Dữ liệu | Hạ tầng |
  |---|---|---|
  | dev | dữ liệu giả (faker) | Docker Compose trên máy |
  | staging | dữ liệu **ẩn danh** + khách thử (ADR-005) | 1 VM nhỏ (Docker Compose: api, web, postgres, redis) |
  | production | dữ liệu thật, chỉ sau khi chuyển hẳn từng module | 1 VM 2 vCPU / 4 GB, Postgres managed nếu ngân sách cho phép |
- **Sao lưu production**:
  - Nếu dùng Postgres managed: bật PITR.
  - Luôn có `pg_dump` hằng ngày, mã hóa, đẩy sang object storage ở **vùng khác**.
  - Giữ 30 bản hằng ngày và 12 bản hằng tháng.
  - Thử khôi phục mỗi tháng, ghi biên bản.
- **Bí mật**: biến môi trường cấp từ secret manager của nhà cung cấp (hoặc file `.env` mã hóa bằng SOPS nếu chỉ có VM). Không commit vào git.
- **Theo dõi**: Sentry (web, api, mobile), uptime check, log tập trung ở mức đơn giản.
- **Bảo vệ dữ liệu cá nhân**: khi duyệt ADR này tham chiếu Nghị định 13/2023; từ 01/01/2026 áp dụng Luật 91/2025/QH15 và Nghị định 356/2025/NĐ-CP, có nghĩa vụ bắt buộc (xem `docs/ghi-chu-phap-ly-r2.md`). Tối thiểu:
  - mã hóa đường truyền (TLS) và bản sao lưu;
  - ghi nhật ký truy cập dữ liệu nhạy cảm;
  - phân quyền tối thiểu;
  - không đưa dữ liệu thật vào dev hoặc staging.

## Hệ quả
- Nếu sau này có yêu cầu lưu dữ liệu tại VN, có thể chuyển sang nhà cung cấp trong nước bằng cách khôi phục bản dump. Kiến trúc container không phụ thuộc nhà cung cấp.
- Một VM là một điểm lỗi duy nhất; chấp nhận được ở quy mô hiện tại nhờ có backup và quy trình khôi phục đã thử.

## Mở
- Nhà cung cấp cụ thể và chi phí thực tế: chốt ở S1.
- Tài khoản Apple Developer và Google Play: mở trước P6-B.
