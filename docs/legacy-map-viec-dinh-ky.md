# Bản đồ hệ cũ – Việc định kỳ, Bảng việc tháng, Báo cáo thuế, Cổng khách (module 2 của P7)

> Nguồn (chỉ đọc, không chạy `clasp`): `E:\Home_PC\DNL_CRM_v1` – `Tasks.js`, `BangViec.js` (gồm `lich_*`, `pm_*`), `Reports.js`,
> `TaxData.js` (phần `tk_*`), `Portal.js`, `Auth.js`, `Api.js`, `Config.js`, `AppPortal.html`, `AppBangViec.html`.
> Phiên S7-M2-thiet-ke, 2026-12-09. Không mở dữ liệu khách hàng; mọi con số trong ví dụ là **tự bịa**.
> Bản đồ tổng: [`legacy-map.md`](legacy-map.md) · cấu trúc bảng cũ: [`schema-legacy.md`](schema-legacy.md) · mô hình mới đề xuất:
> [`adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md`](adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md),
> [`adr/ADR-009-cong-khach.md`](adr/ADR-009-cong-khach.md) · quyết định và lát cắt: [`s07-m2-ke-hoach.md`](s07-m2-ke-hoach.md).

Ký hiệu: 🐞 chỗ nghi lỗi của hệ cũ (mỗi chỗ thành một quyết định Q trong kế hoạch) · ⚠ chưa xác minh được từ mã, cần xem bản thật (liệt kê đủ ở mục 7).

---

## 1. Sinh việc định kỳ (`Tasks.js`)

### 1.1 Bảng và trường quyết định

| Bảng              | Vai trò                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `CH_MauCongViec`  | Mẫu việc: `ChuKy` (Tháng/Quý/Năm/Sự vụ), `NgaySinh`, `ThangSinh`, `HanNgay`, `HanCongThang`, `ApDung_*`, `LoaiBC`, `Checklist`, `KichHoat` |
| `CongViec`        | Việc sinh ra: `Loai='Định kỳ'`, `MaMau`, `Ky`, `HanXuLy`, `NguoiThucHien`, `Checklist` (JSON)                |
| `BaoCao`          | Phiếu báo cáo sinh kèm khi mẫu có `LoaiBC`                                                                   |
| `HoSoChungTu`     | Checklist chứng từ sinh kèm khi mẫu là `MauSinhChecklist` (cài đặt, mặc định `M01`)                          |
| `KH_DichVu`       | Điều kiện "khách đang dùng dịch vụ"                                                                           |

### 1.2 Kỳ và hạn: `Tasks.js:tpl_period_(tpl, dateStr, force)`

Trả `null` = hôm nay chưa sinh việc cho mẫu này.

| Chu kỳ  | Điều kiện ngày chạy                                | Kỳ                           | `periodEnd`      |
| ------- | -------------------------------------------------- | ---------------------------- | ---------------- |
| `Tháng` | `ngày >= NgaySinh` (mặc định 1), nếu không → `null` | **tháng trước** `YYYY-MM`    | cuối tháng trước |
| `Quý`   | tháng chạy ∈ {1, 4, 7, 10}, và `ngày >= NgaySinh`   | **quý trước** `YYYY-Qn` (tháng 1 → `Q4` năm trước) | cuối tháng cuối quý |
| `Năm`   | tháng chạy = `ThangSinh` (mặc định 1)               | **năm trước** `YYYY`         | `YYYY-12-31`     |
| `Sự vụ` | —                                                  | không sinh tự động            | —                |

Hạn xử lý: `HanXuLy = nextWorkday_( ngày HanNgay (mặc định 28) của tháng chạy + HanCongThang tháng )`.

- `nextWorkday_` lùi sang ngày làm việc kế tiếp khi trùng thứ 7, CN hoặc `CH_DanhMuc.Nhom='NgayLe'`.
- Cộng tháng tính từ tháng chạy. Đính chính S7-M2-a: **không phải lỗi**, vì kỳ cũng luôn suy từ tháng chạy (không có đường nào sinh bù
  một kỳ khác kỳ của tháng chạy), nên tính từ tháng chạy hay từ kỳ cho cùng kết quả. Ví dụ mẫu `HanCongThang=1, HanNgay=20`, chạy 05/03
  sinh kỳ `2026-02`, hạn 20/04 là đúng cấu hình (hạn lùi thêm một tháng).
- **Sinh bù:** job chạy mỗi ngày, hễ `ngày >= NgaySinh` là vẫn sinh, nên quên một ngày không mất việc; chống trùng bằng khóa ở 1.4.

Ví dụ (tự bịa) – mẫu `M02` "Khai thuế GTGT tháng", `ChuKy=Tháng`, `NgaySinh=1`, `HanNgay=20`, `HanCongThang=0`, chạy ngày 01/03/2026:
kỳ `2026-02`, hạn 20/03/2026 (thứ 6, không lùi).

### 1.3 Khách nào được sinh: `Tasks.js:tpl_match_(tpl, kh, periodEnd)`

Tất cả điều kiện phải đúng:

1. `kh.TrangThai = 'Đang hợp tác'`.
2. `kh.NgayBatDau` trống hoặc `<= periodEnd`.
3. `tpl.ApDung_KyKeKhai` trống hoặc `= kh.KyKeKhaiThue` (Tháng / Quý).
4. `tpl.ApDung_LaoDong='Có'` → `kh.CoLaoDong='Có'`.
5. `tpl.ApDung_LinhVuc` (danh sách cách nhau `,` `;`) trống hoặc chứa `kh.LinhVuc`.
6. `tpl.ApDung_DichVu` trống, hoặc khách có **dịch vụ đang hoạt động** trong kỳ với mã nằm trong danh sách.

"Dịch vụ đang hoạt động" – `Tasks.js:kh_activeServices_(maKH, refDate)`: dòng `KH_DichVu` có `TrangThai ≠ 'Tạm dừng'`,
`TuNgay <= refDate`, và `DenNgay >= <tháng của refDate>-01`.

- 🐞 So `DenNgay` với **ngày 01 của tháng** `refDate` chứ không với `refDate`: dịch vụ kết thúc 10/02 vẫn tính là đang dùng khi `refDate=2026-02-28`.
  Có thể cố ý ("dùng ngày nào trong tháng cũng tính cả tháng") nhưng cần chốt vì ảnh hưởng cả sinh việc và lập phí.

### 1.4 Chống trùng và hook: `Tasks.js:task_plan_`, `task_generate_`

- Khóa chống trùng việc: `MaKH | MaMau | Ky`, dựng từ mọi dòng `CongViec` có `MaMau` (kể cả việc đã `Hủy`).
- Khóa chứng từ: `MaKH | Ky | LoaiChungTu`; khóa phiếu báo cáo: không có khóa riêng, phiếu đi theo việc.
- Hook của Bảng việc:
  - `BangViec.js:bv_skipTpl_` – bỏ qua mẫu nhập liệu PMKT với kỳ trước `pmktTu` (tháng bắt đầu áp dụng); và đầu việc có danh sách
    `chiKhach[MaMau]` thì chỉ sinh cho khách trong danh sách.
  - `BangViec.js:bv_checklistFor_` – thay checklist của mẫu bằng 14 bước nhập liệu đã lọc theo khách và kỳ (mục 3.5).
- Mẫu = `MauSinhChecklist` (cài đặt, mặc định `M01`) còn sinh `HoSoChungTu` cho từng loại chứng từ áp dụng với khách (`ct_typesFor_` lọc theo lĩnh vực), `TrangThai='Chưa nhận'`.
- Mẫu có `LoaiBC` → sinh thêm `BaoCao`: `TinhTrangPS='Có phát sinh'`, `NguoiLap = kh.NV_PhuTrach`, `HanNop = HanXuLy của việc`,
  `TrangThai='Nháp'`, gắn chéo `CongViec.MaBC` ↔ `BaoCao.MaCV` (cấp mã trước bằng `db_nextIds_` để chỉ ghi một lần mỗi bảng).
- Việc sinh ra: `TieuDe = TenViec + ' – ' + Ky`, `Loai='Định kỳ'`, `NguoiThucHien = kh.NV_PhuTrach`, `NguoiGiao='HỆ THỐNG'`,
  `TrangThai='Chưa bắt đầu'`, `TienDo=0`, `UuTien` theo mẫu, `DanhMuc` theo mẫu hoặc đoán (`cv_guessCat_` theo từ khóa tên việc).
- Tùy chọn chạy chọn lọc (`task_optNorm_`): `mau[]`, `khs[]`, `nv` (khách do NV phụ trách kế toán hoặc pháp lý), `force` (bỏ điều kiện `NgaySinh`,
  **vẫn giữ điều kiện tháng của chu kỳ quý / năm**). Xem trước: `task_recurPreview_` (tối đa 300 dòng + số bỏ qua theo lý do `daCo`,
  `khongKhop`, `chuaToiNgay`), danh sách mẫu và lý do: `task_recurMeta_`.
- Toàn bộ chạy trong `Db.js:withLock_` (ScriptLock 30 giây).

### 1.5 Vòng đời việc: `Tasks.js:task_save_`

`Chưa bắt đầu → Đang làm → Chờ duyệt → Hoàn thành`, nhánh `Hủy`, `Chờ khách bổ sung`.

- Checklist lưu JSON `[{t, x, u, at}]`; `TienDo` = % đầu mục đã tick (`cl_progress_`); tick đầu mục đầu tiên tự chuyển `Đang làm` (`task_check_`).
- Chặn `Hoàn thành` khi: còn đầu mục chưa tick; hoặc việc gắn `MaBC` mà phiếu chưa `Hoàn tất` (trừ việc cần quản lý xác nhận – mục 3.6);
  hoặc bước trước chưa xong (`Workflow.js:cv_assertUnlocked_`); hoặc tháng đã khóa sổ (`BangViec.js:pm_assertOpen_`).
- `Hoàn thành`/`Hủy` → `Workflow.js:wf_onTaskDone_` mở bước sau, chuyển giao.
- Quyền: `CV_SUA` để sửa, `CV_GIAO` để giao người khác, chỉ giao trong `scopeUsers_` (hoặc thành viên dự án).
- Chuyển giao hàng loạt `task_transfer_`: mọi việc chưa xong của người A sang B, tùy chọn cả khách phụ trách và các phiếu `BaoCao` ở `Nháp`/`Trả về`.

### 1.6 Email nhắc việc

- `notifyTask_`: việc mới / được mời phối hợp / được đặt làm giám sát (thông báo trong app `tb_push_` + email).
- `task_dailyDigest_`: một email/người/ngày gồm `QUÁ HẠN`, `Sắp đến hạn` (2 ngày), `Việc mới` (tạo hôm nay); người giám sát chỉ nhận mục quá hạn.
- `sendMail_` giữ lại hạn mức: khi quota Google còn ≤ `EmailDuTru` (mặc định 30) thì **không gửi email nội bộ nữa**, để dành cho email gửi khách.

---

## 2. Lịch công việc định kỳ năm (`BangViec.js:lich_*`, bảng `CH_LichNam`)

Danh mục tra cứu các việc theo quy định pháp luật và theo quản lý nội bộ; không tự sinh việc, chỉ gắn `MaMau` sang mẫu việc để biết việc nào app tự giao.

- Nạp sẵn `lich_mau_()`: ~33 dòng, `Loai='Pháp luật'` (bắt buộc có `CanCu` = Luật/Nghị định/Thông tư, điều, khoản) hoặc `'Quản lý DNL'`.
  Mảng: Thuế · Kế toán – Kiểm toán · Bảo hiểm – Lao động · Đầu tư – Doanh nghiệp · Môi trường – Khác · Nội bộ DNL.
- Cột rà soát: `NgayRaSoat`, `NguoiRaSoat` trống = **chưa ai rà căn cứ**; `lich_save_` tự xóa dấu rà soát khi `CanCu` thay đổi.
- Hiệu lực theo năm: `NamTu`, `NamDen`; `ChuKy='Một lần'` chỉ áp dụng năm `NamTu`. Dòng cũ và dòng mới của cùng một nghĩa vụ
  cùng tồn tại (ví dụ tạm nộp TNDN quý: dòng `NamDen=2025` ngày 30, dòng `NamTu=2026` ngày cuối tháng).

### 2.1 Tính hạn: `BangViec.js:lich_due_(r, y)`

1. Tháng hạn: `Thang` (danh sách), trống thì theo `ChuKy` – Tháng → 1…12, Quý → 1,4,7,10, 6 tháng → 6,12, Năm → 12.
2. Ngày hạn: `Ngay` nhận số hoặc `"cuối"`; nhiều tháng khác ngày thì ghi `5,10`; thiếu phần tử thì lấy phần tử cuối cùng.
   Số lớn hơn số ngày của tháng bị kẹp về ngày cuối tháng.
3. Lùi ngày nghỉ: nếu `KhongLui ≠ 'Có'` thì cộng ngày tới khi không phải thứ 7, CN, không thuộc `CH_DanhMuc.Nhom='NgayLe'` (tối đa 30 bước).
4. `lich_year_(y)` lấy các hạn rơi trong năm `y`, **kể cả hạn của tháng 12 năm `y-1` bị lùi sang năm `y`**.

Ví dụ (tự bịa): dòng "Báo cáo tình hình thay đổi lao động", `ChuKy='6 tháng'`, `Thang='6,12'`, `Ngay='5'`, năm 2027 → hạn gốc 05/06 (thứ 7)
→ lùi 07/06; hạn gốc 05/12 (CN) → lùi 06/12.

### 2.2 🐞 Ba nguồn hạn song song

| Nguồn                                             | Dùng ở đâu                                     |
| ------------------------------------------------- | ---------------------------------------------- |
| `CH_MauCongViec.HanNgay` + `HanCongThang`         | Hạn của việc được sinh ra (`tpl_period_`)      |
| `CH_LichNam.Thang` + `Ngay` + `KhongLui`          | Lịch tra cứu, không ràng buộc với mẫu việc     |
| `TaxData.js:tk_han_`                              | Hạn nộp suy ra từ tờ khai XML, ghi vào `NoThue` |

Ba nguồn có thể lệch nhau mà hệ cũ không kiểm tra. `tk_han_(kieu, ky, den, tu)`:

- `M` (tháng): ngày 20 tháng sau.
- `Q` (quý): ngày cuối tháng đầu quý sau.
- `Y` (năm): kỳ đủ 12 tháng (`tu`→`den` ≥ 360 ngày, hoặc `den` là 31/12) → ngày cuối **tháng thứ 3** sau khi kết thúc kỳ;
  kỳ không đủ (giải thể, chuyển đổi) → `den + 45 ngày`.
- Khác → `den + 10 ngày`. Cuối cùng luôn `nextWorkday_`.

---

## 3. Bảng việc tháng (`BangViec.js:bv_*`, giao diện `AppBangViec.html`)

Ma trận **Khách × Đầu việc** cho một nhân viên trong một tháng, kèm điểm KPI; ba tab: Của tôi · Nhóm · Toàn công ty.

### 3.1 Cấu hình: cài đặt `BangViec_CauHinh` (JSON trong sheet cài đặt, không phải bảng)

| Phần        | Nội dung                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nhom`      | 7 nhóm mặc định `BV_NHOM_MD` + trọng số: `thue` 25, `bhxh` 10, `ct` 10, `pmkt` 20, `phi` 10, `tb` 5, `ps` 5; cộng `wCL` 15 (chất lượng) = **100**              |
| `cot`       | Đầu việc; mỗi cột gom một hoặc nhiều `MaMau`, có `nhom`, `bat` (bật/tắt), `kpi` (tính điểm), `duyet` (cần quản lý xác nhận); 5 cột dựng sẵn `BV_BUILTIN`      |
| `buoc`      | 14 bước nhập liệu PMKT `BV_BUOC_MD`, mỗi bước có `lv` (lĩnh vực), `dk` (`LD`/`XNK`), `ky` (`''`/`kiemke`/`ketxuat`)                                            |
| `duyetMuc`  | 5 mục quản lý phải tick khi xác nhận `BV_DUYET_MD`                                                                                                            |
| số          | `qlRieng` 40 + `qlNhom` 40 + `qlDuyet` 20 = 100 · `hanDuyet` 3 (ngày làm việc) · `hanDuyetNgay` 20 · `hanPMKT` 15 · `traVeToiDa` 5 · `ngayCT` 10              |

- Cột dựng sẵn: `ct` Chứng từ · `hd` Hóa đơn tháng · `phi` Phí dịch vụ · `tb` Thông báo nợ · `ps` Việc phát sinh.
- Mẫu việc chưa được xếp cột thì tự gom: `bv_guess_` đoán nhóm theo từ khóa trong tên việc / `LoaiBC` / `DanhMuc`,
  `bv_norm_` cắt đuôi "theo tháng/quý/năm" và phần trong ngoặc để làm tên cột; cột cùng tên và cùng nhóm thì gộp nhiều mẫu.
- `bv_cfgSave_` (quyền `CAIDAT`) kiểm: trùng mã nhóm, tên nhóm trống, tổng trọng số nhóm đang bật + `wCL` phải **đúng 100**,
  tỷ lệ điểm quản lý phải cộng **đúng 100**; nhóm gốc không xóa được, chỉ tắt. Sửa `hanPMKT` thì sửa luôn `HanNgay` của mẫu PMKT.
- `bv_addItem_` thêm đầu việc = tạo `CH_MauCongViec` mới rồi đưa vào nhóm (kèm `chiKhach` nếu chỉ áp dụng một số khách);
  `bv_stopItem_` ngừng đầu việc = tắt `KichHoat` của các mẫu (giữ lịch sử), không cho ngừng đầu việc nhập liệu PMKT.
- 🐞 Cấu hình quyết định toàn bộ điểm KPI nhưng nằm trong một chuỗi JSON, không có lịch sử thay đổi, không có "áp dụng từ tháng"
  (trừ riêng `pmktTu`): sửa trọng số hôm nay là điểm của mọi tháng cũ đổi theo. ⚠ Chưa biết cấu hình thật trên bản chạy.

### 3.2 Trạng thái ô và mức nặng

`BV_SEV` (cao = nặng hơn, ô gộp lấy ô nặng nhất qua `bv_worst_`):

| Mã      | Nghĩa                       | SEV |
| ------- | --------------------------- | --- |
| `over7` | quá hạn hơn 7 ngày          | 11  |
| `over`  | quá hạn ≤ 7 ngày            | 10  |
| `ret`   | bị trả lại                  | 9   |
| `soon`  | còn ≤ 3 ngày tới hạn        | 8   |
| `todo`  | chưa làm                    | 7   |
| `doing` | đang làm                    | 6   |
| `wait`  | chờ duyệt / chờ khách       | 5   |
| `late`  | xong nhưng trễ hạn          | 4   |
| `done`  | xong đúng hạn               | 3   |
| `kps`   | không phát sinh             | 2   |
| `q`     | khách kê khai quý, tháng này không có tờ khai | 1 |
| `na`    | không áp dụng               | 0   |

- `bv_ctx_(ky)` gom dữ liệu một lần cho cả bảng: việc có `HanXuLy` trong tháng, **cộng việc tháng trước còn tồn** tới đầu tháng này
  (`ton=true`); chứng từ, hóa đơn tháng, công nợ, nợ thuế/BH, phiếu báo cáo, email gửi khách theo việc (`CV_EmailKH`).
- Ngày xong để chấm đúng hạn – `bv_doneDate_`: việc `Chờ duyệt` → `NgayGuiDuyet`; việc `Hoàn thành` → `BaoCao.NgayNopCQ` nếu có,
  không thì `NgayHoanThanh`. Nghĩa là **nhân viên được chấm theo lúc gửi duyệt / lúc nộp cơ quan**, không phải lúc quản lý duyệt.
- "Không phát sinh" – `bv_isKPS_`: việc `Hủy`, hoặc phiếu báo cáo gắn kèm có `TinhTrangPS='Không phát sinh'` → không tính KPI.

### 3.3 Đơn vị chấm KPI: `bv_taskUnit_`

| Tình huống                                                       | Kết quả                    |
| ---------------------------------------------------------------- | -------------------------- |
| Việc tồn từ tháng trước, KPS, hoặc `Chờ khách bổ sung`           | không tính (`null`)        |
| Có ngày xong                                                     | `ok = (ngày xong <= hạn)`  |
| Chưa xong, đã quá hạn                                            | `fail`                     |
| Chưa xong, chưa tới hạn                                          | chờ (`pend`, không vào mẫu số) |

### 3.4 Bốn ô đặc thù

| Ô                            | Quy tắc                                                                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chứng từ `bv_ctCell_`        | Xét `HoSoChungTu` **kỳ tháng trước**, hạn = ngày `ngayCT` (mặc định 10) của tháng đang xem. Nhận đủ (`Đã nhận` hoặc `Không phát sinh`) → `done`/`late` theo `NgayNhan` muộn nhất. Không có dòng nào → `na`.                                                      |
| Hóa đơn tháng `bv_hdCell_`   | Có dòng `HoaDonThang` kỳ tháng trước → `done` (hiện tổng số hóa đơn vào + ra), chưa có → `todo`/`soon`/`over` theo cùng hạn `ngayCT`.                                                                                                                           |
| Phí dịch vụ `bv_phiCell_`    | Đọc `CongNo` (module 1). Mỗi khách tối đa **một** đơn vị KPI cho kỳ đến hạn trong tháng, cộng **một** đơn vị "nợ cũ" (khoản quá hạn trước tháng này hơn 30 ngày). Khoản đang gia hạn sang tháng sau → `wait`, không tính. Khách thu theo quý mà tháng này chưa tới hạn → `q`. Hạn dùng `HanGiaHan` nếu muộn hơn `HanTT`. |
| Thông báo nợ `bv_tbCell_`    | `NoThue` + `NoBaoHiem` có `HanNop` trong tháng, `TrangThai ≠ 'Đã chuyển kỳ sau'`, còn số phải nộp. "Đã báo khách" = có việc gắn `MaNo` đã hoàn thành, **hoặc** có dòng `CV_EmailKH` cho việc đó; lấy mốc sớm nhất. Dòng `Đã nộp đủ` tính là đã báo nhưng không thành đơn vị KPI. |

Ô `q` (`bv_qCell_`): khách `KyKeKhaiThue='Quý'`, cột có mẫu chu kỳ quý, tháng không phải tháng đầu quý → hiện hạn của kỳ quý sắp tới, không tính KPI.

### 3.5 Checklist nhập liệu PMKT theo khách

- 14 bước mặc định `BV_BUOC_MD`: hạch toán hóa đơn đầu vào / đầu ra / sổ phụ ngân hàng, định mức NVL, tính giá thành, lương,
  chi phí bảo hiểm theo lương, khấu hao TSCĐ, phân bổ CCDC, kiểm kê kho, công nợ 131, công nợ 331, kết chuyển cuối kỳ, kết xuất sổ sách.
- Bước áp dụng cho khách nào – `bv_stepsFor_`, xét theo thứ tự ưu tiên:
  1. `pm_stepQt_`: nếu bước có nhóm tài khoản liên quan (`PM_BUOC_TK`) **và** khách đã khai báo tài khoản (`PMKT_ThongTin.TaiKhoan`)
     thì áp dụng ⇔ khách dùng tài khoản đó;
  2. nếu không, theo quy tắc lĩnh vực / điều kiện lao động, XNK (`ct_ruleOk_`);
  3. ghi đè riêng từng khách: `KhachHang.NhapLieuRieng` JSON `{them:[], bo:[]}` (`bv_khSave_`, quyền `KH_SUA` hoặc `HS_SUA`).
- Bước theo kỳ – `bv_kyOk_`: bước `kiemke` theo `KhachHang.KyKiemKe` (mặc định Quý), bước `ketxuat` theo `KyKetXuat` (mặc định
  `KyKeKhaiThue`, nếu trống thì Tháng); `Quý` → chỉ tháng 3, 6, 9, 12; `Năm` → chỉ tháng 12; `Theo yêu cầu` → không bao giờ.

### 3.6 Gửi duyệt – xác nhận – trả lại

- Việc cần quản lý xác nhận = việc thuộc cột có `duyet=true` và cột đang bật (`bv_needReview_`).
- Người duyệt mặc định `bv_reviewer_`: `KhachHang.TruongNhom` (nếu khác người làm) → `NguoiDung.QuanLyTrucTiep` của người làm.
  Ai được duyệt `bv_canReview_`: Admin, hoặc vai trò Trưởng nhóm / Quản lý và (là trưởng nhóm của khách hoặc người làm nằm trong phạm vi quản lý);
  **không ai tự duyệt việc của mình**.
- Hạn duyệt `bv_hanDuyet_(gui, t)`: `gui + hanDuyet` (3) **ngày làm việc**; nhưng nếu ngày `hanDuyetNgay` (20) của tháng hạn việc
  nằm trong khoảng `[gui, hạn vừa tính)` thì lấy ngày đó (siết lại để kịp hạn nộp).
- `bv_onStatus_` (hook từ `task_save_`): nhân viên bấm Hoàn thành → kiểm checklist đủ 100%, kiểm đối chiếu tài khoản (`pm_dcAssert_`)
  → chuyển `Chờ duyệt`, ghi `NgayGuiDuyet`, `TienDo=100`, thông báo người duyệt. Nếu chính người duyệt bấm Hoàn thành thì coi như xác nhận luôn.
- `bv_review_`:
  - `xacNhan`: phải tick đủ `duyetMuc` → việc `Hoàn thành`, **`NgayHoanThanh = NgayGuiDuyet`** (không phải ngày duyệt), ghi `NguoiDuyet`,
    `NgayDuyet`; nếu việc gắn phiếu báo cáo thì kéo phiếu sang `Hoàn tất` luôn (ghi `NguoiXacNhan`, lịch sử "Quản lý xác nhận qua Bảng việc tháng").
  - `traLai`: bắt buộc lý do; bỏ tick các bước sai và các tài khoản sai (`pm_dcReturn_`); `SoLanTraLai + 1`; việc về `Đang làm`.
- Lịch sử `CongViec.LichSuDuyet` JSON `[{at, u, hd, ly, buoc[], muc[], tk[]}]`, `hd` ∈ `gui | xn | tl | khoa | mo`, giữ 60 mục cuối.
- 🐞 Xác nhận việc gắn phiếu báo cáo sẽ đưa phiếu thẳng tới `Hoàn tất`, **bỏ qua các bước duyệt của `Reports.js`** (khách duyệt, nộp cơ quan,
  chờ chấp nhận). Hai luồng duyệt chạy song song trên cùng một phiếu.

### 3.7 Điểm KPI

- `bv_score_(nv, ky)`: mỗi nhóm `diem = ok / (ok + fail) × 100` (bỏ qua đơn vị chờ); nhóm **không có đơn vị nào** bị loại khỏi mẫu số và
  trọng số được chuẩn hóa lại (`wThuc`); cộng nhóm "Chất lượng" với trọng số `wCL`.
- Chất lượng `bv_quality_`: `100 − số lần bị trả về × (100 / traVeToiDa)`, không âm; `+10` (tối đa 100) nếu điểm khảo sát hài lòng
  trung bình trong tháng ≥ 4★. Số lần bị trả về đếm từ hai nguồn: `BaoCao_LichSu` với hành động khớp
  `Trả về | Khách yêu cầu chỉnh sửa | Cơ quan KHÔNG chấp nhận` (tính cho `BaoCao.NguoiLap`), và các mục `hd='tl'` trong `CongViec.LichSuDuyet`.
- Người quản lý `bv_kpi_`: `qlRieng` (40%) điểm khách mình trực tiếp làm + `qlNhom` (40%) trung bình điểm nhân viên trong nhóm +
  `qlDuyet` (20%) điểm kiểm tra & xác nhận. Không có khách riêng thì `qlRieng` dồn sang `qlNhom`.
- Điểm kiểm tra & xác nhận `bv_reviewScore_`: xét từng lần `gui` trong tháng; có quyết định (`xn`/`tl`) thì tính cho người quyết định,
  đúng hạn nếu `ngày quyết định <= bv_hanDuyet_`; chưa có quyết định và đã quá hạn duyệt thì tính `fail` cho người duyệt mặc định.
- Xếp loại: `A ≥ 90`, `B ≥ 75`, `C ≥ 60`, còn lại `D`.
- Phạm vi xem `bv_canSee_`: chính mình; Admin; hoặc vai trò khác "Nhân viên" và người kia nằm trong `scopeUsers_`.
  Tab Nhóm `bv_team_`, Toàn công ty `bv_company_` (chỉ Admin / Quản lý). `bv_attention_`: khách cần chú ý khi có ≥ 2 việc quá hạn,
  chứng từ chưa đủ sau hạn, phí quá hạn, hoặc đang có hồ sơ rủi ro nợ.
- 🐞 Các điểm trên tính lại mỗi lần mở bảng từ dữ liệu hiện tại: **không chốt theo tháng**, nên điểm của tháng cũ thay đổi khi dữ liệu
  hoặc cấu hình thay đổi. KPI dùng để tính lương (`Manage.js`) nên hệ mới cần bản chốt.

---

## 4. Theo dõi nhập liệu và khóa sổ (`BangViec.js:pm_*`)

### 4.1 Khóa sổ tháng

| Bảng            | Vai trò                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| `PMKT_KhoaSo`   | Một dòng cho mỗi `MaKH | Ky`: `TrangThai` (`Đã khóa` / `Đã mở khóa`), người & lúc khóa, người & lúc mở, `LyDoMo`, `MaCV`, `LichSu` JSON |
| `PMKT_ThongTin` | Một dòng mỗi khách: phần mềm kế toán, hình thức, tên CSDL, hạn bản quyền, 5 mục phân quyền, ngày sao lưu, chế độ kế toán, tài khoản sử dụng, TK chi tiết, TK đối chiếu |

- Khóa được khi việc nhập liệu của tháng đó đã `Hoàn thành` hoặc `Hủy` (hoặc không có việc nào). `pm_canLock_`: Admin, Quản lý, Trưởng nhóm.
- Mở khóa `pm_unlock_`: chỉ Admin, Quản lý, **bắt buộc lý do**; việc nhập liệu về `Đang làm`, xóa `NgayHoanThanh`, thông báo người làm phải gửi duyệt lại.
- `pm_assertOpen_` chặn mọi sửa việc nhập liệu của tháng đã khóa (hook từ `task_save_`).
- Trạng thái tháng `pm_cell_`: `khoa | done | late | wait | ret | sua | over | doing | todo | kps | none`
  (`sua` = đã mở khóa đang sửa, nhận ra qua mục lịch sử cuối cùng `hd='mo'`).
- Cảnh báo: đã xác nhận quá `PM_CHO_KHOA` = 5 ngày mà chưa khóa; chưa sao lưu quá `PM_SAO_LUU` = 30 ngày; bản quyền còn ≤ `PM_BQ_SAP` = 30 ngày
  hoặc đã hết; thiếu mục phân quyền; chưa chọn chế độ kế toán; đang theo TT 200 (nhắc chuyển TT 99 từ 2026).

### 4.2 Hệ thống tài khoản kế toán gắn với nhập liệu

- `CH_HeThongTK` nạp sẵn hai chế độ: TT 133 (~128 tài khoản) và TT 99 (~115 tài khoản) từ hằng `PM_TK_133`, `PM_TK_99`; cấp 1/2/3 suy ra từ độ dài số hiệu.
- `CH_MauTK`: tài khoản gợi ý theo lĩnh vực (`PM_MAU_LV`) và tài khoản cần đối chiếu (`PM_DC_MAC`, 15 tài khoản).
- Khách khai `TaiKhoan` (cấp 1/2), `TKChiTiet` (dòng `Số hiệu = Tên`), `TKDoiChieu`; `pm_tkCheck_` kiểm tài khoản phải thuộc chế độ đã chọn,
  dòng chi tiết phải thuộc tài khoản khách dùng.
- Gửi duyệt phải tick "đã đối chiếu" đủ các tài khoản đối chiếu (`CongViec.DoiChieuTK` JSON `{tk: {x, u, at}}`, `pm_tick_`, `pm_dcAssert_`);
  quản lý trả lại chỉ rõ tài khoản sai; `pm_accYear_` xem tài khoản × 12 tháng của một khách.

---

## 5. Báo cáo thuế và duyệt nhiều cấp (`Reports.js`)

### 5.1 Luồng trạng thái

```
Nháp → Chờ TN duyệt → (Chờ GĐ duyệt) → (Chờ KH duyệt) → Đã duyệt
     → Đã nộp – chờ chấp nhận → (Chờ QL xác nhận) → Hoàn tất
nhánh: Trả về (TN / GĐ / khách yêu cầu sửa / cơ quan không chấp nhận)
```

Bảng: `BaoCao` (43 cột), `BaoCao_LichSu` (mọi hành động), `BaoCao_YeuCau` (mục cần bổ sung, `Cap` 1 = TN, 2 = GĐ, 3 = khách, 4 = cơ quan),
`CH_QuyTrinhDuyet` (cấu hình theo loại báo cáo).

### 5.2 Quy trình áp cho phiếu: `bc_rule_(bc)`

Tìm dòng `CH_QuyTrinhDuyet` theo `LoaiBC`: ưu tiên dòng khớp đúng `TinhTrangPS`, sau đó dòng `TinhTrangPS` trống hoặc `Tất cả`.
Từ dòng đó: `gd = DuyetGD === 'Có'`, `kh = DuyetKH !== 'Không'`, `xn = XacNhanSauNop !== 'Không'`, `nop = NopCQ !== 'Không'`,
`cn = nop && ChoChapNhan !== 'Không'`, `file = BatBuocFile !== 'Không'`.

- 🐞 **Loại báo cáo chưa có dòng cấu hình nào** sẽ nhận mặc định `gd=false` nhưng `kh = xn = nop = cn = file = true`
  (vì so sánh `!== 'Không'` trên bản ghi rỗng). Nghĩa là mặc định bắt khách duyệt + nộp cơ quan + chờ thông báo chấp nhận + bắt buộc file.
  ⚠ Chưa biết trên bản thật có bao nhiêu `LoaiBC` đang chạy theo mặc định này.
- Các cờ được **chốt vào phiếu** lúc gửi duyệt (`CanDuyetGD`, `CanDuyetKH`, `CanXacNhan`, `CanNopCQ`, `CanChapNhan`), nên đổi cấu hình
  sau đó không ảnh hưởng phiếu đang chạy. Hành vi này tốt, nên giữ.

### 5.3 Duyệt nội bộ

- Người duyệt cấp 1 `bc_approver1_`: `QuanLyTrucTiep` của người lập, không có thì `KhachHang.TruongNhom`. Quyền `BC_DUYET1`.
- Cấp 2: quyền `BC_DUYET2`, thông báo cho **mọi** người vai trò Quản lý.
- Không ai tự duyệt phiếu mình lập (trừ Admin).
- Trả về `bc_reject_`: bắt buộc ít nhất một mục `BaoCao_YeuCau` (hạn mặc định hôm nay + 2 ngày); việc gắn phiếu về `Đang làm`.
  Gửi lại `bc_submit_` chặn nếu còn mục chưa `Đã xử lý`; nhân viên phải ghi rõ cách xử lý từng mục (`bc_resolve_`).
- Gửi duyệt mà quy trình `BatBuocFile` thì phải có file; file chọn lúc gửi duyệt được **thêm** vào bộ hồ sơ (`BoHoSo` JSON), không thay file cũ.

### 5.4 Khách duyệt

Ba đường:

1. Trong app: `bc_khDecide_`, quyền `KH_DUYETBC`.
2. Link email không cần đăng nhập: `bc_sendKH_` sinh `KH_Token = <40 ký tự uuid>|<hôm nay + 14 ngày>` lưu ngay trong cột `BaoCao.KH_Token`,
   gửi email HTML kèm file (gộp ≤ 18 MB, quá thì gửi link) và/hoặc Zalo; trang công khai `?duyet=<token>` (`bc_publicView_`, `bc_publicDecide_`),
   khách phải nhập họ tên; token bị xóa sau khi quyết định.
3. Nhân viên ghi nhận hộ `bc_khManual_`: bắt buộc ghi kênh xác nhận và ai xác nhận, kèm bằng chứng tải lên.

Khách đồng ý → `Đã duyệt` rồi `bc_afterOK_` (loại không nộp cơ quan: sang `Chờ QL xác nhận` hoặc `Hoàn tất` ngay).
Khách yêu cầu sửa → bắt buộc nội dung, tạo mục yêu cầu cấp 3, phiếu về `Trả về`.

- 🐞 Token lưu **dạng chữ** trong bảng (chỉ được `sanitize_` ẩn khi trả API) và không có nhật ký truy cập; hệ mới dùng `sys.public_link`
  chỉ lưu hash (xem ADR-009).

### 5.5 Nộp cơ quan → chấp nhận → xác nhận

- `bc_filed_`: chỉ khi `Đã duyệt`; bắt file đã ký số nếu `BatBuocFile`; bắt mã giao dịch hoặc số thông báo tiếp nhận nếu còn chờ chấp nhận;
  `LanNop + 1`, xóa kết quả cũ; việc gắn phiếu sang `Chờ duyệt`, `TienDo=90`. Loại không chờ chấp nhận thì đi tiếp ngay.
- `bc_accepted_`: `Chấp nhận` (bắt file thông báo; tùy chọn ghi Giấy chứng nhận ĐKDN mới vào `KhachHang.GiayPhepKD` dạng `Lần n :: url`)
  hoặc `Không chấp nhận` (bắt lý do → `Trả về` + mục yêu cầu cấp 4, việc về `Đang làm`, `TienDo=50`).
- `bc_confirm_` (quyền `BC_XACNHAN`, không phải người lập): tick đủ checklist của `bc_checklist_` –
  3 mục nếu không chờ chấp nhận, 5 mục nếu có (đúng MST, đúng kỳ, mã giao dịch khớp, thông báo ghi "chấp nhận", nộp trong hạn),
  2 mục nếu loại không nộp cơ quan; hoặc yêu cầu kiểm tra lại (phiếu về `Đã nộp`).
- `bc_complete_`: phiếu `Hoàn tất`, việc gắn phiếu `Hoàn thành` 100%, tùy chọn gửi email kết quả cho khách (`bc_sendResult_`:
  báo cáo đã ký + thông báo tiếp nhận + thông báo chấp nhận).

### 5.6 Nhắc việc và tải hàng loạt

- `bc_reminders_` (chạy trong tác vụ sáng, gộp **một email mỗi người mỗi ngày**):
  nộp rồi mà chưa có thông báo chấp nhận ≥ 1 ngày (≥ 3 ngày thì báo thêm cho người duyệt cấp 1);
  khách chưa duyệt ≥ 2 ngày; hạn nộp trong 2 ngày tới hoặc đã quá hạn (trừ phiếu đã nộp / chờ xác nhận / hoàn tất).
- `bc_zip_`: gói tối đa 60 phiếu đã hoàn tất thành một ZIP trên Drive. 🐞 File ZIP được chia sẻ `ANYONE_WITH_LINK`
  (đã ghi ở `legacy-map.md` mục rủi ro 2); `Health.js:fs_zipCleanup_` chuyển ZIP quá 2 ngày vào thùng rác.

---

## 6. Cổng khách (`Portal.js`, `Auth.js`, `Api.js`, `AppPortal.html`)

### 6.1 Tài khoản và phiên

- Tài khoản khách nằm **cùng bảng `NguoiDung`** với nhân viên: `VaiTro='Khách hàng'`, bắt buộc có `MaKH` (`Api.js:733`).
- Mật khẩu PBKDF2-HMAC-SHA256, `PW_ITER=3000` (mật khẩu cũ 600 vòng tự nâng cấp khi đăng nhập đúng).
- Khóa tạm theo tên đăng nhập: sai > `LOGIN_MAX_FAIL`=5 lần → chờ `60 × 2^(n−5)` giây, tối đa 15 phút (lưu trong `CacheService`, 6 giờ).
- Phiên: token 44 ký tự trong Script Properties, gia hạn trượt mỗi 15 phút; vô hiệu khi đổi mật khẩu (so 8 ký tự cuối của hash, `ss_pv_`) hoặc khóa tài khoản.
- 🐞 Không có xác thực hai yếu tố, không có nhật ký đăng nhập của khách (chỉ `LanDangNhapCuoi`); khóa tạm theo tên đăng nhập nên có thể bị
  lợi dụng để khóa tài khoản người khác.

### 6.2 Phạm vi dữ liệu của khách

- `Auth.js:scopeCustomers_`: khách → tập chỉ gồm `MaKH` của chính mình; `canSeeCustomer_` / `assertCustomer_` dùng tập này.
- `Auth.js:scopeFilterBase_` lọc theo `TABLE_ACL[bảng].scope`:
  `kh` (theo `MaKH`), `cv` (khách chỉ thấy việc của khách mình; không thấy việc theo người thực hiện / dự án), `bc` (qua phiếu nhìn thấy được),
  `bg` (bàn giao), `nd` (khách chỉ thấy dòng của chính mình); các scope `nv`, `da`, `ch`, `lh` trả **rỗng** cho khách.
- `Auth.js:sanitize_` luôn ẩn `_row`, `MatKhauHash`, `Salt`, `KH_Token`, cộng `HIDDEN_FOR_CUSTOMER[bảng]`
  (ví dụ `BaoCao`: `GhiChu`, `NguoiDuyetC1`, `NguoiDuyetC2`, `NguoiXacNhan`).
- `Api.js` chặn thêm: khách không đọc được bảng `CH_*` và `NhatKy` (dòng 487); `BaoCao` chỉ các trạng thái trong
  `BC_VISIBLE_KH = [Chờ KH duyệt, Đã duyệt, Đã nộp – chờ chấp nhận, Chờ QL xác nhận, Hoàn tất]` (dòng 502);
  `BanGiaoKH` chỉ dòng `Đã bàn giao`; khách upload chứng từ thì `maKH` bị ghi đè bằng `user.MaKH` (dòng 262).
- `bc_detail_` không trả lịch sử và mục yêu cầu bổ sung cho khách.

### 6.3 Menu cổng khách dựng theo dịch vụ

- `Portal.js:kh_keToan_(maKH)`: khách **đang** dùng dịch vụ kế toán (nhóm dịch vụ thuộc mảng Kế toán; mặc định Kế toán, Thuế, Bảo hiểm),
  hay **từng** dùng, từ ngày nào, ngừng từ ngày nào.
- `kh_anBang_`: khách chưa / không còn dùng kế toán thì ẩn `HoSoChungTu`, `HoaDonThang`, `NoThue`, `NoBaoHiem`, `TaiKhoanKH`
  **nếu các bảng đó không có dữ liệu cũ**; ẩn `BaoCao` khi chưa có phiếu nào khách thấy được; ẩn `HoaDonDienTu`, `ChuKySo` khi khách chưa mua.
- `kh_portalInfo_` cho giao diện biết có hiện mục báo cáo, mục dự án (tiến độ hồ sơ) hay không.
- Các trang cổng khách (`AppPortal.html`, `legacy-map.md` mục 1): `kh-docs`, `kh-reports`, `kh-chat`, `kh-contracts`, `kh-projects`, `debts`.
  `kh_tienDo_` trả tiến độ dự án theo từng bước việc, đơn hàng (30 đơn gần nhất), danh sách giấy phép.

### 6.4 Quyền của vai trò "Khách hàng" (`Config.js:PERMISSIONS`)

| Mã quyền     | Nội dung                                | Mặc định cho khách |
| ------------ | --------------------------------------- | ------------------ |
| `KH_XEM`     | Xem hồ sơ khách hàng (của mình)         | Có                 |
| `KH_UPLOAD`  | Khách upload chứng từ                   | Có                 |
| `KH_DUYETBC` | Khách duyệt báo cáo trước khi nộp       | Có                 |
| `CN_XEM`     | Xem công nợ                             | Có                 |
| `HD_XEM`     | Xem báo giá, hợp đồng                   | Có                 |
| `TK_XEM`     | **Xem mật khẩu tài khoản của khách**    | Có                 |
| `TD_GUI`     | Trao đổi (nhắn tin)                     | Có                 |

- Khách upload chứng từ: `Api.js:703-713` ghi `HoSoChungTu` (`TrangThai='Đã nhận'`, ghi chú "Khách tự tải lên"), file vào thư mục Drive của khách.
- 🐞 `TK_XEM` cho khách xem mật khẩu tài khoản thuế / chữ ký số lưu trong `TaiKhoanKH` (liên quan quyết định D12 về `SECRET_KEY`):
  hệ mới phải quyết định riêng, mặc định đề xuất **không** cho khách xem mật khẩu.
- Mở / ngừng dịch vụ kế toán (`kt_mo_`, `kt_ngung_`, quyền `KH_SUA`): bắt chọn NV kế toán (không thuộc mảng Pháp lý) và kỳ bắt đầu,
  cập nhật `KhachHang` + `KH_DichVu`, **gọi `task_generate_` ngay cho khách đó**, báo khách qua `TraoDoi` + Zalo/email.
  `kt_guardSave_` chặn thêm dịch vụ kế toán qua form chung để không thiếu NV phụ trách / kỳ bắt đầu.

---

## 7. Điểm chưa xác minh được từ mã (⚠ cần xem bản thật hoặc xuất bảng cấu hình)

| #   | Điểm                                                                                                     | Ảnh hưởng                                      |
| --- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | Nội dung thật của cài đặt `BangViec_CauHinh` (nhóm, cột, trọng số, `pmktTu`, `chiKhach`, các số)         | Toàn bộ điểm KPI và cột bảng việc              |
| 2   | `CH_MauCongViec` thật: số mẫu đang bật, `ChuKy`, `HanNgay`/`HanCongThang`, mẫu nào có `LoaiBC`, mẫu `MauSinhChecklist` | Golden test sinh việc                          |
| 3   | `CH_QuyTrinhDuyet` thật: những `LoaiBC` nào đã có dòng, loại nào đang chạy theo mặc định (🐞 mục 5.2)    | Luồng duyệt báo cáo                            |
| 4   | `CH_LichNam` thật: đã sửa khác bản nạp sẵn chưa, bao nhiêu dòng đã rà soát căn cứ                        | Chuyển dữ liệu lịch, trách nhiệm pháp lý       |
| 5   | `CH_DanhMuc` nhóm `NgayLe` (các năm đã nhập), `LoaiChungTu`, `LoaiBaoCao`                                | Tính hạn, sinh checklist chứng từ              |
| 6   | `PMKT_ThongTin`: bao nhiêu khách đã khai tài khoản, phân bố `CheDoKT` (TT 133 / TT 99 / TT 200)          | Bước nhập liệu áp dụng, đối chiếu tài khoản    |
| 7   | `PMKT_KhoaSo`: đã khóa tới tháng nào, có bao nhiêu lần mở khóa                                           | Chuyển dữ liệu khóa sổ, quy tắc chặn sửa       |
| 8   | Số tài khoản `NguoiDung.VaiTro='Khách hàng'` đang hoạt động, khách có thực sự dùng `KH_UPLOAD` không    | Quy mô và mức ưu tiên của cổng khách           |
| 9   | `CV_EmailKH` có dữ liệu không (ô "Thông báo nợ" dựa vào bảng này)                                        | Chấm KPI nhóm "Thông báo nộp"                  |
| 10  | `KhaoSat` (điểm hài lòng khách) có đang dùng không                                                       | Điểm chất lượng `bv_quality_` (+10)            |
| 11  | Trigger thật: `task_generate_`, `bc_reminders_`, `task_dailyDigest_` chạy lúc nào, có đang bật không    | Rủi ro hai hệ cùng sinh việc / cùng gửi email  |
| 12  | `CongViec` thật: bao nhiêu dòng có `LichSuDuyet`, `DoiChieuTK`; có dòng nào `Chờ khách bổ sung` không   | Chuyển dữ liệu, test trạng thái                |
