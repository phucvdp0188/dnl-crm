# S7c – Công nợ: API và job (2026-12-09, model Opus 5.5)

## Mục tiêu

Lát c của S7-CN theo `docs/s07-cn-ke-hoach.md` mục 2–3: nối domain lát a và schema lát b thành REST `/v1`
và bước `lap_cong_no` của `jobs:daily`. Gộp `CN_GIAMTRU`, `CN_DUYET` vào `MA_QUYEN` (42 → 44).

Phạm vi: `apps/api`, `packages/contracts`, `packages/domain/src/phan-quyen.ts` (chỉ danh sách quyền, không đổi
hàm nghiệp vụ). **Không** sửa `apps/web`, `apps/mobile`, `tools/migrate`. Không làm đối chiếu, nhắc nợ, gia hạn,
rủi ro (lát e).

## Đã làm

Nhánh `claude/s07c-cn-api-48ef85`, một PR vào `main` (chủ dự án duyệt và merge).

### Chốt câu hỏi (commit đầu)

`docs/s07-cn-ke-hoach.md`: cột Chốt của Q11 (a, job tắt mặc định đến khi chuyển hẳn), Q12 (a, lát e),
Q14 (b, mặc định tắt, lát e), Q15–Q19 (a, giữ hành vi cũ), Q16 (a, lát e), Q20 (b, để sau).

### Quyền 42 → 44 (Q13)

- `packages/domain/src/phan-quyen.ts`: danh sách cũ đổi tên `PERMISSIONS_HE_CU` (+ `MA_QUYEN_HE_CU` để test so
  với sheet cũ); `MA_QUYEN` = 42 mã cũ + `MA_QUYEN_CONG_NO_MOI`. Mặc định: `CN_GIAMTRU` chỉ Admin,
  `CN_DUYET` Admin + Quản lý.
- `db:seed` vốn chỉ thêm mã thiếu và quyền mặc định của mã mới, nên bản đã tùy biến ma trận không bị ghi đè.
  Test mới "nâng cấp 42 → 44 mã" trong `permission-matrix.int.test.ts`.
- Enum `MaQuyen` trong `openapi.yaml`, `CLAUDE.md` (44 mã).

### Module `apps/api/src/cong-no/`

| File | Nội dung |
| --- | --- |
| `boi-canh.ts` | Đọc khách, dịch vụ của khách, giá, bậc thang, hóa đơn tháng, ngày lễ, cài đặt (`PhuThuXNK_MacDinh`, `HanThanhToanNgay`, `HanThuQuyNgay`, `LapPhiTuDong`) thành `BoiCanhTinhPhi` của domain |
| `lap-phi.ts` | `lapPhiThang` (xem trước hoặc ghi; khóa `cong_no.lap`, chống trùng bằng domain + partial unique `onConflictDoNothing`, đóng dịch vụ "1 lần") và `tinhLaiKhach` (khóa dòng `FOR UPDATE` theo id, trả cũ/mới) |
| `cong-no-view.ts` | Hàng → JSON (`han_hieu_luc`, `so_ngay_qua_han`, `tuoi_no` tính khi đọc theo `han_tt` như `debt_view_`) |
| `receivables.service.ts` | Danh sách (cursor, `tong` cả bộ lọc), chi tiết kèm phân bổ; phạm vi khách + mảng nghiệp vụ (`mangCongNo` theo nhóm dịch vụ); `sanitize` |
| `cong-no-ghi.service.ts` | Thu (`phan_bo_thu`, khóa dòng theo id rồi mới đọc số còn lại), giảm trừ (`kiem_giam_tru`), lập phí, tính lại; `capNhatDaThu` = `da_thu_khi_lap` + phân bổ của phiếu còn hiệu lực |
| `monthly-invoices.service.ts` | CRUD hóa đơn tháng, mỗi lần ghi tính lại khách + kỳ **cùng transaction** |
| `fee-tiers.service.ts` | Đọc; PUT thay cả nhóm khung (khóa `bac_thang.<ma_dv>`, kiểm Q2 + Q5 → 422 `cau_hinh_bac_thang_loi`) |
| `cong-no.controller.ts`, `cong-no.module.ts` | Route bên dưới |

Ngoài module: `common/code-sequence.ts` (mã `CN`, `HD`, `BT`), `common/chung.ts` (tên khóa), `scope/mang-sql.ts`
(`mangCongNo`), `jobs/daily.ts`.

### Route (`docs/api-mapping.md` mục "Công nợ")

| Route | Quyền | Ghi chú |
| --- | --- | --- |
| `GET /v1/receivables`, `GET /v1/receivables/{id}` | CN_XEM | ngoài phạm vi 404 |
| `POST /v1/receivable-payments` | CN_THU | Idempotency-Key, không If-Match; dòng của khách khác 400 `khac_khach_hang`, khách ngoài phạm vi 403 |
| `POST /v1/receivables/{id}:adjust` | CN_GIAMTRU | Idempotency-Key + If-Match |
| `POST /v1/receivables:generate` | CN_LAP + CN_XEM | `xem_truoc` không cần key; không gửi khách = mọi khách trong phạm vi người gọi |
| `POST /v1/receivables:recalculate` | CN_LAP + CN_XEM | `xem_truoc` trả từng dòng cũ/mới |
| `GET/POST /v1/monthly-invoices`, `PATCH/DELETE /v1/monthly-invoices/{id}` | KH_XEM / HS_SUA | trùng khách + tháng 409 `hoa_don_thang_da_co`; trả `{hoa_don_thang, tinh_lai}`; `tinh_lai = null` khi người lưu không có CN_XEM |
| `GET /v1/fee-tiers`, `PUT /v1/fee-tiers/{maDv}` | CN_XEM / CAIDAT | PUT không cần key (tự lặp an toàn) |

### Job

`jobs:daily` thêm bước `lap_cong_no`: transaction và khóa riêng (`jobs.daily.lap_cong_no`), lập **tháng trước**,
actor hệ thống thêm `CN_LAP`. Chỉ chạy khi `sys.cai_dat` `LapPhiTuDong` = `true`/`1`/`có`/`bật`/`on`/`yes`;
thiếu khóa là tắt, seed **không** chèn khóa này. Kết quả thêm `lap_cong_no_bat`, `cong_no_da_lap`,
`lap_cong_no_loi`: lỗi ở bước này được bắt (rollback riêng, log chỉ tên lỗi, không message vì lỗi Postgres có
thể kèm giá trị dòng), job vẫn dọn push và thoát 0.
Runbook mục 8 có một đoạn về cài đặt này.

### Test

- `apps/api/test/receivables.int.test.ts` (mới, 26 ca): lập phí xem trước không ghi; lập thật đúng tiền (giá riêng,
  VAT 8%, bậc thang chờ số liệu), đóng dịch vụ 1 lần, **chạy lần hai 0 dòng**; phạm vi NV/TN/mảng pháp lý/khách hàng
  (404/403); **hai phiếu thu đồng thời** (`Promise.all`) → một 201, một 400 `da_thu_du`, tổng phân bổ đúng bằng
  tổng tiền; thu một phần, vượt số còn lại, gửi lại cùng key; giảm trừ (403 Quản lý, 428, 409, lý do ngắn, vượt
  khoảng); **nhập/sửa/xóa hóa đơn tháng → tính lại** (dòng đã thu đủ không đổi); "không phát sinh"; tính lại theo
  lệnh xem trước rồi áp dụng; bậc thang 403/422 (lỗ hổng, thu theo năm)/lưu hợp lệ; job tắt/bật/chạy lại.
  Sau review PR #35: thu vào dòng lưu trữ 409; job bắt lỗi lập phí (trigger tạm chặn insert) vẫn dọn push;
  NV pháp lý lưu hóa đơn tháng, lập phí, tính lại không chạm dòng kế toán; người không có CN_XEM lưu hóa đơn
  nhận `tinh_lai = null` (vẫn tính lại); hóa đơn tháng lưu giữa lúc lập phí phải chờ khóa rồi tính lại dòng
  vừa lập.
- `contract.test.ts`: thêm 10 path mới. `ops.int.test.ts`: kết quả job thêm hai trường.
  `test/support/crm.ts`: `Call` nhận `PUT`.

## Chưa làm / để lại (lý do)

- **Hai PR xếp chồng (c1, c2) trong plan được gộp thành một PR**: phần ghi dùng chung service, hợp đồng và file test
  với phần đọc, tách ra phải cắt đôi `openapi.yaml`, controller và test. PR có commit tách theo phần để dễ duyệt.
- **Hủy phiếu thu công nợ** (`tc_cnUndo_`): chưa có route. `capNhatDaThu` đã bỏ phiếu `deleted_at` nên route hủy
  sau này chỉ cần xóa mềm phiếu rồi gọi lại hàm này.
- **Tạo dòng `nhap_tay`, `no_cu` bằng tay, nhập nợ cũ** (`debtOldPreview/Commit`): Q20 để sau.
- **Sửa bậc thang không tự tính lại công nợ đã lập**: như hệ cũ; người dùng gọi `:recalculate` cho khách cần.
- `tools/migrate/src/chuan-hoa.ts` còn `TODO (lát c)` đổi sang `ky.ts` của domain: không thuộc phạm vi task
  (không sửa `tools/migrate`), để phiên ETL sau.
- Đối chiếu, nhắc nợ, gia hạn, rủi ro: lát e. Web, mobile: lát d.

## Quyết định phát sinh

| Việc | Quyết định | Ghi ở |
| --- | --- | --- |
| Hai phiếu thu đồng thời | Khóa dòng `FOR UPDATE` theo id; phiếu sau thấy số còn lại mới và nhận 400 của domain (`da_thu_du`/`vuot_so_con_lai`), không phải 409 | `cong-no-ghi.service.ts` |
| Lập phí không chỉ định khách | Chỉ khách trong phạm vi người gọi (Admin, job: mọi khách) | `khachDuocLap` |
| Mảng nghiệp vụ khi ghi (review PR #35) | Lập phí, tính lại (lệnh và sau khi lưu hóa đơn tháng) chỉ chạm dịch vụ/dòng thuộc mảng của người dùng; job không giới hạn | `lap-phi.ts` |
| Khóa chung | Lập phí, tính lại (không xem trước), lưu/xóa hóa đơn tháng cùng giữ `khoaGhi('cong_no.lap')` trước khi nạp bối cảnh | `lap-phi.ts` |
| Lập phí, tính lại cần CN_XEM | Route yêu cầu CN_LAP **và** CN_XEM vì response trả số tiền công nợ (ma trận mặc định: ai có CN_LAP đều có CN_XEM) | `cong-no.controller.ts` |
| Thu vào dòng lưu trữ | 409 `cong_no_luu_tru` | `cong-no-ghi.service.ts` |
| Đọc bậc thang | `CN_XEM` | plan, mục câu hỏi 2 |
| Khóa bật job | `LapPhiTuDong` trong `sys.cai_dat`, thiếu = tắt, seed không chèn | Q11 |
| Xem trước | Không cần Idempotency-Key; chạy trong transaction riêng, không ghi dòng nào | `cong-no.controller.ts` |
| Mảng nghiệp vụ của dòng công nợ | Nhóm dịch vụ của `ma_dv` (dòng danh mục chung ưu tiên); dòng không có `ma_dv` (nợ cũ) không bị lọc theo mảng | `mangCongNo` |

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm build; pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int
```

```powershell
pnpm generate; git status --porcelain -- packages/contracts
```

```powershell
pnpm --filter @dnl/api db:generate; git status --porcelain -- apps/api/drizzle
```

Kết quả đã chạy trong phiên: xem phần "Kết quả kiểm tra" của PR.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **Bật `LapPhiTuDong` khi hệ cũ vẫn lập phí sẽ lập trùng giữa hai hệ.** Chỉ bật sau khi chuyển hẳn module.
2. `bo_qua` của lập phí chỉ liệt kê lý do người dùng cần xem (khách ngừng, thanh lý, tạm ngưng nợ, dịch vụ tạm dừng,
   trùng khóa); dịch vụ kết thúc, ngoài hiệu lực, chu kỳ chưa tới và "1 lần" đã lập bị ẩn để danh sách không dài.
3. Tính lại trong transaction của hóa đơn tháng: một khách + một kỳ (kéo theo quý/năm) nên nhỏ; nếu khách có rất
   nhiều dịch vụ thì PATCH chậm hơn.
4. Lệnh lập phí cho mọi khách chạy trong một transaction; với số khách thật (≈ 1.000) nên đo trên staging trước
   khi bật job. Khi bật, job nạp bối cảnh của mọi khách (`napBoiCanh(khachIds = null)`) **mỗi sáng**, dù sau lần
   đầu trong tháng hầu như không còn dòng mới; giữ chạy hằng ngày để tự bù dịch vụ thêm muộn (như hệ cũ). Nếu đo
   thấy nặng thì giới hạn vài ngày đầu tháng.
5. **NV một mảng lưu hóa đơn tháng thì dòng của mảng kia không được tính lại** (theo review PR #35, để người
   không có quyền với mảng kia không sửa số tiền của mảng đó). Ví dụ NV pháp lý nhập số hóa đơn thì phí kế toán
   bậc thang vẫn "chờ số liệu" đến khi người mảng kế toán (hoặc không giới hạn mảng) lưu lại hóa đơn hoặc gọi
   `:recalculate`. Nếu chủ dự án muốn luôn tính lại toàn bộ (chỉ ẩn kết quả) thì đổi ở `tinhLaiKhach`.
6. Khóa `cong_no.lap` dùng chung cho mọi khách: lưu hóa đơn tháng phải chờ khi đang lập phí cho cả công ty.

## Phiên kế tiếp nên bắt đầu bằng

- **Lát d** (web/mobile công nợ): dùng client sinh trong `@dnl/contracts` (`listReceivables`, `payReceivables`,
  `generateReceivables` với `xem_truoc`, `MonthlyInvoiceResult.tinh_lai` để hiện thay đổi sau khi nhập hóa đơn).
- **Lát e**: đối chiếu, nhắc nợ, gia hạn (`CN_DUYET` đã có), rủi ro; route hủy phiếu thu.
