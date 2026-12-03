# ADR-006: e2e chỉ chạy ở CI; staging kiểm bằng smoke test chỉ đọc

- Trạng thái: **Đề xuất** (S6c, chờ chủ dự án duyệt)
- Phiên: S6c

## Bối cảnh
- Handover S5b để mở tiêu chí "e2e xanh trên API thật ở staging": hoặc cho Playwright trỏ vào staging, hoặc kết luận e2e chỉ chạy ở CI.
- `apps/web/e2e/api-server.mjs` **xóa và tạo lại** database `dnl_e2e`, nạp dữ liệu giả, đăng nhập `admin` với mật khẩu cố định công khai trong repo, và các kịch bản **ghi dữ liệu** (tạo báo giá, đơn hàng, người dùng).
- Staging chứa dữ liệu ẩn danh và 5 tài khoản pilot dùng thật bằng mật khẩu riêng.

## Quyết định
1. **e2e Playwright chỉ chạy ở CI** (job `e2e` trong `.github/workflows/ci.yml`) và trên máy dev (`pnpm e2e`), luôn trên database `dnl_e2e` cục bộ. Không thêm cấu hình trỏ Playwright vào URL staging.
2. **Staging kiểm bằng smoke test chỉ đọc** `tools/smoke/staging-smoke.mjs` (`pnpm smoke:staging`): health, readiness, trang đăng nhập, header bảo mật, hạn chứng chỉ, route cần đăng nhập trả 401; tùy chọn đăng nhập bằng tài khoản thử (chỉ tạo một phiên, rồi đăng xuất). Chủ dự án chạy tay sau mỗi lần nâng cấp (runbook mục 11, 14).
3. **Ràng buộc giữ nguyên:** `api-server.mjs` từ chối `TEST_DATABASE_URL` không phải localhost. Không nới kiểm tra này.
4. Không đưa bí mật staging vào CI; smoke chạy từ máy chủ dự án.

## Hệ quả
- Tiêu chí "e2e xanh trên API thật" được đóng ở CI; tiêu chí staging được đóng bằng smoke + duyệt tay kịch bản pilot (handover S5).
- Smoke không kiểm luồng nghiệp vụ trên staging. Nếu cần sau này: viết kịch bản Playwright **chỉ đọc**, dùng tài khoản riêng quyền thấp, và vẫn tách khỏi `api-server.mjs`.
- Lỗi chỉ xảy ra với dữ liệu thật-từ-ẩn-danh sẽ không bị e2e bắt; Sentry (S6c) bù một phần.
