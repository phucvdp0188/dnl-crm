# S7e-API – Công nợ: đối chiếu, nhắc nợ, gia hạn, rủi ro (2026-12-09, model Sonnet 5.5)

## Mục tiêu

Lát e-API của S7-CN theo `docs/s07-cn-ke-hoach.md` (Q10, Q12, Q14–Q18): nối domain lát a và schema lát b thành REST `/v1`,
trang công khai xác nhận biên bản, và hai bước job `nhac_no`, `rui_ro_no`. Phạm vi: `apps/api`, `packages/contracts`,
`packages/domain` (chỉ hàm thuần còn thiếu). **Không** sửa `apps/web`, `apps/mobile`, `tools/migrate`.

## Đã làm

Nhánh `s07-cn-e-api`, một PR vào `main` (chủ dự án duyệt và merge).

### Domain (`packages/domain/src/van-hanh-rui-ro.ts`, 23 test)

`co_the_quyet_dinh_gia_han` (`gh_canDecide_`), `dong_bo_rui_ro` (`rr_sync_`), `viec_cua_muc` (`rr_act_`),
`ket_qua_rui_ro` (`rr_result_`), `so_tien_bang_chu` (`numToVi_`). Hàm thuần, trả quyết định, không ghi.

### API (`apps/api/src/cong-no/`)

| File | Nội dung |
| --- | --- |
| `cau-hinh-cn.ts` | Đọc `NhacNo_CauHinh`, `RuiRoNo_CauHinh` (JSON), `DC_HanXacNhanNgay`; `ghiCaiDat`; `nguoiCoQuyen`; `canMangTatCa` (403 `can_mang_tat_ca`) |
| `email-sender.ts` | Cổng `EmailSender` + `HopThuGia` (ghi thư trong bộ nhớ, chỉ để test tiêm vào) |
| `so-cai.ts` | Sổ chi tiết `so_chi_tiet`, khoản quá hạn (công nợ + đơn hàng), hẹn trả |
| `doi-chieu.service.ts`, `doi-chieu-pdf.ts`, `public-doi-chieu.ts` | Sổ, xem trước, lập, gửi, xử lý, PDF; trang công khai (hash token, 60 lần/phút/IP, `no-store`) |
| `nhac-no.service.ts` | Hàng đợi, nhật ký, gửi tay, cấu hình; `nhacNoTuDong` cho job |
| `gia-han.service.ts` | Đề nghị, duyệt, từ chối, hủy |
| `rui-ro.service.ts`, `rui-ro-ho-so.ts` | Hồ sơ, thông báo, kết quả, trình/duyệt tạm ngừng, khôi phục, cấu hình; `dongBoRuiRo`, `dongBoSauGhiTien`, `ruiRoTuDong` |
| `van-hanh.controller.ts`, `cong-no.module.ts` | Route bên dưới |

Ngoài module: `cong-no-ghi.service.ts` (thu, giảm trừ gọi `dongBoSauGhiTien` cùng transaction), `jobs/daily.ts`, `sales/public-link.ts`
(mục đích `doi_chieu_cong_no`, `moLink` cho phép đọc link hết hạn), `common/` (mã `DC`, `NN`, `GH`, `RR`, khóa job, loại thông báo `cn`).

### Route (`docs/api-mapping.md` mục S7e-API)

Đối chiếu: `GET /v1/customers/{id}/ledger`, `POST /v1/reconciliations:preview`, `POST|GET /v1/reconciliations`, `GET /{id}`,
`GET /{id}/pdf`, `POST /{id}:send`, `POST /{id}:resolve`; công khai `GET /v1/public/reconciliations/{token}`, `/pdf`, `POST …:respond`.
Nhắc nợ: `GET /v1/dunning/queue`, `GET|POST /v1/customers/{id}/dunning-log`, `POST /v1/customers/{id}/dunning:send`,
`GET|PUT /v1/settings/dunning`. Gia hạn: `/v1/payment-extensions` (`:approve`, `:reject`, `:cancel`).
Rủi ro: `/v1/debt-risk` (`:notice`, `:result`, `:propose-suspension`, `:decide-suspension`, `:restore`), `GET|PUT /v1/settings/debt-risk`.

### Job

`jobs:daily` thêm `nhac_no` và `rui_ro_no`: mỗi bước một transaction, một khóa (`jobs.daily.nhac_no`, `jobs.daily.rui_ro_no`), tự bắt lỗi
(log chỉ tên lỗi), mặc định tắt. Thư tự động **ghi nhật ký trước, gửi sau khi commit** (tối đa một lần cho mỗi mốc, tiến trình chết giữa chừng
không gửi trùng). Kết quả: `nhac_no_bat`, `nhac_no_da_gui`, `nhac_no_loi`, `rui_ro_bat`, `rui_ro_da_xu_ly`, `rui_ro_loi`.
`chayHangNgay(db, homNay?, { email? })`: không truyền `email` (CLI) thì không có cổng gửi, nhắc nợ không ghi gì, rủi ro không ghi thông báo nợ.

### Test

- `src/cong-no/van-hanh.test.ts` (unit): hộp thư giả, diễn giải dòng sổ, dựng PDF, nội dung nhắc nợ, giới hạn tốc độ.
- `test/cong-no-van-hanh.int.test.ts` (24 ca): sổ (404/403 mảng/403 khách), lập biên bản (403, thiếu key, gửi lại cùng key), gửi
  (428, 409, thu hồi link cũ), trang công khai (không lộ trường nội bộ, 404, 410), **hai `:respond` đồng thời**, quyết định khác 409,
  xử lý chênh lệch, gửi lại biên bản đã chốt; hàng đợi nhắc nợ theo phạm vi, gửi tay, nhật ký, cấu hình (403, sắp xếp mốc); job nhắc nợ
  (tắt, bật, chạy lại không gửi trùng, lỗi gửi, cổng email ném lỗi mà bước rủi ro vẫn chạy); gia hạn (**hai đề nghị đồng thời** một
  201 một 400 `dang_cho_duyet`, duyệt cập nhật hạn gia hạn, hủy, từ chối); rủi ro (**hai yêu cầu mở đồng thời** một hồ sơ, thông báo,
  kết quả, trình và **duyệt/không duyệt đồng thời**, khôi phục, **thu đủ tự đóng hồ sơ**); job rủi ro (tắt, bật, mở hồ sơ mức 2, tạo việc,
  chạy lại không đổi gì, thu đủ đóng hồ sơ và hủy việc hệ thống).
- `contract.test.ts`, `routes-declared.test.ts`, `ops.int.test.ts` cập nhật.

## Chưa làm / để lại (lý do)

- **SMTP thật**: chưa có (chủ dự án chốt chỉ làm cổng). Bật `NhacNo_CauHinh` khi chưa có cổng thì job không gửi, không ghi nhật ký, không tính mốc;
  rủi ro vẫn mở hồ sơ và tạo việc, nhật ký hồ sơ ghi "chưa gửi thông báo nợ". Thông báo nợ của mức đã qua không tự gửi bù khi có SMTP (dùng `:notice`).
- **Zalo**, **giao diện web** (trang công khai `/doi-chieu/<token>`, màn hình công nợ) → lát e-web.
- **VietQR trong PDF** (`kem_qr` lưu trong cấu hình nhưng PDF chưa vẽ mã): chờ thư viện QR nội bộ.
- **Hủy phiếu thu** (`tc_cnUndo_`) và nhập nợ cũ (Q20) như lát c.
- **Q18(b)** (đổi cách đếm lỡ hẹn): giữ (a) như chủ dự án chốt.
- **Danh sách rủi ro không quét trực tiếp khi đọc** (hệ cũ `rr_list_` hợp danh sách quét với hồ sơ): chỉ trả hồ sơ đã có; hồ sơ mở bằng job hoặc `POST /v1/debt-risk`.
- **Đồng bộ rủi ro chỉ gắn vào thu và giảm trừ** (`pay`, `adjust`); lập phí, tính lại, lưu hóa đơn tháng chưa gọi `dongBoRuiRo` (job hằng ngày bù).
- Rate limit trang công khai mới có unit test, chưa có test HTTP (dùng chung Redis với trang báo giá).
- Số liệu bộ C (ETL) chưa đối chiếu.

## Quyết định phát sinh

| Việc | Quyết định | Ghi ở |
| --- | --- | --- |
| Email | Cổng `EmailSender` + hộp thư giả, chưa SMTP; gửi tay trả link và nội dung mẫu như `quotes:send` | plan mode, chủ dự án |
| Mảng nghiệp vụ | Đối chiếu, nhắc nợ, hồ sơ rủi ro là ảnh chụp toàn bộ công nợ → chỉ tài khoản mảng `tat_ca` (403 `can_mang_tat_ca`); job không giới hạn; gia hạn chỉ chọn dòng thuộc mảng của người gọi | `canMangTatCa` |
| `rr_touchFlush_` | Chỉ chạy khi `RuiRoNo_CauHinh.bat` (như hệ cũ; plan ghi "luôn chạy" là sai so với `Finance.js`) | `dongBoSauGhiTien` |
| Gia hạn đồng thời | Khóa dòng `FOR UPDATE` theo id rồi mới kiểm "đang chờ duyệt"; lỗi domain nên là 400 `dang_cho_duyet` (không phải 409) | `gia-han.service.ts` |
| Biên bản | Khóa `FOR SHARE` các dòng công nợ của khách trước khi đọc sổ; link chỉ khi `da_gui`; 404 cho bản nháp; link hết hạn là 410 với mọi trạng thái (Q12, sửa theo review); `:respond` kiểm lại link sau khi giữ khóa | `doi-chieu.service.ts` |
| Nhắc nợ tự động | Ghi `nhac_no` trước, gửi sau commit, rồi cập nhật `ket_qua` (ngoại lệ nhỏ của "chỉ thêm"); thư lỗi không gửi lại cùng mốc | `nhacNoTuDong` |
| Thứ tự khóa | Công nợ → hồ sơ rủi ro → đề nghị gia hạn (thu, giảm trừ, duyệt gia hạn, job); job giữ mọi khóa hồ sơ trước khi cấp mã | `gia-han.service.ts`, `ruiRoTuDong` |
| Mở hồ sơ rủi ro | Route `POST /v1/debt-risk` thay `rr_need_` tạo lười; mỗi khách một hồ sơ mở (partial unique), mở đồng thời trả cùng hồ sơ | `RuiRoService.mo` |
| Hủy việc hệ thống | Việc tạo bởi hệ thống (`nguoi_giao` rỗng, tiêu đề của `VIEC_RUI_RO`) bị đóng khi hồ sơ đóng hoặc hạ mức | `rui-ro-ho-so.ts` |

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

Kết quả đã chạy trong phiên: xem phần "Kết quả kiểm tra" của PR. Không có migration mới (schema lát b đủ).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Chưa có SMTP: bật hai bước job thì khách **không** nhận thư; cần nối cổng gửi thật trước lát f.
2. Quét rủi ro và nhắc nợ nạp công nợ của mọi khách mỗi sáng khi bật; đo trên staging (≈ 1.000 khách) trước khi bật.
3. `sys.thong_bao.loai` là text nên thêm loại `cn` không cần migration; web e-web cần biết loại mới này để chọn biểu tượng.
4. Quyền route: `POST /v1/debt-risk` (mở hồ sơ) dùng `CN_THU`; trình tạm ngừng dùng `CN_LAP` (trưởng nhóm trở lên). Nếu muốn
   tách quyền riêng cho rủi ro thì thêm mã quyền (ADR-004).
5. Người có `CN_DUYET` nhưng thuộc một mảng không dùng được duyệt rủi ro (ảnh chụp toàn bộ); gia hạn cấp Giám đốc vẫn duyệt được.

## Phiên kế tiếp nên bắt đầu bằng

Lát e-web (màn hình công nợ, đối chiếu, nhắc nợ, rủi ro, trang công khai `/doi-chieu/<token>`) trên client sinh từ `openapi.yaml`;
song song hoặc sau đó là phiên tích hợp SMTP cho `EmailSender` trước khi bật job ở lát f.
