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

## Bổ sung S3 (2026-11-28)

Mã: `tools/migrate`, schema `apps/api/src/db/schema/{crm,sales,fin,ops,mig}.ts`, migration `0002_pilot_schema`, `0003_fk_deferrable`. Ánh xạ cột: `docs/migration-mapping.md` (bảng cột sinh từ `tools/migrate/src/mapping/spec.ts`).

Chủ dự án chốt:
- **Enum** lưu mã không dấu (`tu_van`, `dang_hop_tac`, `vat_10`), cột `text` + CHECK; bảng mã ↔ nhãn ở `packages/domain/src/enum-nghiep-vu.ts`.
- **Ẩn danh văn bản tự do** của dữ liệu khách (ghi chú, nội dung hoạt động, mô tả, tiêu đề việc…): thay toàn bộ bằng câu giả.
- **Mồ côi**: quan hệ bắt buộc (dòng con mất cha) → bỏ dòng, lỗi, verify FAIL; quan hệ tùy chọn → `null`, cảnh báo.

Quyết định kỹ thuật:
- **Khóa tất định**: `id = uuidv5("<schema.bang>:<mã cũ>")` khi tạo mới; mã đã có trong DB với id khác thì giữ id cũ. Nhờ đó transform chạy không cần DB và nạp lại ra cùng khóa.
- **Idempotent**: upsert theo `code` với điều kiện `row(cột) is distinct from row(mới)`, nên chạy lại không tăng `version`, không đổi `updated_at`. Bảng con upsert theo `(cha, stt)`.
- **Sổ nạp `mig.load_ledger`**: dòng ETL từng nạp mà export sau không còn thì xóa mềm; dòng tạo trên hệ mới không bị đụng. Nạp lại dòng đã xóa mềm thì sống lại.
- **FK `DEFERRABLE INITIALLY IMMEDIATE`** (migration tay `0003`) cho mọi FK của bảng nghiệp vụ, để nạp một lượt dù có vòng CoHoi ↔ DonHang ↔ DuAn. Drizzle không theo dõi thuộc tính này: test `pilot-schema.int.test.ts` báo nếu migration sau làm mất.
- **Staging**: `staging.<Sheet>` (cột text) được tạo lại mỗi lần `load --nguon`, chỉ để đối soát bằng SQL; transform làm trên file.
- **Bảo vệ dữ liệu**: thư mục dữ liệu phải ngoài repo; `transform`/`load` từ chối nguồn `raw` (chưa ẩn danh) nếu không có `--cho-phep-du-lieu-that`.
- **Người dùng**: nạp lại không ghi đè mật khẩu đã băm lại `argon2id` trên hệ mới. `users.deleted_at` khác null thì không đăng nhập được (`ActorLoader`). `users.khach_hang_id` có FK tới `crm.khach_hang`.
- **Bộ đếm mã** `sys.code_sequence` = max(`seq_*`, mã lớn nhất) + 1, chỉ tăng.
- `CongViec_LT` có trong export thì gộp vào `ops.cong_viec` với `luu_tru = true`. Các sheet `_LT` khác ngoài pilot.

- Quy tắc trùng mã với dòng tạo trên hệ mới: xem "Bổ sung S4a (ETL)".
- **Công thức đơn hàng** (S5): `load` chép nguyên `DaThu`, `ConLai`, `TrangThaiTT` của nguồn, không tính lại. `verify` mục `cong_thuc_don` đối chiếu ba cột này với phiếu thu và `tinh_don`; đơn lệch chỉ là cảnh báo (`lech_cong_thuc_don`), không làm FAIL.

Điều chỉnh sau lần chạy đầu trên export ẩn danh (chủ dự án duyệt, 2026-11-28):
- Phần tử `DuAn.DongDon` mồ côi hạ từ lỗi xuống cảnh báo.
- Tác nhân hệ thống (`HỆ THỐNG`, `WEBSITE`, `KHÁCH HÀNG`) ở cột người dùng: `null`, mức thông tin.
- Bổ sung enum: lĩnh vực `Thương mại`; chu kỳ thu `Gói`, `2 lần`–`5 lần`; loại sản phẩm `Chứng từ khấu trừ thuế`.

## Bổ sung S4a (ETL) – trùng mã với dòng tạo trên hệ mới (2026-11-28)

**Vấn đề**: hệ mới cấp mã tiếp theo `sys.code_sequence`, hệ cũ chạy song song cũng cấp đúng mã đó, còn `load` upsert theo `code`. Nạp lại có thể đè bản ghi của người dùng bằng dữ liệu của khách khác, gắn quan hệ của khách cũ vào bản ghi đó, xóa dòng con của nó, mà `verify` không thấy.

**Chủ dự án chốt**: `load` dừng cả lần nạp khi nguồn có mã trùng với dòng không có trong `mig.load_ledger`.
- Phạm vi: mọi bảng cha trong `BANG_CHA`, kể cả dòng đã xóa mềm.
- Không bảng nghiệp vụ, staging hay sổ nạp nào bị đổi. Mỗi mã trùng ghi một `mig.migration_issue` (`buoc = load`, `muc_do = loi`, `ma_loi = trung_ma_he_moi`, không kèm giá trị); lần chạy ghi `ket_qua = loi`.
- `verify` có mục `trung_ma`, kiểm trực tiếp trạng thái DB, nên FAIL khi còn trùng và hết FAIL khi đã xử lý.
- `load` khóa `sys.code_sequence` (`exclusive`) tới khi commit, để hệ mới không cấp mã chen vào giữa lúc kiểm và lúc ghi. Thao tác tạo bản ghi trên hệ mới chờ trong lúc nạp; đọc và sửa không bị khóa này chặn.

**Đã loại hoặc chưa làm**:
- Bỏ qua dòng trùng và nạp phần còn lại: phải bỏ hoặc gỡ quan hệ mọi dòng phụ thuộc, dữ liệu nạp thiếu và dễ sai.
- Dải mã riêng cho hệ mới: chưa làm. Cần đến khi muốn nạp lại thường xuyên vào database mà người dùng đang tạo bản ghi; khi đó vẫn giữ quy tắc chặn ở trên.

**Khi bị chặn**: người vận hành xem các mã trong `mig.migration_issue`, rồi đổi `code` của **dòng trên hệ mới** sang dạng ngoài dãy số, ví dụ `KH0460` → `KH0460-M`, và chạy lại `load`, `verify`. Khóa ngoại dùng `id` nên đổi `code` không mất quan hệ. Không đổi sang một số khác: hệ cũ sẽ cấp tới số đó, và bộ đếm nhảy theo số lớn nhất. Nếu là dữ liệu thử thì có thể nạp vào database sạch.
