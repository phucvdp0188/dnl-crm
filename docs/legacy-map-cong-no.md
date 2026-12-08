# Bản đồ nghiệp vụ: phí định kỳ, công nợ, đối chiếu, nhắc nợ (S7-CN)

Bổ sung cho `legacy-map.md` mục 3, dòng 11 và 12. Viết lại từ mã cũ **chỉ đọc** ở `E:\Home_PC\DNL_CRM_v1`
(`Billing.js` bản 3.13.1, `Finance.js` 3.16.3, `Db.js` 3.16.3), không chạy mã, không mở dữ liệu khách.
Mọi ví dụ số là **tự bịa**. Ký hiệu: ⚠ = chưa xác minh được từ mã; 🐞 = nghi lỗi của hệ cũ, cần chủ dự án quyết giữ hay sửa
(xem `s07-cn-ke-hoach.md` mục 1).

Thiết kế bảng mới: `adr/ADR-007-cong-no-phi-dinh-ky.md`. Kế hoạch golden test: `golden-test-cong-no.md`.

## 0. Tổng quan luồng

```text
Cài đặt giá (CH_DichVu, CH_BacThang) ─┐
Dịch vụ khách dùng (KH_DichVu) ───────┼─► calcFee_ ─► debt_generate_ (06:00 hằng ngày, kỳ = tháng trước) ─► CongNo
Số hóa đơn tháng (HoaDonThang) ───────┘        ▲                                                            │
            │ lưu / nhập / "không phát sinh"   └── debt_recalc_ (tính lại dòng chưa thu đủ) ◄───────────────┤
            └────────────────────────────────────────────────────────────────────────────────────────────┘
CongNo ─► debt_quickPay_ ─► ThanhToan (DanhSachCN "CN…:tiền") ─► DaThu, ConLai, TrangThai
CongNo + DonHang + ThanhToan ─► fin_ledger_ ─► fin_reconcile_ ─► DoiChieuCN (biên bản, link khách xác nhận)
CongNo (quá hạn) + DonHang (quá hạn) ─► fin_nnDaily_ (email nhắc) ─► NhacNo
CongNo (quá hạn) ─► gh_request_/gh_decide_ (gia hạn có duyệt) ─► HanGiaHan
CongNo (quá hạn) ─► rr_scan_/rr_daily_ (rủi ro 3 mức) ─► RuiRoNo, CongViec, tạm ngừng dịch vụ (KhachHang.TamNgungNo)
```

Bảng liên quan (cột ở `schema-legacy.md`): `CongNo` (500 dòng), `ThanhToan` (747), `KH_DichVu` (112), `CH_DichVu` (89),
`CH_BacThang` (52), `HoaDonThang` (45), `DoiChieuCN` (13), `NhacNo` (12), `GiaHanTT` (1), `RuiRoNo` (45). Số dòng theo
`input/headers.csv`. `RuiRoNo` có 45 dòng nên **chức năng rủi ro đang được dùng**; `NhacNo` 12 dòng, `DoiChieuCN` 13 dòng: dùng ít.

## 1. Hàm phụ dùng chung

| Hàm                                   | Quy tắc                                                                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `Db.js:money_`                        | `Math.round(Number(n) \|\| 0)`. Làm tròn về đồng, nửa đồng làm tròn lên (với số dương). Mọi số tiền trung gian đi qua hàm này.              |
| `Db.js:ymd_(y, m, d)`                 | Ngày `d` của tháng `m`; `d` lớn hơn số ngày của tháng thì lấy ngày cuối tháng (`ymd_(2026, 2, 31)` = `2026-02-28`).                          |
| `Db.js:nextWorkday_`                  | Chính ngày đó nếu không phải thứ Bảy, Chủ nhật, ngày lễ (`CH_DanhMuc` nhóm `NgayLe`); không thì ngày kế tiếp, tối đa 30 bước. Đã port: `@dnl/domain` `ngay_lam_viec_ke_tiep`. |
| `Db.js:kyThang_`, `kyQuy_`            | `2026-05`, `2026-Q2`.                                                                                                                       |
| `Finance.js:fin_kyStart_`             | Ngày đầu kỳ: `2026-05` → `2026-05-01`; `2026-Q2` → `2026-04-01`; `2026` → `2026-01-01`; khác → chuỗi rỗng.                                  |
| `Billing.js:quyOf_`                   | Tháng → quý chứa nó (`2026-05` → `2026-Q2`).                                                                                                |
| `Billing.js:kyMonths_`                | `YYYY-MM` → `[kỳ]`; `YYYY-Qn` → 3 tháng của quý; **`YYYY` → `[]`** (chú thích trong mã ghi "12 tháng" nhưng mã trả mảng rỗng 🐞).            |
| `Db.js:setting_(ten, mac_dinh)`       | Đọc `CH_DanhMuc` nhóm `CaiDat`, dòng `Ten=giá trị`; trống thì lấy mặc định. Bảng mới: `sys.cai_dat`.                                         |
| `Billing.js:vatRate_`                 | Chuỗi `"8%"` → 8. `KCT`, `KKKNT`, trống → 0. Bảng mới lưu enum `VAT` (`vat_8`…), cần ánh xạ enum → tỷ lệ.                                   |

## 2. Tính phí một dịch vụ cho một kỳ: `Billing.js:calcFee_(kh, svc, ky)`

Đầu vào: khách `kh` (`KhachHang`), dòng dịch vụ khách `svc` (`KH_DichVu`), kỳ `ky` (`YYYY-MM`, `YYYY-Qn` hoặc `YYYY`).
Đầu ra: `SoLuongHD, DonGia, PhuThu, GiamGia, SoTien, ThueVAT, TienVAT, TongTien, ChoSoLieu, DienGiai, TenDV`.

### 2.1 Danh mục dịch vụ: `dv_catalog_(maDV)`

- Lấy dòng `CH_DichVu` **mặc định** của mã (không `MaKH`, không `LinhVuc`); không có thì lấy dòng đầu tiên cùng mã.
- **Không lọc `KichHoat`**. Cách tính phí (`CachTinhPhi`), nhóm (`NhomDV`), chu kỳ thu (`ChuKyThu`) luôn lấy từ dòng này,
  kể cả khi khách có giá riêng ở dòng khác. Không có dòng nào: coi như `Cố định`, nhóm trống, chu kỳ `Tháng`.

### 2.2 Chọn nhánh (thứ tự ưu tiên)

| #   | Điều kiện                          | Nhánh                                                                   |
| --- | ---------------------------------- | ----------------------------------------------------------------------- |
| 1   | `svc.MucPhiRieng > 0`              | Phí riêng theo hợp đồng: `DonGia = MucPhiRieng` (bỏ qua cách tính phí). |
| 2   | `CachTinhPhi = 'Bậc thang'`        | Bậc thang theo số hóa đơn (2.4).                                        |
| 3   | `CachTinhPhi = 'Bằng phí tháng 12'` | Bằng tổng phí tháng 12 (2.5).                                           |
| 4   | còn lại                            | Cố định: `priceFixed_` (2.3).                                           |

Phí cố định và phí riêng là **giá của một kỳ thu**: dịch vụ thu theo quý tính một lần `DonGia` cho cả quý, không nhân 3.

### 2.3 Giá cố định: `priceFixed_`, `bestMatch_`

- Lọc `CH_DichVu` cùng `MaDV` và `KichHoat !== 'Không'` (trống = đang kích hoạt).
- `bestMatch_`: ưu tiên dòng có `MaKH` = khách; không có thì dòng không `MaKH` và `LinhVuc` = lĩnh vực khách; không có thì dòng
  không `MaKH`, không `LinhVuc`. Lấy **dòng đầu tiên** của nhóm thắng (thứ tự dòng trên Sheet). Không có dòng nào: 0 đồng.

### 2.4 Bậc thang: `priceTier_`, `tierMonth_`, `invoiceCount_`, `xnkApplies_`

Số hóa đơn của tháng = `HoaDonThang.SoHD_DauVao + SoHD_DauRa` (dòng cùng `MaKH`, `Ky`). **Chưa có dòng** thì tháng đó "chờ số liệu".

`priceTier_(kh, maDV, n)`:

1. Lấy `CH_BacThang` cùng `MaDV`, chọn bằng `bestMatch_` (khung riêng khách > khung lĩnh vực > khung chung), sắp theo `TuSoHD`, rồi `DenSoHD`.
   Không có dòng: phí 0, diễn giải "Chưa cài bậc thang".
2. `DenSoHD` = 0 hoặc trống nghĩa là "trở lên".
3. Dòng `0–0` (cả `TuSoHD` và `DenSoHD` không dương) **khi còn bậc khác có `TuSoHD > 0`** là bậc "không có hóa đơn": chỉ khớp khi `n = 0`.
4. Bậc khớp: dòng đầu tiên có `n ≥ TuSoHD` và (`DenSoHD` trống hoặc `n ≤ DenSoHD`).
5. Không bậc nào khớp: `n` nhỏ hơn `TuSoHD` của bậc đầu thì lấy bậc đầu, còn lại lấy **bậc cuối** 🐞 (ví dụ khung có lỗ hổng 21–29 thì `n = 25` rơi vào bậc cuối).
6. Vượt mức: nếu bậc có `MoiThemHD > 0` và `PhiThem > 0` và `n > max(TuSoHD − 1, 0)`:
   `k = ceil((n − max(TuSoHD − 1, 0)) / MoiThemHD)`, phí = `MucPhi + k × PhiThem`.
   Hệ quả: **ngay hóa đơn đầu tiên của bậc đã tính 1 bước** (ví dụ bậc "từ 51, mỗi 5 HĐ thêm 400.000": 51 HĐ đã cộng 400.000).
   Chú thích trong mã ("VD từ 51: +400.000 mỗi 5 HĐ") không nói rõ điểm này ⚠.

Ví dụ (bịa), khung chung của `KT01`: `0–0: 500.000`; `1–20: 1.000.000`; `21–50: 1.500.000`; `51–0: 2.000.000, mỗi 5 HĐ thêm 400.000`.

| n   | Bậc       | Phí                                       |
| --- | --------- | ----------------------------------------- |
| 0   | Không HĐ  | 500.000                                   |
| 20  | 1–20      | 1.000.000                                 |
| 51  | 51–∞      | 2.000.000 + ⌈1/5⌉ × 400.000 = 2.400.000   |
| 60  | 51–∞      | 2.000.000 + ⌈10/5⌉ × 400.000 = 2.800.000  |
| 61  | 51–∞      | 2.000.000 + ⌈11/5⌉ × 400.000 = 3.200.000  |

`tierMonth_` (một tháng): phí bậc thang + phụ thu XNK của tháng đó (2.6). Kỳ:

- tháng: phí của tháng;
- quý: **cộng phí từng tháng** của 3 tháng, thiếu số liệu tháng nào thì cả kỳ "chờ số liệu" (diễn giải liệt kê tháng thiếu);
- năm: `kyMonths_` trả rỗng nên luôn "chờ số liệu" 🐞 (dịch vụ bậc thang thu theo năm không bao giờ tính được).

### 2.5 Bằng phí tháng 12 (ví dụ quyết toán năm)

- Cộng `DonGia + PhuThu` (chưa giảm, chưa VAT) của **các dịch vụ khác** của cùng khách: không tạm dừng, cùng `NhomDV`,
  không phải "Bằng phí tháng 12", `ChuKyThu` trống hoặc `Tháng`, và còn hiệu lực trong tháng 12 của năm kỳ
  (`TuNgay ≤ YYYY-12-31`, `DenNgay ≥ YYYY-12-01`). Mỗi dịch vụ gọi lại `calcFee_` với kỳ `YYYY-12` (đệ quy).
- Có dịch vụ đang chờ số liệu tháng 12: cả dòng chờ số liệu.
- Không có dịch vụ nào thỏa: lấy giá cố định (`priceFixed_`).
- Không cộng thêm phụ thu XNK (đã nằm trong phí các dịch vụ kia).
- Dùng năm của kỳ: `String(ky).slice(0, 4)`, nên kỳ tháng `2026-03` cũng lấy tháng 12/2026 ⚠ (bình thường dịch vụ này có chu kỳ `Năm`, kỳ `2026`).

### 2.6 Phụ thu XNK

- Chỉ cho dịch vụ nhóm `Kế toán`, khi không chờ số liệu.
- Áp hay không (`xnkApplies_`): kỳ tháng có dòng `HoaDonThang` và cột `ToKhaiXNK` **có nhập** (kể cả 0) thì áp khi `ToKhaiXNK > 0`;
  còn lại (kể cả kỳ quý, năm) theo hồ sơ khách `CoXNK = 'Có'`. `ToKhaiXNK` trống khác 0 (`Db.js:NUM_BLANK`).
- Tỷ lệ: `Number(kh.PhuThuXNK) || setting_('PhuThuXNK_MacDinh', 0)`. Khách ghi **0% vẫn rơi về mặc định** 🐞.
- Tiền: `money_(phí × tỷ lệ / 100)`. Bậc thang tính theo từng tháng rồi cộng; nhánh khác tính một lần trên `DonGia`.

### 2.7 Giảm giá khi khách thu theo quý: `quyDiscount_`

- Chỉ khi `svc.KyThuPhi = 'Quý'` (khách trả gộp quý nhưng dịch vụ vẫn tính theo tháng) và kỳ là tháng.
- `base = money_(DonGia + PhuThu)`. `svc.GiamGia`:
  - dạng `"5%"` hoặc `"5,5%"`: `min(base, money_(base × p / 100))`;
  - dạng số tiền mỗi quý (`"300000"`, `"300.000 đ"`: bỏ mọi ký tự không phải số): `each = Math.round(tiền / 3)`;
    tháng 3, 6, 9, 12 nhận `tiền − 2 × each`, tháng khác nhận `each`; rồi `min(base, …)`.
    Ví dụ 250.000/quý: 83.333; 83.333; 83.334.
  - trống, không đọc được: 0. Chuỗi như `"1,5tr"` bị đọc thành 15 🐞.

### 2.8 Tổng tiền và VAT

```text
SoTien  = max(0, money_(DonGia + PhuThu − GiamGia))
TienVAT = money_(SoTien × vatRate_(kh.ThueVAT) / 100)      // VAT lấy theo KHÁCH, không theo dịch vụ
TongTien = SoTien + TienVAT
```

Khi chờ số liệu: `DonGia` (trừ phí riêng), `PhuThu`, `GiamGia` = 0 nên `TongTien` = 0 (hoặc bằng phí riêng nếu có).
Ví dụ: phí 2.400.000, phụ thu XNK 10% = 240.000, giảm 5% thu theo quý trên 2.640.000 = 132.000, `SoTien` = 2.508.000,
VAT 8% = 200.640, `TongTien` = 2.708.640.

## 3. Kỳ thu và hạn thanh toán

### 3.1 Chu kỳ của dịch vụ: `billingKy_(chuKy, thang)`

| `ChuKyThu` (`dv_catalog_`)           | Kỳ lập công nợ khi chạy cho tháng `YYYY-MM`      |
| ------------------------------------ | ------------------------------------------------ |
| `Tháng`, `1 lần`, trống              | `YYYY-MM`                                        |
| `Quý`                                | chỉ tháng 3, 6, 9, 12: `YYYY-Qn`; tháng khác bỏ  |
| `Năm`                                | chỉ tháng 12: `YYYY`; tháng khác bỏ              |
| `Gói`, `2 lần` … `5 lần`, giá trị khác | **không bao giờ lập** (bán qua đơn hàng)       |

`KH_DichVu.KyThuPhi = 'Quý'` (khách thu theo quý) **không đổi kỳ**: vẫn lập từng tháng, chỉ thêm giảm giá (2.7), hạn quý (3.3)
và nhãn " · Thu theo Quý n/YYYY" trong `DienGiai` (`QUY_TAG`, `quyVi_`).

### 3.2 Hạn thường: trong `debt_generate_`

`HanTT = nextWorkday_(ymd_(tháng sau, setting_('HanThanhToanNgay', 10)))`. Kỳ `2026-09` → `2026-10-10` là thứ Bảy → `2026-10-12`.
Dòng kỳ quý, kỳ năm cũng lấy tháng sau **tháng chạy** (kỳ `2026-Q1` lập khi chạy tháng 3 → hạn `2026-04-10`).

### 3.3 Hạn khách thu theo quý: `quyDue_`

`HanTT = nextWorkday_(ymd_(tháng đầu quý sau, clamp(svc.HanThuNgay || setting_('HanThuQuyNgay', 10) || 10, 1, 28)))`.
Ba tháng của một quý có cùng hạn. Kỳ `2026-02` → `2026-04-10` (thứ Sáu).

## 4. Lập công nợ tháng: `Billing.js:debt_generate_(thang, maKH?)`

Chạy trong khóa ghi (`withLock_`). Gọi từ: `Setup.js:chayHangNgay` bước `congNo` **mỗi ngày 06:00 cho tháng trước** (chạy bù nếu lỡ,
chống trùng), `debt_generateRange_` (lập nhiều tháng), `Api.js:generateDebts` (`CN_LAP`).

Bỏ qua dòng `KH_DichVu` khi:

- khách không tồn tại, `TrangThai` = `Ngừng` hoặc `Đã thanh lý`;
- khách `Tạm dừng` **và** `TamNgungNo ≤ ngày đầu tháng` (tạm ngừng do nợ, 9); khách `Tạm dừng` không có `TamNgungNo` **vẫn bị lập phí** ⚠;
- dịch vụ `Tạm dừng`; dịch vụ `Kết thúc` mà `DenNgay` trống hoặc trước đầu tháng;
- `TuNgay` sau cuối tháng, `DenNgay` trước đầu tháng;
- `billingKy_` trả `null`;
- `1 lần` đã có dòng công nợ mang `[DVK…]` của chính dịch vụ (ở bất kỳ kỳ nào);
- đã có dòng cùng khóa `MaKH|MaDV|Ky` (kể cả dòng nhập tay, kể cả của dòng `KH_DichVu` khác cùng mã dịch vụ 🐞).

Mỗi dòng mới: `DaThu = 0`, `ConLai = TongTien`, `TrangThai` = `Chờ số liệu` (nếu chờ) / `Chưa thu` (`TongTien > 0`) / `Đã thu` (0 đồng),
`DienGiai = "[DVKxxxxx] TênDV – <diễn giải tính phí>[ · Thu theo Quý n/YYYY]"`. Mã `[DVK…]` trong `DienGiai` là **khóa nối duy nhất**
từ công nợ về dịch vụ khách (dùng ở 5, 7, 8). Sau khi ghi: dịch vụ `1 lần` vừa lập được đặt `Kết thúc`, `DenNgay = DenNgay || cuối tháng`.
Trả `{ congNo: số dòng, tongTien }`.

Khóa chống trùng chỉ nhìn sheet `CongNo`, **không nhìn `CongNo_LT`** (lưu trữ, 12). Lập lại một tháng cũ đã lưu trữ bằng
`debt_generateRange_` có thể sinh trùng dòng 🐞.

### 4.1 Lập nhiều tháng: `debt_generateRange_` (`CN_LAP`)

Từ tháng → đến tháng, tối đa 36 tháng, không quá tháng hiện tại. Gọi `debt_generate_` từng tháng; nếu `tinhLai` thì tính lại (5)
các khách có dòng chưa thu đủ mang `[DVK…]` của các kỳ đó (tháng, quý chứa tháng, năm nếu tháng 12).

### 4.2 Số hóa đơn thiếu: `hd_thieu_`, `hd_khongPS_`

- `hd_thieu_`: khách `Đang hợp tác` trong phạm vi, chưa có `HoaDonThang` của tháng, có dịch vụ bậc thang (không phí riêng) đang dùng tại ngày 28.
- `hd_khongPS_` (`HS_SUA`): ghi hàng loạt dòng 0 HĐ vào, 0 HĐ ra, ghi chú "Không phát sinh", rồi tính lại (5).

## 5. Tính lại: `Billing.js:debt_recalc_(maKH, ky)`

- Kỳ tháng: tính lại dòng của tháng, của quý chứa tháng, và của năm nếu là tháng 12.
- Chỉ dòng **chưa `Đã thu`**. Tìm dịch vụ theo `[DVK…]`; không có thì lấy dòng `KH_DichVu` đầu tiên cùng `MaDV` của khách
  (nên dòng nhập tay có `MaDV` cũng bị ghi đè bằng phí tính 🐞).
- Ghi đè `SoLuongHD … TongTien`, `DienGiai`; `ConLai = TongTien − DaThu − GiamTru` (có thể **âm** nếu phí mới nhỏ hơn số đã thu 🐞);
  `TrangThai` = `Chờ số liệu` hoặc `debtStatus_`. Dòng thu theo quý chưa thu đồng nào thì đặt lại `HanTT` theo `quyDue_`.
- Gọi từ: lưu `HoaDonThang` (`Api.js:645`), nhập bổ sung (`Bosung.js:846`), nhập hóa đơn (`TaxData.js:462`), `hd_khongPS_`,
  `debt_generateRange_`, `fin_recalcApply_`, `Api.js:recalcDebts`.
- Dòng `Đã thu` **không bao giờ** tính lại (đổi giá sau khi thu đủ không ảnh hưởng).

### 5.1 Xem trước và áp dụng: `Finance.js:fin_recalcPreview_`, `fin_recalcApply_` (`CN_LAP`)

So `TongTien` cũ với `calcFee_` mới cho dòng chưa thu đủ trong khoảng tháng (theo `fin_kyStart_`), chỉ dòng có `[DVK…]`; trả dòng lệch hoặc chờ số liệu.
Áp dụng: gọi `debt_recalc_` một lần cho mỗi cặp khách–kỳ.

### 5.2 Điều chỉnh giá hàng loạt: `Finance.js:fin_priceAdjust_` (`CAIDAT`)

`+x%` hoặc `+x đồng` cho các mã dịch vụ đã chọn: `CH_DichVu.DonGia` (dòng kích hoạt, > 0), tùy chọn `CH_BacThang.MucPhi`, tùy chọn
`KH_DichVu.MucPhiRieng` (chưa kết thúc). Giá mới `max(0, round(giá / lamTron) × lamTron)`, `lamTron` mặc định 1.000. Xem trước rồi mới áp.
**Không** tự tính lại công nợ đã lập; người dùng chạy 5.1.

## 6. Trạng thái, giảm trừ, thu tiền

### 6.1 `debtStatus_(tong, da)`, `cn_tinh_(c, daThu)`

```text
ConLai = TongTien − DaThu − GiamTru
da = DaThu + GiamTru
TrangThai = da ≤ 0 ? (TongTien > 0 ? 'Chưa thu' : 'Đã thu') : (da ≥ TongTien ? 'Đã thu' : 'Thu 1 phần')
```

`Chờ số liệu` do `calcFee_` đặt, không đi qua công thức trên. `Api.js:622` (lưu form `CongNo`) bỏ `DaThu, ConLai, GiamTru, LyDoGiamTru`
người dùng gửi lên, tính lại `TongTien = SoTien + TienVAT` và trạng thái (trừ khi đang `Chờ số liệu`).

### 6.2 Giảm trừ: `cn_adjust_` (vai trò **Admin**, không theo mã quyền)

- `GiamTru` là **tổng** giảm trừ của dòng (ghi đè, 0 = bỏ), trong `[0, TongTien − DaThu]`.
- Lý do ≥ 5 ký tự khi > 0. Loại: `Xóa nợ không thu được`, `Nợ đầu kỳ đã thu trước khi dùng app`, `Điều chỉnh khác`.
- `LyDoGiamTru = "<loại>: <lý do> (<họ tên>, dd/MM/yyyy)"`; ghi nhật ký. Không tạo phiếu thu, không vào sổ quỹ.

### 6.3 Thu nhanh: `debt_quickPay_` (`CN_THU`)

1. Các dòng phải cùng khách, trong phạm vi (`assertCustomer_`), đúng mảng nghiệp vụ (`mang_assert_`).
2. Có dòng `Chờ số liệu`: từ chối. Bỏ dòng `ConLai ≤ 0`.
3. Sắp theo chuỗi `HanTT + Ky` tăng dần (dòng cũ nhất trước).
4. Số tiền: mặc định tổng còn lại; > 0; ≤ tổng còn lại; ngày thu không sau hôm nay.
5. Phân bổ lần lượt: `pay = min(còn, ConLai)`; `DaThu += pay`, tính lại bằng `cn_tinh_`.
6. Tạo `ThanhToan`: `Loai = Thu`, `DoiTuong = Khách hàng`, `DanhSachCN = "CN000012:500000, CN000013:200000"`, `HinhThuc` mặc định `Chuyển khoản`, chứng từ.

Ví dụ: hai dòng còn 1.000.000 (hạn 10/04) và 800.000 (hạn 10/05), thu 1.500.000 → dòng 1 `Đã thu`, dòng 2 còn 300.000 `Thu 1 phần`.

Hủy phiếu thu công nợ: `Sales.js:tc_cnUndo_` trả lại `DaThu = max(0, DaThu − phần đã phân bổ)` theo `tc_cnAlloc_`.
Gom tháng cùng quý khi in đề nghị thanh toán, QR: `Billing.js:cn_quyGroup_` (tìm theo nhãn "Thu theo Quý" trong `DienGiai`).

### 6.4 Nợ cũ: `debt_oldAnalyze_`, `debt_oldCommit_` (`CN_LAP`)

- Tối đa 2.000 dòng. Ghép khách theo mã, MST, rồi tên (chỉ khi tên duy nhất). Kỳ đọc được: `2024`, `2024-12`, `12/2024`, `Q4/2024`,
  `Quý 4/2024`, `2024-Q4`, `năm 2024`, ngày (lấy tháng) (`cn_oldKy_`). Tiền: `cn_money_`.
- Chống trùng theo `MaKH|Ky|TongTien` trong các dòng `[NOCU]` đã có và trong file.
- Dòng ghi: `MaDV` trống, `ThueVAT` trống, `DonGia = SoTien = TongTien` = số nợ, `DaThu` = số đã thu (không có phiếu thu),
  `DienGiai = "[NOCU] …"`.

### 6.5 Hóa đơn GTGT đã xuất: `fin_hdList_`, `fin_hdSet_`, `hdx_*` (`CN_LAP`)

Ghi `SoHDXuat`, `NgayHDXuat` lên dòng công nợ hoặc đơn hàng; nhập bảng kê Excel/PDF, ghép theo MST và số tiền (`hdx_preview_`, `hdx_apply_`).
Không ảnh hưởng số tiền nợ. Đề xuất để sau (xem kế hoạch, ngoài phạm vi lát đầu).

## 7. Sổ chi tiết và đối chiếu (`Finance.js` A1)

### 7.1 Sổ chi tiết: `fin_ledger_(maKH)`

Các dòng `{ngày, PS|TT, mã, diễn giải, tiền}`, sắp theo ngày, cùng ngày thì `PS` trước:

| Nguồn                                                                                   | Dòng                                                                                     |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `ThanhToan` `Thu` có `DanhSachCN`                                                       | `TT` cả phiếu, ngày `NgayTT`                                                             |
| `ThanhToan` có `MaDon` (đơn không hủy), `Thu`                                           | `TT`                                                                                     |
| `ThanhToan` có `MaDon`, `Chi` (hoàn tiền)                                               | `PS` (làm tăng số khách nợ)                                                              |
| `ThanhToan` của đối tác, hoa hồng giới thiệu, phiếu không gắn đơn hay công nợ          | bỏ                                                                                       |
| `CongNo` có `TongTien ≠ 0`                                                              | `PS` ngày `fin_kyStart_(Ky)` (hoặc `HanTT`, hoặc hôm nay)                                 |
| `CongNo.DaThu` lớn hơn tổng đã phân bổ từ phiếu (quá 0,5 đồng)                          | `TT` "Đã thanh toán (ghi nhận khi lập)" (nợ cũ nhập kèm số đã thu)                       |
| `DonHang` không hủy, `TongTien > 0`                                                     | `PS` ngày `NgayDangKy` (hoặc `NgayTao`); phần `DaThu` không có phiếu: `TT` như trên       |

Lưu ý:

- **`GiamTru` không có mặt trong sổ** 🐞: khách có giảm trừ thì số cuối kỳ của biên bản lớn hơn tổng `ConLai`.
- Sổ chỉ đọc sheet `CongNo`; dòng đã lưu trữ sang `CongNo_LT` (12) **mất phần `PS`** nhưng phiếu thu vẫn còn, nên số dư đầu kỳ có thể
  bị âm sau khi lưu trữ 🐞 (theo mã đọc được; cần kiểm trên dữ liệu ẩn danh có `_LT`).
- Kỳ quý ghi ngày đầu quý, kỳ năm ghi 01/01 dù công nợ được lập sau đó.

### 7.2 Số liệu đối chiếu: `fin_reconcile_(maKH, tu, den)`

`den` mặc định hôm nay; `tu > den` thì đổi chỗ. Dòng sau `den` bỏ; trước `tu` cộng vào đầu kỳ (`PS +`, `TT −`).
`CuoiKy = DauKy + PhatSinh − DaThu`, mỗi số `Math.round`. Giữ tối đa 400 dòng PS và 400 dòng TT. Số âm = công ty còn giữ tiền trả trước.

### 7.3 Biên bản: `fin_dcCreate_`, `fin_dcSend_`, `fin_dcBulk_`, `fin_dcResolve_`, `fin_dcHtml_`

- Lập (`CN_LAP`): chụp số liệu vào `DoiChieuCN` (`ChiTiet` JSON), `TrangThai = Nháp`, `Token = <40 ký tự>|<hạn>` với hạn = hôm nay +
  `DC_HanXacNhanNgay` (30). `NhacLan` = 0, không thấy hàm nào tăng ⚠.
- Gửi: `Email` (thư HTML + PDF đính kèm + nút xác nhận), `Zalo` (trả đoạn văn kèm link để người dùng tự dán, không gửi qua API),
  `Ghi nhận`. Trạng thái → `Đã gửi`. Biên bản đã `Khách đồng ý` hoặc `Đã xử lý` không gửi lại trừ khi `guiLai`.
- Hàng loạt: tối đa 200 khách, tùy chọn bỏ khách cuối kỳ ≤ 0.
- Biên bản in: mẫu cố định (bên A, bên B, 4 mục số liệu, bằng chữ `numToVi_`, VietQR nếu còn nợ), câu "sau 30 ngày không có ý kiến coi như
  đã xác nhận" nhưng **không có mã tự chuyển trạng thái** sau 30 ngày.
- Xử lý chênh lệch: `fin_dcResolve_` → `Đã xử lý` + ghi chú.

### 7.4 Phía khách: `fin_dcByToken_`, `fin_dcPublicDecide_`, `fin_dcKhDecide_`, `fin_dcMine_`

- Link `?dccn=<token>` không cần đăng nhập. Token < 20 ký tự: từ chối. Link hết hạn **chỉ khi đang `Đã gửi`**.
- Khách chọn đồng ý (`Khách đồng ý`) hoặc báo chênh lệch (`Có chênh lệch`, bắt buộc ý kiến hoặc số dư khách tính, có thể đính file).
  Đã phản hồi thì không phản hồi lại. Báo NV phụ trách và người lập.
- Cổng khách (`VaiTro = Khách hàng`): xem 30 biên bản gần nhất (trừ `Nháp`), phản hồi như trên.

## 8. Nhắc nợ (`Finance.js` A2)

### 8.1 Cấu hình `NhacNo_CauHinh` (JSON trong cài đặt; lưu cần `CAIDAT`)

| Khóa         | Mặc định trong mã         | Ý nghĩa                                         |
| ------------ | ------------------------- | ----------------------------------------------- |
| `bat`        | `Không`                   | Tự gửi hằng ngày                                |
| `moc`        | `7,15,30`                 | Mốc số ngày quá hạn                             |
| `hanDon`     | 15                        | Đơn hàng quá hạn sau `NgayGiao` (hoặc `NgayDangKy`) + 15 ngày |
| `kemQR`      | `Có`                      | Kèm VietQR                                      |
| `toiDaThang` | 3                         | Tối đa thư tự động mỗi khách mỗi tháng          |
| `tieuDe`, `loiDan` | mẫu có `{TenKH}`, `{TenCongTy}`, `{TongNo}` | Nội dung thư                     |

⚠ Giá trị thật đang lưu chưa biết (cài đặt có thể đã bật).

### 8.2 Khoản quá hạn: `fin_overdue_(maKH)`, `fin_due_(c)`

- Hạn hiệu lực `fin_due_` = `HanGiaHan` nếu muộn hơn `HanTT`, không thì `HanTT`.
- Công nợ: `ConLai > 0`, không `Chờ số liệu`, hạn < hôm nay; `tre = số ngày từ hạn tới hôm nay`.
- **Đơn hàng cũng tính**: không hủy, `ConLai > 0`, hạn = `NgayGiao || NgayDangKy` + `hanDon` ngày.
- Sắp theo số ngày trễ giảm dần.

### 8.3 Gửi tự động: `fin_nnDaily_` (bước `nhacNo` của `chayHangNgay`)

Với mỗi khách có nợ, không `Ngừng`, có email:

1. `tre` = số ngày trễ lớn nhất; `moc` = mốc lớn nhất ≤ `tre`; không có thì bỏ.
2. Đã có thư **tự động** với `Moc ≥ moc` gửi từ ngày hạn của khoản trễ nhất trở đi: bỏ (mỗi mốc một lần cho mỗi đợt nợ).
3. Đã đủ `toiDaThang` thư tự động trong tháng, hoặc quota email còn ≤ `EmailDuTru` (30): bỏ.
4. Gửi email (bảng khoản, tổng, QR) qua `doc_send_`; ghi `NhacNo` (`Loai = Tự động`, `Kenh = Email`, `NguoiThucHien = HỆ THỐNG`).

Ví dụ: hạn 10/04, hôm nay 26/04 (trễ 16 ngày), mốc 7 đã gửi ngày 17/04 → gửi mốc 15; ngày 27/04 không gửi nữa.

### 8.4 Nhắc tay và nhật ký: `fin_nnSend_`, `fin_nnLog_`, `fin_nnList_`, `fin_nnHistory_`

- Gửi tay một khách: chỉ cần **`CN_XEM`** (quyền xem) và khách trong phạm vi ⚠; khách không có email thì báo gọi điện/Zalo rồi ghi nhật ký.
- Ghi nhật ký gọi điện/Zalo/hẹn trả (`HenTra`), `CN_XEM`.
- Danh sách cần đòi: khách trong phạm vi có khoản quá hạn, lọc theo NV, sắp theo trễ lớn nhất rồi tổng nợ.
- **Kênh**: mã chỉ gửi **email**; Zalo chỉ là ghi nhật ký tay ⚠ (chưa thấy nhắc nợ qua Zalo OA/ZNS trong `Finance.js`).

## 9. Gia hạn thanh toán (v3.12.4)

Cấu hình nằm chung `RuiRoNo_CauHinh`: `nguongGD` 10.000.000, `ngayGD` 60, `toiDaLan` 2.

- `gh_request_` (`CN_XEM`): chọn khoản còn nợ của một khách, hạn mới sau hôm nay và sau hạn hiệu lực sớm nhất, thỏa thuận ≥ 10 ký tự,
  khoản không đang chờ duyệt ở đề nghị khác. `SoTien` = tổng `ConLai`; `Lan` = max(`GiaHanLan`) + 1;
  số ngày kéo = hạn mới − max(hạn cũ, hôm nay).
  **Cấp Giám đốc** khi `SoTien > nguongGD` hoặc ngày kéo `> ngayGD` hoặc `Lan > toiDaLan`; còn lại **Trưởng nhóm**
  (`rr_lead_`: `KhachHang.TruongNhom` → quản lý trực tiếp của NV phụ trách → NV phụ trách; nếu đó là người đề nghị thì quản lý trực tiếp của
  người đề nghị; không có ai thì lên Giám đốc). Gửi thông báo.
- `gh_canDecide_`: không tự duyệt; cấp Giám đốc: Admin, Quản lý; cấp Trưởng nhóm: Admin, Quản lý, hoặc Trưởng nhóm là người duyệt dự kiến,
  trưởng nhóm của khách, hoặc người đề nghị nằm trong cây của mình.
- `gh_decide_`: duyệt → các khoản còn nợ được `HanGiaHan = HanMoi`, `GiaHanLan = Lan`; ghi `NhacNo` (`Loai = Gia hạn`, `HenTra = HanMoi`);
  ghi vào hồ sơ rủi ro nếu có. Từ chối phải có lý do.
- `gh_cancel_`: người đề nghị hoặc quản lý. Đề nghị tự hủy khi mọi khoản đã thu đủ (`rr_cancelGH_`).

## 10. Khách rủi ro nợ phí (v3.12.4, v3.16.3)

### 10.1 Cấu hình `RuiRoNo_CauHinh` (mặc định trong mã)

`bat = Có`; mốc tháng `m1 = 3`, `m2 = 6`, `m3 = 12`; ngưỡng `nguong = 500.000`; hạn bước (ngày làm việc) `han1 = 7`, `han2 = 15`,
`han3 = 7`; hạn thông báo lần 2 `hanTB2 = 15`; `guiTB = Có`, `taoViec = Có`; `loHen = 2`; 3 mẫu thư. ⚠ Giá trị thật chưa biết.

### 10.2 Quét: `rr_scan_`, `rr_months_`

- Chỉ **công nợ** (không gồm đơn hàng), `ConLai > 0`, không `Chờ số liệu`, hạn hiệu lực < hôm nay. Cộng theo khách; tổng < `nguong` thì bỏ.
- `thang = rr_months_(hạn sớm nhất, hôm nay)`: số tháng tròn, trừ 1 nếu ngày của hôm nay nhỏ hơn ngày của hạn.
  Ví dụ hạn 15/01, hôm nay 14/07 → 5 tháng; 15/07 → 6 tháng.
- Mức: `≥ m3` → 3; `≥ m2` → 2; `≥ m1` → 1; còn lại 0. Mức 1 mà **lỡ hẹn** ≥ `loHen` lần thì lên 2.
  Lỡ hẹn = số ngày `HenTra` khác nhau trong `NhacNo` của khách, trước hôm nay và từ hạn sớm nhất trở đi (không xét khách có trả đúng hẹn không 🐞).

### 10.3 Hằng ngày: `rr_daily_` (bước `ruiRoNo`)

1. Đồng bộ hồ sơ đang mở (`rr_sync_`): hết nợ quá hạn thì tự đóng (hoặc chờ khôi phục nếu đã tạm ngừng), trả một phần thì hạ mức.
2. Khách mức > 0 chưa có hồ sơ: tạo `RuiRoNo` `Đang xử lý` và làm việc của mức (`rr_act_`).
3. Hồ sơ `Đang xử lý` có mức mới cao hơn: lên mức và làm việc của mức.

`rr_act_`: mức 1 gửi thông báo nợ lần 1, tạo việc "Gọi khách xác nhận công nợ phí, hẹn lịch trả" cho NV phụ trách (hạn `han1`);
mức 2 gửi thông báo lần 2 (hạn trả = hôm nay + `hanTB2` ngày làm việc), tạo việc "Hẹn gặp khách…" cho trưởng nhóm;
mức 3 đặt `Chờ GĐ duyệt tạm ngừng`, báo Admin và Quản lý.

### 10.4 Thao tác tay

- `rr_notice_` gửi thông báo lần 1 hoặc 2; `rr_result_` ghi kết quả (`Hẹn trả`, `Cam kết trả`, `Không đạt`, `Ghi chú`; hai loại đầu cần ngày);
  `Không đạt` ở mức ≥ 2 → lên mức 3.
- `rr_propose_`: Trưởng nhóm, Quản lý, Admin trình tạm ngừng sớm (có lý do).
- `rr_decide_` (Admin, Quản lý): duyệt → `KhachHang.TrangThai = Tạm dừng`, `TamNgungNo = ngày`, gửi thông báo tạm ngừng, hồ sơ `Đã tạm ngừng`;
  không duyệt → về `Đang xử lý`, theo dõi 30 ngày.
- `rr_restore_` (Admin, Quản lý): khách `Đang hợp tác`, xóa `TamNgungNo`, đóng hồ sơ.
- Khi thanh toán: `Db.js:396` đánh dấu khách khi `CongNo.DaThu`/`ConLai` đổi; cuối mỗi lệnh ghi `rr_touchFlush_` gọi `rr_sync_`.
  Việc nhắc nợ hệ thống tạo được hủy (`rr_closeTasks_`, trạng thái `Hủy` để không tính KPI).
- Tác dụng của tạm ngừng: không lập phí các kỳ bắt đầu từ ngày tạm ngừng (4). Thông báo ghi "không sinh việc" nhưng chưa thấy
  `task_generate_` đọc `TamNgungNo` ⚠.
- Quyền duyệt viết cứng theo tên vai trò (`rr_isMgr_`: Admin, Quản lý), trái nguyên tắc ADR-004 (không viết cứng vai trò).

## 11. Phân quyền và phạm vi

| Mã quyền | Mô tả                    | NV  | TN  | QL  | KH  | Dùng ở                                                    |
| -------- | ------------------------ | --- | --- | --- | --- | --------------------------------------------------------- |
| `CN_XEM` | Xem công nợ              | Có  | Có  | Có  | Có  | xem, đối chiếu xem trước, gửi nhắc tay, ghi nhật ký, đề nghị gia hạn |
| `CN_THU` | Ghi nhận thanh toán      | Có  | Có  | Có  | Không | thu nhanh                                               |
| `CN_LAP` | Lập/tính lại công nợ     | Không | Có | Có  | Không | lập, tính lại, nợ cũ, biên bản, số HĐ xuất              |
| `CAIDAT` | Cài đặt                  |     |     |     |     | cấu hình nhắc nợ, rủi ro, điều chỉnh giá                  |
| `HS_SUA` | Chứng từ, hóa đơn tháng  | Có  | Có  | Có  | Không | `HoaDonThang`, "không phát sinh"                         |

Theo vai trò (không theo mã quyền): giảm trừ (Admin), duyệt gia hạn và tạm ngừng (Admin, Quản lý, Trưởng nhóm theo 9). Phạm vi bảng
(`Config.js:TABLE_ACL`, chép ở `@dnl/domain` `phan-quyen.ts`): `CongNo`, `ThanhToan`, `DoiChieuCN`, `NhacNo`, `GiaHanTT`, `RuiRoNo` đều scope `kh`
(khách trong phạm vi); thêm lọc mảng nghiệp vụ `CongNo` theo nhóm dịch vụ (`Auth.js:357`, `mang_svcGroup_`).

## 12. Lưu trữ: `Archive.js:luuTruDuLieu`

Từ ngày 2 mỗi tháng, một lần/tháng (bước `luuTru`): dòng `CongNo` `Đã thu` có `HanTT` trước mốc (`LuuTruSauThang`, mặc định 3 tháng)
chuyển sang sheet `CongNo_LT`. `ThanhToan` không lưu trữ. Hệ quả ở 4 và 7.1. ⚠ `CongNo_LT` có tồn tại trên bản thật hay không
(`input/headers-diff.md`: không thấy tab `_LT`).

## 13. Chưa xác minh được từ mã (⚠ tổng hợp)

1. Trigger thật (V2): `chayHangNgay` 06:00 có đang cài và chạy đủ bước `congNo`, `nhacNo`, `ruiRoNo` không; ngân sách 5 phút có làm bỏ bước không.
2. Giá trị cài đặt thật: `HanThanhToanNgay`, `HanThuQuyNgay`, `PhuThuXNK_MacDinh`, `DC_HanXacNhanNgay`, `LuuTruSauThang`, `EmailDuTru`,
   `NhacNo_CauHinh` (có `bat = Có` không), `RuiRoNo_CauHinh`, danh sách `NgayLe`.
3. Nội dung `CH_BacThang` (52 dòng) và `CH_DichVu` dòng `Bằng phí tháng 12`, `ChuKyThu` khác `Tháng` (V7 đã cho phép xuất bảng cấu hình).
4. Có khách nào `Tạm dừng` không có `TamNgungNo` (vẫn bị lập phí).
5. Có `KH_DichVu` trùng `MaKH + MaDV` (dòng thứ hai không bao giờ được lập phí).
6. Sheet `CongNo_LT` có tồn tại, bao nhiêu dòng.
7. Zalo dùng cho nhắc nợ hay không (mã `Finance.js` chỉ email); quota email thực tế (Workspace hay Gmail, V8).
8. `task_generate_` có bỏ khách tạm ngừng do nợ không.
9. `DoiChieuCN.NhacLan` có hàm nào ngoài `Finance.js` cập nhật không (đã tìm trong toàn bộ `*.js`: không có).
10. Ý định của bậc vượt mức (2.4 bước 6) và của "Bằng phí tháng 12" cho kỳ tháng (2.5).
