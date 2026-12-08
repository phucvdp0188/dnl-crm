# Kế hoạch golden test: phí định kỳ và công nợ (S7-CN)

Mục tiêu (KE_HOACH mục 4 P7, ADR-005 bước 6): mọi số tiền, ngày hạn, trạng thái mà module mới tính ra **khớp từng đồng** với hệ cũ trên cùng
đầu vào. Lệch chỉ được chấp nhận khi nằm trong danh sách "khác có chủ đích" đã được chủ dự án duyệt.
Quy tắc nguồn: `legacy-map-cong-no.md`. Mô hình dữ liệu: `adr/ADR-007-cong-no-phi-dinh-ky.md`.

## 1. Số nào được so

| #   | Hàm cũ (nguồn)                                    | Hàm mới (`@dnl/domain`, tên đề xuất)     | So                                                                                               |
| --- | ------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| G1  | `Billing.js:priceTier_`                           | `phi_bac_thang`                          | `fee`, nhãn bậc (`tier`)                                                                         |
| G2  | `Billing.js:priceFixed_`, `bestMatch_`, `dv_catalog_` | `gia_co_dinh`, `chon_khung`          | đơn giá, dòng được chọn                                                                          |
| G3  | `Billing.js:calcFee_` (4 nhánh × kỳ tháng/quý/năm) | `tinh_phi`                              | `SoLuongHD, DonGia, PhuThu, GiamGia, SoTien, ThueVAT, TienVAT, TongTien, ChoSoLieu`; `DienGiai` so riêng (mức cảnh báo) |
| G4  | `Billing.js:quyDiscount_`, `xnkApplies_`          | `giam_gia_thu_quy`, `ap_phu_thu_xnk`     | số giảm, có/không phụ thu                                                                        |
| G5  | `Billing.js:billingKy_`, `kyMonths_`, `quyOf_`, `Finance.js:fin_kyStart_` | `ky_thu_cua_thang`, `thang_cua_ky`, `ngay_dau_ky` | kỳ, danh sách tháng, ngày đầu kỳ                           |
| G6  | `Billing.js:quyDue_`, hạn trong `debt_generate_`  | `han_thanh_toan`, `han_thu_quy`          | `HanTT` (có ngày lễ)                                                                             |
| G7  | `Billing.js:debt_generate_` (một tháng, nhiều khách) | `lap_cong_no_thang`                   | tập dòng sinh ra: khóa `MaKH, MaDV, Ky, DVK`, mọi cột tiền, `HanTT`, `TrangThai`; tập dịch vụ `1 lần` bị đóng; tổng `congNo`, `tongTien` |
| G8  | `Billing.js:debt_recalc_`                         | `tinh_lai_cong_no`                       | dòng bị đổi và giá trị mới (gồm `ConLai` âm)                                                     |
| G9  | `Billing.js:debtStatus_`, `cn_tinh_`              | `trang_thai_cong_no`                     | `ConLai`, `TrangThai`                                                                            |
| G10 | `Billing.js:debt_quickPay_` (phần phân bổ)        | `phan_bo_thu`                            | thứ tự, số phân bổ từng dòng, chuỗi `DanhSachCN` tương đương                                     |
| G11 | `Billing.js:cn_adjust_` (kiểm tra số)             | `kiem_giam_tru`                          | chấp nhận/từ chối, `ConLai`, `TrangThai`                                                         |
| G12 | `Billing.js:cn_oldKy_`, `cn_money_`               | `doc_ky_no_cu`, `doc_tien`               | chuỗi kỳ, số tiền (gồm `null` = không đọc được)                                                  |
| G13 | `Finance.js:fin_ledger_`, `fin_reconcile_`        | `so_chi_tiet`, `doi_chieu`               | dòng PS/TT (ngày, loại, mã, tiền), `DauKy, PhatSinh, DaThu, CuoiKy`                              |
| G14 | `Finance.js:fin_overdue_`, `fin_due_`             | `khoan_qua_han`, `han_hieu_luc`          | danh sách khoản, `tre`, `con`                                                                    |
| G15 | `Finance.js:fin_nnDaily_` (quyết định gửi)        | `chon_moc_nhac`                          | khách được gửi, mốc, lý do bỏ qua (không gửi email thật)                                         |
| G16 | `Finance.js:gh_request_` (phân cấp)               | `cap_duyet_gia_han`                      | `SoTien, HanCu, Lan, CapDuyet`, người duyệt dự kiến                                              |
| G17 | `Finance.js:rr_scan_`, `rr_months_`, `rr_workdays_` | `quet_rui_ro`, `so_thang_tron`, `cong_ngay_lam_viec` | `tong, oldest, thang, so, loHen, muc`; ngày hạn bước                              |
| G18 | `Finance.js:fin_round_`, `fin_priceAdjust_` (phần tính) | `dieu_chinh_gia`                   | giá mới từng dòng                                                                                |

Không so: nội dung email/HTML biên bản, thông báo, nhật ký, việc tự tạo (so bằng test tích hợp ở phiên API, không phải golden).

## 2. Bộ dữ liệu

| Bộ  | Nguồn                                                                                                  | Nằm ở                                                        | Chạy ở                     |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | -------------------------- |
| A   | **Vector tay**: ca biên tự bịa cho từng quy tắc (mục 4)                                               | `docs/input/golden/cong-no/a-*.jsonl` (commit)               | `pnpm test` (CI)           |
| B   | **Dữ liệu giả**: `tools/migrate fake --khach 200 --seed 42` mở rộng thêm `CH_BacThang`, `HoaDonThang`, `CongNo`, `ThanhToan` công nợ, `NhacNo`, `RuiRoNo`; chạy 24 tháng | `docs/input/golden/cong-no/b-*.jsonl` (commit, vì là dữ liệu giả) | `pnpm test` (CI) |
| C   | **Ẩn danh từ export thật**: chủ dự án xuất bản sao (gồm các sheet ở mục 5), chạy `extract` → `anonymize` | ngoài repo `E:\Home_PC\dnl-data\anon\golden\cong-no\`        | máy chủ dự án, `GOLDEN_DIR=… pnpm --filter @dnl/domain test:golden`; không có thư mục thì bỏ qua |

Bộ C không vào git và không vào CI (ràng buộc dữ liệu khách). Kết quả chạy C chỉ ghi **số lượng** dòng khớp, lệch vào handover.

## 3. Cách tạo vector: harness chạy mã cũ chỉ đọc

Không dùng `clasp`, không gọi Google. Hệ cũ chạy runtime **V8** (`appsscript.json`), cùng engine với Node, nên chạy lại được trong `node:vm`.

1. Thư mục `tools/legacy/golden-cong-no/` (theo CLAUDE.md: script phân tích mã cũ, không lint, không build).
2. Đọc **tại chỗ** (không chép vào repo) `Config.js`, `Db.js` (phần hàm thuần), `Billing.js`, `Finance.js` từ `LEGACY_DIR` (mặc định `E:\Home_PC\DNL_CRM_v1`),
   mở file chế độ chỉ đọc. Ghi `sha256` từng file và `BUILD_['Billing']`, `BUILD_['Finance']` vào đầu file vector để biết vector sinh từ bản nào.
3. Nạp vào một `vm.Context` với stub:
   - `db_all_(bang)` trả bản sao mảng từ bộ dữ liệu (đúng thứ tự dòng); `db_find_`, `db_rowsByKH_`, `db_lookup_` dựa trên đó;
   - `db_insert_`, `db_insertMany_`, `db_update_`, `db_updateBulk_` ghi vào bộ nhớ và **ghi lại** thao tác (để so G7, G8, G10);
     cấp mã `CN000001…` tuần tự như `db_nextIds_`;
   - `setting_` đọc từ bảng cài đặt của bộ dữ liệu; `__TODAY__` đặt ngày cố định (hàm `today_` của hệ cũ hỗ trợ sẵn);
   - `withLock_ = fn => fn()`, `log_`, `bs_ensureCols_`, `PropertiesService`, `LockService`, `CacheService`, `MailApp.getRemainingDailyQuota`,
     `doc_send_`, `tb_push_`, `bc_notify_`, `file_upload_`: ghi lại lời gọi, không làm gì;
   - `Utilities.formatDate`, `getUuid` (tất định theo bộ đếm), `newBlob` tối thiểu; `TZ` và biến môi trường `TZ=Asia/Ho_Chi_Minh` vì
     `parseDate_`, `ymd_`, `diffDays_` dùng giờ máy.
4. Mỗi kịch bản: nạp bộ dữ liệu, đặt `__TODAY__`, gọi hàm cũ, xuất một dòng JSONL
   `{ "id", "mo_ta", "ham", "hom_nay", "dau_vao", "ket_qua", "nguon": { "Billing.js": "3.13.1 sha256:…" } }`.
   Hàm có ghi (G7, G8, G10) xuất cả danh sách thao tác ghi.
5. **Tự kiểm harness**: chạy bộ C, gọi `calcFee_` cho mọi dòng `CongNo` chưa `Đã thu` có `[DVK…]` và so với số đang lưu. Lệch nhiều nghĩa là
   harness sai hoặc dữ liệu đã sửa tay; ghi tỷ lệ khớp vào handover. Đối chứng thêm (phương án B, không bắt buộc): chủ dự án mở
   "Tính lại phí → Xem trước" (`fin_recalcPreview_`) trên hệ cũ thật và **chỉ ghi số dòng lệch**, không chép số liệu; hai con số phải bằng nhau.
6. Test phía mới (`packages/domain/src/*.golden.test.ts`): đọc JSONL, ánh xạ nhãn cũ sang mã mới bằng `enum-nghiep-vu.ts`
   (`Bậc thang` → `bac_thang`, `Chờ số liệu` → `cho_so_lieu`, `"8%"` → `vat_8`), gọi hàm mới, so **bằng nhau tuyệt đối** (số nguyên đồng, chuỗi ngày).

Vector A, B được sinh lại bằng `node tools/legacy/golden-cong-no/sinh.mjs` (tên đề xuất) khi đổi bộ dữ liệu;
CI chỉ đọc file đã commit, **không** cần thư mục mã cũ. Lệnh sinh từ chối `GOLDEN_DIR` nằm trong repo nếu nguồn là bộ C.

## 4. Ca biên bắt buộc trong bộ A

- **Làm tròn**: số kết thúc `,5` đồng ở `money_(phí × %)` (ví dụ 12.345 × 10% = 1.234,5 → 1.235); tỷ lệ thập phân `phu_thu_xnk` 1,1% và 2,5%;
  `quyDiscount_` số tiền không chia hết cho 3 (250.000 → 83.333; 83.333; 83.334). Hàm mới phải tính bằng số nguyên (phần trăm × 100) để tránh lỗi dấu phẩy động.
- **Bậc thang**: `n` = 0 có và không có dòng `0–0`; đúng biên `Tu`, `Den`; khung có lỗ hổng (rơi về bậc cuối); `n` nhỏ hơn bậc đầu; vượt mức đúng
  `TuSoHD` (đã tính 1 bước), `TuSoHD = 0` có `MoiThemHD`; chưa cài bậc thang; khung riêng khách, khung lĩnh vực, khung chung.
- **Kỳ**: tháng; quý đủ 3 tháng; quý thiếu 1 tháng; năm bậc thang (luôn chờ số liệu); "Bằng phí tháng 12" có, không, chờ dịch vụ khác.
- **XNK**: `ToKhaiXNK` = 0, > 0, trống; khách `CoXNK` Có/Không; `PhuThuXNK` = 0 (rơi về mặc định); dịch vụ không thuộc nhóm Kế toán.
- **VAT**: `0%`, `8%`, `10%`, `KCT`, trống.
- **Hạn**: ngày 10 rơi thứ Bảy, Chủ nhật, ngày lễ liền nhau; `HanThanhToanNgay = 31` cho tháng 2; `HanThuNgay` 0, 29 (kẹp 28); tháng 12 sang năm sau.
- **Lập phí**: khách `Ngừng`, `Đã thanh lý`, `Tạm dừng` có và không có `TamNgungNo`; dịch vụ `Kết thúc` có `DenNgay` trong tháng; `TuNgay` giữa tháng;
  trùng `MaKH + MaDV` hai dòng dịch vụ; dịch vụ `1 lần` lập hai tháng liên tiếp; chu kỳ `Gói`; đã có dòng nhập tay cùng khóa.
- **Tính lại**: dòng đã thu một phần mà phí giảm dưới số đã thu (`ConLai` âm); dòng `Đã thu` (không đổi); dòng nhập tay có `MaDV`.
- **Thu**: đúng tổng còn lại, nhỏ hơn, lớn hơn (từ chối), có dòng chờ số liệu (từ chối), `HanTT` trống, hai dòng cùng hạn khác kỳ.
- **Sổ, đối chiếu**: có giảm trừ, có phiếu hoàn tiền đơn, nợ cũ có `DaThu` không phiếu, `tu > den`, kỳ quý và năm, cuối kỳ âm.
- **Quá hạn, nhắc, rủi ro**: có gia hạn đã duyệt; đơn hàng quá hạn; đã gửi mốc 7 rồi tới 15; vượt `toiDaThang`; `rr_months_` ngày cuối tháng
  (31/01 → 28/02); lỡ hẹn 2 lần ở mức 1; tổng nợ ngay dưới ngưỡng 500.000.
- **Gia hạn**: đúng 10.000.000 (không lên Giám đốc), 10.000.001 (lên); kéo đúng 60 ngày và 61 ngày; lần 3.

## 5. Bộ C: chủ dự án cần xuất (một lần, theo ADR-005 D11)

Bản sao Sheet tải `.xlsx`, đặt `E:\Home_PC\dnl-data\raw\` (Claude không mở). Cần thêm so với pilot: `CH_BacThang`, `HoaDonThang`, `CongNo`,
`CongNo_LT` (nếu có), `DoiChieuCN`, `NhacNo`, `GiaHanTT`, `RuiRoNo`, `CH_DanhMuc` nhóm `NgayLe` và các khóa `CaiDat` ở bản đồ mục 13 (lọc bỏ khóa bí mật như ADR-005).
Phiên cài đặt mở rộng `anonymize` cho các bảng này (giữ số tiền, số hóa đơn, ngày; thay tên, MST, email, ghi chú, `DienGiai` phần chữ nhưng **giữ** tiền tố `[DVK…]`, `[NOCU]`).

## 6. Khác có chủ đích

Ca nào hệ mới cố ý khác hệ cũ (sửa lỗi 🐞 sau khi chủ dự án chốt ở `s07-cn-ke-hoach.md`) thì ghi ở
`docs/input/golden/cong-no/khac-co-chu-dich.md`: id vector, số cũ, số mới, quyết định (Qn), ngày duyệt. Test đọc danh sách này và so với **số mới**.
Không ai khác ngoài chủ dự án thêm dòng vào file này (ghi trong PR).

## 7. Nghiệm thu

1. Bộ A, B: 100% vector khớp (trừ danh sách mục 6). Mỗi nhánh của `calcFee_`, mỗi quy tắc của `priceTier_`, mỗi trạng thái của `debtStatus_` có ít nhất một vector.
2. Bộ C: tự kiểm harness ≥ 99% dòng khớp số đang lưu (phần lệch giải thích được: sửa tay, giá đổi sau khi lập); hệ mới khớp harness 100% (trừ mục 6).
3. Sau `load` bộ C vào staging: `verify` mục `cong_no` PASS (tổng tiền theo kỳ × khách bằng nguồn).
4. Chạy song song (trước chuyển hẳn): hệ mới lập công nợ tháng N từ dữ liệu ẩn danh đã nạp tới tháng N−1, so với dòng hệ cũ đã lập cho tháng N: lệch 0.
