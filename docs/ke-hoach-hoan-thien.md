# Kế hoạch hoàn thiện DNL CRM

Chủ dự án duyệt thứ tự ngày 2026-12-11.

Nguồn:

- File rà soát giao diện `DNL_CRM_Ra_soat_Apps_Script_va_PC_2026-12-11.xlsx` (ngoài repo): 34 mục chức năng, phát hiện F01–F11, kịch bản U01–U12.
- Mã và tài liệu trên `origin/main` tại `b999492` (sau PR #51). Chưa chạy ứng dụng hay test khi lập kế hoạch này.

Tài liệu này chỉ chốt **thứ tự việc**. Mỗi việc vẫn là một phiên riêng, bắt đầu bằng plan mode (`CLAUDE.md`).

## 1. Đính chính file rà soát

| Mục | File rà soát ghi | Thực tế trên `main` |
|---|---|---|
| 02 Bảng việc tháng, duyệt, khóa sổ | Chưa thấy | Đã có (`/work-board`, `/work-board/review`, `/period-locks`). Rất có thể đã rà trên bản cũ chưa có PR #51 |
| 04 Theo dõi nhập liệu PMKT | Chưa thấy luồng | Gửi duyệt, xác nhận, trả lại, khóa sổ đã có. Chưa có góc nhìn Năm / Nhân viên / Phần mềm |
| 21 Báo cáo & phê duyệt | Chưa thấy luồng riêng | API đã xong (PR #50). Web đang làm ở nhánh `s07-m2-g3-web`, chưa commit lúc lập kế hoạch |
| 31 Sao lưu | Chưa thấy giao diện | Staging có `ops/staging/backup-postgres.sh`, timer và `runbook-staging.md` mục 13. Chưa thấy biên bản diễn tập. Không làm màn hình riêng |
| F07 Hydration mismatch | Cần tái kiểm | Dấu hiệu do extension Grammarly. Chỉ mở lỗi nếu còn tái hiện ở Chrome sạch |

### Rà lại mục 02, 04, 14 (2026-12-11)

Bản local đã chuyển sang `main` (`b999492`). Rà bằng cách đọc mã, chưa bấm thử trên trình duyệt.

| Mục | Đã có | Còn thiếu |
|---|---|---|
| 02 Bảng việc tháng | Của tôi / chọn nhân viên / nhóm / toàn công ty, chọn tháng, ma trận khách × việc, tiến độ checklist, việc tồn, việc ở khách người khác, chờ duyệt, điểm tháng | Tìm và lọc trên ma trận (trạng thái, loại khách), lưới gọn, Excel, in |
| 04 Nhập liệu PMKT | Theo tháng: tìm khách, lọc trạng thái và người phụ trách, gửi duyệt, đối chiếu TK, xác nhận, trả lại, khóa / mở khóa | Góc nhìn Năm / Nhân viên / Phần mềm & phân quyền, Excel/PDF |
| 14 Công việc | Lọc đang mở / quá hạn / trạng thái / của tôi; đổi người thực hiện trong form sửa; checklist, duyệt | Trên web: tìm, lọc theo người và khách (API đã có). Cần thêm API: lọc hôm nay / 7 ngày. Chưa có: Kanban, chuyển giao hàng loạt, xuất, email khách |

## 2. Đợt 1: đủ để nhóm dùng hằng ngày (P0)

| # | Việc | Mục rà soát | Xong khi | Cần trước |
|---|---|---|---|---|
| 1.1 | Hoàn tất web Báo cáo & phê duyệt, gồm trang `/duyet-bao-cao/{token}` | 21 | PR merge, e2e xanh | — |
| 1.2 | Tải và xem file thật có kiểm quyền (ADR-003). Hiện file chỉ là link dạng chữ | 05, 13, 21 | U03 đạt. Giữ từng phiên bản tệp. `/security-review` không còn lỗi cao | Đã chọn Cloudflare R2 |
| 1.3 | Màn cài đặt: ngày nghỉ, cột Bảng việc, quy trình duyệt, xem ma trận quyền | 30, 32 | Sửa được trên hệ mới, có nhật ký thay đổi | — |
| 1.4 | Công việc: tìm, lọc theo người và khách (chỉ web); lọc hôm nay / 7 ngày. Bảng việc: tìm, lọc ma trận. Lịch nghĩa vụ: tìm, in | 02, 03, 14 | U01, U02 đạt | 1.3 (ngày nghỉ) |
| 1.5 | Cơ chế xuất Excel dùng chung: Bảng việc, công việc, đơn hàng, công nợ | 02, 10, 14, 25 | Xuất đúng bộ lọc và quyền, tổng khớp màn hình | — |
| 1.6 | Chạy U01–U07 trên staging bằng dữ liệu giả hoặc ẩn danh, gồm diễn tập khôi phục (`runbook-staging.md` mục 13.4) | P0 | Có cột Kết quả và biên bản khôi phục | 1.1–1.5 |

Cần xác minh trong đợt này (chưa kiểm): phiếu thu, QR, nhập nợ cũ, hóa đơn đầu ra theo công nợ (mục 25).

## 3. Đợt 2: CRM và tài chính (P1)

| # | Việc | Mục rà soát | Ghi chú |
|---|---|---|---|
| 2.1 | Gửi email thật (S7-M3 lát a) | 11, 25 | Hiện nhắc nợ không tới khách. Cần chốt Q1, Q4 trong `s07-m3-ke-hoach.md` |
| 2.2 | Gia hạn dịch vụ và chữ ký số: schema, ETL, API, web | 11, 20 | Schema, ETL, API, job nhắc xong ở S18 (`handover/S18.md`); web xong ở S24 (`handover/S24.md`, còn mục cần phiên API) |
| 2.3 | Danh sách hợp đồng trên web | 13 | API đã có |
| 2.4 | Đổi nhãn tab "Gia hạn" thành "Gia hạn thanh toán" | F04 | `apps/web/src/features/cong-no/chung.tsx` |
| 2.5 | Tổng quan điều hành theo vai trò, tìm toàn hệ thống, lọc còn thiếu ở cơ hội / liên hệ / đơn / dự án | 01, 07, 08, 10, 15, F08 | |
| 2.6 | Cổng khách (S7-M2 lát f, h) | — | Theo Q15: link công khai trước, đăng nhập sau |
| 2.7 | WordPress, Zalo, trao đổi với khách (S7-M3) | 22 | Cần V9, V10 |

## 4. Đợt 3: làm sau (P1 thấp, P2)

- KPI và lương: golden test bắt buộc (mục 17–19).
- Đối tác phải trả, sổ thu chi, lãi lỗ: chốt một nguồn phát sinh trước (mục 26, 28, 29, F10).
- Người giới thiệu (`NguoiGioiThieu` 44 dòng), khảo sát, hướng dẫn sử dụng (mục 12, 27, 33).
- Đề xuất nội bộ, bàn giao (mục 16, 24). Xếp thấp hơn file rà soát vì dữ liệu cũ gần như trống (`DeXuat` 3 dòng, `BanGiaoNV`, `BanGiaoKH` 0 dòng).

## 5. Trước khi chuyển hẳn

- Rà các tab cũ chưa được chuyển: đã rà từng tab (S11), **39/78 ETL không đọc** (31 còn phải làm hoặc quyết, 8 đề xuất không chuyển). Xem [`ra-tab-cu.md`](ra-tab-cu.md).
- Đối chiếu số trên dữ liệu đã ẩn danh (bộ C).
- [`runbook-cutover.md`](runbook-cutover.md) (gồm quay lui) đã có bản nháp (S11): còn câu hỏi C1–C12, các mục chưa sẵn sàng B1–B8 và **chưa diễn tập**.
- Xác minh các mục còn treo trong `verification-status.md`.

## 6. Việc của chủ dự án / DNL

- [ ] Rà căn cứ pháp lý 23 đầu việc và bổ sung ngày lễ 2026 (F02). Chưa rà thì không lấy các hạn đó làm chuẩn. Bản rà sơ bộ chờ ký: [`ra-phap-ly-lich-nghia-vu.md`](ra-phap-ly-lich-nghia-vu.md). Chủ dự án báo đã đối chiếu (2026-12-15), chưa ký từng dòng.
- [x] Chọn nơi lưu file: **Cloudflare R2** (2026-12-11, ADR-003).
- [ ] Tạo tài khoản và đăng ký gói R2, tạo bucket private cho staging, tạo khóa truy cập và tự điền vào `.env.staging` (không gửi khóa vào chat).
- [x] Hỏi pháp lý trước khi đưa file khách thật lên R2 (2026-12-15: được phép, theo thỏa thuận với khách). Ghi chú: [`ghi-chu-phap-ly-r2.md`](ghi-chu-phap-ly-r2.md).
- [x] Chốt nhà cung cấp email và cách chặn gửi thử tới khách thật (Q1, Q4 của S7-M3).
