# Đối chiếu tiêu đề Google Sheet với `Config.js:SCHEMA`

- Ngày đọc: 2026-11-27. Sheet: "DNL-CRM-v3.16.26" (ID nằm trong link gốc, không ghi lại ở đây).
- Phạm vi đã đọc: **chỉ** tên tab, dòng 1 (tiêu đề) và số dòng có giá trị ở cột A của mỗi tab, lấy qua endpoint gviz chỉ đọc. Không đọc dòng dữ liệu nào.
- File gốc: `headers.csv` (cùng thư mục).

## Kết quả
| Hạng mục | Kết quả |
|---|---|
| Số tab đang hiện | 78 |
| Số bảng trong SCHEMA | 78 |
| Có trong SCHEMA nhưng không có tab | không có |
| Có tab nhưng không có trong SCHEMA | không có |
| Cột thiếu hoặc thừa so với SCHEMA | **không có** (khớp 100%) |
| Bảng có thứ tự cột khác SCHEMA | BaoGia, PMKT_ThongTin, CongViec, KhachHang, HopDong, CH_DichVu, CH_MauDuAn (cột được thêm lúc chạy nên nằm cuối; không ảnh hưởng vì `Db.js` ánh xạ theo tên cột) |
| Tổng số dòng dữ liệu | khoảng 12.303 |

## Số dòng các bảng lớn nhất
NhatKy 2.711 · HoSoChungTu 1.538 · CongViec 1.075 · ThanhToan 747 · ZaloLog 667 · ThongBao 655 · ChiTietDon 536 · BaoCao_LichSu 528 · CongNo 500 · DonHang 409 · CoHoi_HoatDong 295 · ChuKySo 241 · CH_HeThongTK 237 · DuAn_TraoDoi 219 · CH_DanhMuc 191 · KhachHang 151 · BaoCao 150 · DichVuCoHan 139 · LienHe 131 · KH_DichVu 112 · BaoGia 109.
Người dùng: NguoiDung 18. Cơ hội: CoHoi 86. Dự án: DuAn 85. Hợp đồng: HopDong 66.

## Ý nghĩa cho kế hoạch
- **V4 đã xác minh**: cấu trúc thật trùng với code bản 3.16.26, nên lấy `SCHEMA` làm nguồn để viết migration-mapping là được.
- **V5 đã xác minh**: dữ liệu nhỏ (khoảng 12 nghìn dòng, 151 khách, 18 người dùng). Một lần chuyển dữ liệu đầy đủ chỉ mất vài phút, nên có thể diễn tập nhiều lần và không cần cơ chế đồng bộ phức tạp.
- **Chưa xác minh**:
  - Các sheet lưu trữ `*_LT` (CongViec_LT, CongNo_LT, NhatKy_LT…) không hiện trên thanh tab: có thể chưa từng tạo, hoặc đang bị ẩn. Cần kiểm tra trước khi chuyển dữ liệu.
  - Số dòng đếm theo cột A, nên dòng có cột A trống sẽ không được tính.
  - Hàng tiêu đề không cho biết định dạng ô (text/number), nên việc giữ số 0 đầu (MST, CCCD, SĐT) phải kiểm tra trong S3.
- Ma trận CH_PhanQuyen (48 dòng) và các bảng CH_* mới chỉ được đếm số dòng, **chưa đọc nội dung** (V6, V7 vẫn mở).
