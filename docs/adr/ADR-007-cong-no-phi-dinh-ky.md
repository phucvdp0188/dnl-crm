# ADR-007: Mô hình dữ liệu phí định kỳ, công nợ, đối chiếu, nhắc nợ

- Trạng thái: **Đã duyệt** (chủ dự án, 2026-12-08; cùng đợt với các quyết định Q1–Q10, Q13 ở `../s07-cn-ke-hoach.md` mục 1)
- Phiên: S7-CN-thiet-ke
- Liên quan: ADR-004 (quyền, phạm vi, link công khai), ADR-005 (chuyển dữ liệu, golden test), `../legacy-map-cong-no.md`

## Bối cảnh

- Hệ cũ lưu công nợ trong một sheet `CongNo` 24 cột. Liên kết tới dịch vụ khách nằm **trong văn bản** `DienGiai` (`[DVK00012]`),
  phân bổ phiếu thu là chuỗi `ThanhToan.DanhSachCN` (`"CN000012:500000, …"`), nhãn thu theo quý cũng nằm trong `DienGiai`.
- Pilot đã có `fin.thanh_toan`, `fin.phan_bo_thanh_toan` (giữ `cong_no_code`, chưa FK), `crm.kh_dich_vu`, `sales.dich_vu`,
  `crm.khach_hang` (`thue_vat`, `co_xnk`, `phu_thu_xnk`, `tam_ngung_no`), `sys.cai_dat`, `sys.danh_muc` (`NgayLe`), `sys.public_link`, job `jobs:daily`.
- Kỳ của hệ cũ có ba dạng: `YYYY-MM`, `YYYY-Qn` (dịch vụ chu kỳ quý), `YYYY` (chu kỳ năm). CLAUDE.md quy ước kỳ là `YYYY-MM`.
- Bảng cấu hình bậc thang `CH_BacThang` và số hóa đơn tháng `HoaDonThang` chưa có trong pilot.

## Quyết định đề xuất

### 1. Nguyên tắc

1. Tên tiếng Việt không dấu, `snake_case`; tiền `numeric(18,0)` (`tien`), tỷ lệ `numeric(5,2)` (`phanTram`), ngày `date`.
2. Mọi bảng nghiệp vụ dùng `cotChuan()` (id, `code` mã cũ, `version`, `deleted_at`, người/lúc tạo, sửa); bảng con dùng `cotBangCon()`.
   FK `DEFERRABLE INITIALLY IMMEDIATE` như migration `0003`.
3. **Khóa thay cho văn bản**: mọi liên kết trong `DienGiai` được tách thành cột có FK. `dien_giai` chỉ còn để hiển thị.
4. **Không lưu số suy ra được nếu có thể tính**: `con_lai` là cột sinh (`generated always as … stored`); `da_thu` là cột đệm được tính lại
   trong cùng transaction từ phân bổ phiếu (như đơn hàng ở S4b: khóa dòng `FOR UPDATE` rồi tính).
5. Công thức thuần nằm trong `@dnl/domain` (`cong-no.ts`, `phi-dinh-ky.ts`, `doi-chieu.ts`, `nhac-no.ts`, `rui-ro-no.ts`); API chỉ đọc, ghi, khóa.
6. Enum lưu mã không dấu, CHECK theo `enum-nghiep-vu.ts` (ADR-005 bổ sung S3).

### 2. Kỳ (Q3)

- Cột `ky text` giữ đúng ba dạng của hệ cũ, CHECK `^\d{4}(-(0[1-9]|1[0-2])|-Q[1-4])?$`, thêm `loai_ky` (`thang`, `quy`, `nam`) và
  `ngay_dau_ky date not null` (= `Finance.js:fin_kyStart_`) để sắp xếp, lọc khoảng, ghi sổ.
- Lý do: golden test so khóa `MaKH|MaDV|Ky` của hệ cũ; đổi kỳ quý thành `YYYY-03` làm lệch chống trùng và tính lại (`debt_recalc_` tìm
  dòng quý, năm từ tháng).
- `@dnl/domain` `ky.ts` thêm kiểu `KyThu` (hợp của `Ky`, dạng quý `YYYY-Qn` và dạng năm `YYYY`), hàm `ky_thu_cua_thang`, `ngay_dau_ky`, `quy_cua_thang`.
  Kiểu `Ky` (`YYYY-MM`) giữ nguyên cho mọi chỗ khác.

### 3. Bảng mới và sửa

#### 3.1 `sales.bac_thang` ← `CH_BacThang`

Đặt cạnh `sales.dich_vu` vì là cấu hình giá.

| Cột                         | Kiểu    | Ghi chú                                                                                |
| --------------------------- | ------- | -------------------------------------------------------------------------------------- |
| `code`                      | text    | `BT0001`                                                                               |
| `ma_dv`                     | text    | Không FK: `MaDV` không duy nhất trong `sales.dich_vu` (`bestMatch_`)                   |
| `khach_hang_id`             | uuid FK | Khung riêng khách, null = chung                                                        |
| `linh_vuc`                  | enum    | `LINH_VUC`, null = mọi lĩnh vực                                                        |
| `tu_so_hd`                  | integer | ≥ 0                                                                                    |
| `den_so_hd`                 | integer | **null = trở lên** (ETL đổi 0 → null)                                                  |
| `chi_khi_khong_hd`          | boolean | Bậc "không có hóa đơn": ETL tính theo quy tắc dòng `0–0` của `priceTier_` (không đoán lúc chạy) |
| `muc_phi`, `phi_them`       | tien    |                                                                                        |
| `moi_them_hd`               | integer | null hoặc > 0                                                                          |
| `thu_tu`                    | integer | Thứ tự dòng trên Sheet, để giữ "dòng đầu tiên thắng" như hệ cũ                         |

CHECK: `den_so_hd is null or den_so_hd >= tu_so_hd`; `(moi_them_hd is null) = (phi_them is null)`.

`sales.dich_vu` thêm `thu_tu integer` cùng lý do (`priceFixed_` lấy dòng đầu tiên của nhóm thắng). Không đổi cột khác.

#### 3.2 `fin.hoa_don_thang` ← `HoaDonThang`

| Cột                                                                                        | Kiểu    | Ghi chú                                                      |
| ------------------------------------------------------------------------------------------ | ------- | ------------------------------------------------------------ |
| `khach_hang_id`                                                                            | uuid FK | not null                                                     |
| `ky`                                                                                       | text    | **chỉ `YYYY-MM`** (CHECK)                                    |
| `so_hd_dau_vao`, `so_hd_dau_ra`                                                            | integer | ≥ 0, not null                                                |
| `tong_tien_dau_vao`, `tong_tien_dau_ra`, `thue_gtgt_dau_vao`, `thue_gtgt_dau_ra`           | tien    |                                                              |
| `to_khai_xnk`                                                                              | integer | **null khác 0** (null = theo hồ sơ khách, `Db.js:NUM_BLANK`) |
| `khong_phat_sinh`                                                                          | boolean | thay chuỗi `GhiChu = 'Không phát sinh'` (`hd_khongPS_`)       |
| `ghi_chu`                                                                                  | text    |                                                              |

Unique `(khach_hang_id, ky) where deleted_at is null` (hệ cũ chặn ở `Api.js:618`). Quyền ghi `HS_SUA`; ghi xong gọi tính lại (mục 5).

#### 3.3 `fin.cong_no` ← `CongNo` (+ `CongNo_LT` nếu có)

| Cột                                                  | Kiểu      | Ghi chú                                                                                                    |
| ---------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------- |
| `code`                                               | text      | `CN000123`                                                                                                 |
| `khach_hang_id`                                      | uuid FK   | not null                                                                                                   |
| `nguon`                                              | enum      | `NGUON_CN` mới: `phi_dinh_ky` (có `[DVK…]`), `no_cu` (`[NOCU]`), `nhap_tay` (còn lại)                       |
| `kh_dich_vu_id`                                      | uuid FK   | → `crm.kh_dich_vu`; bắt buộc khi `nguon = phi_dinh_ky` (CHECK). Thay `[DVK…]`                             |
| `ma_dv`                                              | text      | giữ như cũ (chống trùng, mảng nghiệp vụ)                                                                   |
| `ky`, `loai_ky`, `ngay_dau_ky`                       | text, enum, date | mục 2                                                                                               |
| `so_luong_hd`                                        | integer   | null khi không phải bậc thang                                                                              |
| `don_gia`, `phu_thu`, `giam_gia`, `so_tien`          | tien      | not null default 0                                                                                         |
| `thue_vat`                                           | enum `VAT` | null với nợ cũ                                                                                            |
| `tien_vat`, `tong_tien`                              | tien      | not null default 0; CHECK `tong_tien = so_tien + tien_vat`                                                 |
| `da_thu_khi_lap`                                     | tien      | phần đã thu **không có phiếu** (nợ cũ nhập kèm số đã thu, dư lệch ETL). Mặc định 0                          |
| `da_thu`                                             | tien      | = `da_thu_khi_lap` + tổng phân bổ của phiếu thu còn hiệu lực; tính lại trong transaction                    |
| `giam_tru`, `loai_giam_tru`, `ly_do_giam_tru`, `giam_tru_boi`, `giam_tru_luc` | tien, enum, text, uuid, timestamptz | `cn_adjust_`; loại `LOAI_GIAM_TRU` mới (3 giá trị) |
| `con_lai`                                            | tien      | **cột sinh** `tong_tien − da_thu − giam_tru` (có thể âm, Q9)                                               |
| `han_tt`, `han_gia_han`                              | date      | `han_hieu_luc` tính khi đọc (`fin_due_`), không lưu                                                        |
| `gia_han_lan`                                        | integer   | default 0                                                                                                  |
| `trang_thai`                                         | enum `TT_CN` | `cho_so_lieu`, `chua_thu`, `thu_mot_phan`, `da_thu`; ghi cùng lúc với số tiền bằng `trang_thai_cong_no()` |
| `quy_thu`                                            | text      | `YYYY-Qn` khi khách thu theo quý (thay nhãn "Thu theo Quý" trong `DienGiai`, dùng cho gom QR)               |
| `dien_giai`                                          | text      | chỉ hiển thị (bỏ tiền tố `[DVK…]`, `[NOCU]` khi chuyển)                                                    |
| `so_hd_xuat`, `ngay_hd_xuat`, `file_hd_xuat`         | text, date, text | hóa đơn GTGT đã xuất (A4), giữ cột, màn hình làm sau                                                |
| `luu_tru`                                            | boolean   | từ `CongNo_LT` (như `ops.cong_viec`)                                                                       |

Ràng buộc và chỉ mục:

- Chống trùng lập phí (Q6, khuyến nghị giữ như cũ): unique `(khach_hang_id, ma_dv, ky) where nguon = 'phi_dinh_ky' and deleted_at is null`.
  Như hệ cũ, service còn bỏ qua khi đã có dòng `nhap_tay` cùng `(khach_hang_id, ma_dv, ky)`.
- Dịch vụ `1 lần`: service kiểm chưa có dòng `phi_dinh_ky` nào của `kh_dich_vu_id` (mọi kỳ, kể cả `luu_tru`), rồi lập và đặt dịch vụ `ket_thuc`
  trong cùng transaction. Không cần cột phụ.
- Chỉ mục: `(khach_hang_id, ngay_dau_ky)`, `(trang_thai) where con_lai > 0`, `(han_tt)`, `(kh_dich_vu_id)`.
- Không xóa cứng; dòng `luu_tru` vẫn tham gia chống trùng và sổ đối chiếu (sửa lỗi ở mục 4 và 7.1 của bản đồ, Q10, Q19).

#### 3.4 `fin.phan_bo_thanh_toan` (sửa)

Thêm `cong_no_id uuid` FK → `fin.cong_no`, ETL điền từ `cong_no_code`. Mã không tìm thấy: giữ `cong_no_id` null, cảnh báo `phan_bo_mo_coi`
(như S3). Sau khi chuyển hẳn module, migration đặt `not null` cho dòng mới (CHECK `cong_no_id is not null or created_at < <mốc>`), giữ
`cong_no_code` để truy vết. Không đổi `fin.thanh_toan`.

Ghi nhận thu (thay `debt_quickPay_`): một transaction khóa các dòng `cong_no` (`FOR UPDATE`, sắp theo id để tránh deadlock), phân bổ bằng hàm
thuần `phan_bo_thu(dong[], so_tien)`, tạo `thanh_toan` + `phan_bo_thanh_toan`, tính lại `da_thu`, `trang_thai`. Hủy, hoàn phiếu: tính lại
từ phân bổ còn hiệu lực (thay `tc_cnUndo_`).

#### 3.5 `fin.doi_chieu` ← `DoiChieuCN`

Cột: `khach_hang_id`, `tu_ngay` (null = từ đầu), `den_ngay`, `dau_ky`, `phat_sinh`, `da_thu`, `cuoi_ky` (tien, có thể âm), `chi_tiet jsonb`
(ảnh chụp dòng PS, TT lúc lập; giữ JSONB vì là bản chụp bất biến), `nguoi_lap`, `ngay_lap timestamptz`, `trang_thai` (`TT_DC`), `ngay_gui`,
`kenh` (enum `KENH_DC`: `email`, `zalo_tay`, `ghi_nhan`), `kh_luc`, `kh_ten`, `kh_so_tien`, `kh_y_kien`, `kh_file`, `xu_ly`.

Link xác nhận: **không lưu token** trong bảng; dùng `sys.public_link` (`muc_dich = 'doi_chieu_cong_no'`, chỉ lưu hash, `het_han`) như trang báo giá
công khai (ADR-004 mục 6). ETL không chuyển token cũ: biên bản `Đã gửi` cần gửi lại link mới (Q12).

#### 3.6 `fin.nhac_no` ← `NhacNo`

`khach_hang_id`, `luc timestamptz`, `loai` (enum `LOAI_NHAC_NO`: `tu_dong`, `gui_tay`, `goi_dien`, `zalo`, `gap_truc_tiep`, `gia_han`,
`thong_bao_no_1`, `thong_bao_no_2`, `thong_bao_tam_ngung`, `rui_ro_ket_qua`, `khac`; ETL ánh xạ chuỗi cũ, không khớp → `khac` + giữ chuỗi gốc ở
`loai_goc`), `moc` (integer), `so_tien`, `kenh` (enum `KENH_NHAC`: `email`, `dien_thoai`, `zalo`, `truc_tiep`, `noi_bo`, `khac`),
`nguoi_thuc_hien` (null = hệ thống), `ket_qua`, `ghi_chu`, `hen_tra date`. Chỉ thêm, không sửa.

#### 3.7 `fin.gia_han_tt` + `fin.gia_han_tt_cong_no` ← `GiaHanTT`

Bảng cha: `khach_hang_id`, `so_tien`, `han_cu`, `han_moi`, `thoa_thuan`, `file_dinh_kem`, `lan`, `cap_duyet` (enum `truong_nhom`, `giam_doc`),
`nguoi_de_nghi`, `ngay_de_nghi`, `nguoi_duyet_du_kien`, `trang_thai` (enum `cho_duyet`, `da_duyet`, `tu_choi`, `huy`), `nguoi_quyet_dinh`, `ngay_quyet_dinh`, `y_kien`.
Bảng con tách `DsCN`: `(gia_han_tt_id, stt, cong_no_id)`. Partial unique `cong_no_id` trên đề nghị `cho_duyet` thay kiểm tra `cho[id]` của `gh_request_`
(làm bằng service vì điều kiện nằm ở bảng cha).

#### 3.8 `fin.rui_ro_no` + `fin.rui_ro_no_nhat_ky` ← `RuiRoNo`

Cha: `khach_hang_id`, `muc` (1–3), `ngay_vao`, `ngay_len_muc`, `so_thang`, `tong_no`, `buoc_tiep`, `han_buoc`, `nguoi_xu_ly`, `trang_thai`
(enum `dang_xu_ly`, `cho_gd_duyet_tam_ngung`, `da_tam_ngung`, `da_giai_quyet`), `ngay_dong`. Partial unique `(khach_hang_id) where trang_thai <> 'da_giai_quyet'`
(một hồ sơ mở mỗi khách, `rr_case_`). Con: tách JSON `NhatKy` (`{at, u, t}`) thành `(rui_ro_no_id, stt, luc, nguoi, noi_dung)`; hệ cũ cắt 80 dòng cuối,
hệ mới giữ hết.

#### 3.9 Cài đặt

Giữ trong `sys.cai_dat` với **tên cũ** (`HanThanhToanNgay`, `HanThuQuyNgay`, `PhuThuXNK_MacDinh`, `DC_HanXacNhanNgay`, `NhacNo_CauHinh`,
`RuiRoNo_CauHinh`, `LuuTruSauThang` không dùng nữa). Hai cấu hình JSON được kiểm bằng schema trong `@dnl/domain` (giá trị sai → mặc định của mã cũ,
như `fin_nnCfg_`, `rr_cfg_`). Ngày lễ: `sys.danh_muc` nhóm `NgayLe` (đã có `doc_ngay_le`).

### 4. Quan hệ với bảng sẵn có

- `crm.kh_dich_vu` 1–n `fin.cong_no` (phí định kỳ). Không thêm cột; trạng thái `ket_thuc` cho dịch vụ `1 lần` vẫn đặt khi lập phí.
- `sales.don_hang` **không** sinh dòng `cong_no`: đơn hàng tự giữ `da_thu`, `con_lai` (S4b). Sổ đối chiếu và nhắc nợ đọc cả hai nguồn
  qua hàm thuần (`so_chi_tiet(dong_cong_no, dong_don, phieu)`).
- `sales.hop_dong`: không có liên kết trực tiếp trong hệ cũ (phí riêng nằm ở `KH_DichVu.MucPhiRieng`, "theo hợp đồng" chỉ là chữ). Không thêm FK
  ở lát đầu; nếu cần truy vết hợp đồng → dịch vụ khách thì làm ở phiên hợp đồng (Q15).
- `fin.thanh_toan`: phiếu thu công nợ có `don_hang_id` null và phân bổ tới `cong_no`; một phiếu không phân bổ cho cả đơn và công nợ.
- `crm.khach_hang.trang_thai = tam_dung` + `tam_ngung_no`: đặt bởi duyệt tạm ngừng (mục 10 bản đồ), đọc bởi lập phí.

### 5. Job và tính lại

- `jobs:daily` thêm 3 bước, mỗi bước một transaction riêng, có khóa `khoaGhi('jobs.daily.<buoc>')`, chạy lại trong ngày không đổi gì:
  `lap_cong_no` (kỳ = tháng trước, như `chayHangNgay`; Q11), `nhac_no` (nếu bật), `rui_ro_no` (nếu bật). Actor: `defineSystemActor('jobs-daily', ['CN_LAP', …])`.
- Tính lại (thay `debt_recalc_`) gọi đồng bộ trong transaction của: lưu, xóa `hoa_don_thang`; "không phát sinh"; đổi giá có chọn "tính lại"; lệnh
  tính lại. Đồng bộ rủi ro (thay `rr_touchFlush_`) gọi sau ghi nhận thu, hủy phiếu, giảm trừ.
- Không dùng BullMQ ở lát đầu: dữ liệu nhỏ (500 dòng/năm), job hiện tại đã chạy trong process theo systemd timer (ADR-002).

### 6. Quyền

Giữ `CN_XEM`, `CN_THU`, `CN_LAP`, `CAIDAT`, `HS_SUA` như ma trận mặc định. Thao tác hệ cũ viết cứng vai trò đổi sang mã quyền (ADR-004 không viết cứng tên vai trò),
đề xuất thêm 2 mã (Q13): `CN_GIAMTRU` (giảm trừ; mặc định chỉ Admin) và `CN_DUYET` (duyệt gia hạn cấp Giám đốc, duyệt tạm ngừng, khôi phục; mặc định Quản lý).
Duyệt cấp Trưởng nhóm giữ quy tắc cây quản lý (`ScopeService.users_in_scope`). Mọi endpoint khai báo `@RequirePermission`; phạm vi `kh` cho mọi bảng mới,
thêm lọc mảng nghiệp vụ theo nhóm dịch vụ cho `cong_no` (`mang-sql.ts`).

### 7. Chuyển dữ liệu (ADR-005)

- `tools/migrate`: thêm spec cho `CH_BacThang`, `HoaDonThang`, `CongNo` (+ `_LT`), `DoiChieuCN`, `NhacNo`, `GiaHanTT` (+ tách `DsCN`), `RuiRoNo` (+ tách `NhatKy`);
  sửa `ThanhToan.DanhSachCN` để điền `cong_no_id`. `load` **chép nguyên** số tiền, `DaThu`, `ConLai`, `TrangThai` của nguồn, không tính lại
  (như đơn hàng ở S5). `da_thu_khi_lap = DaThu − tổng phân bổ` (âm thì 0 và cảnh báo `phan_bo_vuot`).
- `verify` thêm mục `cong_no`: tổng `TongTien`, `DaThu`, `ConLai` theo kỳ × khách; `con_lai` sinh khớp `ConLai` nguồn; dòng nguồn lệch công thức
  (`ConLai ≠ TongTien − DaThu − GiamTru`) chỉ cảnh báo `lech_cong_thuc_cn`; `[DVK…]` không tìm thấy dịch vụ → `nguon = nhap_tay` + cảnh báo.
- `fake` mở rộng sinh các bảng trên để test không cần dữ liệu thật; ẩn danh `HoaDonThang` giữ số (không phải dữ liệu định danh), thay ghi chú.

## Phương án đã loại

- **Đổi kỳ quý/năm thành `YYYY-MM`** (tháng cuối kỳ): đúng quy ước nhưng lệch khóa chống trùng và mọi so sánh golden; người dùng quen "Quý 1/2026".
- **Một bảng `phat_sinh` chung cho công nợ và đơn hàng**: sổ đối chiếu đơn giản hơn nhưng phải đổi `sales.don_hang` đã chạy pilot; để hàm thuần gộp khi đọc.
- **Tính `trang_thai` khi đọc**: `cho_so_lieu` không suy ra được từ số tiền; giữ cột và ghi bằng một hàm duy nhất.
- **Hàng đợi BullMQ cho lập phí**: chưa cần ở quy mô này.
- **Chuyển token link đối chiếu cũ**: lưu token gốc là rủi ro; số biên bản còn hiệu lực ít (13 dòng).

## Hệ quả

- `packages/contracts` có thêm nhóm `/v1/receivables` (công nợ), `/v1/fee-tiers`, `/v1/monthly-invoices`, `/v1/reconciliations`, `/v1/dunning-logs`,
  `/v1/payment-extensions`, `/v1/debt-risks` (tên đề xuất; chốt ở phiên API theo kế hoạch 3.3).
- Golden test là điều kiện bắt buộc trước khi bật lập phí tự động trên staging (`golden-test-cong-no.md`).
- Sửa các lỗi 🐞 của hệ cũ làm số mới khác số cũ ở những ca đó; mỗi ca phải có dòng "khác có chủ đích" được chủ dự án duyệt.

## Mở

- Q1–Q20 ở `../s07-cn-ke-hoach.md`.
- ⚠ Tồn tại `CongNo_LT`, giá trị cài đặt thật, nội dung `CH_BacThang` (bản đồ mục 13).
