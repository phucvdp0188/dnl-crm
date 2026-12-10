# Khác hệ cũ có chủ đích (golden bộ A, S7-M2)

Chỉ chủ dự án được thêm hoặc bỏ dòng (`docs/golden-test-viec-dinh-ky.md` mục 6). Các dòng dưới đây **đề xuất trong PR lát a**;
merge PR là duyệt. Test `viec-dinh-ky.golden.test.ts` so danh sách này với danh sách trong mã.

| id vector | Hàm | Số cũ | Số mới | Quyết định | Ngày duyệt |
| --- | --- | --- | --- | --- | --- |
| `G1-13` | `tpl_period_` | Ngày lễ lưu kèm giờ (`2026-12-21 00:00:00`) không được nhận: hạn `2026-12-21` | Nhận là ngày lễ: hạn `2026-12-22` | `doc_ngay_le` có từ S4; chính hệ cũ cũng nhận ở đường lịch nghĩa vụ (`lich_holidays_`) | chờ PR |
| `G15-X9` | `bv_review_` | Xác nhận trên Bảng việc kéo phiếu **phải nộp cơ quan** sang Hoàn tất | Chặn; hoàn tất trên luồng Báo cáo, việc tự đóng | Q8 | chờ PR |
| `G18-01` | `bc_rule_` | Loại báo cáo không có dòng cấu hình: khách duyệt, nộp cơ quan, chờ chấp nhận, bắt buộc file | Chỉ trưởng nhóm duyệt; ETL sinh dòng tường minh theo mặc định cũ cho loại đang có dữ liệu | Q7 (chốt tạm) | chờ PR |
| `G18-05` | `bc_rule_` | Chỉ có dòng cho tình trạng phát sinh khác: như không có dòng | Như `G18-01` | Q7 (chốt tạm) | chờ PR |
| `G19-S5` | `bc_submit_` | Gửi lại phiếu Trả về vẫn ghi lịch sử "Gửi duyệt": mã cũ đọc trạng thái sau khi `db_update_` đã ghi đè đối tượng cache | Ghi `gui_lai` đúng ý mã ("Gửi lại sau bổ sung"); không ảnh hưởng điểm | Port theo ý mã | chờ PR |

Khác biệt không làm đổi số nên không có vector riêng:

- Khách không còn thấy `lich_su_duyet`, `so_lan_tra_lai`, `nguoi_duyet`, `doi_chieu_tk`, `mau_cong_viec_id` của công việc (chặt hơn,
  ADR-009).
- Lịch sử báo cáo dùng enum thay chuỗi (Q9); vector `G12-*` vẫn khớp.
- Quyền duyệt, khóa sổ, mở khóa lấy từ mã `BV_*` thay vì tên vai trò (Q13); ma trận mặc định cho đúng kết quả cũ.
