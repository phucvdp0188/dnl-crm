# Khác hệ cũ có chủ đích (golden bộ A, S7-M2)

Chỉ chủ dự án được thêm hoặc bỏ dòng (`docs/golden-test-viec-dinh-ky.md` mục 6). Các dòng dưới đây **đề xuất trong PR lát a**;
merge PR là duyệt. Test `viec-dinh-ky.golden.test.ts` so danh sách này với danh sách trong mã.

| id vector | Hàm | Số cũ | Số mới | Quyết định | Ngày duyệt |
| --- | --- | --- | --- | --- | --- |
| `G1-13` | `tpl_period_` | Ngày lễ lưu kèm giờ (`2026-12-21 00:00:00`) không được nhận: hạn `2026-12-21` | Nhận là ngày lễ: hạn `2026-12-22` | `doc_ngay_le` có từ S4; chính hệ cũ cũng nhận ở đường lịch nghĩa vụ (`lich_holidays_`) | chờ PR |
| `G15-G6` | `bv_onStatus_` | Người duyệt bấm Hoàn thành việc nhập liệu chưa đối chiếu tài khoản: xác nhận luôn | Chặn `chua_doi_chieu`: xác nhận trực tiếp cũng phải đối chiếu đủ; việc đã Chờ duyệt thì phải dùng Xác nhận (tick mục kiểm tra) | Rà lát d (2026-12-10) | chờ PR lát d |
| `G15-X9` | `bv_review_` | Xác nhận trên Bảng việc kéo phiếu **phải nộp cơ quan** sang Hoàn tất | Chặn; hoàn tất trên luồng Báo cáo, việc tự đóng | Q8 | chờ PR |
| `G15-X10` | `bv_review_` | Xác nhận việc kéo phiếu **Nháp** (không nộp cơ quan, không khách duyệt) sang Hoàn tất | Chặn: phiếu đang ở bước "Nháp", hoàn tất phiếu trên luồng Báo cáo trước | Điểm kiểm soát 1 (2026-12-10) | chờ PR lát d |
| `G18-01` | `bc_rule_` | Loại báo cáo không có dòng cấu hình: khách duyệt, nộp cơ quan, chờ chấp nhận, bắt buộc file | Chỉ trưởng nhóm duyệt; ETL sinh dòng tường minh theo mặc định cũ cho loại đang có dữ liệu | Q7 (chốt tạm) | chờ PR |
| `G18-05` | `bc_rule_` | Chỉ có dòng cho tình trạng phát sinh khác: như không có dòng | Như `G18-01` | Q7 (chốt tạm) | chờ PR |
| `G19-S5` | `bc_submit_` | Gửi lại phiếu Trả về vẫn ghi lịch sử "Gửi duyệt": mã cũ đọc trạng thái sau khi `db_update_` đã ghi đè đối tượng cache | Ghi `gui_lai` đúng ý mã ("Gửi lại sau bổ sung"); không ảnh hưởng điểm | Port theo ý mã | chờ PR |

Ba điểm kiểm soát chủ dự án chốt 2026-12-10 (lát d) và điểm D thêm khi rà plan cùng ngày, mỗi điểm một dòng; vector bộ A chỉ đổi ở
`G15-X10` (điểm 1) và `G15-G6` (điểm D), điểm 2 và 3 không có vector nào đổi kết quả nên kiểm bằng unit test `viec-dinh-ky.test.ts` ("điểm kiểm soát 2026-12-10") và test tích hợp `bang-viec.int.test.ts`:

| Điểm | Hàm cũ | Hệ cũ | Hệ mới | Ngày duyệt |
| --- | --- | --- | --- | --- |
| 1. Không đóng phiếu dở dang | `bv_review_`, `bv_onStatus_` | Xác nhận việc (kể cả người duyệt bấm Hoàn thành) kéo phiếu ở mọi trạng thái (trừ Q8) sang Hoàn tất | Chỉ phiếu chờ trưởng nhóm duyệt, không còn bước sau, người xác nhận khác người lập và có `BC_DUYET1`; còn lại chặn (`phieu_khi_dong_viec`) | 2026-12-10 |
| 2. Không tự duyệt, so cả người đã làm | `bv_canReview_` | Chỉ so người thực hiện hiện tại | So thêm người đã gửi duyệt, đã tick bước, đã tick đối chiếu, và mọi người từng là người thực hiện (nhật ký kiểm toán, kể cả người chỉ được giao rồi đổi; chờ chủ dự án xác nhận mức chặt) (`nguoi_da_lam_viec`); trả lại vẫn được | 2026-12-10 |
| D. Không đi tắt quanh Xác nhận | `bv_onStatus_` | Người duyệt bấm Hoàn thành thì xác nhận luôn, không mục kiểm tra, không đối chiếu, kể cả việc đang Chờ duyệt | Đòi checklist xong và đối chiếu đủ; việc đang Chờ duyệt thì phải dùng Xác nhận; Xác nhận cũng xét lại checklist, đối chiếu (vector `G15-G6`) | 2026-12-10 |
| D2. Rời Chờ duyệt chỉ qua Xác nhận / Trả lại | `bv_onStatus_`, `task_save_` | Việc Chờ duyệt đổi sang Đang làm, Hủy… tự do (rồi Hoàn thành thẳng) | Việc cần xác nhận đang Chờ duyệt: đổi trạng thái thường bị chặn (`kiem_roi_cho_duyet`, mã `viec_dang_cho_duyet`); chờ chủ dự án quyết có cho người làm rút lại hoặc Hủy | 2026-12-10 |
| 3. Hai cấp hai người | `bc_approve_`, `bc_actions_` | Một người có đủ quyền duyệt được cả cấp 1 và cấp 2 | Người duyệt cấp 1 không duyệt cấp 2, không ngoại lệ (`duoc_duyet_cap_2`) | 2026-12-10 |

Khác biệt không làm đổi số nên không có vector riêng:

- Khách không còn thấy `lich_su_duyet`, `so_lan_tra_lai`, `nguoi_duyet`, `doi_chieu_tk`, `mau_cong_viec_id` của công việc (chặt hơn,
  ADR-009).
- Lịch sử báo cáo dùng enum thay chuỗi (Q9); vector `G12-*` vẫn khớp.
- Quyền duyệt, khóa sổ, mở khóa lấy từ mã `BV_*` thay vì tên vai trò (Q13); ma trận mặc định cho đúng kết quả cũ.
