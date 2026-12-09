# S7b – Công nợ: schema và ETL (2026-12-09, model Opus 5, effort cao)

## Mục tiêu

Lát b của S7-CN theo `docs/s07-cn-ke-hoach.md` mục 2–3: **nền dữ liệu** cho module phí định kỳ và công nợ.
Tạo 8 nhóm bảng mới của ADR-007 mục 3 kèm migration, và mở rộng `tools/migrate` để chuyển 7 sheet công nợ
của hệ cũ (+ sheet lưu trữ `CongNo_LT`) sang hệ mới, kèm `fake` sinh dữ liệu giả (đầu vào bộ golden B của lát b2),
`anonymize`, `load` và mục `cong_no` trong `verify`.

Phạm vi: `apps/api/src/db` + `apps/api/drizzle`, `tools/migrate`, `docs/migration-mapping.md`, hai file enum mới
trong `packages/domain`. **Không** sửa `packages/contracts`, `apps/web`, `apps/mobile`, không thêm mã quyền
(Q13 thuộc lát a), không viết API hay job (lát c).

## Đã làm

Nhánh `claude/s07b-cn-schema-etl-55ed6a`, PR vào `main` (chủ dự án duyệt và merge).

### Enum (`packages/domain`)

Chủ dự án chốt: lát b thêm enum công nợ trong **file riêng**, `enum-nghiep-vu.ts` chỉ thêm một dòng spread.

- `packages/domain/src/enum-cong-no.ts` (mới): 11 enum `TT_CN`, `NGUON_CN`, `LOAI_KY`, `LOAI_GIAM_TRU`,
  `TT_DC`, `KENH_DC`, `LOAI_NHAC_NO`, `KENH_NHAC`, `CAP_DUYET_GH`, `TT_GH`, `TT_RR`, và `ma_loai_nhac_no()`
  (khớp nhãn nhắc nợ cả khi hệ cũ ghi thêm chi tiết sau nhãn).
- `packages/domain/src/enum-tao.ts` (mới): tách `tao_enum`, `ma_khong_dau`, `EnumNghiepVu` ra khỏi
  `enum-nghiep-vu.ts` để hai file enum không import vòng. `enum-nghiep-vu.ts` xuất lại ba tên này.
- `enum-nghiep-vu.ts`: thêm `...ENUM_CONG_NO,` ở cuối object. `index.ts`: xuất `enum-cong-no.js`.
- `enum-nghiep-vu.test.ts`: 8 enum khai báo tại chỗ trong `Billing.js`/`Finance.js` (hoặc mới ở hệ mới) thêm vào
  `TEN_KHAI_BAO_TAI_CHO` vì `Config.js:E` không có. `enum-cong-no.test.ts` (mới) kiểm mã khớp ADR-007.

### Schema và migration (`apps/api`)

- `sales.ts`: bảng `sales.bac_thang`; `sales.dich_vu` thêm `thu_tu`.
- `fin.ts`: `fin.hoa_don_thang`, `fin.cong_no`, `fin.doi_chieu`, `fin.nhac_no`, `fin.gia_han_tt`
  (+ bảng con `fin.gia_han_tt_cong_no`), `fin.rui_ro_no` (+ `fin.rui_ro_no_nhat_ky`);
  `fin.phan_bo_thanh_toan` thêm `cong_no_id` (FK + index), vẫn giữ `cong_no_code`.
- `fin.cong_no.con_lai` là **cột sinh đầu tiên của repo**: `generatedAlwaysAs(tong_tien − da_thu − giam_tru)`.
- Partial unique: lập phí `(khach_hang_id, ma_dv, ky)` trên dòng `phi_dinh_ky` (Q6);
  `hoa_don_thang (khach_hang_id, ky)`; `rui_ro_no (khach_hang_id)` khi hồ sơ chưa giải quyết.
- `drizzle/0008_cong_no_phi_dinh_ky.sql` (sinh) và `0009_cong_no_fk_deferrable.sql` (tay: chạy lại khối
  `DO $$ … $$` của `0003` để khóa ngoại mới cũng `DEFERRABLE INITIALLY IMMEDIATE`).

### ETL (`tools/migrate`)

- `legacy/sheets.ts`: tiêu đề 7 sheet mới theo `docs/input/headers.csv`; `SHEET_LUU_TRU`/`SHEET_CHINH`/`sheet_goc`
  thay cho các chỗ viết cứng `CongViec`/`CongViec_LT` (dùng ở `extract`, `transform`, `fake`, `anonymize`, `verify`).
- `chuan-hoa.ts`: `chuan_ky_thu`, `chuan_ky_thang`, `loai_ky_thu`, `ngay_dau_ky`, `quy_cua_thang`.
- `mapping/quy-tac.ts`: 6 quy tắc mới `ky_thu`, `ky_thang`, `so_blank`, `phan_tram_xnk`, `loai_nhac_no`,
  `dien_giai_cn`; `fk:` nhận thêm mã issue riêng (`fk:fin.cong_no:phan_bo_mo_coi`).
- `mapping/spec.ts`: 7 sheet mới (24 sheet, 6 bảng con). `CongNo.ConLai` → `bo` (cột sinh),
  `DoiChieuCN.Token` → `bo` (Q12). `ThanhToan.DanhSachCN` nay cho cả `cong_no_code` và `cong_no_id`.
- `lenh/cong-no.ts` (mới): mọi cột dẫn xuất và các bước sau vòng chuyển (tách `[DVK…]`/`[NOCU]`/nhãn quý,
  `loai_ky` + `ngay_dau_ky`, `chi_khi_khong_hd`, `khong_phat_sinh`, `da_thu_khi_lap`, chống trùng lập phí,
  trùng hóa đơn tháng, trùng hồ sơ rủi ro).
- `lenh/fake.ts`: sinh 7 sheet mới + `CongNo_LT`; tham số mới `--thang <n>` (mặc định 24). `DaThu`/`ConLai`/
  `TrangThai` **suy từ số đã thu**, `ThanhToan.DanhSachCN` phân bổ vào đúng khoản còn nợ của chính khách đó.
  `--loi` thêm 7 ca lỗi công nợ. `CH_MauDuAn` nay không lặp tên việc trong cùng loại dự án và loại đầu tiên
  ("Thành lập doanh nghiệp") luôn đủ 6 bước `VIEC_MAU` đúng thứ tự: e2e của web dựng dữ liệu bằng chính
  `fake` (`apps/web/e2e/api-server.mjs`) và locator theo tên việc là `strict`, nên trước đó mọi thay đổi
  trong `fake` đều có thể làm `luong-pilot.spec.ts` đỏ. Có test khóa ở `fake.test.ts`.
- `lenh/anonymize.ts`: `LoaiGiaTri` mới `van_ban_giu_tien_to` (giữ `[DVK…]`, `[NOCU]`, nhãn loại giảm trừ,
  hậu tố "· Thu theo Quý n/YYYY") và `json_van_ban` (đổi chữ, giữ số, ngày, kỳ, mã).
- `lenh/load.ts`: 7 bảng cha mới, `fin.cong_no` **trước** `fin.thanh_toan`.
- `lenh/verify.ts`: `tong_tien` thêm `CongNo` (TongTien, DaThu, GiamTru theo kỳ × khách), `HoaDonThang`
  (4 cột tiền) và `CH_BacThang.MucPhi`; mục mới `cong_no` **chỉ cảnh báo, luôn PASS**
  (`lech_cong_thuc_cn`, `lech_trang_thai_cn`, `cau_hinh_bac_thang_nam` (Q5), `bac_thang_lo_hong` (Q2)).

### Docs

`docs/migration-mapping.md`: mục 4.19–4.25 (7 sheet) và 5.5–5.6 (2 bảng con) với khối `sinh:*` + phần chữ viết tay;
6 quy tắc mới vào mục 2.2, enum mới vào mục 3, cột ẩn danh mới vào mục 6, mục `cong_no` vào mục 7.

## Chưa làm / để lại (lý do)

- **API, web, mobile, contracts**: lát c, d, e. Lát b chỉ là nền dữ liệu.
- **Mã quyền `CN_GIAMTRU`, `CN_DUYET`** (Q13): thuộc lát a (`phan-quyen.ts`).
- **"Một khoản chỉ nằm trong một đề nghị gia hạn đang `cho_duyet`"**: điều kiện nằm ở bảng cha nên không đặt
  được bằng ràng buộc một bảng → service lát e phải kiểm. Đã ghi `TODO (lát e)` trong `fin.ts`.
- `chuan-hoa.ts` tự tính kỳ thay vì dùng `ky.ts` của `@dnl/domain` (lát a chưa merge). Có `TODO (lát c)`.
- `fin.cong_no.trang_thai`, `nguon`, `loai_ky` **không có default trong DB**: ETL và service luôn ghi.

## Quyết định phát sinh

| Việc | Quyết định | Ghi ở |
|---|---|---|
| Enum công nợ do ai thêm | Lát b, file riêng `enum-cong-no.ts`, `enum-nghiep-vu.ts` chỉ một dòng spread | chủ dự án chốt khi duyệt plan |
| `LOAI_NHAC_NO` có thêm `gui_van_ban` | Nhãn "Gửi văn bản" có trong UI cũ (`AppFinance.html`) nhưng không có trong danh sách ADR-007 mục 3.6 → thêm vào enum | **cần chủ dự án xác nhận**, xem rủi ro |
| Dòng nguồn lệch `TongTien = SoTien + TienVAT` | Giữ `TongTien` và `SoTien` (hai số khách nhìn thấy), đặt lại `tien_vat`, cảnh báo `lech_tong_tien_cn` | ADR-007 mục 7 nói chép nguyên số; đây là ngoại lệ duy nhất, ghi ở `cong-no.ts` và mapping 4.21 |
| Nguồn trùng khóa lập phí | Dòng sau giữ nguyên mọi số, đổi `nguon = nhap_tay` + cảnh báo (không mất dòng) | Q6, Q19 |
| Nguồn có nhiều hồ sơ rủi ro mở cùng khách | Giữ hồ sơ mới nhất, đóng các hồ sơ cũ (`da_giai_quyet`) + cảnh báo | partial unique `rr_case_` |
| `HoaDonThang` trùng (khách, kỳ) | Giữ dòng đầu như hệ cũ, bỏ dòng sau (lỗi `bo_dong`) | `Api.js` chặn trùng |
| `CH_MauDuAn` lặp tên việc | Số bước mỗi loại dự án không vượt `VIEC_MAU` (6) và loại đầu tiên luôn đủ 6 bước đúng thứ tự | e2e web dựng dữ liệu bằng bộ giả này; xem bên dưới |

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm --filter @dnl/api db:generate; git status --porcelain -- apps/api/drizzle
```

```powershell
pnpm build; pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int
```

```powershell
pnpm --filter @dnl/migrate start fake --out E:\Home_PC\dnl-data\work\s7b\raw --khach 200 --seed 42 --dinh-dang csv
```

```powershell
pnpm --filter @dnl/migrate start transform --in E:\Home_PC\dnl-data\work\s7b\raw --out E:\Home_PC\dnl-data\work\s7b\out
```

```powershell
pnpm --filter @dnl/migrate start load --in E:\Home_PC\dnl-data\work\s7b\out; pnpm --filter @dnl/migrate start verify --in E:\Home_PC\dnl-data\work\s7b\out --nguon E:\Home_PC\dnl-data\work\s7b\raw
```

Kết quả thật đã chạy trong phiên (200 khách, seed 42, 24 kỳ):

- `db:generate` không sinh thêm file.
- `fake`: 27 sheet, 6228 dòng (634 `CongNo`, 20 `CongNo_LT`, 63 `HoaDonThang`, 51 `CH_BacThang`,
  18 `DoiChieuCN`, 16 `NhacNo`, 3 `GiaHanTT`, 60 `RuiRoNo`).
- `transform`: 9879 bản ghi, 0 lỗi, 6 cảnh báo (`quyen_trung` có sẵn từ S3).
- `load` vào database trắng: `fin.cong_no` +654, `fin.hoa_don_thang` +63, `sales.bac_thang` +51,
  `fin.phan_bo_thanh_toan` +223, `fin.gia_han_tt_cong_no` +6, `fin.rui_ro_no_nhat_ky` +60.
  `load` lần hai: "Không có thay đổi".
- `verify`: **PASS** mọi mục, exit 0; `cong_no` báo "654 khoản công nợ: 0 lệch ConLai, 0 lệch trạng thái;
  14 khung bậc thang: 1 lỗ hổng/chồng lấn, 9 dịch vụ bậc thang thu theo năm" (hai số cuối là ca cố ý của bộ giả).
- Nạp **bộ giả mới sinh lại lên trên một bộ giả cũ trong cùng database** thì `load` dừng ở
  `hoa_don_thang_khach_ky_uq` – xem rủi ro 6. Khi kiểm lại bằng tay hãy dùng database trắng
  (`create database dnl_s7b`, rồi `node apps/api/dist/cli.js migrate` và `seed`) như `etl.int.test.ts` vẫn làm.
- `extract` → `anonymize` → `transform` trên bộ ẩn danh: cùng số bản ghi, `loai_giam_tru` và `nguon` không đổi.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **`CongNo_LT` chưa chắc có trên bản thật** (`docs/input/headers-diff.md`): ETL coi là sheet tùy chọn, không có thì
   mọi dòng `luu_tru = false`. **Nhờ chủ dự án kiểm tab ẩn của Sheet trước khi chuyển hẳn.**
2. **`LOAI_NHAC_NO` có mã `gui_van_ban`** (nhãn "Gửi văn bản") ngoài danh sách ADR-007 mục 3.6. Lấy từ UI cũ
   `AppFinance.html`. Nếu chủ dự án không muốn thì bỏ mã này trước khi chạy ETL thật (mã đã phát hành thì không đổi).
3. **Nhãn enum lấy từ mã cũ chỉ đọc**: nhãn nào đoán sai thì ETL ghi `null` + `enum_la`, phát hiện qua `verify`
   trên export ẩn danh thật. Nên chạy một vòng `extract` → `anonymize` → `transform` → `verify` trên export thật
   (ẩn danh) trước khi chốt.
4. **`vet_tong_tien` sửa `tien_vat`** là chỗ duy nhất ETL không chép nguyên số. Nếu chủ dự án muốn giữ nguyên cả ba
   số thì phải bỏ CHECK `cong_no_tong_tien_chk` – cần quyết định trước khi chuyển hẳn.
5. **Chốt với lát a (phiên đã trả lời):** lát a đã bỏ hết enum công nợ khỏi `enum-nghiep-vu.ts`, nhánh của lát a
   **không chạm** `enum-nghiep-vu.ts` lẫn `enum-cong-no.ts`, nên không còn xung đột enum. Chỗ duy nhất hai PR đụng
   nhau là `packages/domain/src/index.ts`: lát a thêm 6 dòng export cuối file (`tien`, `phi-dinh-ky`, `cong-no`,
   `doi-chieu`, `nhac-no`, `rui-ro-no`). **PR nào merge sau thì rebase, giữ cả hai nhóm dòng export.**
   Lát a cũng xác nhận mã chuỗi trong domain chọn đúng ADR-007 mục 3.3–3.8, nên khi cả hai PR đã merge thì
   `chuan-hoa.ts` chỉ cần đổi nguồn kiểu sang `ky.ts` (`loai_ky`, `ngay_dau_ky`, `KyThu`, `quy_cua_thang`,
   `thang_cua_ky`, `ky_thu_cua_thang`, `ky_lien_quan`), không phải đổi giá trị – xem `TODO (lát c)` ở
   `tools/migrate/src/chuan-hoa.ts:202`.
6. **`load` không chịu được việc đổi khóa nghiệp vụ hàng loạt.** `hoa_don_thang (khach_hang_id, ky)`,
   `cong_no (khach_hang_id, ma_dv, ky)` và `rui_ro_no (khach_hang_id)` là **partial unique index**, nên không
   `DEFERRABLE` được (khác ràng buộc unique thường) và Postgres kiểm từng dòng ngay trong câu `insert`.
   `upsert_cha` đã xóa mềm dòng vắng ở nguồn **trước** khi chèn, nên ca "hệ cũ xóa dòng rồi lập dòng mới cho
   cùng kỳ" chạy được; nhưng nếu nhiều dòng **đổi chỗ khóa nghiệp vụ cho nhau** (ví dụ cùng một `MaHDT`
   nhưng `Ky` dịch đi một tháng) thì `load` dừng với lỗi unique – đúng như khi nạp bộ giả mới lên bộ giả cũ.
   Chuyển hẳn thật thì `load` nạp vào database trắng rồi các lần `export sau` giữ nguyên `MaHDT`↔`Ky`,
   nên không gặp; **nếu người vận hành sửa `Ky` của một dòng cũ thì phải xóa dòng đó trên hệ mới rồi nạp lại.**
   Cách sửa gốc (lát c hoặc sau): thêm cột sinh `ky_uq = case when deleted_at is null then ky end` và đặt
   ràng buộc unique thường `DEFERRABLE INITIALLY IMMEDIATE` trên nó – cần chủ dự án duyệt vì lệch ADR-007 mục 3.
7. Dữ liệu giả hiện có khoảng 3,1 dòng `CongNo`/khách; dữ liệu thật ≈ 3,3. Nếu bộ golden B cần tỉ lệ khác thì
   đổi ở `lenh/fake.ts` (xác suất mỗi khách) chứ không đổi `--khach`.

## Phiên kế tiếp nên bắt đầu bằng

- **Lát b2** (bộ golden B): `docs/golden-test-cong-no.md` mục 2, dùng `fake --khach 200 --seed 42` làm đầu vào;
  các hàm thuần đã có ở lát a.
- **Lát c** (API `/v1`): đọc ADR-007 mục 4–6, dùng bảng ở `apps/api/src/db/schema/fin.ts` và `sales.ts`,
  đổi `chuan-hoa.ts` sang `ky.ts` của `@dnl/domain`, thêm mã quyền của Q13 nếu lát a chưa làm.
