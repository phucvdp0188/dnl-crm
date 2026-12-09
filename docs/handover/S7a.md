# S7a – S7-CN lát a: domain phí định kỳ, công nợ + harness golden + vector bộ A (2026-12-09, model Opus 5, effort cao)

## Mục tiêu

Port **phần thuần** của module phí định kỳ và công nợ (thay `Billing.js`, `Finance.js` của hệ cũ) vào
`packages/domain`, kèm harness chạy lại mã cũ **chỉ đọc** để sinh vector và bộ vector A chứng minh hệ mới
khớp hệ cũ **từng đồng** — trước khi có bất kỳ route, schema hay màn hình nào.
Phạm vi theo `docs/s07-cn-ke-hoach.md` mục 2 và 3 (lát a).

## Đã làm

### 1. Chốt quyết định (commit `0feba27`)

- `docs/s07-cn-ke-hoach.md` mục 1: cột `Chốt` = `Duyệt` cho **Q1–Q10 và Q13**. Q11, Q12, Q14–Q20 vẫn trống.
- `docs/adr/ADR-007-cong-no-phi-dinh-ky.md`: trạng thái `Đề xuất` → **`Đã duyệt`** (2026-12-08).

### 2. Harness chạy mã cũ (commit `5c22285`) — `tools/legacy/golden-cong-no/`

| File | Nội dung |
| --- | --- |
| `nguon.mjs` | Mở 11 file của `E:\Home_PC\DNL_CRM_v1` ở chế độ `O_RDONLY`, tính `sha256`, đọc `BUILD_`. Không chép vào repo, không `clasp`, không gọi Google API. |
| `moi-truong.mjs` | Dựng `vm.Context`, nạp mã cũ **nguyên văn**, rồi ghi đè `db_*` và các service bằng stub đọc/ghi bộ nhớ, có ghi lại thao tác ghi. Kiểm múi giờ UTC+7 trước khi chạy. |
| `bo-a/*.mjs` | 236 kịch bản bộ A, dữ liệu **tự bịa** (không có dữ liệu khách thật). |
| `sinh.mjs` | CLI sinh JSONL; sắp khóa object để kết quả tất định; từ chối `--bo` khác `a` và từ chối `GOLDEN_DIR` nằm trong repo. |
| `tu-kiem.mjs` | Tự kiểm bộ C trên dữ liệu ẩn danh — **giao script, chưa chạy** (xem "Chưa làm"). |
| `README.md` | Cách chạy, ràng buộc chỉ đọc, danh sách thứ harness **không** mô phỏng. |

### 3. Vector bộ A — `docs/input/golden/cong-no/`

239 vector (16 ca kỳ vọng lỗi): `a-phi.jsonl` 65, `a-ky-han.jsonl` 57, `a-lap-tinh-lai.jsonl` 35,
`a-thu-trang-thai.jsonl` 31, `a-so-doi-chieu.jsonl` 15, `a-nhac-rui-ro.jsonl` 36.
Dòng đầu mỗi file ghi `sha256` + `BUILD_` của mã cũ đã sinh ra nó.
`khac-co-chu-dich.md` ghi **ba** chỗ hệ mới cố ý khác (xem "Quyết định phát sinh").

### 4. Domain — `packages/domain/src/`

| File | Nội dung |
| --- | --- |
| `tien.ts` (mới) | `lam_tron_dong` (`Db.js:money_`), `chia_lam_tron`, `tien_theo_phan_tram` (phần trăm là **số nguyên × 100**, không đi qua dấu phẩy động), `doc_phan_tram`, `ty_le_vat`, `doc_tien` (`cn_money_`). |
| `ky.ts` (bổ sung) | `KyQuy`, `KyNam`, `KyThu`, `loai_ky`, `quy_cua_thang`, `thang_cua_ky`, `ngay_dau_ky`, `ky_thu_cua_thang`, `ky_lien_quan`, `ngay_trong_thang`, `so_ngay_giua`. |
| `phi-dinh-ky.ts` (mới) | G1–G6: `chon_khung`, `danh_muc_dich_vu`, `gia_co_dinh_dich_vu`, `phi_bac_thang`, `kiem_cau_hinh_bac_thang`, `so_hoa_don_thang`, `ap_phu_thu_xnk`, `phu_thu_xnk`, `doc_giam_gia_quy`, `giam_gia_thu_quy`, `tinh_phi` (4 nhánh), `han_thanh_toan`, `han_thu_quy`. |
| `cong-no.ts` (mới) | G7–G12: `lap_cong_no_thang`, `tinh_lai_cong_no`, `trang_thai_cong_no`, `tinh_dong_cong_no`, `tuoi_no`, `phan_bo_thu`, `gom_quy_de_nghi_tt`, `kiem_giam_tru`, `doc_ky_no_cu`, `doc_ngay_nhap`. |
| `doi-chieu.ts` (mới) | G13: `so_chi_tiet`, `sap_so`, `doi_chieu`. |
| `nhac-no.ts` (mới) | G14–G15: `doc_cau_hinh_nhac_no` (mặc định **tắt**), `han_hieu_luc`, `khoan_qua_han`, `chon_moc_nhac`. |
| `rui-ro-no.ts` (mới) | G16–G17: `doc_cau_hinh_rui_ro` (mặc định **tắt**), `so_thang_tron`, `cong_ngay_lam_viec`, `han_buoc_rui_ro`, `quet_rui_ro`, `truong_nhom_phu_trach`, `de_nghi_gia_han`. |
| `phan-quyen.ts` (bổ sung) | `MA_QUYEN_CONG_NO_MOI` (`CN_GIAMTRU`, `CN_DUYET` + ma trận dự kiến) — **chưa** vào `MA_QUYEN`, xem "Chưa làm". |

Nguyên tắc đã giữ: hàm thuần, không I/O; tiền là **số nguyên đồng**, làm tròn từng bước như hệ cũ (Q1a);
mỗi hàm ghi nguồn `File.js:hàm` trong JSDoc; **không** trả câu tiếng Việt từ domain — trả mã có cấu trúc
(`ChiTietPhi`, `NhanDongSo`, mã lý do bỏ qua) để tầng trình bày dựng câu.

### 5. Test

- Golden: `cong-no.golden.test.ts` — 35 nhóm so, phủ **toàn bộ** 239 vector, khớp 100% (trừ các ca cố ý khác).
  Test tự kiểm: đủ vector, không trùng id, mọi `ham` của hệ cũ đều được so hoặc được khai là "chỉ trình bày",
  và bảng `khac-co-chu-dich.md` phải khớp danh sách trong test.
- Unit: `tien.test.ts`, `phi-dinh-ky.test.ts`, `cong-no.test.ts`, `doi-chieu.test.ts`, `nhac-no.test.ts`,
  `rui-ro-no.test.ts`.
- `packages/domain/vitest.config.ts`: giữ ngưỡng chung 85%, thêm ngưỡng **90% từng file** cho 6 file mới.
  Thực tế: 351 test xanh, toàn gói 99,2% statements / 95,9% branches / 100% functions.

## Chưa làm / để lại

1. **Hai mã quyền mới `CN_GIAMTRU`, `CN_DUYET` chưa vào `MA_QUYEN` (Q13).** Thêm ngay sẽ làm đỏ
   `apps/api/test/contract.test.ts` ("enum `MaQuyen` trùng 42 mã"), `permission-matrix.int.test.ts` (6 × 42)
   và `phan-quyen.test.ts`, mà lát a không được sửa `packages/contracts` và `apps/*`.
   **Lát c phải gộp 42 → 44 trong cùng một PR** với `openapi.yaml`, `db:seed` và ba test đó.
   Lát a chỉ khai `MA_QUYEN_CONG_NO_MOI` và nhận **cờ quyền** (`kiem_giam_tru({ co_quyen })`).
2. **Enum công nợ do lát b làm.** Lát b ([PR #29](https://github.com/phucvdp0188/dnl-crm/pull/29)) tạo
   `packages/domain/src/enum-cong-no.ts` (`TT_CN`, `NGUON_CN`, `LOAI_GIAM_TRU`, `TT_DC`, `KENH_DC`,
   `LOAI_NHAC_NO`, `KENH_NHAC`, `CAP_DUYET_GH`, `TT_GH`, `TT_RR`, `LOAI_KY`). Lát a **đã bỏ** phần enum
   từng viết để tránh xung đột, nên các kiểu ở đây là union TS cục bộ (`TrangThaiCongNo`, `LoaiGiamTru`…).
   Lát c nên thay bằng kiểu suy ra từ `ENUM_CONG_NO` khi hai PR đã merge.
3. **Tự kiểm bộ C chưa chạy** (`tu-kiem.mjs`): cần máy chủ dự án và thư mục `E:\Home_PC\dnl-data\anon\`,
   phiên này không có dữ liệu ẩn danh. Kế hoạch golden mục 3.5 đặt ngưỡng khớp ≥ 99%.
4. **Bộ B (dữ liệu giả `pnpm --filter @dnl/migrate start fake`)** chưa sinh — thuộc lát sau, cần ETL của lát b.
5. **G18 `fin_priceAdjust_`** (điều chỉnh giá hàng loạt) ngoài phạm vi: Q20 xếp vào lát d.
6. **Không so câu tiếng Việt**: `DienGiai`, nhãn bậc, nội dung thư, QR, nhật ký. Ba hàm chỉ trình bày
   (`quyVi_`, `fin_kyVi_`, `cn_month_`) có vector nhưng được khai là không port.
   `so_chi_tiet` trả `nhan` có cấu trúc; tầng web phải dựng câu tương đương.

## Quyết định phát sinh

Không có ADR mới. Hai chỗ **cố ý khác hệ cũ**, cả hai từ quyết định đã duyệt, ghi ở
`docs/input/golden/cong-no/khac-co-chu-dich.md` và **chờ chủ dự án xác nhận** (kế hoạch golden mục 6:
chỉ chủ dự án được thêm dòng vào bảng đó):

| Vector | Hệ cũ | Hệ mới | Vì sao |
| --- | --- | --- | --- |
| `phi-xnk-phuthu-0-roi-mac-dinh` | ghi `PhuThuXNK = 0` rơi về mặc định → tổng 1.188.000 | `0` = miễn phụ thu → tổng 1.080.000 | **Q7**: hệ cũ dùng `Number(…) \|\| mặc định` nên không phân biệt "chưa nhập" với "miễn". |
| `so-co-giam-tru` | `GiamTru` không vào sổ, cuối kỳ 1.000.000 | thêm dòng `Giảm trừ` phía TT, cuối kỳ 600.000 | **Q10**: 🐞 hệ cũ làm số cuối kỳ của biên bản lệch tổng `ConLai`. |
| `no-cu-doc-ky-khong-hop-le` | `2024-13-05` → kỳ `2024-13`; `31/02/2024` → kỳ `2024-02` | ngày vô lý → `null` | **Chưa có Q** — phát hiện khi rà soát PR. `imp_date_` không kiểm tháng/ngày; hệ mới ghi `fin.cong_no.ky` có ràng buộc dạng nên một kỳ vô lý làm `load` của ETL dừng cả transaction. |

Dòng thứ ba là dòng duy nhất **không** đến từ một quyết định Q đã duyệt. Nếu chủ dự án muốn giữ đúng hệ cũ: bỏ hàm
`ngay_hop_le` trong `packages/domain/src/cong-no.ts`, xóa dòng trong `khac-co-chu-dich.md` và id
`ngay-nhap-khong-hop-le` trong `cong-no.golden.test.ts`; khi đó lát b phải tự chặn kỳ vô lý ở ETL.

Ba điểm đã cân nhắc nhưng **không** tạo chỗ khác: Q5 chỉ chặn khi **lưu** cấu hình bậc thang chu kỳ năm
(`tinh_phi` vẫn trả `cho_so_lieu` như cũ); Q17 giữ hành vi cũ (khách `tam_dung` không có `tam_ngung_no`
vẫn bị lập phí); Q18 giữ cách đếm lỡ hẹn cũ.

Một hành vi của hệ cũ được giữ nguyên dù là 🐞, có ghi trong JSDoc:
`thang_cua_ky('2026')` trả mảng rỗng (chú thích mã cũ ghi "12 tháng"), hệ quả là dịch vụ bậc thang
chu kỳ năm **luôn** `cho_so_lieu`; `tinh_lai_cong_no` tìm dịch vụ theo `ma_dv` nên ghi đè cả dòng nhập tay
có `ma_dv`; `doc_giam_gia_quy('1,5tr')` ra 15 đồng.

### 6. Sửa sau rà soát PR #30

| Chỗ | Trước | Sau |
| --- | --- | --- |
| `cong-no.ts` `lap_cong_no_thang` | `cuoi_thang` ghép chuỗi `-31` → đóng dịch vụ "1 lần" với `2026-02-31` | ngày cuối tháng **thật**, đúng như `pEnd = ymd_(y, m, 31)` của hệ cũ (đã kiểm: hệ cũ ghi `2026-02-28`) |
| `cong-no.ts` `doc_ngay_nhap` | không kiểm tháng/ngày; thiếu nhánh năm hai chữ số và số sê-ri Sheets | kiểm tháng `1–12` và ngày theo tháng; thêm `dd/MM/yy` → `20yy` và sê-ri `(20000, 80000)` |
| `cong-no.ts` | `ky_thu_cua_thang_an_toan` trùng `ky_thu_cua_thang` của `ky.ts` | dùng chung hàm của `ky.ts` (`lap_cong_no_thang` đã kiểm `la_ky(p.thang)` ở đầu nên không ném) |
| `phi-dinh-ky.ts` `theo_thu_tu` | `(a.thu_tu ?? a.i) - (b.thu_tu ?? b.i)` trộn hai thang số | sắp theo `thu_tu` (thiếu → `Infinity`, tức dòng tạo trên hệ mới xếp sau dòng chuyển từ Sheet), rồi theo chỉ số |
| `cong-no.golden.test.ts` | không so `dich_vu_ket_thuc` nên bug `-31` lọt | so với thao tác ghi `KH_DichVu` mà harness chép lại; thêm vector tháng 2 và tháng 4 |
| `phi-dinh-ky.ts` | `han_thanh_toan` dùng `??`, `han_thu_quy` dùng `\|\|` (trông như không nhất quán) | **giữ nguyên** — khác nhau là đúng hệ cũ; đã ghi chú và có test chốt hành vi khi cấu hình là 0 |

Lỗi CI của PR trước đó (`no-useless-assignment` ở `phi-dinh-ky.ts`, `TS2345` ở golden test) lọt qua vì lệnh kiểm nối qua
`| tail`, nên exit code nhận được là của `tail`. Từ đây chạy ghi ra file rồi đọc `$?` riêng.

## Cách kiểm tra

```powershell
node tools/legacy/golden-cong-no/sinh.mjs --bo a
```

```powershell
git diff --stat docs/input/golden/cong-no
```

```powershell
pnpm turbo run test --filter=@dnl/domain
```

```powershell
pnpm typecheck; pnpm lint; pnpm format:check; pnpm test
```

Mong đợi: sinh lại vector **không đổi nội dung** (`git diff` trống → tất định); 343 test domain xanh với
coverage 6 file mới ≥ 90% từng file; `pnpm test` xanh toàn repo; lint và format xanh.
Lệnh `sinh.mjs` cần thư mục mã cũ; **test không cần** (chỉ đọc JSONL đã commit), nên CI chạy được.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **Xác nhận ba dòng `khac-co-chu-dich.md`** ở trên — đây là ba chỗ số của hệ mới khác hệ cũ. Hai dòng đầu theo Q7 và Q10
   đã duyệt; dòng `no-cu-doc-ky-khong-hop-le` **chưa có quyết định nào**, cần chủ dự án chọn: chặn ngày vô lý ở domain
   (hiện tại) hay giữ đúng hệ cũ và để lát b chặn ở ETL.
2. **Q11, Q12, Q14–Q20 chưa chốt.** Lát c (API) cần ít nhất Q11 (phân quyền route) và Q14 (kênh nhắc nợ).
   Mặc định đang theo khuyến nghị: nhắc nợ và rủi ro nợ **tắt** trên hệ mới tới khi chuyển hẳn.
3. **10 điểm ⚠ của `docs/legacy-map-cong-no.md` mục 13 vẫn mở** — phần lớn cần đọc dữ liệu thật hoặc hỏi
   kế toán, không đọc được từ mã: giá trị `NhacNo_CauHinh` và `RuiRoNo_CauHinh` đang lưu (hệ cũ có thể đã bật),
   `NhacLan` của biên bản đối chiếu không thấy hàm nào tăng, nhắc nợ qua Zalo chỉ là ghi nhật ký tay,
   `task_generate_` có đọc `TamNgungNo` hay không, hành vi của dòng đã lưu trữ `CongNo_LT` trong sổ.
4. **Harness phụ thuộc đường dẫn `E:\Home_PC\DNL_CRM_v1`** (đổi được bằng `LEGACY_DIR`) và múi giờ UTC+7.
   Sinh lại vector trên máy khác múi giờ sẽ bị chặn ngay từ đầu, cố ý.
5. **Lát b và lát a cùng sửa `packages/domain`** nhưng khác file; PR nào merge sau cần rebase
   (`index.ts` và `enum-nghiep-vu.ts` là hai chỗ có thể đụng).

## Phiên kế tiếp nên bắt đầu bằng

Lát c (API công nợ): đọc `docs/s07-cn-ke-hoach.md` mục 2 (lát c), ADR-007, bản đồ mục 11,
rồi **gộp 42 → 44 mã quyền trong một PR** (`MA_QUYEN` + `openapi.yaml` + `db:seed` +
`contract.test.ts` + `permission-matrix.int.test.ts` + `phan-quyen.test.ts`), sau đó nối
`lap_cong_no_thang`, `tinh_lai_cong_no`, `phan_bo_thu`, `kiem_giam_tru`, `so_chi_tiet`, `doi_chieu`,
`chon_moc_nhac`, `quet_rui_ro`, `de_nghi_gia_han` vào route `/v1` và job `jobs:daily`.
Trước đó cần Q11 và Q14 đã chốt, và lát b đã merge (schema `fin.cong_no`, `enum-cong-no.ts`).
