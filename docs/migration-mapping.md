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
| `ky_thu` | Kỳ công nợ: giữ `YYYY-MM`, `YYYY-Qn`, `YYYY` (Q3a); nhận thêm `12/2024`, `Q4/2024`, `Quý 4/2024`, `năm 2024` (`cn_oldKy_`). Không đọc được → cảnh báo `ky_la`. |
| `ky_thang` | Chỉ `YYYY-MM` (`HoaDonThang.Ky`). |
| `so_blank` | `integer` nhưng ô trống ≠ 0 (`Db.js:NUM_BLANK`): trống → `null` (`ToKhaiXNK`). |
| `phan_tram_xnk` | Như `phan_tram` nhưng `0` → `null` (Q7: hệ cũ coi 0% là chưa nhập và lấy mức mặc định; để trống để số không đổi), ghi `thong_tin` `phu_thu_xnk_0`. |
| `loai_nhac_no` | Nhãn loại nhắc nợ, khớp cả theo tiền tố ("Rủi ro nợ…", "Thông báo nợ lần 1/2…", "TB tạm ngừng…"). Không khớp → `khac` + giữ chuỗi gốc ở `loai_goc`. |
| `dien_giai_cn` | Giữ nguyên `CongNo.DienGiai`; tiền tố `[DVK…]`/`[NOCU]` và nhãn "Thu theo Quý" tách ở `lenh/cong-no.ts` (mục 4.21). |
| `ds_file` | Cột file (kiểu `f`): mỗi dòng một URL, hoặc nhiều URL nối bằng dấu phẩy → `text[]`. |
| `ds_so_hieu` | Số hiệu tài khoản cách nhau `,` `;` hoặc khoảng trắng → `text[]`. |
| `tk_chi_tiet` | Mỗi dòng `Số hiệu = Tên` → `jsonb` `{số hiệu: tên}`. Dòng sai dạng bị bỏ, cảnh báo. |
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

Enum của phí định kỳ và công nợ (S7-CN, ADR-007) nằm ở `packages/domain/src/enum-cong-no.ts` và được gộp vào `ENUM_NGHIEP_VU`: `TT_CN`, `NGUON_CN`, `LOAI_KY`, `LOAI_GIAM_TRU`, `TT_DC`, `KENH_DC`, `LOAI_NHAC_NO`, `KENH_NHAC`, `CAP_DUYET_GH`, `TT_GH`, `TT_RR`.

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
| `TT_LH` | `chua_lien_he` ← Chưa liên hệ · `da_gui_email` ← Đã gửi email · `da_nhan_zalo` ← Đã nhắn Zalo · `da_goi` ← Đã gọi · `khach_hen` ← Khách hẹn · `da_gia_han` ← Đã gia hạn · `khong_gia_han` ← Không gia hạn |
| `TT_DVCH` | `dang_dung` ← Đang dùng · `da_gia_han` ← Đã gia hạn · `ngung` ← Ngừng |
| `TT_SD_CKS` | `dang_dung` ← Đang dùng · `da_thay_the` ← Đã thay thế · `ngung_su_dung` ← Ngừng sử dụng |
| `TT_GOI_HDDT` | `dang_dung` ← Đang dùng · `ngung_dung` ← Ngừng dùng |
| `GOI_CKS` | `nam_1` ← 1 năm · `nam_2` ← 2 năm · `nam_3` ← 3 năm · `nam_4` ← 4 năm |
| `KY_THU_KH` | `thang` ← Tháng · `quy` ← Quý |
| `GD_CH` | `moi` ← Mới · `tu_van` ← Tư vấn · `bao_gia` ← Báo giá · `dam_phan` ← Đàm phán · `thang` ← Thắng · `thua` ← Thua |
| `LOAI_HDCH` | `goi_dien` ← Gọi điện · `zalo` ← Zalo · `gap_truc_tiep` ← Gặp trực tiếp · `email` ← Email · `ghi_chu` ← Ghi chú · `doi_giai_doan` ← Đổi giai đoạn · `bao_gia` ← Báo giá |
| `TT_BG` | `nhap` ← Nháp · `da_gui` ← Đã gửi · `khach_dong_y` ← Khách đồng ý · `yeu_cau_sua` ← Yêu cầu sửa · `chap_nhan` ← Chấp nhận · `tu_choi` ← Từ chối · `het_hieu_luc` ← Hết hiệu lực · `thay_the` ← Thay thế |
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
| `LOAI_VB` | `bao_gia` ← Báo giá · `xac_nhan_don_hang` ← Xác nhận đơn hàng · `hop_dong` ← Hợp đồng · `phu_luc_hop_dong` ← Phụ lục hợp đồng · `de_nghi_thanh_toan` ← Đề nghị thanh toán · `de_nghi_tam_ung` ← Đề nghị tạm ứng · `bien_ban_thanh_ly_hop_dong` ← Biên bản thanh lý hợp đồng · `phieu_yeu_cau_dich_vu` ← Phiếu yêu cầu dịch vụ · `bien_ban_doi_soat` ← Biên bản đối soát · `giay_uy_quyen` ← Giấy ủy quyền |
| `TT_VB` | `nhap` ← Nháp · `da_gui` ← Đã gửi · `da_ky` ← Đã ký · `thay_the` ← Thay thế |
| `BEN_THANH_TOAN` | `ben_a` ← Bên A · `khach_cuoi` ← Khách cuối |
| `TT_DT` | `dang_hop_tac` ← Đang hợp tác · `ngung` ← Ngừng |
| `TT_HH` | `chua_chi` ← Chưa chi · `da_chi` ← Đã chi |
| `TT_GTD` | `da_gui` ← Đã gửi · `doi_tac_da_nhan` ← Đối tác đã nhận · `can_bo_sung_ho_so` ← Cần bổ sung hồ sơ · `doi_tac_da_lien_he_khach` ← Đối tác đã liên hệ khách · `da_gui_bao_gia` ← Đã gửi báo giá · `khach_dong_y_dung` ← Khách đồng ý dùng · `da_ban_giao` ← Đã bàn giao · `vuong_mac` ← Vướng mắc · `khach_khong_dung` ← Khách không dùng · `khong_nhan_duoc` ← Không nhận được |
| `HHGT_KIEU` | `hoa_hong_cong_ty_nhan` ← % hoa hồng công ty nhận · `gia_ncc_ban` ← % giá NCC bán · `so_tien_moi_don` ← Số tiền mỗi đơn · `khong_tinh` ← Không tính |
| `CACH_THANH_TOAN` | `tra_truoc_tung_vu` ← Trả trước từng vụ · `doi_soat_cuoi_thang` ← Đối soát cuối tháng |
| `TT_DX` | `cho_duyet` ← Chờ duyệt · `can_bo_sung` ← Cần bổ sung · `da_duyet` ← Đã duyệt · `da_chi` ← Đã chi · `tu_choi` ← Từ chối · `da_huy` ← Đã hủy |
| `CHE_DO_DX` | `noi_tiep` ← Nối tiếp · `song_song` ← Song song |
| `NHOM_DX` | `nhan_su` ← Nhân sự · `tai_chinh` ← Tài chính · `hanh_chinh` ← Hành chính · `nghiep_vu` ← Nghiệp vụ · `khac` ← Khác |
| `TT_KPI` | `da_chot` ← Đã chốt · `nv_xac_nhan` ← NV đã xác nhận · `da_chi_dot_1` ← Đã chi đợt 1 · `da_chi_du` ← Đã chi đủ |
| `CHE_DO_LUONG` | `luong_3p` ← 3P · `cong_doan` ← Công đoạn · `khong_ap_dung` ← Không áp dụng |
| `CACH_THUE` | `luy_tien` ← Lũy tiến · `khau_tru_10` ← Khấu trừ 10% · `khong_khau_tru` ← Không khấu trừ |
| `LOAI_L3P` | `tham_so` ← Tham số · `bac_p2` ← Bậc P2 · `phu_cap` ← Phụ cấp · `nhom_p3` ← Nhóm P3 · `thuong_chot` ← Thưởng chốt |
| `CACH_TL` | `co_dinh` ← Cố định · `phan_tram` ← % giá bán |
| `LOAI_KY_NV` | `tuan` ← Tuần · `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm |
| `TT_BCNV` | `nhap` ← Nháp · `da_gui` ← Đã gửi · `da_xem` ← Đã xem |
| `TT_BGNV` | `nhap` ← Nháp · `da_chot` ← Đã chốt · `da_chuyen_giao` ← Đã chuyển giao |
| `TT_BGKH` | `nhap` ← Nháp · `da_ban_giao` ← Đã bàn giao |
| `LY_DO_BGKH` | `ket_thuc_hop_dong` ← Kết thúc hợp đồng · `khach_tu_lam_ke_toan` ← Khách tự làm kế toán · `chuyen_sang_don_vi_khac` ← Chuyển sang đơn vị khác · `ban_giao_dinh_ky` ← Bàn giao định kỳ · `khach_yeu_cau` ← Khách yêu cầu · `khac` ← Khác |
| `HINH_THUC_HS` | `ban_goc` ← Bản gốc · `ban_sao` ← Bản sao · `file_dien_tu` ← File điện tử · `ban_goc_file_dien_tu` ← Bản gốc + file điện tử · `thiet_bi` ← Thiết bị |
| `NGUON_BG` | `bao_cao_da_nop` ← Báo cáo đã nộp · `chung_tu_da_nhan` ← Chứng từ đã nhận · `chu_ky_so` ← Chữ ký số · `tai_khoan_dang_nhap` ← Tài khoản đăng nhập · `hop_dong` ← Hợp đồng · `giay_phep_kd` ← Giấy phép KD · `goi_hoa_don_dien_tu` ← Gói hóa đơn điện tử |
| `TT_KS` | `cho_tra_loi` ← Chờ trả lời · `da_tra_loi` ← Đã trả lời · `can_xu_ly` ← Cần xử lý · `da_xu_ly` ← Đã xử lý · `het_han` ← Hết hạn |
| `LOAI_KS` | `sau_ho_so` ← Sau hồ sơ · `dinh_ky` ← Định kỳ |
| `KENH_KS` | `email` ← Email · `zalo` ← Zalo · `link` ← Link |
| `TT_ZNS_CD` | `nhap` ← Nháp · `cho_duyet` ← Chờ duyệt · `tu_choi` ← Từ chối · `da_duyet` ← Đã duyệt · `dang_gui` ← Đang gửi · `dung` ← Dừng · `xong` ← Xong |
| `LICH_ZNS` | `ngay` ← Gửi ngay · `hen` ← Hẹn giờ · `chia_dot` ← Chia đợt |
| `NGUON_ZNS` | `tu_dong` ← Tự động · `chien_dich` ← Chiến dịch |
| `TT_ZNS_GUI` | `dang_cho` ← Đang chờ · `thanh_cong` ← Thành công · `loi` ← Lỗi · `chan` ← Chặn · `khong_ro` ← Không rõ |
| `TAG_ZNS` | `giao_dich` ← Giao dịch · `cham_soc` ← Chăm sóc · `quang_ba` ← Quảng bá |
| `TT_CN` | `cho_so_lieu` ← Chờ số liệu · `chua_thu` ← Chưa thu · `thu_mot_phan` ← Thu 1 phần · `da_thu` ← Đã thu |
| `NGUON_CN` | `phi_dinh_ky` ← Phí định kỳ · `no_cu` ← Nợ cũ · `nhap_tay` ← Nhập tay |
| `LOAI_KY` | `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm |
| `LOAI_GIAM_TRU` | `xoa_no` ← Xóa nợ không thu được · `no_dau_ky_da_thu` ← Nợ đầu kỳ đã thu trước khi dùng app · `dieu_chinh_khac` ← Điều chỉnh khác |
| `TT_DC` | `nhap` ← Nháp · `da_gui` ← Đã gửi · `khach_dong_y` ← Khách đồng ý · `co_chenh_lech` ← Có chênh lệch · `da_xu_ly` ← Đã xử lý |
| `KENH_DC` | `email` ← Email · `zalo_tay` ← Zalo · `ghi_nhan` ← Ghi nhận |
| `LOAI_NHAC_NO` | `tu_dong` ← Tự động · `gui_tay` ← Gửi tay · `goi_dien` ← Gọi điện · `zalo` ← Zalo · `gap_truc_tiep` ← Gặp trực tiếp · `gui_van_ban` ← Gửi văn bản · `gia_han` ← Gia hạn · `thong_bao_no_1` ← Thông báo nợ lần 1 · `thong_bao_no_2` ← Thông báo nợ lần 2 · `thong_bao_tam_ngung` ← TB tạm ngừng · `rui_ro_ket_qua` ← Rủi ro nợ · `khac` ← Khác |
| `KENH_NHAC` | `email` ← Email · `dien_thoai` ← Điện thoại · `zalo` ← Zalo · `truc_tiep` ← Gặp trực tiếp · `gui_van_ban` ← Gửi văn bản · `noi_bo` ← Nội bộ · `khac` ← Khác |
| `CAP_DUYET_GH` | `truong_nhom` ← Trưởng nhóm · `giam_doc` ← Giám đốc |
| `TT_GH` | `cho_duyet` ← Chờ duyệt · `da_duyet` ← Đã duyệt · `tu_choi` ← Từ chối · `huy` ← Hủy |
| `TT_RR` | `dang_xu_ly` ← Đang xử lý · `cho_gd_duyet_tam_ngung` ← Chờ GĐ duyệt tạm ngừng · `da_tam_ngung` ← Đã tạm ngừng · `da_giai_quyet` ← Đã giải quyết |
| `CHU_KY_CV` | `thang` ← Tháng · `quy` ← Quý · `nam` ← Năm · `su_vu` ← Sự vụ |
| `TT_CT` | `chua_nhan` ← Chưa nhận · `da_nhan` ← Đã nhận · `thieu` ← Thiếu · `khong_phat_sinh` ← Không phát sinh |
| `TT_BC` | `nhap` ← Nháp · `cho_tn_duyet` ← Chờ TN duyệt · `cho_gd_duyet` ← Chờ GĐ duyệt · `cho_kh_duyet` ← Chờ KH duyệt · `tra_ve` ← Trả về · `da_duyet` ← Đã duyệt · `da_nop_cho_chap_nhan` ← Đã nộp – chờ chấp nhận · `cho_ql_xac_nhan` ← Chờ QL xác nhận · `hoan_tat` ← Hoàn tất |
| `TINH_TRANG_PS` | `co_phat_sinh` ← Có phát sinh · `khong_phat_sinh` ← Không phát sinh |
| `TINH_TRANG_PS_CH` | `tat_ca` ← Tất cả · `co_phat_sinh` ← Có phát sinh · `khong_phat_sinh` ← Không phát sinh |
| `KY_BC` | `thang` ← Tháng · `quy` ← Quý · `thang_quy` ← Tháng/Quý · `nam` ← Năm · `lan_phat_sinh` ← Lần phát sinh |
| `KQ_CQ` | `chap_nhan` ← Chấp nhận · `khong_chap_nhan` ← Không chấp nhận |
| `TT_YC` | `chua_xu_ly` ← Chưa xử lý · `da_xu_ly` ← Đã xử lý |
| `LOAI_LICH` | `phap_luat` ← Pháp luật · `quan_ly_dnl` ← Quản lý DNL |
| `MANG_LICH` | `thue` ← Thuế · `ke_toan_kiem_toan` ← Kế toán – Kiểm toán · `bao_hiem_lao_dong` ← Bảo hiểm – Lao động · `dau_tu_doanh_nghiep` ← Đầu tư – Doanh nghiệp · `moi_truong_khac` ← Môi trường – Khác · `noi_bo_dnl` ← Nội bộ DNL |
| `CHU_KY_LICH` | `thang` ← Tháng · `quy` ← Quý · `sau_thang` ← 6 tháng · `nam` ← Năm · `mot_lan` ← Một lần |
| `CHE_DO_KT` | `tt_133` ← TT 133 · `tt_99` ← TT 99 · `tt_200` ← TT 200 (cũ) |
| `HE_THONG_TK` | `tt_133` ← TT 133 · `tt_99` ← TT 99 |
| `PHAN_MEM_KT` | `misa_sme` ← MISA SME · `misa_amis` ← MISA AMIS · `fast_accounting` ← Fast Accounting · `smart_pro` ← Smart Pro · `bravo` ← Bravo · `effect` ← Effect · `excel` ← Excel · `khac` ← Khác |
| `HINH_THUC_PM` | `online` ← Online · `cai_may` ← Cài máy |
| `TT_PQ` | `co` ← Có · `chua` ← Chưa · `khong_ap_dung` ← Không áp dụng |
| `TT_KHOA_SO` | `da_khoa` ← Đã khóa · `da_mo_khoa` ← Đã mở khóa |
| `LOAI_THUE` | `gtgt` ← GTGT · `tndn` ← TNDN · `tncn` ← TNCN · `ttdb` ← TTĐB · `nha_thau` ← Nhà thầu · `khac` ← Khác |
| `TT_NO` | `con_no` ← Còn nợ · `da_nop_du` ← Đã nộp đủ |
| `TT_NO_BH` | `con_no` ← Còn nợ · `da_nop_du` ← Đã nộp đủ · `da_chuyen_ky_sau` ← Đã chuyển kỳ sau |
| `KHOAN_BH` | `bhxh_bhyt_bhtn` ← BHXH, BHYT, BHTN · `kinh_phi_cong_doan` ← Kinh phí công đoàn |
| `HANH_DONG_BC` | `tao` ← Tạo phiếu · `gui_duyet` ← Gửi duyệt · `gui_lai` ← Gửi lại sau bổ sung · `duyet_tn` ← Trưởng nhóm duyệt · `duyet_gd` ← Ban QL/GĐ duyệt · `tra_ve` ← Trả về · `gui_kh` ← Gửi cho khách duyệt · `kh_duyet` ← Khách hàng duyệt · `kh_yeu_cau_sua` ← Khách yêu cầu chỉnh sửa · `nop_cq` ← Nộp cơ quan · `cq_chap_nhan` ← Cơ quan chấp nhận · `cq_tu_choi` ← Cơ quan KHÔNG chấp nhận · `ql_xac_nhan` ← QL xác nhận · `kiem_tra_lai` ← Yêu cầu kiểm tra lại · `hoan_tat` ← Hoàn tất · `gui_ket_qua` ← Gửi kết quả cho khách · `ghi_no_thue` ← Ghi nợ thuế · `ql_xac_nhan_bang_viec` ← Quản lý xác nhận qua Bảng việc · `khac` ← Khác |
| `LOAI_KHOAN_NO` | `thue` ← Thuế · `bao_hiem` ← Bảo hiểm |
| `HANH_DONG_KHOA_SO` | `khoa` ← Khóa · `mo` ← Mở |
<!-- /sinh -->

## 4. Bảng

### 4.1 NguoiDung → sys.users

- `MatKhauHash`: `pbkdf2$<vòng>$<64 hex>` → `password_algo = legacy_pbkdf2`; 64 hex → `legacy_sha256`; trống → không có mật khẩu (phải đặt lại). Định dạng khác → `loi` `mat_khau_sai_dinh_dang`, không chuyển mật khẩu.
- `Salt`: giữ **đúng chuỗi** 16 hex (`String(u.Salt)` của `Auth.js`). Không phải 16 hex (Sheets đã đổi thành số) → `loi` `salt_hong`, không chuyển mật khẩu (S2 rủi ro 1).
- `VaiTro` → `role_id` qua `sys.roles.code` (`Nhân viên`→NV, `Trưởng nhóm`→TN, `Quản lý`→QL, `Admin`→AD, `Khách hàng`→KH, `Nhà cung cấp`→NCC). Nhãn khác → bỏ dòng. Cần `db:seed` trước.
- `Mang`: `Tất cả`/trống → `tat_ca`, `Kế toán` → `ke_toan`, `Pháp lý` → `phap_ly`. `TrangThai`: `Hoạt động`/trống → `hoat_dong`, `Khóa` → `khoa`, nhãn lạ → `khoa` (an toàn) + cảnh báo.
- `HoTen` trống → lấy tên đăng nhập. Tên đăng nhập trùng sau khi đổi chữ thường → bỏ dòng sau.
- `MaDT` (tài khoản nhà cung cấp) → `users.doi_tac_id` (K18); mã không có trong `DoiTac` thì để trống, cảnh báo.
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
| `MaDT` | `doi_tac_id` | uuid | `fk:crm.doi_tac` |
| `TrangThai` | `status` | text | `trang_thai_nd` |
| `LanDangNhapCuoi` | `last_login_at` | timestamptz | `thoi_diem` |
| `DoiMK` | `must_change_password` | boolean | `co_khong:false` |
<!-- /sinh -->

### 4.2 CH_PhanQuyen → sys.role_permissions

Không theo dạng cột-cột: mỗi dòng là một mã quyền, mỗi cột vai trò là ô Có/Không.
- `NhanVien`/`TruongNhom`/`QuanLy`/`KhachHang` = `Có` → có dòng `(role NV/TN/QL/KH, ChucNang)`. Quyền của bốn vai trò này trong DB được đặt **đúng bằng** sheet (thêm thiếu, xóa thừa).
- `AD` có mọi quyền, `NCC` không có quyền nào (`Config.js:PERMISSIONS`).
- `MoTa` → `sys.permissions.mo_ta`.
- `ZNS_CD`, `ZNS_DUYET` (3.16.30, K35a) chuyển như mã khác; export cũ hơn không có thì dùng ma trận mặc định.
- Mã khác không thuộc các mã của hệ → `loi` `ma_quyen_la`, bỏ qua. Mã lặp lại (sheet thật có 6 dòng trùng, V6): cùng giá trị → `canh_bao`, khác giá trị → `loi`; giữ dòng đầu. Mã thiếu trên sheet → dùng ma trận mặc định, `canh_bao`.

### 4.3 CH_DanhMuc → sys.danh_muc, sys.cai_dat

Dòng `Nhom = CaiDat` sang `sys.cai_dat`: `GiaTri = "Ten=giá trị"` tách ở dấu `=` đầu tiên (`Db.js:setting_`) → `ten`, `gia_tri`; `ID` → `code`; `MoTa` → `mo_ta`. Tên trống hoặc lặp lại → bỏ (giữ dòng đầu), `canh_bao`. Các nhóm khác sang `sys.danh_muc` theo bảng dưới.

**Chỉ khóa trong danh sách cho phép được chuyển** (`tools/migrate/src/mapping/cai-dat.ts`), vì nhóm này lẫn bí mật. Khóa lạ mặc định không chuyển (`thong_tin`). Hệ mới đọc thêm khóa cũ thì thêm vào danh sách.

| Chuyển | Khóa |
|---|---|
| API hệ mới đang đọc | `TenCongTy`, `TenVietTat`, `VAT_MacDinh`, `PhuThuXNK_MacDinh`, `HanThanhToanNgay`, `HanThuQuyNgay`, `KyHieuHD_KT`, `KyHieuHD_PL`, `BoChungTu`, `BG_HanLinkNgay`, `BC_HanLinkNgay`, `DC_HanXacNhanNgay`, `NhacNo_CauHinh`, `RuiRoNo_CauHinh`, `GH_MocNhac`, `WebBat`, `WebNguoiNhan` |
| ETL đọc | `MauSinhChecklist`, `BangViec_CauHinh` |
| Thông tin công ty, in văn bản | Các khóa còn lại của `Docs.js:DOC_SETTING_KEYS` (MST, địa chỉ, tài khoản ngân hàng, mẫu nội dung chuyển khoản…) |
| Không chuyển | Mọi khóa khác, gồm `ZNS_NganSach`, `ZNS_TuDong`, `ZNS_ChienDich`, `ZNS_TranNgay` (mục 4.50), `Web*`, `Zalo*`, `Email*`, `SaoLuu_*`, `LogoCongTy`, `ChiaSeFile` và bốn công tắc `LapPhiTuDong`, `SinhViecTuDong`, `NhacBaoCaoTuDong`, `NhacGiaHanTuDong` |

- **Bí mật không đi qua bước nào:** `extract`, `anonymize` và bản chép `staging` của `load --nguon` giữ dòng nhưng chỉ còn `Ten=`; issue không ghi giá trị cài đặt.
- **Công tắc job:** `NhacNo_CauHinh`, `RuiRoNo_CauHinh` trùng tên giữa hai hệ nên ETL giữ tham số và ép `"bat": false` (JSON hỏng → `{"bat":false}`, `cau_hinh_hong`). Mỗi lần `load` lại đều tắt hai công tắc này.
- **Dòng do bản ETL cũ đã nạp:** `load` xóa hẳn dòng `sys.cai_dat` có trong sổ nạp mà khóa không thuộc danh sách. Dòng tạo trên hệ mới không bị đụng. Việc còn lại: `runbook-staging.md` mục 7.5.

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
| `PhuThuXNK` | `phu_thu_xnk` | numeric(5,2) | `phan_tram_xnk` |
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
| `ZNS_TuChoi` | `zns_tu_choi` | boolean | `co_khong:false` |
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

### 4.8a ChuKySo → crm.chu_ky_so

Gia hạn dịch vụ, chữ ký số (S18, việc 2.2 của `ke-hoach-hoan-thien.md`). Trạng thái sử dụng để trống nghĩa là `Đang dùng` (như `cks_view_`). `GoiNam` lạ (ví dụ "5 năm") → `enum_la`, để trống. `ThayBang` chỉ nối được tới chữ ký số có trong file; mồ côi → cảnh báo `mo_coi`, để trống. `LichSu` là JSON; hỏng thì giữ nguyên chuỗi và cảnh báo `json_loi` (API đọc thành rỗng). `FileChungThu` chỉ là link Drive dạng chữ (ADR-003). Bộ đếm mã `CKS` lấy từ `seq.csv` hoặc mã lớn nhất + 1.

<!-- sinh:bang:ChuKySo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `NhaCungCap` | `nha_cung_cap` | text | `danh_muc:NhaCungCap` |
| `TenTrenCKS` | `ten_tren_cks` | text | `giu` |
| `SoSerial` | `so_serial` | text | `giu` |
| `GoiNam` | `goi_nam` | text | `enum:GOI_CKS` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `NguoiGiuToken` | `nguoi_giu_token` | text | `giu` |
| `FileChungThu` | `file_chung_thu` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `TrangThaiLH` | `trang_thai_lh` | text | `enum:TT_LH` |
| `LanNhacCuoi` | `lan_nhac_cuoi` | timestamptz | `thoi_diem` |
| `KenhNhacCuoi` | `kenh_nhac_cuoi` | text | `giu` |
| `TrangThaiSD` | `trang_thai_sd` | text | `enum:TT_SD_CKS` |
| `NgayNgung` | `ngay_ngung` | date | `ngay` |
| `LyDoNgung` | `ly_do_ngung` | text | `giu` |
| `ThayBang` | `thay_bang_id` | uuid | `fk:crm.chu_ky_so` |
| `LichSu` | `lich_su` | jsonb | `json` |
<!-- /sinh -->

### 4.8b DichVuCoHan → crm.dich_vu_co_han

`MaDV` không có trong `CH_DichVu` thì giữ nguyên và cảnh báo `ma_dv_la` (tên dịch vụ có thể điền tay ở `TenDV`). `MaDT` giữ dạng mã chữ (`doi_tac_code`, như `ChiTietDon`); cột này ẩn khi người xem không có `GIA_NHAP`.

<!-- sinh:bang:DichVuCoHan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `MaDV` | `ma_dv` | text | `ma_dv` |
| `TenDV` | `ten_dv` | text | `giu` |
| `MaDT` | `doi_tac_code` | text | `ma_ngoai:DoiTac` |
| `NhaCungCap` | `nha_cung_cap` | text | `danh_muc:NhaCungCap` |
| `SoSerial` | `so_serial` | text | `giu` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DVCH` |
| `TrangThaiLH` | `trang_thai_lh` | text | `enum:TT_LH` |
| `LanNhacCuoi` | `lan_nhac_cuoi` | timestamptz | `thoi_diem` |
| `KenhNhacCuoi` | `kenh_nhac_cuoi` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.8c HoaDonDienTu → crm.goi_hddt

Gói hóa đơn điện tử của khách (K08). Số đã dùng, còn lại và mức cảnh báo không lưu: API tính từ Hóa đơn tháng. `SoDaDungDauKy` trống → 0, `TrangThai` trống hoặc lạ → `Đang dùng` (mặc định của cột). Thiếu `GoiSoLuong` → bỏ dòng. `FileHopDong` chỉ là link Drive dạng chữ (ADR-003).

<!-- sinh:bang:HoaDonDienTu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `NhaCungCap` | `nha_cung_cap` | text | `danh_muc:NhaCungCap` |
| `KyHieu` | `ky_hieu` | text | `giu` |
| `GoiSoLuong` | `goi_so_luong` | integer | `so!` |
| `NgayMua` | `ngay_mua` | date | `ngay` |
| `SoDaDungDauKy` | `so_da_dung_dau_ky` | integer | `so` |
| `TrangThai` | `trang_thai` | text | `enum:TT_GOI_HDDT` |
| `FileHopDong` | `file_hop_dong` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
<!-- /sinh -->

### 4.8d KH_CoQuan → crm.co_quan_quan_ly

Cơ quan thuế, BHXH… quản lý khách và tài khoản nộp tiền (K08). `TaiKhoan` là JSON `[{so, nh, ten}]`; `ThuTu` trống → 0. `NguoiCapNhat` → `updated_by`; `CapNhat` bỏ (`updated_at` là giờ nạp). Ẩn danh thay số và tên tài khoản, cán bộ, điện thoại, email, địa chỉ, cú pháp và ghi chú; giữ tên và mã cơ quan.

<!-- sinh:bang:KH_CoQuan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Loai` | `loai` | text | `giu` |
| `TenCoQuan` | `ten_co_quan` | text | `giu` |
| `MaCoQuan` | `ma_co_quan` | text | `giu` |
| `MaDonVi` | `ma_don_vi` | text | `giu` |
| `CuPhapNop` | `cu_phap_nop` | text | `giu` |
| `TaiKhoan` | `tai_khoan` | jsonb | `json` |
| `CanBo` | `can_bo` | text | `giu` |
| `SDT` | `sdt` | text | `giu` |
| `Email` | `email` | text | `giu` |
| `DiaChi` | `dia_chi` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `NguoiCapNhat` | `updated_by` | uuid | `fk:sys.users` |
| `CapNhat` | — | — | `bo` |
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

`fin.thanh_toan.nguon_cu` không có cột nguồn trên sheet `ThanhToan` (S84): `DeXuat.MaTT` cho `de_xuat`, `KPI_Chot.MaTT1`/`MaTT2` cho `kpi`, còn lại null (`Sales.js:tc_source_`).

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

`mau_cong_viec_id`, `bao_cao_id`, `ngay_dau_ky` là cột dẫn xuất (ADR-008). Hai việc **định kỳ** trùng (khách, mẫu, kỳ): giữ cả hai việc, gỡ `mau_cong_viec_id` ở việc đã hủy, rồi ở việc mã lớn hơn (cảnh báo `viec_dinh_ky_trung`, theo `BangViec.js:pm_tasks_`).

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

### 4.19 CH_BacThang → sales.bac_thang

Bảng cấu hình bậc phí theo số hóa đơn (`Billing.js:priceTier_`, `bestMatch_`). Một **khung** = cùng `MaDV` + `MaKH` + `LinhVuc`; trong khung các bậc xếp theo `TuSoHD`.

Cột dẫn xuất (ETL, `lenh/cong-no.ts`):

- `thu_tu` = số dòng trên sheet (1-based) để giữ thứ tự người dùng đã nhập.
- `den_so_hd`: `0` hoặc trống → `null`, nghĩa là "từ `TuSoHD` trở lên".
- `chi_khi_khong_hd`: dòng `TuSoHD = 0` và `DenSoHD` không dương là bậc "tháng không có hóa đơn" — **chỉ khi** khung còn bậc khác có `TuSoHD > 0`. Khung chỉ có một dòng `0–0` thì đó là bậc duy nhất, áp cho mọi số hóa đơn.
- Bậc vượt mức (`moi_them_hd`, `phi_them`) chỉ áp khi cả hai cột dương; ngược lại cả hai về `null` (CHECK `bac_thang_vuot_muc_chk`).

Khung có lỗ hổng hoặc chồng lấn bậc không bị sửa, `verify` ghi cảnh báo `bac_thang_lo_hong` (Q2).

<!-- sinh:bang:CH_BacThang -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaDV` | `ma_dv` | text | `ma_dv!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `LinhVuc` | `linh_vuc` | text | `enum:LINH_VUC` |
| `TuSoHD` | `tu_so_hd` | integer | `so` |
| `DenSoHD` | `den_so_hd` | integer | `so` |
| `MucPhi` | `muc_phi` | numeric(18,0) | `tien` |
| `MoiThemHD` | `moi_them_hd` | integer | `so` |
| `PhiThem` | `phi_them` | numeric(18,0) | `tien` |
<!-- /sinh -->

### 4.20 HoaDonThang → fin.hoa_don_thang

Số liệu hóa đơn từng tháng, đầu vào của phí bậc thang. Kỳ chỉ nhận `YYYY-MM` (`ky_thang!`, kỳ lạ → bỏ dòng).

- `khong_phat_sinh` suy từ `GhiChu` chứa "Không phát sinh" (`Billing.js:hd_khongPS_` ghi chuỗi này); hệ mới có cột riêng, `GhiChu` vẫn giữ nguyên.
- `ToKhaiXNK` dùng quy tắc `so_blank`: ô trống ≠ 0 (`Db.js:NUM_BLANK`) — trống nghĩa là "theo hồ sơ khách", `0` nghĩa là đã kiểm và không có tờ khai.
- Unique `(khach_hang_id, ky)` khi `deleted_at is null` (hệ cũ chặn ở `Api.js`): nguồn trùng thì giữ dòng đầu, dòng sau bỏ (lỗi `bo_dong`).

<!-- sinh:bang:HoaDonThang -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `SoHD_DauVao` | `so_hd_dau_vao` | integer | `so` |
| `SoHD_DauRa` | `so_hd_dau_ra` | integer | `so` |
| `TongTien_DauVao` | `tong_tien_dau_vao` | numeric(18,0) | `tien` |
| `TongTien_DauRa` | `tong_tien_dau_ra` | numeric(18,0) | `tien` |
| `ThueGTGT_DauVao` | `thue_gtgt_dau_vao` | numeric(18,0) | `tien` |
| `ThueGTGT_DauRa` | `thue_gtgt_dau_ra` | numeric(18,0) | `tien` |
| `ToKhaiXNK` | `to_khai_xnk` | integer | `so_blank` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.21 CongNo (+ CongNo_LT) → fin.cong_no

Sheet lưu trữ `CongNo_LT` (`Archive.js`, cùng tiêu đề) nếu có trong export thì gộp vào, `luu_tru = true`. Tab này không hiện trên thanh tab của bản thật (`docs/input/headers-diff.md`) nên ETL coi là **tùy chọn**: không có thì mọi dòng `luu_tru = false`.

Nguyên tắc: **chép nguyên số của hệ cũ, không tính lại** (ADR-007 mục 7).

Cột dẫn xuất (`lenh/cong-no.ts`):

- `Ky` → `loai_ky` (`thang`/`quy`/`nam`) và `ngay_dau_ky` (= `Finance.js:fin_kyStart_`). Giữ cả ba dạng kỳ `YYYY-MM`, `YYYY-Qn`, `YYYY` (Q3a); nhận thêm `12/2024`, `Q4/2024`, `Quý 4/2024`, `năm 2024` như `cn_oldKy_`.
- `DienGiai` → `nguon`, `kh_dich_vu_id`, `quy_thu`, `dien_giai`:
  - tiền tố `[DVKxxxxx]` → `nguon = phi_dinh_ky` + `kh_dich_vu_id`; mã không còn dịch vụ khách → `nhap_tay` + cảnh báo `dvk_mo_coi`;
  - `[NOCU]` → `nguon = no_cu`; còn lại → `nguon = nhap_tay`;
  - hậu tố "· Thu theo Quý n/YYYY" (`Billing.js:QUY_TAG`) → `quy_thu = YYYY-Qn`;
  - `dien_giai` giữ phần chữ còn lại (trống → `null`).
- `LyDoGiamTru` → `loai_giam_tru` theo nhãn trước dấu `:`; không khớp mà có `GiamTru > 0` → `dieu_chinh_khac`. `giam_tru_boi`, `giam_tru_luc` không có trong nguồn → `null`.
- `da_thu_khi_lap` = `DaThu` − tổng phân bổ phiếu thu trỏ vào khoản này (phần đã thu trước khi dùng app, không có phiếu thu). Phân bổ vượt `DaThu` → `0` + cảnh báo `phan_bo_vuot`.
- `TrangThai` trống → suy từ số tiền (`Billing.js:debtStatus_`) + cảnh báo `trang_thai_cn_thieu`.
- `ConLai` **không nạp**: `con_lai` là cột sinh trong DB (`tong_tien − da_thu − giam_tru`). `verify` đối soát `ConLai` nguồn với cột sinh, lệch thì cảnh báo `lech_cong_thuc_cn`.
- CHECK `tong_tien = so_tien + tien_vat`: dòng sửa tay có thể lệch. ETL giữ `TongTien` và `SoTien` (hai số khách nhìn thấy), đặt lại `tien_vat = tong_tien − so_tien` và ghi cảnh báo `lech_tong_tien_cn`.
- Unique lập phí `(khach_hang_id, ma_dv, ky)` trên dòng `phi_dinh_ky` (Q6): nguồn trùng thì dòng sau giữ nguyên mọi số nhưng đổi `nguon = nhap_tay` + cảnh báo `trung_khoa_lap_phi` (không mất dòng nào).

<!-- sinh:bang:CongNo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaCN` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Ky` | `ky` | text | `ky_thu!` |
| `MaDV` | `ma_dv` | text | `ma_dv` |
| `SoLuongHD` | `so_luong_hd` | integer | `so` |
| `DonGia` | `don_gia` | numeric(18,0) | `tien` |
| `PhuThu` | `phu_thu` | numeric(18,0) | `tien` |
| `GiamGia` | `giam_gia` | numeric(18,0) | `tien` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `ThueVAT` | `thue_vat` | text | `enum:VAT` |
| `TienVAT` | `tien_vat` | numeric(18,0) | `tien` |
| `TongTien` | `tong_tien` | numeric(18,0) | `tien` |
| `DaThu` | `da_thu` | numeric(18,0) | `tien` |
| `ConLai` | — | — | `bo` |
| `HanTT` | `han_tt` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_CN` |
| `DienGiai` | `dien_giai` | text | `dien_giai_cn` |
| `SoHDXuat` | `so_hd_xuat` | text | `giu` |
| `NgayHDXuat` | `ngay_hd_xuat` | date | `ngay` |
| `HanGiaHan` | `han_gia_han` | date | `ngay` |
| `GiaHanLan` | `gia_han_lan` | integer | `so` |
| `FileHDXuat` | `file_hd_xuat` | text | `giu` |
| `GiamTru` | `giam_tru` | numeric(18,0) | `tien` |
| `LyDoGiamTru` | `ly_do_giam_tru` | text | `giu` |
<!-- /sinh -->

### 4.21a KhaoSat → crm.khao_sat (K28)

Phiếu khảo sát hài lòng. `Token` cũ (`chuỗi|hạn`) chỉ giữ hạn (`het_han`): link đã gửi cho khách không còn dùng được, link mới dùng `sys.public_link`. `NguoiGui = HỆ THỐNG` → `tu_dong = true`, người gửi trống; dòng tự gửi trùng (khách, loại, nguồn) giữ như phiếu thường. `Diem`, `NPS` ngoài thang để trống; `TrangThai` trống suy theo điểm. Cài đặt `KhaoSat_CauHinh` chuyển nguyên, `bat` bị ép tắt.

<!-- sinh:bang:KhaoSat -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaKS` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Loai` | `loai` | text | `enum:LOAI_KS!` |
| `Nguon` | `nguon` | text | `giu` |
| `NgayGui` | `ngay_gui` | timestamptz | `thoi_diem` |
| `Kenh` | `kenh` | text | `enum:KENH_KS` |
| `Token` | — | — | `bo` |
| `TrangThai` | `trang_thai` | text | `enum:TT_KS` |
| `Diem` | `diem` | integer | `so_blank` |
| `NPS` | `nps` | integer | `so_blank` |
| `TieuChi` | `tieu_chi` | jsonb | `json` |
| `YKien` | `y_kien` | text | `giu` |
| `LucTraLoi` | `luc_tra_loi` | timestamptz | `thoi_diem` |
| `NguoiTraLoi` | `nguoi_tra_loi` | text | `giu` |
| `NV` | `nv_id` | uuid | `fk:sys.users` |
| `XuLy` | `xu_ly` | text | `giu` |
| `NguoiXuLy` | `nguoi_xu_ly` | uuid | `fk:sys.users` |
| `NgayXuLy` | `ngay_xu_ly` | timestamptz | `thoi_diem` |
| `NguoiGui` | `nguoi_gui` | uuid | `fk:sys.users` |
<!-- /sinh -->

### 4.22 DoiChieuCN → fin.doi_chieu

Phiếu đối chiếu công nợ gửi khách. `Token` **không chuyển** (Q12): link xác nhận của hệ mới dùng `sys.public_link`, chỉ lưu hash. `ChiTiet` giữ nguyên JSON. `TrangThai` trống → `nhap`.

<!-- sinh:bang:DoiChieuCN -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDC` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `DauKy` | `dau_ky` | numeric(18,0) | `tien` |
| `PhatSinh` | `phat_sinh` | numeric(18,0) | `tien` |
| `DaThu` | `da_thu` | numeric(18,0) | `tien` |
| `CuoiKy` | `cuoi_ky` | numeric(18,0) | `tien` |
| `ChiTiet` | `chi_tiet` | jsonb | `json` |
| `NgayLap` | `ngay_lap` | timestamptz | `thoi_diem` |
| `NguoiLap` | `nguoi_lap` | uuid | `fk:sys.users` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DC` |
| `NgayGui` | `ngay_gui` | timestamptz | `thoi_diem` |
| `Kenh` | `kenh` | text | `enum:KENH_DC` |
| `Token` | — | — | `bo` |
| `KH_Luc` | `kh_luc` | timestamptz | `thoi_diem` |
| `KH_Ten` | `kh_ten` | text | `giu` |
| `KH_SoTien` | `kh_so_tien` | numeric(18,0) | `tien` |
| `KH_YKien` | `kh_y_kien` | text | `giu` |
| `KH_File` | `kh_file` | text | `giu` |
| `XuLy` | `xu_ly` | text | `giu` |
| `NhacLan` | `nhac_lan` | integer | `so` |
<!-- /sinh -->

### 4.23 NhacNo → fin.nhac_no

Lịch sử nhắc nợ. `Loai` dùng quy tắc `loai_nhac_no`: khớp nhãn đúng, hoặc khớp theo tiền tố ("Rủi ro nợ…", "Thông báo nợ lần 1/2…", "TB tạm ngừng…"); không khớp → `khac` + giữ chuỗi gốc ở `loai_goc` + cảnh báo `loai_nhac_no_la`.

<!-- sinh:bang:NhacNo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `NgayGio` | `luc` | timestamptz | `thoi_diem` |
| `Loai` | `loai` | text | `loai_nhac_no` |
| `Moc` | `moc` | integer | `so` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `Kenh` | `kenh` | text | `enum:KENH_NHAC` |
| `NguoiThucHien` | `nguoi_thuc_hien` | uuid | `fk:sys.users` |
| `KetQua` | `ket_qua` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `HenTra` | `hen_tra` | date | `ngay` |
<!-- /sinh -->

### 4.24 GiaHanTT → fin.gia_han_tt (+ fin.gia_han_tt_cong_no)

Đề nghị gia hạn hạn thanh toán. `Lan` nhỏ hơn 1 → `1` (CHECK `gia_han_tt_lan_chk`). `TrangThai` trống → `cho_duyet`. Ràng buộc "một khoản chỉ nằm trong một đề nghị đang `cho_duyet`" không đặt được bằng ràng buộc một bảng (điều kiện ở bảng cha) nên để service kiểm (lát e).

<!-- sinh:bang:GiaHanTT -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaGH` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `DsCN` | — | — | `tach:fin.gia_han_tt_cong_no` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `HanCu` | `han_cu` | date | `ngay` |
| `HanMoi` | `han_moi` | date | `ngay` |
| `ThoaThuan` | `thoa_thuan` | text | `giu` |
| `FileDinhKem` | `file_dinh_kem` | text | `giu` |
| `Lan` | `lan` | integer | `so` |
| `CapDuyet` | `cap_duyet` | text | `enum:CAP_DUYET_GH` |
| `NguoiDeNghi` | `nguoi_de_nghi` | uuid | `fk:sys.users` |
| `NgayDeNghi` | `ngay_de_nghi` | timestamptz | `thoi_diem` |
| `NguoiDuyet` | `nguoi_duyet_du_kien` | uuid | `fk:sys.users` |
| `TrangThai` | `trang_thai` | text | `enum:TT_GH` |
| `NguoiQD` | `nguoi_quyet_dinh` | uuid | `fk:sys.users` |
| `NgayQD` | `ngay_quyet_dinh` | timestamptz | `thoi_diem` |
| `YKien` | `y_kien` | text | `giu` |
<!-- /sinh -->

### 4.25 RuiRoNo → fin.rui_ro_no (+ fin.rui_ro_no_nhat_ky)

Hồ sơ rủi ro nợ. `Muc` ngoài 1–3 → `1` + cảnh báo `muc_rui_ro_la`. `TrangThai` trống → `dang_xu_ly`. Partial unique "một hồ sơ đang mở cho mỗi khách" (`rr_case_`): nguồn có nhiều hồ sơ mở cùng khách thì giữ hồ sơ mới nhất, các hồ sơ cũ hơn chuyển `da_giai_quyet` + cảnh báo `rui_ro_trung_ho_so` (không mất dòng nào).

<!-- sinh:bang:RuiRoNo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaRR` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Muc` | `muc` | integer | `so` |
| `NgayVao` | `ngay_vao` | timestamptz | `thoi_diem` |
| `NgayLenMuc` | `ngay_len_muc` | timestamptz | `thoi_diem` |
| `SoThang` | `so_thang` | integer | `so` |
| `TongNo` | `tong_no` | numeric(18,0) | `tien` |
| `BuocTiep` | `buoc_tiep` | text | `giu` |
| `HanBuoc` | `han_buoc` | date | `ngay` |
| `NguoiXuLy` | `nguoi_xu_ly` | uuid | `fk:sys.users` |
| `TrangThai` | `trang_thai` | text | `enum:TT_RR` |
| `NhatKy` | — | — | `tach:fin.rui_ro_no_nhat_ky` |
| `NgayDong` | `ngay_dong` | timestamptz | `thoi_diem` |
<!-- /sinh -->

### 4.26 CH_LichNam → ops.lich_nghia_vu

Việc định kỳ, Bảng việc, báo cáo thuế (mục 4.26–4.39, ADR-008). Cột dẫn xuất và các bước cần nhiều bảng nằm ở `lenh/viec-dinh-ky.ts`.

`Thang` → `integer[]`, `Ngay` → `text[]` (`cuối` → `cuoi`); phần tử sai bị bỏ, cảnh báo. Lịch pháp luật thiếu `CanCu` ghi `(chưa ghi căn cứ)`; lịch một lần thiếu `NamTu` lấy `NamDen` hoặc 2026 (đều cảnh báo, vì DB có CHECK). `MaMau` chuyển thành `ops.mau_cong_viec.lich_nghia_vu_id`; nhiều dòng cùng mẫu thì lấy dòng đang kích hoạt, chưa hết hiệu lực, năm bắt đầu mới nhất.

<!-- sinh:bang:CH_LichNam -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Loai` | `loai` | text | `enum:LOAI_LICH` |
| `Mang` | `mang` | text | `enum:MANG_LICH` |
| `TenViec` | `ten_viec` | text | `giu!` |
| `ChuKy` | `chu_ky` | text | `enum:CHU_KY_LICH` |
| `Thang` | `thang` | integer[] | `giu` |
| `Ngay` | `ngay` | text[] | `giu` |
| `KhongLui` | `khong_lui` | boolean | `co_khong:false` |
| `NamTu` | `nam_tu` | integer | `so` |
| `NamDen` | `nam_den` | integer | `so` |
| `ApDung` | `ap_dung` | text | `giu` |
| `CanCu` | `can_cu` | text | `giu` |
| `HuongDan` | `huong_dan` | text | `giu` |
| `Link` | `link` | text | `giu` |
| `PhuTrach` | `phu_trach` | text | `giu` |
| `MaMau` | — | — | `bo` |
| `NgayRaSoat` | `ngay_ra_soat` | date | `ngay` |
| `NguoiRaSoat` | `nguoi_ra_soat` | uuid | `fk:sys.users` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `NguoiSua` | `updated_by` | uuid | `fk:sys.users` |
| `NgaySua` | `ngay_sua` | timestamptz | `thoi_diem` |
<!-- /sinh -->

### 4.27 CH_MauCongViec → ops.mau_cong_viec

Số ngoài khoảng (`ThangSinh` 1–12, `HanCongThang` 0–6, `NgaySinh`/`HanNgay` 1–31 với việc không phải sự vụ) → để trống, cảnh báo. `ApDung_LinhVuc` đổi sang mã `LINH_VUC` như khách hàng. `sinh_ho_so_chung_tu` bật cho đúng một mẫu theo cài đặt `MauSinhChecklist` (mặc định `M01`). `chi_khach` lấy từ `BangViec_CauHinh.chiKhach`; danh sách không còn khách nào tồn tại thì tắt mẫu (`chi_khach_rong`) vì cột rỗng nghĩa là mọi khách. Cột email chỉ chuyển dữ liệu, chưa bật gửi.

**Cài đặt `BangViec_CauHinh` → `sys.cau_hinh_bang_viec`** (Q11, S7-M2-b2). ETL lưu cấu hình **đã mở rộng** như `BangViec.js:bv_cfg_`, gọi `chuan_hoa_cau_hinh` của `@dnl/domain` với các mẫu việc đã chuyển (trạng thái `kich_hoat` của nguồn, trước khi `chi_khach_rong` tắt mẫu) và `MauSinhChecklist`: nhóm gốc còn thiếu được nối thêm, cột gốc `ct`, `hd`, `phi`, `tb`, `ps` luôn có, mẫu có chu kỳ chưa xếp cột được tự gom thành cột `mau:<mã>`. Nhờ vậy điểm tháng cũ không đổi khi sau này mẫu việc thay đổi. Dòng lưu: `nhom`, `cot`, `buoc`, `duyet_muc` như domain; `so` = `SoCauHinh` (khóa snake_case: `w_cl`, `ql_rieng`, `ql_nhom`, `ql_duyet`, `han_duyet`, `han_duyet_ngay`, `han_pmkt`, `tra_ve_toi_da`, `ngay_ct`) cộng `pmkt_mau`, `pmkt_tu`. `chiKhach` không lưu ở đây mà thành `mau_cong_viec.chi_khach`. Một dòng duy nhất, mã cố định `he_cu`, `tu_ky` = kỳ tháng sớm nhất có việc (không có thì `2020-01`). Không có cài đặt (`thieu_cau_hinh`) hoặc JSON hỏng (`json_loi`) → lưu cấu hình mặc định của hệ cũ (`bv_raw_` trả `{}`), cảnh báo; khóa JSON lạ → `khoa_la` mức `thong_tin`; khóa đã biết nhưng sai hình dạng (ví dụ `cot` không phải mảng, `mau` không phải mảng chuỗi) → bỏ khóa đó, dùng mặc định, cảnh báo `sai_hinh_dang` (hệ cũ lỗi khi mở bảng).

<!-- sinh:bang:CH_MauCongViec -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaMau` | `code` | text | `giu!` |
| `TenViec` | `ten_viec` | text | `giu!` |
| `ApDung_DichVu` | `ap_dung_dich_vu` | text[] | `ds_ma_dv` |
| `ApDung_KyKeKhai` | `ap_dung_ky_ke_khai` | text | `enum:KY_KE_KHAI` |
| `ApDung_LinhVuc` | `ap_dung_linh_vuc` | text[] | `ds_chuoi` |
| `ApDung_LaoDong` | `ap_dung_lao_dong` | boolean | `co_khong:false` |
| `ChuKy` | `chu_ky` | text | `enum:CHU_KY_CV` |
| `ThangSinh` | `thang_sinh` | integer | `so` |
| `NgaySinh` | `ngay_sinh` | integer | `so` |
| `HanNgay` | `han_ngay` | integer | `so` |
| `HanCongThang` | `han_cong_thang` | integer | `so` |
| `LoaiBC` | `loai_bc` | text | `danh_muc:LoaiBaoCao` |
| `UuTien` | `uu_tien` | text | `enum:UU_TIEN` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `DanhMuc` | `danh_muc` | text | `danh_muc:DanhMucCV` |
| `Checklist` | `checklist` | text[] | `dong` |
| `EmailKH` | `email_kh_che_do` | text | `giu` |
| `EmailNgayGui` | `email_kh_ngay_gui` | integer | `so` |
| `EmailTieuDe` | `email_kh_tieu_de` | text | `giu` |
| `EmailNoiDung` | `email_kh_noi_dung` | text | `giu` |
<!-- /sinh -->

### 4.28 CH_QuyTrinhDuyet → sys.quy_trinh_duyet

Đúng ngữ nghĩa `Reports.js:bc_rule_` (Q7), cờ lấy từ `doc_quy_trinh_cu` của `@dnl/domain` trên ô gốc: ô `DuyetGD` trống = Không, các cờ khác trống = Có, trưởng nhóm luôn duyệt (`DuyetTN` không được đọc), `cho_chap_nhan` chỉ bật khi có nộp cơ quan. Quy tắc `co_khong` trong bảng dưới chỉ còn để báo giá trị lạ. Cờ trống trên phiếu: phiếu nháp lấy theo quy trình (`chon_quy_trinh` + `chot_co_quy_trinh`; loại chưa cấu hình dùng `doc_quy_trinh_cu({})`); phiếu đã gửi duyệt đọc như `Reports.js` (GĐ, khách = không; nộp = có; chấp nhận và xác nhận theo nộp). Trùng (`loai_bc`, `tinh_trang_ps`) giữ dòng mã nhỏ nhất.

ETL **sinh thêm** một dòng `Tất cả` (mã `QT-MD-<loại không dấu>`) cho mọi loại báo cáo chưa có, lấy từ phiếu, mẫu việc, mẫu dự án và danh mục `LoaiBaoCao`, với đúng giá trị mặc định ngầm của hệ cũ. Danh sách loại × cấu hình ghi vào `issues.jsonl` (`ma_loi = quy_trinh`, mức `thong_tin`) để rà trước khi chuyển hẳn.

<!-- sinh:bang:CH_QuyTrinhDuyet -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `LoaiBC` | `loai_bc` | text | `giu!` |
| `Ky` | `ky` | text | `enum:KY_BC` |
| `TinhTrangPS` | `tinh_trang_ps` | text | `enum:TINH_TRANG_PS_CH` |
| `DuyetTN` | `duyet_tn` | boolean | `co_khong:true` |
| `DuyetGD` | `duyet_gd` | boolean | `co_khong:false` |
| `DuyetKH` | `duyet_kh` | boolean | `co_khong:true` |
| `XacNhanSauNop` | `xac_nhan_sau_nop` | boolean | `co_khong:true` |
| `NopCQ` | `nop_cq` | boolean | `co_khong:true` |
| `ChoChapNhan` | `cho_chap_nhan` | boolean | `co_khong:true` |
| `BatBuocFile` | `bat_buoc_file` | boolean | `co_khong:true` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.29 CH_HeThongTK → sys.he_thong_tk

Trùng (`che_do`, `so_hieu`) giữ dòng mã nhỏ nhất.

<!-- sinh:bang:CH_HeThongTK -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `CheDo` | `che_do` | text | `enum:HE_THONG_TK` |
| `SoHieu` | `so_hieu` | text | `giu!` |
| `Cap` | `cap` | integer | `so` |
| `TKCha` | `tk_cha` | text | `giu` |
| `Ten` | `ten` | text | `giu` |
| `Nhom` | `nhom` | text | `giu` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.30 CH_MauTK → sys.mau_tk

Bộ tài khoản mẫu theo chế độ kế toán và lĩnh vực.

<!-- sinh:bang:CH_MauTK -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `CheDo` | `che_do` | text | `enum:HE_THONG_TK` |
| `LinhVuc` | `linh_vuc` | text | `enum:LINH_VUC` |
| `DanhSach` | `danh_sach` | text[] | `ds_so_hieu` |
| `DoiChieu` | `doi_chieu` | text[] | `ds_so_hieu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.31 HoSoChungTu (+ HoSoChungTu_LT) → ops.ho_so_chung_tu

Trùng (khách, kỳ, loại chứng từ) giữ dòng **đã nhận / không phát sinh**, rồi dòng có file, rồi dòng mã nhỏ nhất; dòng còn lại bị bỏ (lỗi `bo_dong`).

<!-- sinh:bang:HoSoChungTu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `LoaiChungTu` | `loai_chung_tu` | text | `giu!` |
| `TrangThai` | `trang_thai` | text | `enum:TT_CT` |
| `NgayNhan` | `ngay_nhan` | date | `ngay` |
| `LinkFile` | `link_file` | text | `giu` |
| `NguoiCapNhat` | `nguoi_cap_nhat` | uuid | `fk:sys.users` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.32 BaoCao (+ BaoCao_LT) → ops.bao_cao

`KH_Token` **không chuyển**: phiếu đang `Chờ KH duyệt` thì nhân viên gửi link mới. Cờ quy trình trống lấy theo quy trình duyệt (phiếu đã gửi mà `CanNopCQ` trống = có nộp, như `bc_nop_`). `NgayGuiKetQua` dạng `thời điểm → nơi nhận` tách thành `ngay_gui_ket_qua` và `gui_ket_qua_toi`. `ngay_dau_ky` suy từ `Ky`. `cong_viec_id` và `ops.cong_viec.bao_cao_id` nối hai chiều: bên nào có mã thì bên kia nhận theo.

<!-- sinh:bang:BaoCao -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaBC` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `LoaiBC` | `loai_bc` | text | `danh_muc:LoaiBaoCao` |
| `Ky` | `ky` | text | `giu` |
| `TinhTrangPS` | `tinh_trang_ps` | text | `enum:TINH_TRANG_PS` |
| `NguoiLap` | `nguoi_lap` | uuid | `fk:sys.users` |
| `NgayLap` | `ngay_lap` | date | `ngay` |
| `HanNop` | `han_nop` | date | `ngay` |
| `CanDuyetGD` | `can_duyet_gd` | boolean | `co_khong` |
| `TrangThai` | `trang_thai` | text | `enum:TT_BC` |
| `FileDinhKem` | `file_dinh_kem` | text[] | `ds_file` |
| `NguoiDuyetC1` | `nguoi_duyet_c1` | uuid | `fk:sys.users` |
| `NgayDuyetC1` | `ngay_duyet_c1` | date | `ngay` |
| `NguoiDuyetC2` | `nguoi_duyet_c2` | uuid | `fk:sys.users` |
| `NgayDuyetC2` | `ngay_duyet_c2` | date | `ngay` |
| `CanDuyetKH` | `can_duyet_kh` | boolean | `co_khong` |
| `NgayGuiKH` | `ngay_gui_kh` | timestamptz | `thoi_diem` |
| `KH_Token` | — | — | `bo` |
| `KH_DuyetLuc` | `kh_duyet_luc` | timestamptz | `thoi_diem` |
| `KH_DuyetBoi` | `kh_duyet_boi` | text | `giu` |
| `KH_YKien` | `kh_y_kien` | text | `giu` |
| `LanNop` | `lan_nop` | integer | `so` |
| `NgayNopCQ` | `ngay_nop_cq` | date | `ngay` |
| `MaGiaoDich` | `ma_giao_dich` | text | `giu` |
| `SoTiepNhan` | `so_tiep_nhan` | text | `giu` |
| `FileDaKy` | `file_da_ky` | text[] | `ds_file` |
| `FileTiepNhan` | `file_tiep_nhan` | text[] | `ds_file` |
| `KetQuaCQ` | `ket_qua_cq` | text | `enum:KQ_CQ` |
| `NgayChapNhan` | `ngay_chap_nhan` | date | `ngay` |
| `FileChapNhan` | `file_chap_nhan` | text[] | `ds_file` |
| `CanXacNhan` | `can_xac_nhan` | boolean | `co_khong` |
| `CanNopCQ` | `can_nop_cq` | boolean | `co_khong` |
| `CanChapNhan` | `can_chap_nhan` | boolean | `co_khong` |
| `NguoiXacNhan` | `nguoi_xac_nhan` | uuid | `fk:sys.users` |
| `NgayXacNhan` | `ngay_xac_nhan` | date | `ngay` |
| `NgayGuiKetQua` | `ngay_gui_ket_qua` | timestamptz | `giu` |
| `MaCV` | `cong_viec_id` | uuid | `fk:ops.cong_viec` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `BoHoSo` | `bo_ho_so` | jsonb | `json` |
<!-- /sinh -->

### 4.33 BaoCao_LichSu (+ _LT) → ops.bao_cao_lich_su

`HanhDong` → mã `HANH_DONG_BC` theo tiền tố. Chuỗi khác nhãn chuẩn (số cấp, số lần, thao tác file) giữ ở đầu `noi_dung`. Chuỗi không nhận ra → `khac`, `ma_loi = hanh_dong_la` (thao tác bộ hồ sơ chỉ mức `thong_tin`).

<!-- sinh:bang:BaoCao_LichSu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaBC` | `bao_cao_id` | uuid | `fk:ops.bao_cao!` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `NguoiThaoTac` | `nguoi_thao_tac` | uuid | `fk:sys.users` |
| `HanhDong` | `hanh_dong` | text | `giu` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `FileDinhKem` | `file` | text | `giu` |
<!-- /sinh -->

### 4.34 BaoCao_YeuCau (+ _LT) → ops.bao_cao_yeu_cau

`cap`: 1 trưởng nhóm, 2 giám đốc, 3 khách, 4 cơ quan.

<!-- sinh:bang:BaoCao_YeuCau -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaBC` | `bao_cao_id` | uuid | `fk:ops.bao_cao!` |
| `Cap` | `cap` | integer | `so` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `HanXuLy` | `han_xu_ly` | date | `ngay` |
| `NguoiYeuCau` | `nguoi_yeu_cau` | uuid | `fk:sys.users` |
| `TrangThai` | `trang_thai` | text | `enum:TT_YC` |
| `GhiChuXuLy` | `ghi_chu_xu_ly` | text | `giu` |
| `NgayXuLy` | `ngay_xu_ly` | date | `ngay` |
<!-- /sinh -->

### 4.35 PMKT_KhoaSo → ops.khoa_so (+ ops.khoa_so_nhat_ky)

Trùng (khách, kỳ) giữ dòng **cuối sheet**, là dòng hệ cũ đọc (`BangViec.js:pm_lockMap_`).

<!-- sinh:bang:PMKT_KhoaSo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `TrangThai` | `trang_thai` | text | `enum:TT_KHOA_SO` |
| `NguoiKhoa` | `nguoi_khoa` | uuid | `fk:sys.users` |
| `NgayKhoa` | `ngay_khoa` | timestamptz | `thoi_diem` |
| `NguoiMo` | `nguoi_mo` | uuid | `fk:sys.users` |
| `NgayMo` | `ngay_mo` | timestamptz | `thoi_diem` |
| `LyDoMo` | `ly_do_mo` | text | `giu` |
| `MaCV` | `cong_viec_id` | uuid | `fk:ops.cong_viec` |
| `LichSu` | — | — | `tach:ops.khoa_so_nhat_ky` |
<!-- /sinh -->

### 4.36 PMKT_ThongTin → ops.pmkt_thong_tin

Một dòng mỗi khách (trùng giữ dòng cuối sheet, là dòng hệ cũ hiển thị). Phân quyền giữ ba giá trị `co`, `chua`, `khong_ap_dung`.

<!-- sinh:bang:PMKT_ThongTin -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `PhanMem` | `phan_mem` | text | `enum:PHAN_MEM_KT` |
| `HinhThuc` | `hinh_thuc` | text | `enum:HINH_THUC_PM` |
| `TenCSDL` | `ten_csdl` | text | `giu` |
| `HanBanQuyen` | `han_ban_quyen` | date | `ngay` |
| `PQ_TaiKhoanRieng` | `pq_tai_khoan_rieng` | text | `enum:TT_PQ` |
| `PQ_QuanLyKhoaSo` | `pq_quan_ly_khoa_so` | text | `enum:TT_PQ` |
| `PQ_DoiMKQuanTri` | `pq_doi_mk_quan_tri` | text | `enum:TT_PQ` |
| `PQ_KhachChiXem` | `pq_khach_chi_xem` | text | `enum:TT_PQ` |
| `PQ_KhoaNVNghi` | `pq_khoa_nv_nghi` | text | `enum:TT_PQ` |
| `NgaySaoLuu` | `ngay_sao_luu` | date | `ngay` |
| `CapNhatLuc` | `cap_nhat_luc` | timestamptz | `thoi_diem` |
| `CapNhatBoi` | `updated_by` | uuid | `fk:sys.users` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `CheDoKT` | `che_do_kt` | text | `enum:CHE_DO_KT` |
| `TaiKhoan` | `tai_khoan` | text[] | `ds_so_hieu` |
| `TKChiTiet` | `tk_chi_tiet` | jsonb | `tk_chi_tiet` |
| `TKDoiChieu` | `tk_doi_chieu` | text[] | `ds_so_hieu` |
<!-- /sinh -->

### 4.37 NoThue → fin.no_thue

`Ky` giữ nguyên chuỗi.

<!-- sinh:bang:NoThue -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `LoaiThue` | `loai_thue` | text | `enum:LOAI_THUE` |
| `Ky` | `ky` | text | `giu` |
| `SoPhaiNop` | `so_phai_nop` | numeric(18,0) | `tien` |
| `SoDaNop` | `so_da_nop` | numeric(18,0) | `tien` |
| `ConNo` | `con_no` | numeric(18,0) | `tien` |
| `HanNop` | `han_nop` | date | `ngay` |
| `TienPhat` | `tien_phat` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `enum:TT_NO` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.38 NoBaoHiem → fin.no_bao_hiem

Giữ cả các cột thông báo C12-TS.

<!-- sinh:bang:NoBaoHiem -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `Ky` | `ky` | text | `giu` |
| `SoLaoDong` | `so_lao_dong` | integer | `so` |
| `SoPhaiNop` | `so_phai_nop` | numeric(18,0) | `tien` |
| `SoDaNop` | `so_da_nop` | numeric(18,0) | `tien` |
| `ConNo` | `con_no` | numeric(18,0) | `tien` |
| `HanNop` | `han_nop` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_NO_BH` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `Khoan` | `khoan` | text | `enum:KHOAN_BH` |
| `KyTruocNo` | `ky_truoc_no` | numeric(18,0) | `tien` |
| `PhatSinh` | `phat_sinh` | numeric(18,0) | `tien` |
| `TienLai` | `tien_lai` | numeric(18,0) | `tien` |
| `SoThua` | `so_thua` | numeric(18,0) | `tien` |
| `QuyLuong` | `quy_luong` | numeric(18,0) | `tien` |
| `ChiTiet` | `chi_tiet` | jsonb | `json` |
| `MaDonVi` | `ma_don_vi` | text | `giu` |
| `NgayThongBao` | `ngay_thong_bao` | date | `ngay` |
| `FileThongBao` | `file_thong_bao` | text[] | `ds_file` |
<!-- /sinh -->

### 4.39 CV_EmailKH → ops.cong_viec_email_kh

Mốc "đã báo khách" của ô Thông báo nợ. `CongViec.MaNo` tách riêng sang `ops.cong_viec_khoan_no` (mục 5.8).

<!-- sinh:bang:CV_EmailKH -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaCV` | `cong_viec_id` | uuid | `fk:ops.cong_viec` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `MaMau` | `mau_cong_viec_code` | text | `ma_ngoai:CH_MauCongViec` |
| `Thang` | `thang` | text | `giu` |
| `LanGui` | `lan_gui` | integer | `so` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `NguoiGui` | `nguoi_gui` | uuid | `fk:sys.users` |
| `Kieu` | `kieu` | text | `giu` |
| `GuiToi` | `gui_toi` | text | `giu` |
| `TieuDe` | `tieu_de` | text | `giu` |
| `KetQua` | `ket_qua` | text | `giu` |
<!-- /sinh -->

### 4.40 TraoDoiNB → ops.cong_viec_binh_luan

Bảng dưới là dòng `Loai=CV`. Dòng `Loai=DX` (trao đổi của đề xuất nội bộ) sang `ops.de_xuat_binh_luan`, `MaDT` trỏ `ops.de_xuat` (§ đề xuất nội bộ). Dòng trỏ công việc, đề xuất không còn là `loi`. `verify` (mục `binh_luan`) so số trao đổi của từng việc, đề xuất với số dòng nguồn. File Drive giữ nguyên link.

<!-- sinh:bang:TraoDoiNB -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Loai` | — | — | `bo` |
| `MaDT` | `cong_viec_id` | uuid | `fk:ops.cong_viec!` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `MaND` | `nguoi` | uuid | `fk:sys.users` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `FileDinhKem` | `file_dinh_kem` | text | `giu` |
| `NhacTen` | `nhac_ten` | uuid[] | `ds_ma:sys.users` |
<!-- /sinh -->

### 4.40a Báo cáo công việc và mẫu bàn giao: BaoCaoNV → ops.bao_cao_nv, CH_MauBanGiao → ops.mau_ban_giao

- `SoLieu` là số đã chụp: đổi khóa sang hình dạng hệ mới, nhãn trạng thái sang mã, **không tính lại** (`lenh/bao-cao-nv.ts`). Danh sách giữ tên khách lúc chụp.
- Hệ mới giữ một báo cáo cho một người, một loại kỳ, một kỳ: dòng trùng thứ hai là `loi`.
- Cài đặt `BCNV_BatBuoc`, `BB_KH_CamKet` chuyển theo `CH_DanhMuc`. Công tắc `NhacBaoCaoNvTuDong` luôn tắt sau khi nạp.
- `BanGiaoNV`, `BanGiaoKH` có 0 dòng lúc đọc (2026-11-27): `extract` chỉ đọc cột mã, `transform` cảnh báo `khong_chuyen` nếu có dòng.
- Ẩn danh: chữ tự do của báo cáo; trong `SoLieu` chỉ tên khách và tiêu đề việc.

<!-- sinh:bang:BaoCaoNV -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaBCNV` | `code` | text | `giu!` |
| `MaND` | `nhan_vien_id` | uuid | `fk:sys.users!` |
| `LoaiKy` | `loai_ky` | text | `enum:LOAI_KY_NV!` |
| `Ky` | `ky` | text | `giu!` |
| `TuNgay` | `tu_ngay` | date | `ngay!` |
| `DenNgay` | `den_ngay` | date | `ngay!` |
| `SoLieu` | `so_lieu` | jsonb | `json` |
| `KetQua` | `ket_qua` | text | `giu` |
| `KhoKhan` | `kho_khan` | text | `giu` |
| `KeHoach` | `ke_hoach` | text | `giu` |
| `DeXuat` | `de_xuat` | text | `giu` |
| `TrangThai` | `trang_thai` | text | `enum:TT_BCNV!` |
| `NguoiNhan` | `nguoi_nhan` | uuid | `fk:sys.users` |
| `NgayGui` | `ngay_gui` | timestamptz | `thoi_diem` |
| `NhanXet` | `nhan_xet` | text | `giu` |
| `NguoiXem` | `nguoi_xem` | uuid | `fk:sys.users` |
| `NgayXem` | `ngay_xem` | timestamptz | `thoi_diem` |
| `DaGuiEmail` | — | — | `bo` |
<!-- /sinh -->

<!-- sinh:bang:CH_MauBanGiao -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `Nhom` | `nhom` | text | `giu!` |
| `TenHoSo` | `ten_ho_so` | text | `giu!` |
| `DonVi` | `don_vi` | text | `giu` |
| `HinhThuc` | `hinh_thuc` | text | `enum:HINH_THUC_HS!` |
| `NguonDuLieu` | `nguon` | text | `enum:NGUON_BG` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
<!-- /sinh -->

### 4.40b Đề xuất nội bộ: CH_LoaiDeXuat → ops.loai_de_xuat, DeXuat → ops.de_xuat

Xử lý riêng ở `lenh/de-xuat.ts`:

- Mã nhân viên, khách trong `Buoc`, `LuongDuyet` (`ND:`), `DuLieu` (trường `kh`, `user`) đổi sang id; `ROLE:<tên vai trò>` sang mã; kết quả cấp duyệt sang `duyet`, `tu_choi`, `tra_ve`, `bo_qua`.
- `chi_ho`, `can_chi` của phiếu lấy theo loại. `vai_tam_ung` của **loại** suy từ biểu mẫu (lựa chọn "Trừ vào tạm ứng" → hoàn ứng; tên "Tạm ứng" → tạm ứng); của **phiếu cũ** để null: không nối ngược tạm ứng – hoàn ứng (chủ dự án 2026-12-25).
- `MaCN`, `MaTT` nối sang `fin.cong_no`, `fin.thanh_toan`.
- Các loại `db:seed` tạo sẵn được ghi vào `mig.load_ledger`, nên `load` ghi đè bằng định nghĩa thật; loại không có trong nguồn bị xóa mềm.
- Ẩn danh: tiêu đề, ghi chú, lý do trong bước duyệt, chữ tự do và dãy số dài (số tài khoản) trong `DuLieu`; giữ các lựa chọn của biểu mẫu.

<!-- sinh:bang:CH_LoaiDeXuat -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaLoai` | `code` | text | `giu!` |
| `TenLoai` | `ten_loai` | text | `giu!` |
| `Nhom` | `nhom` | text | `enum:NHOM_DX` |
| `Icon` | `icon` | text | `giu` |
| `MoTa` | `mo_ta` | text | `giu` |
| `Truong` | `truong` | jsonb | `json` |
| `LuongDuyet` | `luong_duyet` | jsonb | `json` |
| `CheDo` | `che_do` | text | `enum:CHE_DO_DX` |
| `ChiHo` | `chi_ho` | boolean | `co_khong:false` |
| `CanChi` | `can_chi` | boolean | `co_khong:false` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `ThuTu` | `thu_tu` | integer | `so` |
<!-- /sinh -->

<!-- sinh:bang:DeXuat -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDX` | `code` | text | `giu!` |
| `MaLoai` | `loai_id` | uuid | `fk:ops.loai_de_xuat!` |
| `TenLoai` | `ten_loai` | text | `giu` |
| `TieuDe` | `tieu_de` | text | `giu` |
| `NguoiTao` | `nguoi_tao` | uuid | `fk:sys.users` |
| `NgayTao` | `ngay_gui` | timestamptz | `thoi_diem` |
| `DuLieu` | `du_lieu` | jsonb | `json` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `CheDo` | `che_do` | text | `enum:CHE_DO_DX` |
| `Buoc` | `buoc` | jsonb | `json` |
| `NguoiDuyet` | `nguoi_duyet` | uuid[] | `ds_ma:sys.users` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DX!` |
| `NgayXong` | `ngay_xong` | timestamptz | `thoi_diem` |
| `MaCN` | `cong_no_id` | uuid | `fk:fin.cong_no` |
| `MaTT` | `phieu_chi_id` | uuid | `fk:fin.thanh_toan` |
| `FileDinhKem` | `file_dinh_kem` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.41 DuAn_TraoDoi → ops.du_an_binh_luan

Trao đổi và file trên dự án. Dòng trỏ dự án không còn là `loi`; `verify` so theo từng dự án như trên.

<!-- sinh:bang:DuAn_TraoDoi -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaDA` | `du_an_id` | uuid | `fk:ops.du_an!` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `MaND` | `nguoi` | uuid | `fk:sys.users` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `FileDinhKem` | `file_dinh_kem` | text | `giu` |
<!-- /sinh -->

### 4.42 ZaloLog → crm.zalo_su_kien

Lịch sử Zalo OA (667 dòng, S7-M3 lát d, Q21). `nguon = 'chuyen_du_lieu'`, `ma_ngoai = 'zl:<ID>'` (chạy lại không trùng). Cột dẫn xuất ở `tools/migrate/src/lenh/zalo-du-lieu.ts`:

| `Kenh` (hệ cũ) | `loai` | `trang_thai` |
|---|---|---|
| `Nhận` | `nhan` | `da_xu_ly` |
| `Nhận (chưa liên kết)` | `nhan` | `chua_lien_ket` (vào hộp chưa liên kết nếu có uid; không có uid thì `bo_qua`) |
| `Liên kết` | `lien_ket` | `da_xu_ly` |
| `Zalo tư vấn`, `ZNS`, `Email`, `Giữ kết nối` | `gui_tu_van`, `gui_zns`, `gui_email`, `giu_ket_noi` | `bo_qua` (lịch sử, không bao giờ gửi lại), `ket_qua_ma` = `da_gui` / `loi` / `loi:<MaLoi>` |
| `Lỗi token`, `Lỗi đồng bộ` | `loi_he_thong` | `bo_qua` |
| kênh khác | `khac` (kèm cảnh báo) | `bo_qua` |

**Nội dung chỉ giữ cho dòng trong 90 ngày gần nhất so với ngày nạp** (Q20, Q21); cũ hơn thì `noi_dung` trống và `xoa_noi_dung_luc` = lúc nạp. Câu `KetQua` nguyên văn không chuyển (có thể kèm SĐT, email), chỉ giữ mã ngắn. `NguoiGui` bỏ. Thiếu `ThoiGian` thì bỏ dòng. Không dùng `sys.tin_di`: bảng đó chỉ chứa tin còn việc phải làm.

<!-- sinh:bang:ZaloLog -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `ThoiGian` | `luc_gui` | timestamptz | `thoi_diem` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `Kenh` | — | — | `bo` |
| `ZaloUID` | `uid` | text | `giu` |
| `TenZalo` | `ten_zalo` | text | `giu` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `KetQua` | — | — | `bo` |
| `MaLoi` | — | — | `bo` |
| `NguoiGui` | — | — | `bo` |
<!-- /sinh -->

### 4.43 TraoDoi → crm.trao_doi

Trao đổi với khách (9 dòng). Dẫn xuất: `ben_gui` (`Khách` → `khach`, còn lại `nhan_vien`), `kenh` (`zalo` / `email` / `cong_khach`; kênh trống mà có `MaZalo` thì `zalo`), `ma_ngoai` = `MaZalo` (`z:<message_id>@<MaKH>`, Z74). Nội dung kênh Zalo chỉ giữ 90 ngày như trên; kênh khác giữ nguyên. Không chuyển: file đính kèm, mã liên quan, mốc đã xem, `GuiQua` (cổng khách chưa có ở hệ mới, ADR-009). Thiếu `MaKH` hoặc `ThoiGian` thì bỏ dòng.

<!-- sinh:bang:TraoDoi -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `NguoiGui` | `nguoi_gui` | uuid | `fk:sys.users` |
| `BenGui` | — | — | `bo` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `FileDinhKem` | — | — | `bo` |
| `LienQuan` | — | — | `bo` |
| `KH_DaXem` | — | — | `bo` |
| `NV_DaXem` | — | — | `bo` |
| `Kenh` | — | — | `bo` |
| `MaZalo` | — | — | `bo` |
| `GuiQua` | — | — | `bo` |
<!-- /sinh -->

### 4.40 CH_MangNghiepVu → sys.mang_nghiep_vu

Gán giá trị dữ liệu cho mảng Kế toán / Pháp lý (`Auth.js:mang_map_`, S53). `Mang` đổi nhãn sang `ke_toan` / `phap_ly`; `GiaTri` tách theo dấu phẩy, chấm phẩy, xuống dòng. Với `NhomDV` và `LoaiHD`, nhãn đổi sang mã enum (giá trị không thuộc enum bị bỏ, cảnh báo `gia_tri_la`); các loại còn lại giữ nguyên chuỗi. Dòng có mảng lạ hoặc loại dữ liệu ngoài danh sách bị bỏ (`bo_dong`). Trùng (`mang`, `loai_du_lieu`) gộp giá trị vào dòng mã nhỏ nhất. Chỉ bốn loại `DanhMucCV`, `NhomDV`, `LoaiHD`, `LoaiDA` đang có mã đọc; `LoaiBC`, `LoaiTK`, `Bang` chỉ lưu. **Bảng có dòng thì dùng đúng các dòng đó** (loại không có dòng là dùng chung); bảng trống thì dùng mặc định trong `@dnl/domain`.

<!-- sinh:bang:CH_MangNghiepVu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Mang` | `mang` | text | `giu` |
| `LoaiDuLieu` | `loai_du_lieu` | text | `giu` |
| `GiaTri` | `gia_tri` | text[] | `ds_chuoi` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.44 CH_MauVanBan → sales.mau_van_ban

Mẫu văn bản (báo giá, xác nhận đơn, hợp đồng, phụ lục…) của `Docs.js` (S55, K14). `NoiDung` giữ **nguyên văn** cú pháp cũ (`# `, `>`, `{{Bien}}`, `?{{Bien}}`, `[KHOI]`); `@dnl/domain` `mau_van_ban` hiểu đúng cú pháp đó nên đổi mẫu là sửa dữ liệu, không sửa mã. `LoaiVB` đổi nhãn sang mã `LOAI_VB`; `MacDinh`, `KichHoat` là Có/Không. Mẫu không được ghi vào nhật ký kiểm toán. Khối hệ cũ mà PDF mới chưa vẽ vẫn được nạp, bị bỏ qua khi dựng và báo `canh_bao` khi kiểm mẫu.

<!-- sinh:bang:CH_MauVanBan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `TenMau` | `ten_mau` | text | `giu!` |
| `LoaiVB` | `loai_vb` | text | `enum:LOAI_VB` |
| `ApDung` | `ap_dung` | text | `giu` |
| `MacDinh` | `mac_dinh` | boolean | `co_khong:false` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `MaGoc` | `ma_goc` | text | `giu` |
| `NoiDung` | `noi_dung` | text | `giu!` |
| `CapNhat` | `cap_nhat` | text | `giu` |
<!-- /sinh -->

### 4.45 CoHoi.GhiChu → crm.web_lead (dẫn xuất)

S7-M3 lát c (ADR-010 mục 5, W21): mỗi thẻ `[WEB:ref]` trong `CoHoi.GhiChu` thành một dòng `crm.web_lead` (`code` = `WL-<MaCH>`,
thẻ thứ hai thêm `-2`; `ref`, `co_hoi_id`, `lien_he_id` của cơ hội, `nguon` lấy từ dòng `Nguồn: …`, `luc` = `NgayTao`); thẻ được
bỏ khỏi `ghi_chu`. Cùng `ref` ở hai cơ hội: giữ cơ hội có mã nhỏ hơn, ghi cảnh báo `web_ref_trung`. Ẩn danh giữ nguyên thẻ.
`WebKhoa` **không** chuyển: hệ mới dùng khóa mới ở env. **Thứ tự chuyển hẳn: nạp dữ liệu cũ trước, rồi mới đổi URL trong plugin**
(ngược lại, `ref` trùng với dòng tạo trên hệ mới làm `load` dừng).

### 4.46 DoiTac → crm.doi_tac

Đối tác (K18). Công nợ phải trả không lưu: API tính từ đầu kỳ, giá nhập trên đơn và phiếu chi (`Sales.js:dt_debt_`). Ẩn danh thay tên, MST, địa chỉ, người đại diện, điện thoại, email, tài khoản ngân hàng, Zalo.

<!-- sinh:bang:DoiTac -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaDT` | `code` | text | `giu!` |
| `TenDT` | `ten_dt` | text | `giu!` |
| `MST` | `mst` | text | `chuoi_so:mst` |
| `DiaChi` | `dia_chi` | text | `giu` |
| `NguoiDaiDien` | `nguoi_dai_dien` | text | `giu` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `NganHang` | `ngan_hang` | text | `giu` |
| `SoTK` | `so_tk` | text | `giu` |
| `ChuTK` | `chu_tk` | text | `giu` |
| `CongNoDauKy` | `cong_no_dau_ky` | numeric(18,0) | `tien` |
| `NgayDauKy` | `ngay_dau_ky` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DT` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `HHGioiThieu` | `hh_gioi_thieu` | text | `giu` |
| `ZaloUID` | `zalo_uid` | text | `giu` |
| `ZaloTen` | `zalo_ten` | text | `giu` |
| `ZaloTuongTacCuoi` | `zalo_tuong_tac_cuoi` | timestamptz | `thoi_diem` |
<!-- /sinh -->

### 4.47 NguoiGioiThieu → crm.nguoi_gioi_thieu

Người giới thiệu (K18). `ChoDuyet` trống → không chờ duyệt.

<!-- sinh:bang:NguoiGioiThieu -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaNGT` | `code` | text | `giu!` |
| `HoTen` | `ho_ten` | text | `giu!` |
| `SDT` | `sdt` | text | `chuoi_so:sdt` |
| `Email` | `email` | text | `giu` |
| `QuanHe` | `quan_he` | text | `giu` |
| `TyLeHH` | `ty_le_hh` | numeric(5,2) | `phan_tram` |
| `NganHang` | `ngan_hang` | text | `giu` |
| `SoTK` | `so_tk` | text | `giu` |
| `ChuTK` | `chu_tk` | text | `giu` |
| `NgayTao` | `ngay_tao` | date | `ngay` |
| `TrangThai` | `trang_thai` | text | `enum:TT_DT` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `HHGT_Kieu` | `hhgt_kieu` | text | `enum:HHGT_KIEU` |
| `HHGT_Muc` | `hhgt_muc` | numeric(18,2) | `so` |
| `ChoDuyet` | `cho_duyet` | boolean | `co_khong:false` |
| `ZaloUID` | `zalo_uid` | text | `giu` |
| `ZaloTen` | `zalo_ten` | text | `giu` |
| `ZaloTuongTacCuoi` | `zalo_tuong_tac_cuoi` | timestamptz | `thoi_diem` |
<!-- /sinh -->

### 4.48 GioiThieuDT → sales.gioi_thieu_dt

Lịch sử giới thiệu khách cho đối tác (K18). Chỉ chuyển lịch sử, hệ mới chưa gửi email cho đối tác.

<!-- sinh:bang:GioiThieuDT -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaGTD` | `code` | text | `giu!` |
| `NgayGui` | `ngay_gui` | timestamptz | `thoi_diem` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `MaDT` | `doi_tac_code` | text | `ma_ngoai:DoiTac` |
| `DichVu` | `dich_vu` | text | `giu` |
| `Kenh` | `kenh` | text | `giu` |
| `NguoiGui` | `nguoi_gui` | uuid | `fk:sys.users` |
| `TieuDe` | `tieu_de` | text | `giu` |
| `NoiDung` | `noi_dung` | text | `giu` |
| `TaiLieu` | `tai_lieu` | text | `giu` |
| `DongYChiaSe` | `dong_y_chia_se` | boolean | `co_khong:false` |
| `TrangThai` | `trang_thai` | text | `enum:TT_GTD` |
| `GhiChuDT` | `ghi_chu_dt` | text | `giu` |
| `NgayCapNhat` | `ngay_cap_nhat` | timestamptz | `thoi_diem` |
| `MaDon` | `don_hang_id` | uuid | `fk:sales.don_hang` |
<!-- /sinh -->

### 4.49 HoaHong → fin.hoa_hong

Hoa hồng đã chốt (K18). `ChiTiet` tách sang `fin.hoa_hong_khoan` (mục 5.9). `MaNGT` không có trong `NguoiGioiThieu` → bỏ dòng.

<!-- sinh:bang:HoaHong -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaHH` | `code` | text | `giu!` |
| `Ky` | `ky` | text | `giu` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `DenNgay` | `den_ngay` | date | `ngay` |
| `MaNGT` | `ngt_code` | text | `ma_ngoai:NguoiGioiThieu!` |
| `SoDon` | `so_don` | integer | `so` |
| `DoanhThuDaThu` | `doanh_thu_da_thu` | numeric(18,0) | `tien` |
| `SoTienTinh` | `so_tien_tinh` | numeric(18,0) | `tien` |
| `DieuChinh` | `dieu_chinh` | numeric(18,0) | `tien` |
| `SoTien` | `so_tien` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `enum:TT_HH` |
| `NgayChi` | `ngay_chi` | date | `ngay` |
| `MaPhieuChi` | `phieu_chi_id` | uuid | `fk:fin.thanh_toan` |
| `ChiTiet` | — | — | `tach:fin.hoa_hong_khoan` |
| `NguoiChot` | `nguoi_chot` | uuid | `fk:sys.users` |
| `NgayChot` | `ngay_chot` | timestamptz | `thoi_diem` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

### 4.40b Lương, thù lao, KPI (K26): sáu sheet → schema `hr`

- `KPI_Chot.DuLieu`, `KPI_KT.DuLieu` đổi sang hình dạng hệ mới (`lenh/kpi.ts`), **không tính lại**; bản gốc giữ ở `du_lieu_cu`. Bảng KPI kế toán công thức trước 2026-11 chỉ để hiển thị.
- Hệ mới giữ một bảng cho một người, một tháng: dòng trùng thứ hai, hoặc `DuLieu` hỏng, là `loi`.
- Số tiền trong cột chốt (`ThucLinh`, `Dot1`…) giữ theo cột; cột trống mới lấy từ `DuLieu`.
- `CH_Luong3P`, `CH_ThuLaoPL` trống thì API dùng mặc định của domain. Cấu hình KPI kế toán (`KPIKT_CauHinh`, `KPIKT_MucThuong`) chuyển theo `CH_DanhMuc`.
- Ẩn danh: số tiền lương, thù lao, mức thưởng và phiếu chi lương **thay bằng số giả** (cùng số gốc → cùng số giả); hệ số, phần trăm, số đếm giữ nguyên. `CH_Luong3P`, `CH_ThuLaoPL`, `KPIKT_CauHinh` là cấu hình, giữ nguyên (D11).

<!-- sinh:bang:CH_Luong3P -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Loai` | `loai` | text | `enum:LOAI_L3P!` |
| `Ma` | `ma` | text | `giu` |
| `Ten` | `ten` | text | `giu` |
| `SoTien` | `so_tien` | numeric(18,2) | `so` |
| `TinhTheoCong` | `tinh_theo_cong` | boolean | `co_khong` |
| `DongBHXH` | `dong_bhxh` | boolean | `co_khong` |
| `ChiuThue` | `chiu_thue` | boolean | `co_khong` |
| `DieuKien` | `dieu_kien` | text | `giu` |
| `TuThang` | `tu_thang` | text | `ky_thang` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

<!-- sinh:bang:CH_ThuLaoPL -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `NhomHS` | `nhom_hs` | text | `giu!` |
| `KyHieu` | `ky_hieu` | text | `giu` |
| `LoaiDA` | `loai_da` | text | `giu` |
| `CachTinh` | `cach_tinh` | text | `enum:CACH_TL!` |
| `CD1` | `cd1` | numeric(18,2) | `so` |
| `CD2` | `cd2` | numeric(18,2) | `so` |
| `CD3` | `cd3` | numeric(18,2) | `so` |
| `CD4` | `cd4` | numeric(18,2) | `so` |
| `PhanTramGiaBan` | `phan_tram_gia_ban` | numeric(5,2) | `phan_tram` |
| `TranPhanTram` | `tran_phan_tram` | numeric(5,2) | `phan_tram` |
| `TuNgay` | `tu_ngay` | date | `ngay` |
| `ThuTu` | `thu_tu` | integer | `so` |
| `KichHoat` | `kich_hoat` | boolean | `co_khong:true` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

<!-- sinh:bang:NV_CheDo -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `MaND` | `nhan_vien_id` | uuid | `fk:sys.users` |
| `TuThang` | `tu_thang` | text | `ky_thang` |
| `CapBac` | `cap_bac` | text | `giu` |
| `LuongCB` | `luong_cb` | numeric(18,0) | `tien` |
| `LuongHQ` | `luong_hq` | numeric(18,0) | `tien` |
| `DinhMuc` | `dinh_muc` | integer | `so` |
| `BHXH_PT` | `bhxh_pt` | numeric(5,2) | `phan_tram` |
| `TruKhac` | `tru_khac` | numeric(18,0) | `tien` |
| `QuyTet_PT` | `quy_tet_pt` | numeric(5,2) | `phan_tram` |
| `PhanTramNhom` | `phan_tram_nhom` | numeric(5,2) | `phan_tram` |
| `NgayVaoLam` | `ngay_vao_lam` | date | `ngay` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `CheDoLuong` | `che_do_luong` | text | `enum:CHE_DO_LUONG` |
| `BacP2` | `bac_p2` | text | `giu` |
| `ThuViecDen` | `thu_viec_den` | date | `ngay` |
| `DongBHXH` | `dong_bhxh` | boolean | `co_khong` |
| `SoNPT` | `so_npt` | integer | `so` |
| `CachThue` | `cach_thue` | text | `enum:CACH_THUE` |
| `PhuCapRieng` | `phu_cap_rieng` | text | `giu` |
<!-- /sinh -->

<!-- sinh:bang:L3P_CongThang -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `MaND` | `nhan_vien_id` | uuid | `fk:sys.users!` |
| `NgayCong` | `ngay_cong` | numeric(5,2) | `so` |
| `DiTre` | `di_tre` | numeric(5,2) | `so` |
| `SoLoi` | `so_loi` | numeric(5,2) | `so` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `NguoiNhap` | `nguoi_nhap` | uuid | `fk:sys.users` |
| `NgayNhap` | `ngay_nhap` | timestamptz | `thoi_diem` |
<!-- /sinh -->

<!-- sinh:bang:KPI_Chot -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `MaND` | `nhan_vien_id` | uuid | `fk:sys.users!` |
| `TrangThai` | `trang_thai` | text | `enum:TT_KPI!` |
| `DuLieu` | `du_lieu_cu` | jsonb | `json` |
| `DieuChinh` | `dieu_chinh` | jsonb | `json` |
| `ThucLinh` | `thuc_linh` | numeric(18,0) | `tien` |
| `Dot1` | `dot1` | numeric(18,0) | `tien` |
| `Dot2` | `dot2` | numeric(18,0) | `tien` |
| `QuyTet` | `quy_tet` | numeric(18,0) | `tien` |
| `NguoiChot` | `nguoi_chot` | uuid | `fk:sys.users` |
| `NgayChot` | `ngay_chot` | timestamptz | `thoi_diem` |
| `NgayXacNhan` | `ngay_xac_nhan` | timestamptz | `thoi_diem` |
| `MaTT1` | `ma_tt1` | text | `giu` |
| `MaTT2` | `ma_tt2` | text | `giu` |
| `GhiChu` | `ghi_chu` | text | `giu` |
<!-- /sinh -->

<!-- sinh:bang:KPI_KT -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `Ky` | `ky` | text | `ky_thang!` |
| `MaND` | `nhan_vien_id` | uuid | `fk:sys.users!` |
| `DuLieu` | `du_lieu_cu` | jsonb | `json` |
| `Diem` | `diem` | numeric(5,2) | `so` |
| `XepLoai` | `xep_loai` | text | `giu` |
| `ThuLao` | `thu_lao` | numeric(18,0) | `tien` |
| `DieuChinh` | `dieu_chinh` | numeric(18,0) | `tien` |
| `GhiChu` | `ghi_chu` | text | `giu` |
| `TrangThai` | `trang_thai` | text | `enum:TT_KPI!` |
| `NguoiChot` | `nguoi_chot` | uuid | `fk:sys.users` |
| `NgayChot` | `ngay_chot` | timestamptz | `thoi_diem` |
<!-- /sinh -->

### 4.50 Chiến dịch ZNS (K35a, `ZaloZNS.js` 3.16.30)

Ba sheet `ZNS_*` và cột `KhachHang.ZNS_TuChoi` chỉ có từ mã 3.16.30: export cũ hơn không có thì không báo lỗi, `docs/input/headers.csv` cũng chưa có. Cài đặt `ZNS_*` trong `CH_DanhMuc` được chuyển, **trừ bốn ô tiền** `ZNS_NganSach`, `ZNS_TuDong`, `ZNS_ChienDich`, `ZNS_TranNgay` (S129: hệ mới mặc định 0, người vận hành tự đặt); `ZaloZNS_Template` cũng không (điều kiện A10).

- `ZNS_Mau`: `Tag` 1/2/3 → giao dịch/chăm sóc/quảng bá; `TrangThai = Đã duyệt` → `da_duyet`; trùng `TemplateID` giữ dòng đầu.
- `ZNS_ChienDich`: chiến dịch `Đã duyệt`, `Đang gửi` → **`dung`** (bấm tiếp tục mới gửi); `BoLoc` đổi khóa, người phụ trách không còn vẫn giữ lọc để không mở rộng người nhận. `DaGui`, `ThanhCong`, `Loi`, `ChiPhi` không chuyển, tính từ `zns_gui`.
- `ZNS_Gui`: dòng thiếu `ThoiGian` hoặc `TrangThai` lạ bị bỏ; `SDT`/`TemplateID` = `OA` → `qua_oa`; `KetQua` là `loai_tin` với tin tự động gửi được (và `thu`), còn lại là `ghi_chu`.

<!-- sinh:bang:ZNS_Mau -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `TemplateID` | `template_id` | text | `giu!` |
| `Ten` | `ten` | text | `giu` |
| `Tag` | `tag` | text | `giu` |
| `DonGia` | `don_gia` | numeric(18,0) | `tien` |
| `GiaTay` | `gia_tay` | boolean | `co_khong:false` |
| `ThamSo` | `tham_so` | jsonb | `json` |
| `Map` | `ghep_truong` | jsonb | `json` |
| `TrangThai` | `da_duyet` | boolean | `giu` |
| `ChiChienDich` | `chi_chien_dich` | boolean | `co_khong:false` |
| `DongBoLuc` | `dong_bo_luc` | timestamptz | `thoi_diem` |
<!-- /sinh -->

<!-- sinh:bang:ZNS_ChienDich -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaCD` | `code` | text | `giu!` |
| `Ten` | `ten` | text | `giu` |
| `TemplateID` | `template_id` | text | `giu` |
| `ThamSo` | `tham_so` | jsonb | `json` |
| `BoLoc` | `bo_loc` | jsonb | `giu` |
| `NoiDungOA` | `noi_dung_oa` | text | `giu` |
| `Lich` | `lich` | text | `giu` |
| `HenLuc` | `hen_luc` | timestamptz | `thoi_diem` |
| `MoiNgay` | `moi_ngay` | integer | `so` |
| `TrangThai` | `trang_thai` | text | `giu` |
| `NguoiTao` | `created_by` | uuid | `fk:sys.users` |
| `NgayTao` | `created_at` | timestamptz | `thoi_diem` |
| `NguoiDuyet` | `nguoi_duyet` | uuid | `fk:sys.users` |
| `NgayDuyet` | `ngay_duyet` | timestamptz | `thoi_diem` |
| `LyDo` | `ly_do` | text | `giu` |
| `UocTinh` | `uoc_tinh` | integer | `so` |
| `UocOA` | `uoc_oa` | integer | `so` |
| `UocChiPhi` | `uoc_chi_phi` | numeric(18,0) | `tien` |
| `DanhSach` | — | — | `tach:crm.zns_nguoi_nhan` |
| `DaGui` | — | — | `bo` |
| `ThanhCong` | — | — | `bo` |
| `Loi` | — | — | `bo` |
| `ChiPhi` | — | — | `bo` |
<!-- /sinh -->

<!-- sinh:bang:ZNS_Gui -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `ID` | `code` | text | `giu!` |
| `ThoiGian` | `luc` | timestamptz | `thoi_diem` |
| `Nguon` | `nguon` | text | `giu` |
| `MaCD` | `chien_dich_id` | uuid | `fk:crm.zns_chien_dich` |
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang` |
| `SDT` | `sdt` | text | `giu` |
| `TemplateID` | `template_id` | text | `giu` |
| `DonGia` | `chi_phi` | numeric(18,0) | `tien` |
| `TrangThai` | `trang_thai` | text | `giu` |
| `MaLoi` | `ma_loi` | text | `giu` |
| `KetQua` | `ghi_chu` | text | `giu` |
| `MsgID` | `msg_id` | text | `giu` |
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
| `MaCN` | `cong_no_code` | text | `giu!` |
| `MaCN` | `cong_no_id` | uuid | `fk:fin.cong_no:phan_bo_mo_coi` |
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

### 5.5 fin.gia_han_tt_cong_no ← GiaHanTT.DsCN

Danh sách mã khoản công nợ, phân cách bằng dấu phẩy (dạng `mang_ma`). Mã không có trong `fin.cong_no` → bỏ phần tử (lỗi `bo_phan_tu`).

<!-- sinh:con:fin.gia_han_tt_cong_no -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `*` | `cong_no_id` | uuid | `fk:fin.cong_no!` |
<!-- /sinh -->

### 5.6 fin.rui_ro_no_nhat_ky ← RuiRoNo.NhatKy

Mảng JSON object `{at, u, t}` (`Finance.js:rr_log_`) → `luc`, `nguoi`, `noi_dung`.

<!-- sinh:con:fin.rui_ro_no_nhat_ky -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `at` | `luc` | timestamptz | `thoi_diem` |
| `u` | `nguoi` | uuid | `fk:sys.users` |
| `t` | `noi_dung` | text | `giu` |
<!-- /sinh -->

### 5.7 ops.khoa_so_nhat_ky ← PMKT_KhoaSo.LichSu

JSON `[{at, u, hd, ly}]`, `hd` là `khoa` hoặc `mo` (`BangViec.js:pm_lock_`, `pm_unlock_`).

<!-- sinh:con:ops.khoa_so_nhat_ky -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `hd` | `hanh_dong` | text | `giu` |
| `at` | `luc` | timestamptz | `thoi_diem` |
| `u` | `nguoi` | uuid | `fk:sys.users` |
| `ly` | `ly_do` | text | `giu` |
<!-- /sinh -->

### 5.8 ops.cong_viec_khoan_no ← CongViec.MaNo

Chuỗi mã cách nhau dấu phẩy hoặc khoảng trắng. `NB…` là nợ bảo hiểm, còn lại là nợ thuế. Mã không có → cảnh báo, không nối.

<!-- sinh:con:ops.cong_viec_khoan_no -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `loai` | `loai` | text | `giu!` |
| `id` | `khoan_no_id` | uuid | `giu!` |
<!-- /sinh -->

### 5.9 fin.hoa_hong_khoan ← HoaHong.ChiTiet

Mảng JSON `[{t, d, b, r, h}]` (`Sales.js:hh_close_`): phiếu thu, đơn, cơ sở tính, tỷ lệ, hoa hồng. Mỗi phiếu thu chỉ nằm trong một lần chốt (ràng buộc duy nhất).

<!-- sinh:con:fin.hoa_hong_khoan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `t` | `phieu_code` | text | `giu!` |
| `d` | `don_code` | text | `giu` |
| `b` | `co_so` | numeric(18,0) | `tien` |
| `r` | `ty_le` | numeric(5,2) | `phan_tram` |
| `h` | `hoa_hong` | numeric(18,0) | `tien` |
<!-- /sinh -->

### 5.10 crm.zns_nguoi_nhan ← ZNS_ChienDich.DanhSach

Danh sách người nhận chốt lúc duyệt `[{MaKH, phone | oa}]`. Khách không còn thì bỏ phần tử; lặp khách hoặc không có đích thì bỏ.

<!-- sinh:con:crm.zns_nguoi_nhan -->
| Nguồn | Đích | Kiểu đích | Quy tắc |
|---|---|---|---|
| `MaKH` | `khach_hang_id` | uuid | `fk:crm.khach_hang!` |
| `phone` | `sdt` | text | `giu` |
| `oa` | `uid` | text | `giu` |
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
| `CongNo.DienGiai`, `CongNo.LyDoGiamTru` | thay phần chữ nhưng **giữ** tiền tố `[DVK…]`/`[NOCU]`, nhãn loại giảm trừ và hậu tố "· Thu theo Quý n/YYYY" — ETL đọc các phần này để suy `nguon`, `kh_dich_vu_id`, `quy_thu`, `loai_giam_tru` |
| `DoiChieuCN.ChiTiet`, `RuiRoNo.NhatKy` | JSON: thay mọi chuỗi tự do, giữ số, ngày, kỳ và mã |
| `KH_Token`, `DoiChieuCN.Token`, `ChiTietDon.KhoiPhuc` | xóa |
| `BaoCao_LichSu.NoiDung`, `BaoCao_YeuCau.NoiDung` và văn bản tự do của báo cáo | thay chữ, **giữ mã** `BC…`, `CV…` trong câu |
| `PMKT_ThongTin.TKChiTiet` | giữ số hiệu tài khoản, thay tên |
| Cột nhiều file, `CV_EmailKH.GuiToi`, `BaoCao.NgayGuiKetQua`, `CV_EmailKH.KetQua` | mỗi link, mỗi người nhận một giá trị giả; giữ thời điểm, tên kênh và "Đã gửi"/"Lỗi" |
| `MatKhauHash`, `Salt` | salt mới + hash của `ANON_TEST_PASSWORD`, giữ dạng pbkdf2 hoặc SHA-256 cũ |

`gia_tri` trong `issues.jsonl` của extract là giá trị gốc nên bị xóa khi chép sang thư mục ẩn danh.

Giá trị gốc mất số 0 đầu thì bản giả cũng mất số 0, để transform vẫn thấy lỗi định dạng như trên dữ liệu thật. Cột không có trong `TIEU_DE_SHEET` (cột hệ cũ thêm sau 3.16.26, cột tự thêm) bị **bỏ** khỏi bộ ẩn danh, ghi `canh_bao` `bo_cot_la`; file export gốc vẫn giữ. Bảng `CH_*` giữ nguyên (D11). Danh sách cột đầy đủ: `tools/migrate/src/lenh/anonymize.ts` (`COT_AN_DANH`). Với các sheet của S7-M2, mọi cột phải được khai là ẩn (`COT_AN_DANH`) hoặc giữ nguyên (`COT_GIU_NGUYEN`); test kiểm.

## 7. Verify

| Kiểm tra | Đạt khi |
|---|---|
| `so_dong` | Mỗi sheet: dòng nguồn = dòng nạp + dòng bỏ (có issue); DB khớp kết quả transform; không còn dòng ETL cũ chưa xóa mềm; số dòng bảng con khớp |
| `tong_tien` | `DonHang` TongTien/DaThu/ConLai theo kỳ (`NgayDangKy`) × khách; `ThanhToan.SoTien` theo loại × kỳ × khách; `ChiTietDon`, `BaoGia`, `HopDong` theo khách; tổng dòng báo giá và phân bổ theo phiếu |
| `khoa_ngoai` | Phần tử mảng `uuid[]` tồn tại; không có FK `NOT VALID` (FK thường do Postgres kiểm khi commit) |
| `mau_1_phan_tram` | Mẫu tất định ~1% mỗi bảng (băm `code`, ít nhất 1 dòng): mọi trường DB = kết quả transform; cột `giu` = đúng chuỗi nguồn |
| `pham_vi` | Mỗi người dùng: tập khách theo `scopeCustomers_` (tính lại trên nguồn) = tập theo cây `quan_ly_truc_tiep` và `roles.pham_vi` trong DB |
| `phan_quyen` | Quyền NV/TN/QL/KH trong DB = CH_PhanQuyen |
| `cong_no` | **Chỉ cảnh báo** (luôn PASS): `ConLai` nguồn ≠ `con_lai` sinh trong DB → `lech_cong_thuc_cn`; `TrangThai` nguồn ≠ trạng thái suy từ số tiền → `lech_trang_thai_cn`; dịch vụ bậc thang có `ChuKyThu` ngoài Tháng / Quý / 1 lần → `cau_hinh_bac_thang_nam` (Q5); dịch vụ khách đang dùng không được lập phí định kỳ (chu kỳ Gói, hoặc bậc thang thu năm không có phí riêng; 2–5 lần là thu chia đợt một việc, liệt kê để đối chiếu với đơn hàng) → `dich_vu_khong_lap_phi`; khung bậc thang có lỗ hổng hoặc chồng lấn → `bac_thang_lo_hong` (Q2) |
| `viec_dinh_ky` | Việc nối mẫu theo (kỳ × mẫu) khớp transform; phiếu theo trạng thái, chứng từ theo kỳ, số tháng đã khóa sổ, số lần bị trả về (regex của `BangViec.js:bv_qIdx_`) khớp nguồn; việc ↔ phiếu hai chiều; khoản nợ của việc tồn tại. Cấu hình Bảng việc trong DB khớp transform. **Điểm Bảng việc** (tổng và từng nhóm) của mỗi nhân viên × tháng (tối đa 12 tháng gần nhất có việc) tính trên DB khớp tính trên transform, cùng `hom_nay` (`--hom-nay yyyy-MM-dd`, mặc định hôm nay giờ VN); có `BangViec_Diem.csv` (`Ky, MaND, Diem`, điểm hệ cũ) thì so thêm: thưởng khảo sát tính từ phiếu `KhaoSat` đã chuyển, hoặc từ cột tùy chọn `KhaoSatTB` (trung bình khảo sát của nhân viên trong tháng) nếu có; không có cả hai thì điểm chỉ khớp khi cộng thưởng khảo sát không tính là lệch mà được đếm riêng. **Số bước checklist** của việc mẫu `pmkt_mau` kỳ tháng khớp nguồn; lệch với `buoc_cua_viec` theo cấu hình hiện tại chỉ cảnh báo `checklist_lech_buoc` |
| `cai_dat` | Không dòng `sys.cai_dat` nào do ETL nạp (kể cả đã xóa mềm) có khóa ngoài danh sách (mục 4.3); sáu công tắc job đang tắt. Chỉ in tên khóa |
| `issue_muc_loi` | Không có issue mức `loi` từ extract/anonymize/transform |

Mục `tong_tien` cũng đối soát `CongNo` (TongTien, DaThu, GiamTru theo kỳ × khách), `HoaDonThang` (4 cột tiền theo kỳ × khách) và `CH_BacThang.MucPhi` theo mã dịch vụ, và `NoThue`, `NoBaoHiem` (phải nộp, đã nộp, còn nợ theo kỳ × khách). `sys.cau_hinh_bang_viec` không có mã nguồn: `load` ghi theo `tu_ky` và chỉ đè dòng do ETL tạo. `ConLai` không nằm ở đây vì là cột sinh: lệch công thức trong nguồn chỉ cảnh báo ở mục `cong_no`, không làm verify FAIL (ETL chép nguyên số của hệ cũ, ADR-007 mục 7).
