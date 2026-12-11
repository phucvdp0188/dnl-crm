# ADR-008: Mô hình dữ liệu việc định kỳ, lịch nghĩa vụ, Bảng việc tháng, báo cáo thuế

- Trạng thái: **Đã duyệt** 2026-12-09 (S7-M2 thiết kế; chủ dự án chốt theo khuyến nghị cùng các quyết định Q1–Q22 ở `../s07-m2-ke-hoach.md`)
- Phiên: S7-M2-thiet-ke
- Liên quan: ADR-004 (quyền, phạm vi, link công khai), ADR-005 (chuyển dữ liệu, golden test), ADR-007 (`fin.hoa_don_thang`, `fin.cong_no` dùng lại ở đây),
  ADR-009 (cổng khách), `../legacy-map-viec-dinh-ky.md`

## Bối cảnh

- Pilot đã có `ops.cong_viec` (kèm `cong_viec_checklist`, các cột `mau_cong_viec_code`, `bao_cao_code`, `lich_su_duyet`, `so_lan_tra_lai`,
  `doi_chieu_tk` **đã khai nhưng chưa có bảng đối ứng**), `ops.du_an`, `ops.mau_du_an`, `sys.danh_muc` (`NgayLe`), `sys.cai_dat`,
  `sys.public_link`, `sys.thong_bao`, job `jobs:daily`.
- Chưa có trong pilot: mẫu việc định kỳ, lịch nghĩa vụ năm, hồ sơ chứng từ, báo cáo và luồng duyệt, cấu hình quy trình duyệt,
  khóa sổ nhập liệu, hệ thống tài khoản kế toán, cấu hình Bảng việc, nợ thuế / nợ bảo hiểm.
- Hệ cũ giữ **cấu hình Bảng việc trong một chuỗi JSON** ở cài đặt (`BangViec_CauHinh`) và **tính điểm KPI mỗi lần mở bảng**
  từ dữ liệu hiện tại (bản đồ mục 3.1, 3.7), nên điểm của tháng cũ đổi theo dữ liệu và theo cấu hình.
- Hệ cũ có **ba nguồn hạn song song** không ràng buộc nhau (bản đồ mục 2.2) và một số liên kết nằm trong văn bản
  (`CongViec.MaNo` là chuỗi mã, `BaoCao.MaCV` / `CongViec.MaBC` là mã chữ).
- `fin.hoa_don_thang` (số hóa đơn tháng) do ADR-007 định nghĩa; module này **đọc**, không định nghĩa lại.
  `fin.cong_no` cũng vậy (ô "Phí dịch vụ" của Bảng việc).

## Quyết định đề xuất

### 1. Nguyên tắc

1. Tên tiếng Việt không dấu, `snake_case`; schema `ops` cho vận hành, `sys` cho cấu hình dùng chung, `fin` cho tiền (ADR-007).
2. Mọi bảng nghiệp vụ dùng `cotChuan()` (id, `code`, `version`, `deleted_at`, người/lúc tạo, sửa), bảng con dùng `cotBangCon()`;
   FK `DEFERRABLE INITIALLY IMMEDIATE` như migration `0003`.
3. **Khóa thay cho văn bản và mã chữ**: `cong_viec.bao_cao_code` → `bao_cao_id`, `cong_viec.no_code` → bảng nối `cong_viec_khoan_no`,
   `mau_cong_viec_code` → `mau_cong_viec_id` (giữ cột `*_code` làm dấu chuyển dữ liệu, không dùng để join).
4. **Công thức thuần nằm trong `@dnl/domain`**, API chỉ đọc, ghi, khóa. Tái dùng sẵn có: `lich-lam-viec.ts`
   (`doc_ngay_le`, `ngay_lam_viec_ke_tiep`, `cong_thang`), `ky.ts`, `cong-viec.ts` (`tien_do_checklist`, `kiem_hoan_thanh`,
   `trang_thai_sau_tick`, `kiem_buoc_truoc`), `du-an.ts:sinh_viec_tu_mau`.
   Thêm `viec-dinh-ky.ts`, `lich-nghia-vu.ts`, `bang-viec.ts`, `bao-cao-thue.ts`, `khoa-so.ts`.
5. **Số liệu dùng để trả lương phải chốt được**: điểm Bảng việc có bảng chốt theo tháng (mục 3.6), không tính lại ngầm.
6. Enum lưu mã không dấu, CHECK theo `enum-nghiep-vu.ts`; trạng thái việc giữ bộ `TT_CV` đã có.

### 2. Kỳ và hạn

- Kỳ của việc định kỳ dùng chung kiểu `KyThu` mà ADR-007 thêm vào `ky.ts` (`YYYY-MM`, `YYYY-Qn`, `YYYY`) vì mẫu việc có chu kỳ quý và năm.
  `ops.cong_viec.ky` đã là `text`, chỉ thêm CHECK và cột `ngay_dau_ky date` để sắp xếp, lọc khoảng.
- **Một nguồn hạn duy nhất** (Q4): hạn của việc sinh ra luôn tính từ **kỳ**, không từ ngày chạy:
  `han = ngay_lam_viec_ke_tiep( cong_thang(<tháng sinh việc đúng lịch của kỳ>, han_cong_thang) đặt ngày = han_ngay )`.
  Tháng sinh việc đúng lịch: kỳ tháng → tháng sau kỳ; kỳ quý → tháng đầu quý sau; kỳ năm → `thang_sinh` (mặc định 1) của năm sau.
- Đính chính S7-M2-a (2026-12-10): hệ cũ luôn suy kỳ từ tháng chạy nên công thức trên **khớp hệ cũ hoàn toàn**; 🐞 bản đồ 1.2 không xảy ra
  và Q2 không sinh dòng "khác có chủ đích". Bản trước ghi "ngày đầu kỳ tiếp theo" cho ra sai hạn với mẫu năm có `thang_sinh` khác 1.
- `ops.lich_nghia_vu` (mục 3.2) là **nguồn tham chiếu**: mỗi mẫu việc có thể trỏ tới một dòng lịch; khi hạn tính từ mẫu lệch hạn của lịch
  thì API trả cảnh báo (không chặn), và màn cài đặt hiện cảnh báo đó.
- Hạn suy từ tờ khai XML (`tk_han_`) thuộc module nhập dữ liệu (P7 mục 6), không nằm trong module này; hàm thuần vẫn đặt ở
  `lich-nghia-vu.ts` để dùng lại khi tới module đó.

### 3. Bảng mới và sửa

#### 3.1 `ops.mau_cong_viec` ← `CH_MauCongViec`

| Cột                                                  | Kiểu          | Ghi chú                                                        |
| ---------------------------------------------------- | ------------- | -------------------------------------------------------------- |
| `code`                                               | text          | `M01`, `M02`… (mã cũ, hiển thị và golden)                      |
| `ten_viec`                                           | text not null |                                                                |
| `chu_ky`                                             | enum          | `thang`, `quy`, `nam`, `su_vu`                                 |
| `thang_sinh`, `ngay_sinh`, `han_ngay`, `han_cong_thang` | integer     | CHECK 1–12, 1–31, 0–6                                          |
| `ap_dung_dich_vu`                                    | text[]        | Mã dịch vụ (`MaDV` không duy nhất trong `sales.dich_vu`, như ADR-007) |
| `ap_dung_ky_ke_khai`                                 | enum          | null, `thang`, `quy`                                           |
| `ap_dung_linh_vuc`                                   | text[]        | rỗng = mọi lĩnh vực                                            |
| `ap_dung_lao_dong`                                   | boolean       | true = chỉ khách có lao động                                   |
| `chi_khach`                                          | uuid[]        | ← `BangViec_CauHinh.chiKhach[MaMau]`; rỗng = mọi khách         |
| `loai_bc`                                            | text          | Loại báo cáo cần sinh phiếu; null = không sinh                  |
| `sinh_ho_so_chung_tu`                                | boolean       | ← cài đặt `MauSinhChecklist` (một mẫu duy nhất, CHECK bằng unique index partial) |
| `uu_tien`, `danh_muc`                                | enum / text   |                                                                |
| `checklist`                                          | text[]        | Mỗi phần tử một đầu mục (như `ops.mau_du_an.checklist`)        |
| `lich_nghia_vu_id`                                   | uuid FK       | Trỏ `ops.lich_nghia_vu`, null được                             |
| `kich_hoat`                                          | boolean       | default true                                                   |
| `email_kh_*`                                         | 4 cột         | `EmailKH`, `EmailNgayGui`, `EmailTieuDe`, `EmailNoiDung` – chuyển dữ liệu, **không bật gửi ở module này** |

`ops.cong_viec` thêm `mau_cong_viec_id uuid FK` (giữ `mau_cong_viec_code`), `ngay_dau_ky date`.

#### 3.2 `ops.lich_nghia_vu` ← `CH_LichNam`

Giữ nguyên ngữ nghĩa, kể cả cột rà soát căn cứ (đây là hồ sơ pháp lý nội bộ):
`loai` (`phap_luat` | `quan_ly_dnl`), `mang` (enum `MANG_LICH`), `ten_viec`, `chu_ky` (`thang` | `quy` | `sau_thang` | `nam` | `mot_lan`),
`thang integer[]`, `ngay text[]` (số hoặc `cuoi`), `khong_lui boolean`, `nam_tu`, `nam_den`, `ap_dung`, `can_cu`, `huong_dan`, `link`,
`phu_trach`, `ngay_ra_soat`, `nguoi_ra_soat`, `thu_tu`, `kich_hoat`.

- CHECK: `loai='phap_luat'` ⇒ `can_cu` không rỗng (như `lich_save_`); `chu_ky='mot_lan'` ⇒ `nam_tu` not null;
  mỗi phần tử `ngay` khớp `^(cuoi|[1-9]|[12][0-9]|3[01])$`.
- Sửa `can_cu` thì xóa `ngay_ra_soat`, `nguoi_ra_soat` (giữ hành vi cũ) — thực hiện ở service, có test.
- Ngày lễ tiếp tục đọc từ `sys.danh_muc` nhóm `NgayLe` qua `doc_ngay_le`.

#### 3.3 `ops.ho_so_chung_tu` ← `HoSoChungTu`

`khach_hang_id`, `ky` (`YYYY-MM`), `loai_chung_tu` (`sys.danh_muc` nhóm `LoaiChungTu`), `trang_thai` (`TT_CT`),
`ngay_nhan`, `link_file`, `nguoi_cap_nhat`, `ghi_chu`.
Unique `(khach_hang_id, ky, loai_chung_tu)` where `deleted_at is null` — khóa chống trùng của hệ cũ thành ràng buộc thật.

#### 3.4 Báo cáo: `ops.bao_cao`, `ops.bao_cao_lich_su`, `ops.bao_cao_yeu_cau`, `sys.quy_trinh_duyet`

`ops.bao_cao` ← `BaoCao`, nhóm cột theo bước:

| Nhóm             | Cột                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Nhận dạng        | `code` (`BC000123`), `khach_hang_id`, `loai_bc`, `ky`, `ngay_dau_ky`, `tinh_trang_ps`, `cong_viec_id`                            |
| Lập              | `nguoi_lap`, `ngay_lap`, `han_nop`, `file_dinh_kem text[]`, `bo_ho_so jsonb`, `ghi_chu`                                          |
| Cờ quy trình (chốt lúc gửi duyệt) | `can_duyet_gd`, `can_duyet_kh`, `can_xac_nhan`, `can_nop_cq`, `can_chap_nhan` (boolean not null)               |
| Duyệt nội bộ     | `trang_thai`, `nguoi_duyet_c1`, `ngay_duyet_c1`, `nguoi_duyet_c2`, `ngay_duyet_c2`                                              |
| Khách duyệt      | `ngay_gui_kh`, `kh_duyet_luc`, `kh_duyet_boi`, `kh_y_kien` — **không có cột token** (dùng `sys.public_link`)                     |
| Nộp cơ quan      | `lan_nop`, `ngay_nop_cq`, `ma_giao_dich`, `so_tiep_nhan`, `file_da_ky text[]`, `file_tiep_nhan text[]`                          |
| Kết quả          | `ket_qua_cq`, `ngay_chap_nhan`, `file_chap_nhan text[]`, `nguoi_xac_nhan`, `ngay_xac_nhan`, `ngay_gui_ket_qua`                   |

- `trang_thai` enum `TT_BC`: `nhap`, `cho_tn_duyet`, `cho_gd_duyet`, `cho_kh_duyet`, `da_duyet`, `da_nop_cho_chap_nhan`,
  `cho_ql_xac_nhan`, `hoan_tat`, `tra_ve`.
- Unique mềm `(khach_hang_id, loai_bc, ky, lan_nop)` chỉ dùng cho báo cáo sinh tự động; phiếu lập tay không ràng buộc (hệ cũ cho phép nhiều phiếu).
- `ops.bao_cao_lich_su`: `bao_cao_id` FK, `luc`, `nguoi_thao_tac`, `hanh_dong` (**enum**, không phải chuỗi tự do — xem mục 3.7), `noi_dung`, `file`.
- `ops.bao_cao_yeu_cau`: `bao_cao_id` FK, `cap` (1 TN, 2 GĐ, 3 khách, 4 cơ quan), `noi_dung`, `han_xu_ly`, `nguoi_yeu_cau` (null khi là khách),
  `trang_thai`, `ghi_chu_xu_ly`, `ngay_xu_ly`.
- `sys.quy_trinh_duyet` ← `CH_QuyTrinhDuyet`: `loai_bc`, `ky` (enum `KY_BC`), `tinh_trang_ps`, và **5 cờ boolean `not null`**
  `duyet_tn`, `duyet_gd`, `duyet_kh`, `xac_nhan_sau_nop`, `nop_cq`, `cho_chap_nhan`, `bat_buoc_file`.
  Q7: loại báo cáo **không có dòng cấu hình** thì hệ mới dùng một bộ mặc định **ghi rõ trong seed** (`duyet_tn=true`, các cờ khác `false`),
  thay cho mặc định ngầm "bật hết" của hệ cũ (🐞 bản đồ 5.2); ETL sinh dòng cấu hình tường minh cho mọi `loai_bc` đang có dữ liệu để số không đổi.

#### 3.5 Khóa sổ và nhập liệu: `ops.khoa_so`, `ops.pmkt_thong_tin`, `sys.he_thong_tk`, `sys.mau_tk`

- `ops.khoa_so` ← `PMKT_KhoaSo`: `khach_hang_id`, `ky` (`YYYY-MM`), `trang_thai` (`da_khoa` | `da_mo_khoa`), `nguoi_khoa`, `ngay_khoa`,
  `nguoi_mo`, `ngay_mo`, `ly_do_mo`, `cong_viec_id`; unique `(khach_hang_id, ky)`.
  Lịch sử khóa/mở tách thành bảng con `ops.khoa_so_nhat_ky` (`hanh_dong` `khoa` | `mo`, `luc`, `nguoi`, `ly_do`) thay cho JSON.
- `ops.pmkt_thong_tin` ← `PMKT_ThongTin`: một dòng mỗi khách (unique `khach_hang_id`), gồm phần mềm, hình thức, tên CSDL,
  `han_ban_quyen`, 5 cột phân quyền (enum `co` | `khong` | `khong_ap_dung`), `ngay_sao_luu`, `che_do_kt` (`tt_133` | `tt_99` | `tt_200`),
  `tai_khoan text[]`, `tk_chi_tiet jsonb` (`{so_hieu: ten}`), `tk_doi_chieu text[]`.
- `sys.he_thong_tk` ← `CH_HeThongTK` (danh mục tài khoản TT 133 / TT 99, seed từ hằng của hệ cũ), `sys.mau_tk` ← `CH_MauTK`.
- Đối chiếu tài khoản khi gửi duyệt: `ops.cong_viec.doi_chieu_tk` đã có kiểu `jsonb`, giữ dạng `{ "131": {u, luc} }`
  (ít dòng, luôn đọc cùng việc, không cần bảng riêng).

#### 3.6 Bảng việc tháng: `sys.cau_hinh_bang_viec`, `ops.diem_bang_viec`

Đây là chỗ khác hệ cũ nhiều nhất.

- `sys.cau_hinh_bang_viec` (một dòng cho mỗi lần đổi cấu hình, **có hiệu lực từ tháng**):
  `tu_ky` (`YYYY-MM`, unique), `nhom jsonb`, `cot jsonb`, `buoc jsonb`, `duyet_muc text[]`, `so jsonb`, `nguoi_tao`, `tao_luc`, `ghi_chu`.
  Đọc cấu hình của một tháng = dòng có `tu_ky` lớn nhất mà `<= ky`. Giữ JSONB vì cấu trúc do người dùng tự định nghĩa (nhóm, cột, bước),
  nhưng **bất biến theo tháng** nên điểm tháng cũ không đổi khi sửa cấu hình (🐞 bản đồ 3.1).
  Kiểm khi lưu (trong `@dnl/domain` `bang-viec.ts`): tổng trọng số nhóm đang bật + `w_cl` = 100; `ql_rieng + ql_nhom + ql_duyet` = 100;
  mã nhóm không trùng; mỗi `mau_cong_viec_id` chỉ thuộc một cột.
- `ops.diem_bang_viec` – **bản chốt điểm theo tháng** (`ky`, `nguoi_dung_id`, unique cặp này):
  `diem numeric(5,1)`, `xep_loai`, `chi_tiet jsonb` (điểm từng nhóm, ok/fail/pend, phần quản lý, chất lượng),
  `cau_hinh_tu_ky` (dòng cấu hình đã dùng), `chot_luc`, `chot_boi`, `ghi_chu`.
  Chưa chốt thì API tính "tạm" từ dữ liệu hiện tại (như hệ cũ) và đánh dấu `tam_tinh=true`; đã chốt thì trả bản chốt.
  Chốt là thao tác có quyền riêng (Q13) và đi cùng chốt KPI lương (module KPI, P7 mục 5) — module này chỉ ghi bản chốt của Bảng việc.
- Ô và đơn vị KPI **không lưu**: tính khi đọc bằng hàm thuần `bang-viec.ts` từ việc, chứng từ, hóa đơn tháng, công nợ, nợ thuế/BH.
  Mức nặng `BV_SEV`, quy tắc ô, `ngay_xong_cham_han`, `don_vi_kpi` port nguyên (golden test G7–G12).

#### 3.7 Nợ thuế, nợ bảo hiểm và các bảng nối

- `fin.no_thue` ← `NoThue`, `fin.no_bao_hiem` ← `NoBaoHiem`: ô "Thông báo nợ" của Bảng việc cần hai bảng này.
  Chuyển nguyên cột, kể cả các cột C12-TS của `NoBaoHiem`; **không** làm màn hình nhập liệu ở module này (thuộc P7 mục 6),
  chỉ đọc + đánh dấu "đã báo khách".
- `ops.cong_viec_khoan_no` (bảng nối thay `CongViec.MaNo` dạng chuỗi): `cong_viec_id`, `loai` (`thue` | `bao_hiem`), `khoan_no_id`.
- `ops.cong_viec_email_kh` ← `CV_EmailKH`: mốc "đã báo khách" của ô Thông báo nợ (`cong_viec_id`, `khach_hang_id`, `thang`, `lan_gui`,
  `luc`, `nguoi_gui`, `kieu`, `gui_toi`, `tieu_de`, `ket_qua`).
- `hanh_dong` của `bao_cao_lich_su` thành enum (`tao`, `gui_duyet`, `gui_lai`, `duyet_tn`, `duyet_gd`, `tra_ve`, `gui_kh`, `kh_duyet`,
  `kh_yeu_cau_sua`, `nop_cq`, `cq_chap_nhan`, `cq_tu_choi`, `ql_xac_nhan`, `kiem_tra_lai`, `hoan_tat`, `gui_ket_qua`, `ghi_no_thue`,
  `ql_xac_nhan_bang_viec`) vì điểm chất lượng của Bảng việc đang **đếm bằng regex trên chuỗi tiếng Việt** (🐞 bản đồ 3.7).

### 4. Quan hệ với bảng sẵn có

| Bảng sẵn có          | Thay đổi                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `ops.cong_viec`      | Thêm `mau_cong_viec_id`, `bao_cao_id`, `ngay_dau_ky`; `lich_su_duyet`, `so_lan_tra_lai`, `doi_chieu_tk` bắt đầu được dùng |
| `fin.hoa_don_thang`  | **Chỉ đọc** (ADR-007 định nghĩa). Nếu S7-CN lát b chưa merge thì module này không tạo bảng, chờ               |
| `fin.cong_no`        | **Chỉ đọc** cho ô "Phí dịch vụ"                                                                               |
| `sys.danh_muc`       | Dùng nhóm `NgayLe`, `LoaiChungTu`, `LoaiBaoCao`, `DanhMucCV`                                                  |
| `sys.public_link`    | Dùng cho link khách duyệt báo cáo (`muc_dich='duyet_bao_cao'`), xem ADR-009                                   |
| `sys.thong_bao`      | Thông báo trong app thay `tb_push_`                                                                            |
| `crm.khach_hang`     | Thêm `ky_ket_xuat`, `ky_kiem_ke`, `nhap_lieu_rieng jsonb` (← `NhapLieuRieng`)                                  |

### 5. Job và tính lại

- `jobs:daily` thêm các bước, **mỗi bước một cài đặt bật/tắt, mặc định TẮT** cho tới khi chuyển hẳn module (Q11 của S7-CN cùng lý do):
  `sinh_viec_dinh_ky` (thay `task_generate_`), `nhac_bao_cao` (thay `bc_reminders_`), `tong_hop_viec` (thay `task_dailyDigest_`).
- Sinh việc chạy trong một transaction, idempotent nhờ unique `(khach_hang_id, mau_cong_viec_id, ky)` **where `deleted_at is null`**
  trên `ops.cong_viec`; chạy lại trong cùng ngày không tạo thêm dòng. Có endpoint "xem trước" trả đúng danh sách sẽ sinh
  (port `task_recurPreview_`) và endpoint chạy chọn lọc theo mẫu / khách / nhân viên.
- Khóa chống trùng tính **kể cả việc đã hủy và việc `luu_tru`** (giữ hành vi cũ, tránh sinh lại việc tháng cũ).
- Không dùng BullMQ: khối lượng nhỏ (⚠ ước lượng: vài trăm việc mỗi tháng), systemd timer như ADR-002.

### 6. Quyền

- Giữ `CV_SUA`, `CV_GIAO`, `HS_SUA`, `BC_LAP`, `BC_DUYET1`, `BC_DUYET2`, `BC_XACNHAN`, `KH_DUYETBC`, `KH_UPLOAD`, `LICH_SUA`, `CAIDAT`
  với ma trận mặc định như hệ cũ.
- Thao tác hệ cũ **viết cứng vai trò** chuyển sang mã quyền mới (ADR-004 không cho viết cứng tên vai trò) — Q13:
  | Mã mới      | Việc                                         | Mặc định                     |
  | ----------- | -------------------------------------------- | ---------------------------- |
  | `BV_DUYET`  | Xác nhận / trả lại việc nhập liệu            | Trưởng nhóm, Quản lý         |
  | `BV_KHOASO` | Khóa sổ tháng                                | Trưởng nhóm, Quản lý         |
  | `BV_MOKHOA` | Mở khóa sổ (bắt buộc lý do)                  | Quản lý                      |
  | `BV_XEMNHOM`| Xem bảng việc của nhóm                       | Trưởng nhóm, Quản lý         |
  | `BV_CHOT`   | Chốt điểm Bảng việc theo tháng               | Quản lý                      |
  | `BV_XEMCTY` | Xem Bảng việc toàn công ty (S7-M2-d)         | Quản lý                      |
- Quy tắc "không tự duyệt việc của mình", "người nộp không tự xác nhận" giữ nguyên, kiểm trong `@dnl/domain` (có test), không trong controller.
- **Siết ba điểm kiểm soát** (chủ dự án quyết 2026-12-10, khác hệ cũ có chủ đích, mỗi điểm một dòng ở
  `docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md`):
  1. Xác nhận việc trên Bảng việc (cả nhánh người duyệt bấm Hoàn thành trực tiếp) **không đóng phiếu báo cáo dở dang**: chỉ hoàn tất
     phiếu đang chờ trưởng nhóm duyệt, không còn bước sau (giám đốc duyệt, xác nhận sau nộp, nộp cơ quan, khách duyệt), người xác nhận
     khác người lập phiếu và có `BC_DUYET1`. Phiếu Nháp, Trả về, đang chờ cấp khác thì chặn (`phieu_khi_dong_viec`).
  2. **Không tự duyệt** so cả người đã làm: người thực hiện hiện tại, mọi người đã gửi duyệt, người đã tick bước checklist, người đã tick
     đối chiếu tài khoản (`nguoi_da_lam_viec`). Người duyệt đã làm mà bấm Hoàn thành thì thành gửi duyệt. Trả lại vẫn được.
  3. **Hai cấp hai người**: người đã duyệt cấp 1 phiếu báo cáo không duyệt cấp 2 (`duoc_duyet_cap_2`), không ngoại lệ cho Admin.
     Lát d có hàm thuần và test; route `POST /v1/reports/{id}:approve` ở lát e.
  Bổ sung khi rà plan cùng ngày: người duyệt bấm Hoàn thành cũng phải đủ checklist và đối chiếu, việc đã Chờ duyệt phải qua
  Xác nhận (tick mục kiểm tra); "người đã làm" đọc thêm nhật ký kiểm toán; khóa theo thứ tự advisory khóa sổ → việc → phiếu.
  Bổ sung theo `/security-review` và review PR #48, chủ dự án chốt mức chặt 2026-12-10 (sửa ở lát e):
  - "Người đã làm" **không** gồm người chỉ từng được giao rồi đổi, chưa làm gì (lát d từng đọc `before.nguoiThucHien` trong nhật ký;
    lát e bỏ). Người đã tick, đã gửi duyệt, đã đối chiếu vẫn tính dù sau đó giao việc cho người khác.
  - **Giữ chặn**: việc cần xác nhận đang Chờ duyệt chỉ rời trạng thái qua Xác nhận hoặc Trả lại (không rút về Đang làm, không Hủy
    thẳng; `kiem_roi_cho_duyet`).
  - Việc cần xác nhận: **chỉ người duyệt hợp lệ** (`duoc_duyet_viec`) bớt hoặc đổi tên bước checklist; đổi tên tính là bớt vì hệ ghép
    bước theo nội dung (`kiem_bot_buoc_checklist`, mã `chi_nguoi_duyet_bot_buoc`). Thêm bước, đổi thứ tự vẫn tự do.
  Hệ quả chấp nhận: ít người đủ quyền thì việc nằm ở Chờ duyệt đến khi người khác (ví dụ Admin) xác nhận. Việc có phiếu hết kẹt từ lát e.
- **Luồng báo cáo trên API (lát e)**: `/v1/reports` (lập, sửa khi Nháp/Trả về, `:submit`, `:approve`, `:return`,
  `/requests/{requestId}:resolve`, `:send-customer`, `:customer-decision`, `:file`, `:authority-result`, `:confirm`, `:send-result`)
  và trang công khai `/v1/public/reports/{token}` (`:decide`). Tên action theo quy ước `/v1/tasks` (`:return`, không `:reject`).
  - Mọi lệnh ghi khóa theo thứ tự quyết định 8 lát d: advisory khóa sổ → việc `FOR UPDATE` → phiếu `FOR UPDATE`, rồi kiểm lại version.
  - Đồng bộ việc (chủ dự án chốt 2026-12-11): việc **cần quản lý xác nhận** không bị luồng báo cáo đưa sang Chờ duyệt hay Hoàn thành;
    chỉ Trả về, khách yêu cầu sửa, cơ quan không chấp nhận đưa việc về Đang làm; việc đóng qua Xác nhận trên Bảng việc. Việc không cần
    xác nhận đồng bộ như hệ cũ (gửi duyệt → Chờ duyệt, hoàn tất → Hoàn thành 100%). Việc nhập liệu tháng đã khóa sổ thì từ chối
    (`thang_da_khoa`).
  - Gửi khách, gửi kết quả: API tạo link (`muc_dich = duyet_bao_cao`, hạn `BC_HanLinkNgay`, mặc định 14 ngày, thu hồi ngay sau khi
    khách quyết hoặc nhân viên ghi thay) và trả nội dung tin để nhân viên tự gửi; email tự động nối ở S7-M3. Trang công khai chỉ
    hiện tên DN, loại, kỳ, hạn, **số** file, người phụ trách; không phát link file (lát f).
  - Admin không tự duyệt phiếu mình lập (`cho_tu_duyet` luôn `false`), khác hệ cũ có chủ đích.
  - (Chủ dự án chốt 2026-12-11) Người đã gửi duyệt hoặc sửa file của phiếu không duyệt phiếu đó, kể cả qua Xác nhận trên Bảng
    việc (trả về vẫn được); người đã nộp cơ quan không xác nhận.
- Phạm vi: `ScopeService` lọc `kh` cho `ho_so_chung_tu`, `bao_cao`, `khoa_so`, `pmkt_thong_tin`; `cv` cho `cong_viec`;
  `bc` cho `bao_cao_lich_su`, `bao_cao_yeu_cau`. Cột ẩn với khách qua `an-cot.ts` (`bao_cao`: ghi chú, người duyệt, người xác nhận).

### 7. Chuyển dữ liệu (ADR-005)

- `tools/migrate` thêm spec: `CH_MauCongViec`, `CH_LichNam`, `HoSoChungTu`, `BaoCao` (+ `_LT` nếu có), `BaoCao_LichSu`, `BaoCao_YeuCau`,
  `CH_QuyTrinhDuyet`, `PMKT_KhoaSo`, `PMKT_ThongTin`, `CH_HeThongTK`, `CH_MauTK`, `NoThue`, `NoBaoHiem`, `CV_EmailKH`,
  và cài đặt `BangViec_CauHinh` → một dòng `sys.cau_hinh_bang_viec` với `tu_ky` = kỳ sớm nhất có dữ liệu bảng việc.
- `BaoCao.KH_Token` **không chuyển** (token thô, rủi ro; số phiếu đang chờ khách duyệt ít). Phiếu đang ở `Chờ KH duyệt` thì nhân viên gửi lại link mới.
- `BaoCao_LichSu.HanhDong` (chuỗi tiếng Việt) được ánh xạ sang enum bằng bảng tra trong spec; dòng không khớp → `khac` + giữ nguyên văn trong `noi_dung`
  và cảnh báo `hanh_dong_la` trong `issues.jsonl`.
- `verify` thêm mục `viec_dinh_ky`: số việc theo (kỳ × mẫu), số phiếu báo cáo theo trạng thái, số dòng chứng từ theo kỳ,
  số tháng đã khóa sổ; FK việc ↔ phiếu khớp hai chiều; checklist của việc nhập liệu đếm đủ bước.
  So điểm Bảng việc: `verify` tính lại điểm tháng N từ dữ liệu đã nạp và so với điểm hệ cũ xuất ra (golden G9–G12), lệch thì FAIL.
- `fake` mở rộng sinh các bảng trên (mẫu việc, lịch, chứng từ, báo cáo nhiều trạng thái, khóa sổ) để test không cần dữ liệu thật.
- Ẩn danh: `BaoCao.KH_YKien`, `BaoCao_LichSu.NoiDung`, `BaoCao_YeuCau.NoiDung`, `CongViec.GhiChu`, `PMKT_ThongTin.TenCSDL` là **văn bản tự do
  có thể chứa tên người, số điện thoại** → `anonymize` thay nội dung, giữ độ dài và các mã `BC…`, `CV…` trong văn bản.

## Phương án đã loại

- **Giữ cấu hình Bảng việc trong `sys.cai_dat` dạng JSON như hệ cũ**: đơn giản hơn nhưng điểm tháng cũ đổi theo cấu hình, không chốt được lương.
- **Chuẩn hóa `nhom` / `cot` / `buoc` thành bảng quan hệ**: đúng lý thuyết nhưng người dùng tự định nghĩa cột và gom mẫu tùy ý,
  mỗi lần sửa phải migrate; JSONB bất biến theo tháng đạt cùng mục đích với ít rủi ro hơn.
- **Lưu sẵn ô và đơn vị KPI của bảng việc**: cần ghi lại mỗi khi dữ liệu đổi; tính khi đọc + chốt theo tháng gọn hơn.
- **Gộp `ops.bao_cao` vào `ops.cong_viec`** (một việc = một phiếu): hệ cũ cho phép phiếu không có việc và việc không có phiếu; gộp sẽ mất dữ liệu cũ.
- **Giữ mặc định ngầm "bật hết" của `bc_rule_`**: lặp lại một lỗi; thay bằng seed cấu hình tường minh (mục 3.4, Q7).
- **Chuyển `BaoCao.KH_Token` sang `sys.public_link`**: không chuyển được vì chỉ lưu hash; gửi lại link mới.

## Hệ quả

- `packages/contracts` thêm các nhóm (tên đề xuất, chốt ở phiên API theo kế hoạch 3.3): `/v1/task-templates`, `/v1/compliance-calendar`,
  `/v1/recurring-tasks:preview` + `:generate`, `/v1/document-checklists`, `/v1/reports` (+ `:submit`, `:approve`, `:reject`, `:send-customer`,
  `:file`, `:accept`, `:confirm`), `/v1/work-board`, `/v1/period-locks`, `/v1/accounting-software`.
- `apps/api` thêm bước job, seed quyền mới, seed danh mục tài khoản TT 133 / TT 99.
- `apps/web` thêm màn Bảng việc tháng (ma trận), Báo cáo & phê duyệt, Lịch nghĩa vụ năm, Theo dõi nhập liệu & khóa sổ.
- Cổng khách (ADR-009) dùng lại `ops.bao_cao`, `ops.ho_so_chung_tu` nên hai ADR phải được duyệt cùng nhau nếu làm cổng khách ở đợt này.
- Sửa các 🐞 (hạn tính từ kỳ, mặc định quy trình duyệt, enum hành động, cấu hình theo tháng) làm số mới khác hệ cũ ở những ca đó;
  mỗi ca là một dòng "khác có chủ đích" được chủ dự án duyệt (`golden-test-viec-dinh-ky.md`).

## Mở

- Q1–Q22 ở `../s07-m2-ke-hoach.md`.
- ⚠ 12 điểm chưa xác minh ở `../legacy-map-viec-dinh-ky.md` mục 7, đặc biệt nội dung thật của `BangViec_CauHinh`,
  `CH_QuyTrinhDuyet` và quy mô cổng khách.
- Thứ tự với S7-CN: `fin.hoa_don_thang`, `fin.cong_no`, `fin.no_thue` do ADR-007 / module 1 tạo. Nếu module 2 chạy trước thì phải
  hoãn ô "Phí dịch vụ" và ô "Hóa đơn tháng" của Bảng việc (kế hoạch mục 2).

## Bổ sung S13 (2026-12-11): API cài đặt

Mã: `apps/api/src/cai-dat`; quy tắc thuần trong `@dnl/domain` (`sua_cau_hinh`, `kiem_quy_trinh`, `khoang_han`).

- **Quyền**: ghi cần `CAIDAT`. Ngày nghỉ và quy trình duyệt mọi nhân viên đọc; cấu hình Bảng việc và ma trận quyền chỉ `CAIDAT`.
  Ma trận quyền chỉ xem.
- **Cấu hình Bảng việc** (mục 3.6): sửa được nhóm điểm, cột và `w_cl`; phần còn lại giữ theo bản đang áp dụng. Chỉ lưu
  với `tu_ky` từ tháng hiện tại, nên điểm tháng đã qua không đổi. `version` tăng trên cả bảng (chưa có dòng = 1) cho
  `If-Match`. Dòng người dùng lưu có `nguoi_tao`, ETL không ghi đè. Chặt hơn `bv_cfgSave_`: dữ liệu sai thì từ chối,
  không âm thầm bỏ hay tự thêm.
- **Quy trình duyệt**: `duyet_tn` luôn bật; `cho_chap_nhan` cần `nop_cq`. Phiếu đã gửi giữ cờ đã chốt.
- **Ngày nghỉ**: không tính lại hạn đã lưu. Điểm tạm tính của tháng chưa chốt có thể đổi.
