# ADR-005: Chiến lược chuyển dữ liệu và chạy song song

- Trạng thái: **Chấp nhận** (D5, D7, D8, D11 – duyệt 2026-11-27)
- Phiên: S0

## Bối cảnh
- Nguồn dữ liệu là 78 sheet, cấu trúc khớp 100% với `Config.js:SCHEMA` bản 3.16.26. Tổng khoảng 12.300 dòng; lớn nhất là NhatKy 2.711 và HoSoChungTu 1.538 (`input/headers-diff.md`).
- Mã nghiệp vụ dạng tiền tố + số đệm (`KH0001`…). Bộ đếm nằm trong Script Properties `seq_<bảng>` (`Db.js:db_nextIds_`).
- Hệ thống cũ xóa cứng bản ghi. Một số cột chứa JSON:
  - `BaoGia.ChiTiet`, `ThanhToan.DanhSachCN`, `CongViec.Checklist`, `BaoCao.BoHoSo`, `DeXuat.DuLieu`…
- Sheet lưu trữ `*_LT` không thấy trên thanh tab (⚠ có thể bị ẩn hoặc chưa từng tạo).
- Ràng buộc: không dùng dữ liệu khách thật ở dev và staging; pilot dùng dữ liệu ẩn danh + khách thử (D7).

## Quyết định
1. **Nguồn sự thật**:
   - Hệ thống cũ là nguồn chính cho đến khi chuyển hẳn từng module. **Không đồng bộ hai chiều** (D8).
   - Trong pilot, hệ thống mới chạy độc lập trên dữ liệu ẩn danh; nhóm pilot vẫn làm việc thật trên hệ thống cũ.
2. **Quy trình ETL** (`tools/migrate`), chạy idempotent theo `legacy_code`:
   1. **Extract**:
      - Chủ dự án tạo **bản sao** Sheet (File → Make a copy) và tải về `.xlsx`, đặt ngoài repo (`E:\Home_PC\dnl-data\raw\`).
      - Công cụ chỉ đọc file này, **không gọi Google API**.
      - Bộ đếm `seq_*` được xuất riêng (tên khóa và giá trị số, không có bí mật).
   2. **Anonymize** (cho dev và staging):
      - thay tên người, tên doanh nghiệp, SĐT, email, MST, CCCD, địa chỉ, số tài khoản bằng giá trị giả, giữ định dạng và tính duy nhất (cùng giá trị gốc thì ra cùng giá trị giả);
      - xóa nội dung `TaiKhoanKH.MatKhau`, token, `KH_Token`, `MatKhauHash`/`Salt` (thay bằng hash của mật khẩu test).
      - Bản ẩn danh mới được đưa vào phiên Claude Code.
   3. **Staging tables**: nạp nguyên văn dạng text vào `staging.<sheet>`.
   4. **Transform**:
      - theo `docs/migration-mapping.md` (S3);
      - chuẩn hóa ngày `yyyy-MM-dd`, số tiền về `numeric(18,0)`;
      - giữ số 0 đầu ở MST, CCCD, SĐT;
      - tách JSON ra bảng con;
      - ghép quan hệ theo mã cũ; dòng mồ côi ghi vào `migration_issue`.
   5. **Load**: trong transaction, upsert theo `legacy_code`. Sequence mới khởi tạo bằng max(`seq_*`, max mã hiện có) + 1.
   6. **Verify**:
      - số dòng từng bảng;
      - tổng tiền `CongNo`, `ThanhToan`, `DonHang` theo kỳ và khách;
      - FK;
      - so khớp từng trường trên mẫu 1%;
      - với cùng một user, tập khách nhìn thấy ở hệ thống cũ (`scopeCustomers_`) và hệ thống mới phải giống nhau;
      - với module tiền: golden test các hàm `Billing.js`/`Finance.js` đã port.
3. **Thứ tự theo module**:
   - pilot (D5): người dùng, quyền, cài đặt, danh mục dịch vụ, liên hệ, cơ hội (+ hoạt động), khách hàng (+ liên hệ, dịch vụ), báo giá, hợp đồng, đơn hàng (+ chi tiết), thanh toán, dự án, công việc, mẫu dự án;
   - sau đó theo P7.
4. **Chuyển hẳn từng module**: dữ liệu nhỏ nên mỗi lần chuyển hẳn là
   1. sao lưu bản sao Sheet và mã nguồn;
   2. khóa quyền ghi của module ở hệ thống cũ qua `CH_PhanQuyen`;
   3. xuất dữ liệu và chạy **lại toàn bộ ETL** (vài phút);
   4. verify PASS;
   5. mở module ở hệ thống mới.

   Không cần cơ chế delta phức tạp.
5. **Rollback**:
   - trong 72 giờ sau khi chuyển hẳn, mở lại quyền ghi ở hệ thống cũ;
   - xuất dữ liệu phát sinh ở hệ thống mới ra CSV (`migrate export-since`) để nhập lại bằng tay;
   - diễn tập ít nhất một lần trước mỗi lần chuyển hẳn.
6. **Truy cập Sheet cho các phiên** (D11):
   - đã đọc tên tab, tiêu đề, số dòng;
   - được phép xuất nội dung **các bảng cấu hình** `CH_*` (không phải dữ liệu khách) để xác minh V6 và V7;
   - mọi dữ liệu khác chỉ đi qua bản ẩn danh.

## Hệ quả
- Có thể diễn tập nhiều lần với chi phí thấp; quy trình chuyển hẳn đơn giản và dễ kiểm chứng.
- Chủ dự án phải tự làm bước export (bản sao + tải `.xlsx`); Claude không chạm vào Sheet thật.
- Cần làm rõ các sheet `*_LT` trước P2: nếu tồn tại, extract gộp vào bảng chính với cờ `archived_at`.

## Mở
- ⚠ Sheet `*_LT` ẩn hay không tồn tại (câu hỏi mở số 3).
- ⚠ V7: nội dung các bảng cấu hình còn lại (V6 đã xong).
