# Ánh xạ dữ liệu hệ cũ → hệ mới (bảng pilot)

> Phiên S3 (2026-11-28). Theo ADR-005. Nguồn: `docs/schema-legacy.md` (SCHEMA 3.16.26), tiêu đề thật ở `docs/input/headers.csv`, cách đọc/ghi của mã cũ (`Db.js`, `Business.js`, `Sales.js`, `Tasks.js`, `Auth.js`).
> Bảng cột ban đầu do subagent Haiku soạn, đã rà soát và sửa. **Nguồn chạy thật là `tools/migrate/src/mapping/spec.ts`.** Các bảng cột trong file này (nằm giữa các chú thích HTML `sinh:<khóa>` và `/sinh`) sinh từ spec bằng `pnpm --filter @dnl/migrate gen:docs`; test `tai-lieu.test.ts` báo lỗi khi doc và spec lệch nhau. Phần chữ còn lại viết tay.

## 1. Quy trình

`fake`/export `.xlsx` → **extract** (CSV toàn chuỗi) → **anonymize** → **transform** (JSONL theo bảng mới, `issues.jsonl`) → **load** (một transaction, upsert theo `code`) → **verify**.
Mỗi lệnh và cách chạy: `tools/migrate/src/cli.ts`, `docs/handover/S3.md`.

## 2. Quy ước chung

### 2.1 Khóa và cột chuẩn

- Khóa chính `id uuid`. Khi ETL tạo dòng mới, `id = uuidv5("<schema.bang>:<mã cũ>")` (tất định: nạp lại ra cùng khóa). Mã đã có trong DB với id khác thì giữ id đang có.
- Cột khóa của sheet (`MaKH`, `MaDon`, `ID`…) → `code text not null unique`. Mã cũ không dùng lại.
- Cột chuẩn mọi bảng nghiệp vụ: `id, code, version, deleted_at, created_at, created_by, updated_at, updated_by`.
  - `NgayTao` → `created_at` (kiểu `d`: 00:00 giờ Việt Nam; kiểu `s`: đúng thời điểm). Không có thì giữ giá trị cũ trong DB, chưa có thì `now()`.
  - `NguoiTao` → `created_by`.
  - Nạp lại không đổi dữ liệu thì không tăng `version`, không đổi `updated_at`.
- Bảng con tách từ JSON: `id = uuidv5("<bảng con>:<mã cha>:<stt>")`, khóa duy nhất `(cha, stt)`, `stt` từ 1 theo thứ tự trong JSON. Không có `code`, `version`, `deleted_at`.
- Dòng do ETL nạp được ghi ở `mig.load_ledger`. Lần export sau không còn dòng đó thì xóa mềm (`deleted_at`). Dòng tạo trên hệ mới không bị đụng tới.
- Bộ đếm mã `sys.code_sequence`: giá trị kế = max(`seq_<Sheet>`, số lớn nhất trong mã hiện có) + 1 (ADR-005). `CH_DanhMuc` và `CaiDat` dùng chung tiền tố `DM`.

### 2.2 Mã quy tắc (cột "Quy tắc")

Hậu tố `!` = **bắt buộc**: ô trống hoặc tham chiếu không tồn tại thì **bỏ cả dòng**, ghi `migration_issue` mức `loi` (`ma_loi = bo_dong`). Không có `!`: để `null` và ghi mức `canh_bao`.

| Mã | Nghĩa |
|---|---|
| `giu` | Giữ nguyên chuỗi (ô trống → `null`). Verify so đúng từng ký tự với nguồn. |
| `chu_thuong` | Cắt khoảng trắng, đổi chữ thường (tên đăng nhập, như `Auth.js:auth_login_`). |
| `chuoi_so:mst\|sdt\|cccd` | Luôn là chuỗi, giữ số 0 đầu. Xem 2.4. |
| `ngay` | `yyyy-MM-dd`, xem 2.3. |
| `thoi_diem` | `timestamptz`, chuỗi `yyyy-MM-dd HH:mm:ss` của hệ cũ là giờ `Asia/Ho_Chi_Minh` (`nowStr_`). |
| `tien` | `numeric(18,0)` VND. Bỏ dấu phẩy như `db_norm_`; dạng `1.500.000` hiểu là dấu chấm phân cách nghìn (cảnh báo). Có phần lẻ → làm tròn nửa lên, cảnh báo. |
| `phan_tram` | `numeric(5,2)`, số nguyên phần trăm như hệ cũ (20 = 20%). |
| `so` | `integer` (lẻ thì làm tròn, cảnh báo) hoặc `numeric(12,2)` với số lượng. |
| `enum:<TÊN>` | Nhãn tiếng Việt → mã không dấu theo `packages/domain/src/enum-nghiep-vu.ts` (mục 3). Nhãn lạ → `null`, cảnh báo `enum_la`. Cột có CHECK trong DB. |
| `co_khong[:true\|false]` | `Có` → true, `Không` → false, trống → mặc định ghi sau dấu `:` (không có thì `null`). |
| `mot_la_true` | Cờ trong JSON: `1`, `true`, `"1"` → true. |
| `danh_muc:<Nhóm>` | Giá trị danh mục `CH_DanhMuc` giữ nguyên văn. |
| `json` | Đọc JSON vào `jsonb`. Hỏng → giữ nguyên chuỗi (jsonb string), cảnh báo `json_loi`. |
| `fk:<schema.bang>` | Mã cũ → `id` của dòng có `code` đó. Không có → mồ côi (xem 2.5). |
| `ds_ma:<schema.bang>` | Danh sách mã cách nhau `,` `;` hoặc khoảng trắng (`Tasks.js:cv_list_`) → `uuid[]`. Mã không có bị bỏ khỏi mảng, cảnh báo. |
| `ma_dv` / `ds_ma_dv` | MaDV (một hoặc danh sách) giữ dạng chữ: `MaDV` không duy nhất trong `CH_DichVu` nên không có khóa ngoại. Mã không có trong danh mục → cảnh báo `ma_dv_la`. |
| `ds_chuoi` | Danh sách chuỗi cách nhau dấu phẩy → `text[]`. |
| `dong` | Mỗi dòng một mục, bỏ gạch đầu dòng (`cl_fromLines_`) → `text[]`. |
| `ma_ngoai:<Sheet>` | Tham chiếu tới bảng chưa chuyển (ngoài pilot): giữ mã cũ ở cột `*_code`, chưa có khóa ngoại. |
| `tach:<bảng con>` | Cột tách sang bảng con (mục 5). |
| `bo` | Không chuyển (lý do ghi ở bảng tương ứng). |
| `mat_khau`, `salt`, `vai_tro`, `mang`, `trang_thai_nd` | Riêng `NguoiDung`, xem mục 4.1. |

### 2.3 Ngày và thời điểm

- Hệ cũ đọc ô Date thành `yyyy-MM-dd` theo `Asia/Ho_Chi_Minh` (`Db.js:db_norm_`). Extract đọc ô Date của `.xlsx` theo đúng giờ ghi trên ô (Excel không có múi giờ).
- Nhận `yyyy-MM-dd`, `yyyy-MM-dd HH:mm[:ss]`, `dd/MM/yyyy [HH:mm:ss]`. Ngày không có thật (VD `31/02/2025`) hoặc ngoài 1900–2100 → `null`, cảnh báo `sai_dinh_dang`.
- Cột `Ky` (`CongViec.Ky`) giữ nguyên chuỗi (thường `YYYY-MM`).

### 2.4 MST, SĐT, CCCD

Luôn là chuỗi. Hệ cũ đặt định dạng `@` cho cột chuỗi nên số 0 đầu được giữ, nhưng ô gõ tay có thể đã bị Sheets biến thành số:

| Loại | Hợp lệ | Sửa tự động (cảnh báo) | Còn lại |
|---|---|---|---|
| MST | 10 số, `10 số-3 số`, 12 số (mã định danh cá nhân) | 9 số → thêm `0` đầu (`mst_dem_so_0`); 13 số liền → thêm `-` (`mst_them_gach`) | giữ nguyên, `mst_sai_dinh_dang` |
| SĐT | `0` + 9 số, `0` + 10 số (máy bàn) | bỏ dấu cách/chấm/gạch; `+84…` → `0…`; 9 số không có 0 → thêm `0` | giữ nguyên, `sdt_sai_dinh_dang` |
| CCCD | 12 số, 9 số (CMND cũ) | 11 số → thêm `0` | giữ nguyên, `cccd_sai_dinh_dang` |

Dạng số mũ (`8.49E+10`) đã mất chữ số, không khôi phục được: giữ nguyên, cảnh báo `*_dang_so_mu`. Extract còn cảnh báo `o_so_trong_cot_chuoi` với mọi ô số nằm trong cột chuỗi.

### 2.5 Dòng mồ côi (chủ dự án chốt ở S3)

- Quan hệ **bắt buộc** (dòng con không có cha): bỏ dòng, mức `loi` → verify FAIL. Gồm `KH_LienHe.MaKH`, `KH_LienHe.MaLH`, `KH_DichVu.MaKH`, `KH_DichVu.MaDV` (trống), `CoHoi_HoatDong.MaCH`, `ChiTietDon.MaDon`.
- Quan hệ **tùy chọn**: để `null`, giữ mã cũ trong `migration_issue.gia_tri`, mức `canh_bao`.
- Phần tử `DuAn.DongDon` trỏ tới dòng đơn đã xóa: bỏ phần tử, mức `canh_bao` (`bo_phan_tu`).
- Cột người dùng ghi `HỆ THỐNG`, `WEBSITE`, `KHÁCH HÀNG` (hệ cũ tự ghi): để `null`, mức `thong_tin` (`tac_nhan_he_thong`).
- Thiếu mã khóa hoặc trùng mã khóa trong sheet: bỏ dòng sau, mức `loi`.

## 3. Enum

Mã không dấu (chủ dự án chốt ở S3), cột `text` + CHECK. Nhãn rỗng `''` (không chọn) → `null`. Nhãn để hiển thị lấy từ `nhan_enum()` trong `@dnl/domain`. Nhãn có trong dữ liệu thật nhưng không có trong `Config.js:E` khai báo ở `NHAN_BO_SUNG`.

<!-- sinh:enum -->
| Enum | Mã ← nhãn hệ cũ |
|---|---|
| `LOAI_HINH` | `tnhh_1_tv` ← TNHH 1 TV · `tnhh_2_tv_tro_len` ← TNHH 2 TV trở lên · `co_phan` ← Cổ phần · `doanh_nghiep_tu_nhan` ← Doanh nghiệp tư nhân · `ho_kinh_doanh` ← Hộ kinh doanh · `khac` ← Khác |
| `LINH_VUC` | `dich_vu` ← Dịch vụ · `thuong_mai_khong_xnk` ← Thương mại - Không XNK · `thuong_mai_co_xnk` ← Thương mại - Có XNK · `xay_dung` ← Xây dựng · `thi_cong` ← Thi công · `gia_cong` ← Gia công · `san_xuat` ← Sản xuất · `van_tai` ← Vận tải · `an_uong` ← Ăn uống · `khac` ← Khác · `thuong_mai` ← Thương mại |
| `VAT` | `vat_0` ← 0% · `vat_5` ← 5% · `vat_8` ← 8% · `vat_10` ← 10% · `kct` ← KCT · `kkknt` ← KKKNT |
| `KY_KE_KHAI` | `thang` ← Tháng · `quy` ← Quý |
| `TINH_TRANG_DN` | `dang_hoat_dong` ← Đang hoạt động · `tam_ngung_kinh_doanh` ← Tạm ngừng kinh doanh · `giai_the` ← Giải thể · `khoa_mst` ← Khóa MST · `bo_ngang` ← Bỏ ngang |
| `TT_KH` | `dang_hop_tac` ← Đang hợp tác · `tam_dung` ← Tạm dừng · `hoan_thanh_dich_vu` ← Hoàn thành dịch vụ · `da_thanh_ly` ← Đã thanh lý · `ngung` ← Ngừng |
| `LOAI_KH` | `doanh_nghiep` ← Doanh nghiệp · `ho_kinh_doanh` ← Hộ kinh doanh · `ca_nhan` ← Cá nhân |
| `NGUON_KH` | `tu_tim` ← Tự tìm · `gioi_thieu` ← Giới thiệu · `facebook` ← Facebook · `zalo` ← Zalo · `website` ← Website · `khach_cu` ← Khách cũ · `khac` ← Khác |
| `TT_DV` | `dang_dung` ← Đang dùng · `tam_dung` ← Tạm dừng · `ket_thuc` ← Kết thúc |
| `KY_THU_KH` | `thang` ← Tháng · `quy` ← Quý |
| `GD_CH` | `moi` ← Mới · `tu_van` ← Tư vấn · `bao_gia` ← Báo giá · `dam_phan` ← Đàm phán · `thang` ← Thắng · `thua` ← Thua |
| `LOAI_HDCH` | `goi_dien` ← Gọi điện · `zalo` ← Zalo · `gap_truc_tiep` ← Gặp trực tiếp · `email` ← Email · `ghi_chu` ← Ghi chú · `doi_giai_doan` ← Đổi giai đoạn · `bao_gia` ← Báo giá |
| `TT_BG` | `nhap` ← Nháp · `da_gui` ← Đã gửi · `khach_dong_y` ← Khách đồng ý · `yeu_cau_sua` ← Yêu cầu sửa · `chap_nhan` ← Chấp nhận · `tu_choi` ← Từ chối · `het_hieu_luc` ← Hết hiệu lực |
| `TG_CACH` | `song_song` ← Song song · `lan_luot` ← Lần lượt |
| `TG_HIEN` | `theo_tung_dich_vu` ← Theo từng dịch vụ · `hien_ngay_cu_the` ← Hiện ngày cụ thể · `chi_ghi_thoi_gian` ← Chỉ ghi thời gian |
| `LOAI_HD` | `dich_vu_ke_toan` ← Dịch vụ kế toán · `dich_vu_phap_ly_dkkd` ← Dịch vụ pháp lý - ĐKKD · `khac` ← Khác |
| `TT_HD` | `nhap` ← Nháp · `hieu_luc` ← Hiệu lực · `sap_het_han` ← Sắp hết hạn · `het_han` ← Hết hạn · `thanh_ly` ← Thanh lý |
| `NHOM_DV` | `ke_toan` ← Kế toán · `thue` ← Thuế · `bao_hiem` ← Bảo hiểm · `phap_ly` ← Pháp lý · `san_pham_so` ← Sản phẩm số · `khac` ← Khác |
| `CACH_TINH` | `co_dinh` ← Cố định · `bac_thang` ← Bậc thang · `bang_phi_thang_12` ← Bằng phí tháng 12 |
| `CHU_KY_THU` | `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm · `mot_lan` ← 1 lần · `goi` ← Gói · `hai_lan` ← 2 lần · `ba_lan` ← 3 lần · `bon_lan` ← 4 lần · `nam_lan` ← 5 lần |
| `LOAI_SP` | `chu_ky_so` ← Chữ ký số · `hoa_don_dien_tu` ← Hóa đơn điện tử · `co_thoi_han_khac` ← Có thời hạn khác · `chung_tu_khau_tru_thue` ← Chứng từ khấu trừ thuế |
| `TG_DONVI` | `ngay_lam_viec` ← Ngày làm việc · `ngay` ← Ngày · `thang` ← Tháng |
| `CACH_BAN` | `cong_ty_ban` ← Công ty bán & xuất HĐ · `gioi_thieu_ncc_thu` ← Giới thiệu – NCC thu trực tiếp |
| `HINH_THUC_GIAO` | `truc_tiep` ← Trực tiếp · `chuyen_phat` ← Chuyển phát · `email` ← Email · `online` ← Online · `khac` ← Khác |
| `TT_DON` | `moi` ← Mới · `dang_xu_ly` ← Đang xử lý · `cho_ho_so` ← Chờ hồ sơ · `da_giao` ← Đã giao · `hoan_thanh` ← Hoàn thành · `huy` ← Hủy |
| `TT_TT_DON` | `chua_thanh_toan` ← Chưa thanh toán · `thanh_toan_mot_phan` ← Thanh toán một phần · `da_thanh_toan` ← Đã thanh toán · `ncc_thu_truc_tiep` ← NCC thu trực tiếp |
| `TT_HHNCC` | `cho_ncc_xac_nhan` ← Chờ NCC xác nhận · `cho_nhan_hoa_hong` ← Chờ nhận hoa hồng · `nhan_mot_phan` ← Nhận một phần · `da_nhan_du` ← Đã nhận đủ |
| `TT_NCC` | `cho_xu_ly` ← Chờ xử lý · `dang_xu_ly` ← Đang xử lý · `da_hoan_thanh` ← Đã hoàn thành · `tu_choi` ← Từ chối |
| `LOAI_TC` | `thu` ← Thu · `chi` ← Chi |
| `HINH_THUC_TT` | `chuyen_khoan` ← Chuyển khoản · `tien_mat` ← Tiền mặt |
| `DOI_TUONG_TC` | `khach_hang` ← Khách hàng · `doi_tac` ← Đối tác · `nguoi_gioi_thieu` ← Người giới thiệu · `nhan_vien` ← Nhân viên · `khac` ← Khác |
| `TT_DA` | `moi` ← Mới · `dang_thuc_hien` ← Đang thực hiện · `cho_khach` ← Chờ khách · `tam_dung` ← Tạm dừng · `hoan_thanh` ← Hoàn thành · `huy` ← Hủy |
| `LOAI_CV` | `dinh_ky` ← Định kỳ · `su_vu` ← Sự vụ |
| `UU_TIEN` | `thap` ← Thấp · `trung_binh` ← Trung bình · `cao` ← Cao |
| `TT_CV` | `chua_bat_dau` ← Chưa bắt đầu · `dang_lam` ← Đang làm · `cho_khach_bo_sung` ← Chờ khách bổ sung · `cho_duyet` ← Chờ duyệt · `hoan_thanh` ← Hoàn thành · `huy` ← Hủy |
| `CONG_DOAN` | `soan` ← 1 · `nop_ra_gp` ← 2 · `ban_giao` ← 3 |
| `GIAO_CHO` | `quan_ly_du_an` ← Quản lý dự án · `thanh_vien_lan_luot` ← Thành viên (lần lượt) · `nv_ke_toan_phu_trach_khach` ← NV kế toán phụ trách khách · `nv_phap_ly_phu_trach_khach` ← NV pháp lý phụ trách khách |
| `KY_KET_XUAT` | `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm · `theo_yeu_cau` ← Theo yêu cầu |
| `KY_KIEM_KE` | `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm |
| `HAN_NOP_BH` | `ngay_20` ← 20 · `ngay_30` ← 30 |
| `MAU_VB_BAO_GIA` | `bao_gia_chuan` ← Báo giá chuẩn · `thu_de_xuat_dich_vu` ← Thư đề xuất dịch vụ · `bao_gia_thuong_hieu` ← Báo giá thương hiệu |
| `CAM_KET_HOAN` | `hoan_tra_toan_bo_phi_dich_vu` ← Hoàn trả toàn bộ phí dịch vụ · `lam_lai_ho_so_mien_phi` ← Làm lại hồ sơ miễn phí · `khong_ghi_cam_ket` ← Không ghi cam kết |
| `MAU_VB_HOP_DONG` | `hop_dong_chuan` ← Hợp đồng chuẩn · `hop_dong_kem_dieu_khoan_chung` ← Hợp đồng kèm điều khoản chung · `nguyen_tac_doi_tac` ← Hợp đồng nguyên tắc với đối tác · `dich_vu_doi_tac_tung_vu` ← Hợp đồng dịch vụ với đối tác (từng vụ) |
| `BEN_THANH_TOAN` | `ben_a` ← Bên A · `khach_cuoi` ← Khách cuối |
| `CACH_THANH_TOAN` | `tra_truoc_tung_vu` ← Trả trước từng vụ · `doi_soat_cuoi_thang` ← Đối soát cuối tháng |
<!-- /sinh -->

## 4. Bảng

### 4.1 NguoiDung → sys.users

- `MatKhauHash`: `pbkdf2$<vòng>$<64 hex>` → `password_algo = legacy_pbkdf2`; 64 hex → `legacy_sha256`; trống → không có mật khẩu (phải đặt lại). Định dạng khác → `loi` `mat_khau_sai_dinh_dang`, không chuyển mật khẩu.
- `Salt`: giữ **đúng chuỗi** 16 hex (`String(u.Salt)` của `Auth.js`). Không phải 16 hex (Sheets đã đổi thành số) → `loi` `salt_hong`, không chuyển mật khẩu (S2 rủi ro 1).
- `VaiTro` → `role_id` qua `sys.roles.code` (`Nhân viên`→NV, `Trưởng nhóm`→TN, `Quản lý`→QL, `Admin`→AD, `Khách hàng`→KH, `Nhà cung cấp`→NCC). Nhãn khác → bỏ dòng. Cần `db:seed` trước.
- `Mang`: `Tất cả`/trống → `tat_ca`, `Kế toán` → `ke_toan`, `Pháp lý` → `phap_ly`. `TrangThai`: `Hoạt động`/trống → `hoat_dong`, `Khóa` → `khoa`, nhãn lạ → `khoa` (an toàn) + cảnh báo.
- `HoTen` trống → lấy tên đăng nhập. Tên đăng nhập trùng sau khi đổi chữ thường → bỏ dòng sau.
- `MaDT` (tài khoản nhà cung cấp): bảng đối tác thuộc P7 nên chưa chuyển, ghi `thong_tin` `chua_chuyen`.
- Nạp lại: không ghi đè `password_*` và `must_change_password` của người đã đăng nhập hệ mới (hash `argon2id`); `last_login_at` lấy mốc mới hơn.

<!-- sinh:bang:NguoiDung -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaND` | `code` | text | `giu!` |
| `TenDangNhap` | `username` | text | `chu_thuong` |
| `MatKhauHash` | `password_hash` | text | `mat_khau` |
| `Salt` | `password_salt` | text | `salt` |
| `HoTen` | `ho_ten` | text | `giu` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `VaiTro` | `role_id` | smallint | `vai_tro` |
| `QuanLyTrucTiep` | `quan_ly_truc_tiep` | uuid | `fk:sys.users` |
| `Mang` | `mang` | text | `mang` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `MaDT` | — | — | `bo` |
| `TrangThai` | `status` | text | `trang_thai_nd` |
| `LanDangNhapCuoi` | `last_login_at` | timestamptz | `thoi_diem` |
| `DoiMK` | `must_change_password` | boolean | `co_khong:false` |
<!-- /sinh -->

### 4.2 CH_PhanQuyen → sys.role_permissions

Không theo dạng cột-cột: mỗi dòng là một mã quyền, mỗi cột vai trò là ô Có/Không.
- `NhanVien`/`TruongNhom`/`QuanLy`/`KhachHang` = `Có` → có dòng `(role NV/TN/QL/KH, ChucNang)`. Quyền của bốn vai trò này trong DB được đặt **đúng bằng** sheet (thêm thiếu, xóa thừa).
- `AD` có mọi quyền, `NCC` không có quyền nào (`Config.js:PERMISSIONS`).
- `MoTa` → `sys.permissions.mo_ta`.
- Mã không thuộc 42 mã → `loi` `ma_quyen_la`, bỏ qua. Mã lặp lại (sheet thật có 6 dòng trùng, V6): cùng giá trị → `canh_bao`, khác giá trị → `loi`; giữ dòng đầu. Mã thiếu trên sheet → dùng ma trận mặc định, `canh_bao`.

### 4.3 CH_DanhMuc → sys.danh_muc, sys.cai_dat

Dòng `Nhom = CaiDat` sang `sys.cai_dat`: `GiaTri = "Ten=giá trị"` tách ở dấu `=` đầu tiên (`Db.js:setting_`) → `ten`, `gia_tri`; `ID` → `code`; `MoTa` → `mo_ta`. Tên trống hoặc lặp lại → bỏ (giữ dòng đầu), `canh_bao`. Các nhóm khác sang `sys.danh_muc` theo bảng dưới.

<!-- sinh:bang:CH_DanhMuc -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Nhom` | `nhom` | text | `giu!` |
| `GiaTri` | `gia_tri` | text | `giu` |
| `MoTa` | `mo_ta` | text | `giu` |
<!-- /sinh -->

### 4.4 CH_DichVu → sales.dich_vu

`code` = `ID` (`G0001`). `MaDV` **không duy nhất**: dòng có `MaKH` hoặc `LinhVuc` là giá riêng (`Billing.js:bestMatch_`). `KichHoat` trống = đang kích hoạt (`KichHoat !== 'Không'`).

<!-- sinh:bang:CH_DichVu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaDV` | `ma_dv` | text | `giu!` |
| `TenDV` | `ten_dv` | text | `giu` |
| `NhomDV` | `nhom_dv` | text | `enum:NHOM_DV` |
| `CachTinhPhi` | `cach_tinh_phi` | text | `enum:CACH_TINH` |
| `DonGia` | `don_gia` | numeric(18,0) | `tien` |
| `ChuKyThu` | `chu_ky_thu` | text | `enum:CHU_KY_THU` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `LinhVuc` | `linh_vuc` | text | `enum:LINH_VUC` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `DonGiaNhap` | `don_gia_nhap` | numeric(18,0) | `tien` |
| `MaDT` | `doi_tac_code` | text | `ma_ngoai:DoiTac` |
| `ThueVAT_Ban` | `thue_vat_ban` | text | `enum:VAT` |
| `LoaiSP` | `loai_sp` | text | `enum:LOAI_SP` |
| `ThoiHanThang` | `thoi_han_thang` | integer | `so` |
| `GoiSoLuong` | `goi_so_luong` | integer | `so` |
| `NhaCungCap` | `nha_cung_cap` | text | `danh_muc:NhaCungCap` |
| `HoSoCanChuanBi` | `ho_so_can_chuan_bi` | text | `giu` |
| `DVT` | `dvt` | text | `giu` |
| `MoTa` | `mo_ta` | text | `giu` |
| `TV_DeXuat` | `tv_de_xuat` | text | `giu` |
| `TV_LuuY` | `tv_luu_y` | text | `giu` |
| `TV_CongViec` | `tv_cong_viec` | text | `giu` |
| `TV_NoiNop` | `tv_noi_nop` | text | `giu` |
| `TV_CamKetHoan` | `tv_cam_ket_hoan` | text | `enum:CAM_KET_HOAN` |
| `HD_XetRang` | `hd_xet_rang` | text | `giu` |
| `TG_Tu` | `tg_tu` | integer | `so` |
| `TG_Den` | `tg_den` | integer | `so` |
| `TG_DonVi` | `tg_don_vi` | text | `enum:TG_DONVI` |
| `TG_HienNgay` | `tg_hien_ngay` | boolean | `co_khong` |
| `TG_GhiChu` | `tg_ghi_chu` | text | `giu` |
| `CachBan` | `cach_ban` | text | `enum:CACH_BAN` |
| `HHGioiThieu` | `hh_gioi_thieu` | text | `giu` |
| `HoaHongNV` | `hoa_hong_nv` | numeric(18,0) | `tien` |
| `GioiThieuBG` | `gioi_thieu_bg` | text | `giu` |
<!-- /sinh -->

### 4.5 LienHe → crm.lien_he

Các cột `Zalo*` khai báo kiểu `j` nhưng chứa giá trị thường (`Zalo.js`).

<!-- sinh:bang:LienHe -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaLH` | `code` | text | `giu!` |
| `HoTen` | `ho_ten` | text | `giu` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `ChucDanh` | `chuc_danh` | text | `giu` |
| `DiaChi` | `dia_chi` | text | `giu` |
| `MaNGT` | `ngt_code` | text | `ma_ngoai:NguoiGioiThieu` |
| `NguoiPhuTrach` | `nguoi_phu_trach` | uuid | `fk:sys.users` |
| `NgayTao` | `created_at` | timestamptz | `ngay` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `ZaloUID` | `zalo_uid` | text | `giu` |
| `ZaloTen` | `zalo_ten` | text | `giu` |
| `ZaloTuongTacCuoi` | `zalo_tuong_tac_cuoi` | timestamptz | `thoi_diem` |
| `ZaloKhongPH` | `zalo_khong_ph` | integer | `so` |
| `ZaloUuTienEmail` | `zalo_uu_tien_email` | boolean | `co_khong` |
| `ZaloNhacLuc` | `zalo_nhac_luc` | timestamptz | `thoi_diem` |
| `ZaloMaMoi` | `zalo_ma_moi` | text | `giu` |
<!-- /sinh -->

### 4.6 KhachHang → crm.khach_hang

`nv_phu_trach`, `truong_nhom`, `nv_phap_ly` là đầu vào của `ScopeService.customerCondition` (viết lại `Auth.js:scopeCustomers_`). `BoChungTu`, `NhapLieuRieng` dạng `{"them":[…],"bo":[…]}`, `ChuyenTuCaNhan` là ảnh chụp hồ sơ cá nhân: giữ `jsonb`.

<!-- sinh:bang:KhachHang -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaKH` | `code` | text | `giu!` |
| `TenDN` | `ten_dn` | text | `giu` |
| `MST` | `mst` | text | `chuoi_so:mst` |
| `MaDinhDanh` | `ma_dinh_danh` | text | `giu` |
| `DiaChi` | `dia_chi` | text | `giu` |
| `NguoiDaiDien` | `nguoi_dai_dien` | text | `giu` |
| `ChucVuNDD` | `chuc_vu_ndd` | text | `danh_muc:ChucVuNDD` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `LoaiHinh` | `loai_hinh` | text | `enum:LOAI_HINH` |
| `LinhVuc` | `linh_vuc` | text | `enum:LINH_VUC` |
| `CoXNK` | `co_xnk` | boolean | `co_khong` |
| `PhuThuXNK` | `phu_thu_xnk` | numeric(5,2) | `phan_tram` |
| `ThueVAT` | `thue_vat` | text | `enum:VAT` |
| `KyKeKhaiThue` | `ky_ke_khai_thue` | text | `enum:KY_KE_KHAI` |
| `CoLaoDong` | `co_lao_dong` | boolean | `co_khong` |
| `NgayBatDau` | `ngay_bat_dau` | date | `ngay` |
| `TinhTrang` | `tinh_trang` | text | `enum:TINH_TRANG_DN` |
| `TrangThai` | `trang_thai` | text | `enum:TT_KH` |
| `LoaiKH` | `loai_kh` | text | `enum:LOAI_KH` |
| `NguonKhach` | `nguon_khach` | text | `enum:NGUON_KH` |
| `MaNGT` | `ngt_code` | text | `ma_ngoai:NguoiGioiThieu` |
| `MaLH` | `lien_he_id` | uuid | `fk:crm.lien_he` |
| `GiayPhepKD` | `giay_phep_kd` | text | `giu` |
| `NV_PhuTrach` | `nv_phu_trach` | uuid | `fk:sys.users` |
| `TruongNhom` | `truong_nhom` | uuid | `fk:sys.users` |
| `NV_PhapLy` | `nv_phap_ly` | uuid | `fk:sys.users` |
| `ThuMucDrive` | `thu_muc_drive` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `ZaloUID` | `zalo_uid` | text | `giu` |
| `ZaloTen` | `zalo_ten` | text | `giu` |
| `ZaloTuongTacCuoi` | `zalo_tuong_tac_cuoi` | timestamptz | `thoi_diem` |
| `ZaloNhacGiuLuc` | `zalo_nhac_giu_luc` | timestamptz | `thoi_diem` |
| `BoChungTu` | `bo_chung_tu` | jsonb | `json` |
| `KyKetXuat` | `ky_ket_xuat` | text | `enum:KY_KET_XUAT` |
| `KyKiemKe` | `ky_kiem_ke` | text | `enum:KY_KIEM_KE` |
| `NhapLieuRieng` | `nhap_lieu_rieng` | jsonb | `json` |
| `TamNgungNo` | `tam_ngung_no` | date | `ngay` |
| `DongKPCD` | `dong_kpcd` | boolean | `co_khong` |
| `HanNopBH` | `han_nop_bh` | text | `enum:HAN_NOP_BH` |
| `CCCD` | `cccd` | text | `chuoi_so:cccd` |
| `NgayCapCCCD` | `ngay_cap_cccd` | date | `ngay` |
| `NoiCapCCCD` | `noi_cap_cccd` | text | `giu` |
| `TenDNDuKien` | `ten_dn_du_kien` | text | `giu` |
| `ChuyenTuCaNhan` | `chuyen_tu_ca_nhan` | jsonb | `json` |
| `NgayDoiTT` | `ngay_doi_tt` | date | `ngay` |
| `LyDoTT` | `ly_do_tt` | text | `giu` |
| `LaDoiTacGui` | `la_doi_tac_gui` | boolean | `co_khong:false` |
| `DauMoiDT` | `dau_moi_dt` | text | `giu` |
| `MaDTGui` | `kh_gui_id` | uuid | `fk:crm.khach_hang` |
<!-- /sinh -->

### 4.7 KH_LienHe → crm.kh_lien_he

`LoaiTin` khai báo `j` nhưng là danh sách khóa cách nhau dấu phẩy (`ZaloKH.js:zlkh_lhSet_`); `KenhTin` là giá trị thường.

<!-- sinh:bang:KH_LienHe -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `MaLH` | `lien_he_id` | uuid | `fk:crm.lien_he!` |
| `VaiTro` | `vai_tro` | text | `danh_muc:VaiTroLH` |
| `NhanTB` | `nhan_tb` | boolean | `co_khong:false` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `NgayTao` | `created_at` | timestamptz | `ngay` |
| `NguoiTao` | `created_by` | uuid | `fk:sys.users` |
| `LoaiTin` | `loai_tin` | text[] | `ds_chuoi` |
| `KenhTin` | `kenh_tin` | text | `giu` |
<!-- /sinh -->

### 4.8 KH_DichVu → crm.kh_dich_vu

<!-- sinh:bang:KH_DichVu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `MaDV` | `ma_dv` | text | `ma_dv!` |
| `MucPhiRieng` | `muc_phi_rieng` | numeric(18,0) | `tien` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DV` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `KyThuPhi` | `ky_thu_phi` | text | `enum:KY_THU_KH` |
| `GiamGia` | `giam_gia` | text | `giu` |
| `HanThuNgay` | `han_thu_ngay` | integer | `so` |
<!-- /sinh -->

### 4.9 CoHoi → crm.co_hoi

<!-- sinh:bang:CoHoi -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaCH` | `code` | text | `giu!` |
| `TenCH` | `ten_ch` | text | `giu` |
| `MaLH` | `lien_he_id` | uuid | `fk:crm.lien_he` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `TenDNMoi` | `ten_dn_moi` | text | `giu` |
| `DichVu` | `dich_vu` | text[] | `ds_ma_dv` |
| `GiaTriDuKien` | `gia_tri_du_kien` | numeric(18,0) | `tien` |
| `GiaiDoan` | `giai_doan` | text | `enum:GD_CH` |
| `NguonKhach` | `nguon_khach` | text | `enum:NGUON_KH` |
| `MaNGT` | `ngt_code` | text | `ma_ngoai:NguoiGioiThieu` |
| `NguoiPhuTrach` | `nguoi_phu_trach` | uuid | `fk:sys.users` |
| `NgayTao` | `created_at` | timestamptz | `ngay` |
| `NgayDuKienChot` | `ngay_du_kien_chot` | date | `ngay` |
| `NgayHenTiep` | `ngay_hen_tiep` | date | `ngay` |
| `NgayChot` | `ngay_chot` | date | `ngay` |
| `LyDoThua` | `ly_do_thua` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `MaDA` | `du_an_id` | uuid | `fk:ops.du_an` |
| `NguoiTao` | `created_by` | uuid | `fk:sys.users` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.10 CoHoi_HoatDong → crm.co_hoi_hoat_dong

<!-- sinh:bang:CoHoi_HoatDong -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaCH` | `co_hoi_id` | uuid | `fk:crm.co_hoi!` |
| `ThoiGian` | `thoi_gian` | timestamptz | `thoi_diem` |
| `MaND` | `nguoi_thuc_hien` | uuid | `fk:sys.users` |
| `Loai` | `loai` | text | `enum:LOAI_HDCH` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `NgayHenTiep` | `ngay_hen_tiep` | date | `ngay` |
<!-- /sinh -->

### 4.11 BaoGia → sales.bao_gia (+ sales.bao_gia_dong)

`KH_Token` (mã xem báo giá online) không chuyển: S4b dùng token ký mới.

<!-- sinh:bang:BaoGia -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaBG` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `TenKhach` | `ten_khach` | text | `giu` |
| `MST` | `mst` | text | `chuoi_so:mst` |
| `DiaChi` | `dia_chi` | text | `giu` |
| `NguoiLienHe` | `nguoi_lien_he` | text | `giu` |
| `ChucVuNDD` | `chuc_vu_ndd` | text | `danh_muc:ChucVuNDD` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `LinhVuc` | `linh_vuc` | text | `enum:LINH_VUC` |
| `ThueVAT` | `thue_vat` | text | `enum:VAT` |
| `NgayLap` | `ngay_lap` | date | `ngay` |
| `HieuLucDen` | `hieu_luc_den` | date | `ngay` |
| `ChiTiet` | — | — | `tach:sales.bao_gia_dong` |
| `TongTruocThue` | `tong_truoc_thue` | numeric(18,0) | `tien` |
| `TienVAT` | `tien_vat` | numeric(18,0) | `tien` |
| `TongTien` | `tong_tien` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `enum:TT_BG` |
| `LinkFile` | `link_file` | text | `giu` |
| `NguoiLap` | `nguoi_lap` | uuid | `fk:sys.users` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `GiaTriGT` | `gia_tri_gt` | numeric(18,0) | `tien` |
| `KH_Token` | — | — | `bo` |
| `KH_Luc` | `kh_luc` | timestamptz | `thoi_diem` |
| `KH_Ten` | `kh_ten` | text | `giu` |
| `KH_YKien` | `kh_y_kien` | text | `giu` |
| `TG_Cach` | `tg_cach` | text | `enum:TG_CACH` |
| `TG_HienNgay` | `tg_hien_ngay` | text | `enum:TG_HIEN` |
| `TG_MocNgay` | `tg_moc_ngay` | date | `ngay` |
| `LoaiKH` | `loai_kh` | text | `enum:LOAI_KH` |
| `CCCD` | `cccd` | text | `chuoi_so:cccd` |
| `NgayCapCCCD` | `ngay_cap_cccd` | date | `ngay` |
| `NoiCapCCCD` | `noi_cap_cccd` | text | `giu` |
| `TenDNDuKien` | `ten_dn_du_kien` | text | `giu` |
| `LoiMoDau` | `loi_mo_dau` | text | `giu` |
| `MaCH` | `co_hoi_id` | uuid | `fk:crm.co_hoi` |
| `MauVB` | `mau_vb` | text | `enum:MAU_VB_BAO_GIA` |
| `TV_VV` | `tv_vv` | text | `giu` |
| `TV_HienTrang` | `tv_hien_trang` | text | `giu` |
| `TV_DeXuat` | `tv_de_xuat` | text | `giu` |
| `TV_LuuY` | `tv_luu_y` | text | `giu` |
| `TV_CamKetHoan` | `tv_cam_ket_hoan` | text | `enum:CAM_KET_HOAN` |
<!-- /sinh -->

### 4.12 HopDong → sales.hop_dong

<!-- sinh:bang:HopDong -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaHD` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `MaBG` | `bao_gia_id` | uuid | `fk:sales.bao_gia` |
| `SoHD` | `so_hd` | text | `giu` |
| `LoaiHD` | `loai_hd` | text | `enum:LOAI_HD` |
| `MauVB` | `mau_vb` | text | `enum:MAU_VB_HOP_DONG` |
| `XetRang` | `xet_rang` | text | `giu` |
| `NgayKy` | `ngay_ky` | date | `ngay` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `GiaTri` | `gia_tri` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `enum:TT_HD` |
| `LinkFile` | `link_file` | text | `giu` |
| `LinkBanKy` | `link_ban_ky` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `NgayThanhLy` | `ngay_thanh_ly` | date | `ngay` |
| `LyDoThanhLy` | `ly_do_thanh_ly` | text | `giu` |
<!-- /sinh -->

### 4.13 DonHang → sales.don_hang

<!-- sinh:bang:DonHang -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDon` | `code` | text | `giu!` |
| `NgayDangKy` | `ngay_dang_ky` | date | `ngay` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `NguoiPhuTrach` | `nguoi_phu_trach` | uuid | `fk:sys.users` |
| `MaNGT` | `ngt_code` | text | `ma_ngoai:NguoiGioiThieu` |
| `TyLeHH` | `ty_le_hh` | numeric(5,2) | `phan_tram` |
| `NgayGiao` | `ngay_giao` | date | `ngay` |
| `HinhThucGiao` | `hinh_thuc_giao` | text | `enum:HINH_THUC_GIAO` |
| `DonViVC` | `don_vi_vc` | text | `giu` |
| `MaVanDon` | `ma_van_don` | text | `giu` |
| `TongTienHang` | `tong_tien_hang` | numeric(18,0) | `tien` |
| `TienVAT` | `tien_vat` | numeric(18,0) | `tien` |
| `TongTien` | `tong_tien` | numeric(18,0) | `tien` |
| `TongGiaNhap` | `tong_gia_nhap` | numeric(18,0) | `tien` |
| `HoaHong` | `hoa_hong` | numeric(18,0) | `tien` |
| `LoiNhuan` | `loi_nhuan` | numeric(18,0) | `tien` |
| `DaThu` | `da_thu` | numeric(18,0) | `tien` |
| `ConLai` | `con_lai` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DON` |
| `TrangThaiTT` | `trang_thai_tt` | text | `enum:TT_TT_DON` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `NguoiTao` | `created_by` | uuid | `fk:sys.users` |
| `NgayTao` | `created_at` | timestamptz | `thoi_diem` |
| `MaBG` | `bao_gia_id` | uuid | `fk:sales.bao_gia` |
| `MaHD` | `hop_dong_id` | uuid | `fk:sales.hop_dong` |
| `GiaTriGT` | `gia_tri_gt` | numeric(18,0) | `tien` |
| `HoaHongNCC` | `hoa_hong_ncc` | numeric(18,0) | `tien` |
| `HHNCCDaXN` | `hhncc_da_xn` | numeric(18,0) | `tien` |
| `HHNCCDaNhan` | `hhncc_da_nhan` | numeric(18,0) | `tien` |
| `TTHoaHongNCC` | `tt_hoa_hong_ncc` | text | `enum:TT_HHNCC` |
| `HHNGT_GT` | `hhngt_gt` | numeric(18,0) | `tien` |
| `HHNGT_GT_Tay` | `hhngt_gt_tay` | text | `giu` |
| `SoHDXuat` | `so_hd_xuat` | text | `giu` |
| `NgayHDXuat` | `ngay_hd_xuat` | date | `ngay` |
| `FileHDXuat` | `file_hd_xuat` | text | `giu` |
| `BenThanhToan` | `ben_thanh_toan` | text | `enum:BEN_THANH_TOAN` |
| `CachThanhToan` | `cach_thanh_toan` | text | `enum:CACH_THANH_TOAN` |
| `TamUngPT` | `tam_ung_pt` | numeric(5,2) | `phan_tram` |
<!-- /sinh -->

### 4.14 ChiTietDon → sales.chi_tiet_don

<!-- sinh:bang:ChiTietDon -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `MaDV` | `ma_dv` | text | `ma_dv` |
| `TenDV` | `ten_dv` | text | `giu` |
| `MaDT` | `doi_tac_code` | text | `ma_ngoai:DoiTac` |
| `SoLuong` | `so_luong` | numeric(12,2) | `so` |
| `DonGia` | `don_gia` | numeric(18,0) | `tien` |
| `ThanhTien` | `thanh_tien` | numeric(18,0) | `tien` |
| `ThueVAT` | `thue_vat` | text | `enum:VAT` |
| `TienVAT` | `tien_vat` | numeric(18,0) | `tien` |
| `DonGiaNhap` | `don_gia_nhap` | numeric(18,0) | `tien` |
| `ThanhTienNhap` | `thanh_tien_nhap` | numeric(18,0) | `tien` |
| `ThoiHanThang` | `thoi_han_thang` | integer | `so` |
| `NgayBatDau` | `ngay_bat_dau` | date | `ngay` |
| `NgayHetHan` | `ngay_het_han` | date | `ngay` |
| `SoSerial` | `so_serial` | text | `giu` |
| `NhaCungCap` | `nha_cung_cap` | text | `danh_muc:NhaCungCap` |
| `GiaHanTu` | `gia_han_tu` | text | `giu` |
| `TaiSan` | `tai_san` | text | `giu` |
| `KhoiPhuc` | `khoi_phuc` | jsonb | `json` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `TrangThaiNCC` | `trang_thai_ncc` | text | `enum:TT_NCC` |
| `GhiChuNCC` | `ghi_chu_ncc` | text | `giu` |
| `NgayNCCCapNhat` | `ngay_ncc_cap_nhat` | timestamptz | `thoi_diem` |
| `FileNCC` | `file_ncc` | text | `giu` |
| `CachBan` | `cach_ban` | text | `enum:CACH_BAN` |
| `HHNCC_Muc` | `hhncc_muc` | text | `giu` |
| `HHNCC` | `hhncc` | numeric(18,0) | `tien` |
| `NCCDaThu` | `ncc_da_thu` | date | `ngay` |
| `MaKHCuoi` | `khach_hang_cuoi_id` | uuid | `fk:crm.khach_hang` |
| `NhanKetQua` | `nhan_ket_qua` | text | `giu` |
| `NgayHTDV` | `ngay_htdv` | date | `ngay` |
<!-- /sinh -->

### 4.15 ThanhToan → fin.thanh_toan (+ fin.phan_bo_thanh_toan)

`MaDoiTuong` là mã của đối tác, người giới thiệu hoặc nhân viên tùy `DoiTuong`, giữ nguyên chuỗi.

<!-- sinh:bang:ThanhToan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaTT` | `code` | text | `giu!` |
| `Loai` | `loai` | text | `enum:LOAI_TC` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `DanhSachCN` | — | — | `tach:fin.phan_bo_thanh_toan` |
| `NgayTT` | `ngay_tt` | date | `ngay` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `HinhThuc` | `hinh_thuc` | text | `enum:HINH_THUC_TT` |
| `NguoiThu` | `nguoi_thu` | uuid | `fk:sys.users` |
| `DoiTuong` | `doi_tuong` | text | `enum:DOI_TUONG_TC` |
| `MaDoiTuong` | `ma_doi_tuong` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `LinkChungTu` | `link_chung_tu` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `KhoanMuc` | `khoan_muc` | text | `giu` |
| `TenDoiTuong` | `ten_doi_tuong` | text | `giu` |
<!-- /sinh -->

### 4.16 DuAn → ops.du_an (+ ops.du_an_dong_don)

<!-- sinh:bang:DuAn -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDA` | `code` | text | `giu!` |
| `TenDA` | `ten_da` | text | `giu` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `LoaiDA` | `loai_da` | text | `danh_muc:LoaiDuAn` |
| `QuanLyDA` | `quan_ly_da` | uuid | `fk:sys.users` |
| `ThanhVien` | `thanh_vien` | uuid[] | `ds_ma:sys.users` |
| `NgayBatDau` | `ngay_bat_dau` | date | `ngay` |
| `HanHoanThanh` | `han_hoan_thanh` | date | `ngay` |
| `NgayKetThuc` | `ngay_ket_thuc` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DA` |
| `GiaTri` | `gia_tri` | numeric(18,0) | `tien` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `MaCH` | `co_hoi_id` | uuid | `fk:crm.co_hoi` |
| `ThuMuc` | `thu_muc` | text | `giu` |
| `MoTa` | `mo_ta` | text | `giu` |
| `KetLuan` | `ket_luan` | text | `giu` |
| `NguoiTao` | `created_by` | uuid | `fk:sys.users` |
| `NgayTao` | `created_at` | timestamptz | `ngay` |
| `NhomHS` | `nhom_hs` | text | `giu` |
| `NgayNhanHS` | `ngay_nhan_hs` | date | `ngay` |
| `PhuTrachHS` | `phu_trach_hs` | uuid | `fk:sys.users` |
| `KhongTinhKPI` | `khong_tinh_kpi` | boolean | `co_khong` |
| `NgayThuDu` | `ngay_thu_du` | date | `ngay` |
| `CK_So` | `ck_so` | integer | `so` |
| `CK_DonVi` | `ck_don_vi` | text | `enum:TG_DONVI` |
| `CK_Nguon` | `ck_nguon` | text | `giu` |
| `HanCamKet` | `han_cam_ket` | date | `ngay` |
| `CK_Nhac` | `ck_nhac` | text | `giu` |
| `MaBG` | `bao_gia_id` | uuid | `fk:sales.bao_gia` |
| `DongDon` | — | — | `tach:ops.du_an_dong_don` |
| `DT_LyDo` | `dt_ly_do` | text | `giu` |
| `NhomP3` | `nhom_p3` | text | `giu` |
| `ThanhVienPH` | `thanh_vien_ph` | uuid | `fk:sys.users` |
| `SoLoiHS` | `so_loi_hs` | integer | `so` |
| `NguoiChot` | `nguoi_chot` | uuid | `fk:sys.users` |
| `ChiaP3` | `chia_p3` | text | `giu` |
<!-- /sinh -->

### 4.17 CongViec (+ CongViec_LT) → ops.cong_viec (+ ops.cong_viec_checklist)

Sheet lưu trữ `CongViec_LT` (`Archive.js`, cùng tiêu đề) nếu có trong export thì gộp vào, `luu_tru = true`. Mã trùng giữa hai sheet → giữ sheet chính, bỏ dòng `_LT` (lỗi). `CongDoanKPI` của việc là chuỗi tự do (khác `CH_MauDuAn.CongDoanKPI`), giữ nguyên.

<!-- sinh:bang:CongViec -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaCV` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `TieuDe` | `tieu_de` | text | `giu` |
| `DanhMuc` | `danh_muc` | text | `danh_muc:DanhMucCV` |
| `Loai` | `loai` | text | `enum:LOAI_CV` |
| `MaMau` | `mau_cong_viec_code` | text | `ma_ngoai:CH_MauCongViec` |
| `Ky` | `ky` | text | `giu` |
| `NgayTao` | `created_at` | timestamptz | `ngay` |
| `HanXuLy` | `han_xu_ly` | date | `ngay` |
| `NguoiThucHien` | `nguoi_thuc_hien` | uuid | `fk:sys.users` |
| `NguoiPhoiHop` | `nguoi_phoi_hop` | uuid[] | `ds_ma:sys.users` |
| `NguoiGiamSat` | `nguoi_giam_sat` | uuid | `fk:sys.users` |
| `NguoiGiao` | `nguoi_giao` | uuid | `fk:sys.users` |
| `UuTien` | `uu_tien` | text | `enum:UU_TIEN` |
| `TrangThai` | `trang_thai` | text | `enum:TT_CV` |
| `TienDo` | `tien_do` | numeric(5,2) | `phan_tram` |
| `Checklist` | — | — | `tach:ops.cong_viec_checklist` |
| `MaBC` | `bao_cao_code` | text | `ma_ngoai:BaoCao` |
| `FileDinhKem` | `file_dinh_kem` | text | `giu` |
| `NgayHoanThanh` | `ngay_hoan_thanh` | date | `ngay` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `MaDA` | `du_an_id` | uuid | `fk:ops.du_an` |
| `MaNo` | `no_code` | text | `ma_ngoai:NoThue` |
| `BatDau` | `bat_dau` | date | `ngay` |
| `ChoViec` | `cho_viec` | uuid[] | `ds_ma:ops.cong_viec` |
| `SoNgayBuoc` | `so_ngay_buoc` | integer | `so` |
| `CongDoanKPI` | `cong_doan_kpi` | text | `giu` |
| `NgayGuiDuyet` | `ngay_gui_duyet` | timestamptz | `thoi_diem` |
| `NguoiDuyet` | `nguoi_duyet` | uuid | `fk:sys.users` |
| `NgayDuyet` | `ngay_duyet` | timestamptz | `thoi_diem` |
| `LichSuDuyet` | `lich_su_duyet` | jsonb | `json` |
| `SoLanTraLai` | `so_lan_tra_lai` | integer | `so` |
| `DoiChieuTK` | `doi_chieu_tk` | jsonb | `json` |
<!-- /sinh -->

### 4.18 CH_MauDuAn → ops.mau_du_an

<!-- sinh:bang:CH_MauDuAn -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `LoaiDA` | `loai_da` | text | `danh_muc:LoaiDuAn` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `TenViec` | `ten_viec` | text | `giu` |
| `DanhMuc` | `danh_muc` | text | `danh_muc:DanhMucCV` |
| `BatDauSau` | `bat_dau_sau` | integer | `so` |
| `SoNgay` | `so_ngay` | integer | `so` |
| `SauBuoc` | `sau_buoc` | text | `giu` |
| `CongDoanKPI` | `cong_doan_kpi` | text | `enum:CONG_DOAN` |
| `GiaoCho` | `giao_cho` | text | `enum:GIAO_CHO` |
| `LoaiBC` | `loai_bc` | text | `danh_muc:LoaiBaoCao` |
| `Checklist` | `checklist` | text[] | `dong` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
<!-- /sinh -->

## 5. Bảng con tách từ JSON

Cột khóa ngoại về cha và `stt` không ghi trong bảng. Phần tử bị bỏ (tham chiếu bắt buộc mồ côi) ghi `loi` `bo_phan_tu`.

### 5.1 sales.bao_gia_dong ← BaoGia.ChiTiet

Mảng JSON object (`Business.js:quote_save_`). Khóa không có trong bảng → gom vào `extra` (`*`). `TG_HienNgay` trong dòng báo giá chép từ dịch vụ, giữ nguyên chuỗi.

<!-- sinh:con:sales.bao_gia_dong -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDV` | `ma_dv` | text | `ma_dv` |
| `TenDV` | `ten_dv` | text | `giu` |
| `CachTinhPhi` | `cach_tinh_phi` | text | `enum:CACH_TINH` |
| `ChuKyThu` | `chu_ky_thu` | text | `enum:CHU_KY_THU` |
| `DonGia` | `don_gia` | numeric(18,0) | `tien` |
| `SoLuong` | `so_luong` | numeric(12,2) | `so` |
| `ThanhTien` | `thanh_tien` | numeric(18,0) | `tien` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `ThueVAT` | `thue_vat` | text | `enum:VAT` |
| `TienVAT` | `tien_vat` | numeric(18,0) | `tien` |
| `TuyChon` | `tuy_chon` | boolean | `mot_la_true` |
| `MaKHCuoi` | `khach_hang_cuoi_id` | uuid | `fk:crm.khach_hang` |
| `NhanKetQua` | `nhan_ket_qua` | text | `giu` |
| `TG_Set` | `tg_set` | boolean | `mot_la_true` |
| `TG_Tu` | `tg_tu` | integer | `so` |
| `TG_Den` | `tg_den` | integer | `so` |
| `TG_DonVi` | `tg_don_vi` | text | `enum:TG_DONVI` |
| `TG_HienNgay` | `tg_hien_ngay` | text | `giu` |
| `TG_GhiChu` | `tg_ghi_chu` | text | `giu` |
| `MaDT` | `doi_tac_code` | text | `ma_ngoai:DoiTac` |
| `HHNCC_Muc` | `hhncc_muc` | text | `giu` |
| `GiaNCC` | `gia_ncc` | numeric(18,0) | `tien` |
| `CachBan` | `cach_ban` | text | `enum:CACH_BAN` |
| `*` | `extra` | jsonb | `json` |
<!-- /sinh -->

### 5.2 fin.phan_bo_thanh_toan ← ThanhToan.DanhSachCN

Chuỗi `"CN000012:500000, CN000013:200000"` (`Sales.js:tc_cnAlloc_`), tách theo `,`/`;` rồi `:`. Cặp sai dạng → bỏ, cảnh báo `phan_bo_sai`. Công nợ thuộc P7 nên giữ mã `cong_no_code`.

<!-- sinh:con:fin.phan_bo_thanh_toan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaCN` | `cong_no_code` | text | `ma_ngoai:CongNo` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
<!-- /sinh -->

### 5.3 ops.du_an_dong_don ← DuAn.DongDon

Mảng JSON các `ID` của `ChiTietDon` (`Projects.js:da_dongDon_`); không phải JSON thì tách theo dấu phẩy.

<!-- sinh:con:ops.du_an_dong_don -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `*` | `chi_tiet_don_id` | uuid | `fk:sales.chi_tiet_don!` |
<!-- /sinh -->

### 5.4 ops.cong_viec_checklist ← CongViec.Checklist

JSON `[{t, x, u, at}]` (`Tasks.js:cl_parse_`); phần tử là chuỗi thì coi là `t`. Không phải JSON thì mỗi dòng một mục, `xong = false`. Mục có `t` trống bị bỏ.

<!-- sinh:con:ops.cong_viec_checklist -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `t` | `noi_dung` | text | `giu` |
| `x` | `xong` | boolean | `mot_la_true` |
| `u` | `nguoi_tick` | uuid | `fk:sys.users` |
| `at` | `luc` | timestamptz | `thoi_diem` |
<!-- /sinh -->

## 6. Ẩn danh (anonymize)

Khóa `ANON_KEY` (≥ 32 ký tự, không commit), HMAC-SHA256: cùng giá trị gốc → cùng giá trị giả ở mọi bảng (MST của khách và của báo giá vẫn khớp). Giá trị cần duy nhất được xử lý theo thứ tự đã sắp nên kết quả tất định; trùng thì sinh lại.

| Loại | Cách thay |
|---|---|
| Tên người, tên doanh nghiệp, địa chỉ | faker `vi`, gieo bằng HMAC; giữ tiền tố "Công ty TNHH…" |
| SĐT | giữ `0` + 2 số nhà mạng, đổi 7 số |
| MST | giữ 2 số đầu và dạng `-NNN`, chữ số kiểm tra hợp lệ |
| CCCD | giữ 3 số mã tỉnh, đổi 9 số |
| Email | `<tên giả>.<n>@example.com` |
| Tên đăng nhập | `user<4 số>` (giữ `admin`) |
| Mã định danh, serial, ZaloUID, mã vận đơn | cùng dạng ký tự (số → số, chữ → chữ) |
| Link Drive | link giả |
| Văn bản tự do của dữ liệu khách (GhiChu, NoiDung, MoTa, TieuDe…) | **thay toàn bộ** bằng câu giả độ dài tương đương (chủ dự án chốt ở S3) |
| `KH_Token`, `ChiTietDon.KhoiPhuc` | xóa |
| `MatKhauHash`, `Salt` | salt mới + hash của `ANON_TEST_PASSWORD`, giữ dạng pbkdf2 hoặc SHA-256 cũ |

`gia_tri` trong `issues.jsonl` của extract là giá trị gốc nên bị xóa khi chép sang thư mục ẩn danh.

Giá trị gốc mất số 0 đầu thì bản giả cũng mất số 0, để transform vẫn thấy lỗi định dạng như trên dữ liệu thật. Bảng `CH_*` giữ nguyên (D11). Danh sách cột đầy đủ: `tools/migrate/src/lenh/anonymize.ts` (`COT_AN_DANH`).

## 7. Verify

| Kiểm tra | Đạt khi |
|---|---|
| `so_dong` | Mỗi sheet: dòng nguồn = dòng nạp + dòng bỏ (có issue); DB khớp kết quả transform; không còn dòng ETL cũ chưa xóa mềm; số dòng bảng con khớp |
| `tong_tien` | `DonHang` TongTien/DaThu/ConLai theo kỳ (`NgayDangKy`) × khách; `ThanhToan.SoTien` theo loại × kỳ × khách; `ChiTietDon`, `BaoGia`, `HopDong` theo khách; tổng dòng báo giá và phân bổ theo phiếu |
| `khoa_ngoai` | Phần tử mảng `uuid[]` tồn tại; không có FK `NOT VALID` (FK thường do Postgres kiểm khi commit) |
| `mau_1_phan_tram` | Mẫu tất định ~1% mỗi bảng (băm `code`, ít nhất 1 dòng): mọi trường DB = kết quả transform; cột `giu` = đúng chuỗi nguồn |
| `pham_vi` | Mỗi người dùng: tập khách theo `scopeCustomers_` (tính lại trên nguồn) = tập theo cây `quan_ly_truc_tiep` và `roles.pham_vi` trong DB |
| `phan_quyen` | Quyền NV/TN/QL/KH trong DB = CH_PhanQuyen |
| `issue_muc_loi` | Không có issue mức `loi` từ extract/anonymize/transform |

`CongNo` ngoài pilot nên chưa đối soát tổng công nợ (ADR-005 bước 6 làm ở S7-CN).
