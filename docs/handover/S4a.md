# S4a – API người liên hệ, cơ hội, khách hàng (2026-11-28, model Sonnet 5.5)

## Mục tiêu

P3 phần đầu: `/v1/contacts`, `/v1/leads`, `/v1/customers` trên bảng `crm.*`, đúng hành vi `Leads.js` và `Business.js:kh_save_`, `kh_360_`. Xong khi: test xanh, CI xanh trên PR.

## Đã làm

Nhánh `s04a-api-crm`, PR vào `main` (đường dẫn PR và kết quả CI xem trên GitHub).

- **Endpoint** (`apps/api/src/crm/`): 15 thao tác, danh sách và khác biệt với hệ cũ ở `docs/api-mapping.md` (file mới).
- **Domain** (`packages/domain`): `co-hoi.ts` (`ch_stage_`, `ch_activity_`, mặc định của `ch_save_`), `lien-lac.ts` (`phoneKey_`, `ux_validContact_`, `kh_checkMST_`), `mang.ts` (`mang_macDinh_`, `cv_guessCat_`), `khach-hang.ts` (gán phụ trách của `kh_save_`, `ch_convert_`), `ngay_viet_nam`, `LoiNghiepVu`.
- **Hạ tầng API**:
  - `Idempotency-Key` (`src/common/idempotency.service.ts`, migration `0005_idempotency_key`);
  - `If-Match`/`ETag` (`version.ts`), cursor (`cursor.ts`), cấp mã `LH`, `KH`, `CH`, `HCH` từ `sys.code_sequence` (`code-sequence.ts`);
  - `ScopeService.leadCondition`, `contactCondition`;
  - CORS expose `ETag`, `Idempotency-Replayed`, `Retry-After`.
- **Contracts**: `openapi.yaml` 0.3.0, client đã sinh lại.
- **Test**: unit domain 117; integration API 390, trong đó 4 file mới cho CRM (đúng quyền, sai quyền, sai phạm vi, idempotency, If-Match, ghi đồng thời, response khớp OpenAPI).
- **Tài liệu**: `api-mapping.md`, ADR-004 mục "Bổ sung S4a".

## Chưa làm / để lại

- Lead từ website (`web_lead_`): P7, phần tích hợp.
- Nhắc hẹn mỗi sáng (`ch_daily_`): S4b, cùng thông báo.
- Gắn đơn, dự án, báo giá vào cơ hội (`ch_link_`, `ch_quote_`, `ch_onQuote_`): S4b.
- Thêm/gỡ người liên hệ của doanh nghiệp (`lk_khSave_`, `lk_khRemove_`): chưa xếp phiên; web pilot (S5) có thể cần.
- Người giới thiệu: `ngt_code` chỉ đọc.
- Thư mục Drive khi tạo khách; xóa bản ghi; chuyển sheet `CH_MangNghiepVu`.
- Cột công nợ, nợ thuế/BH trong danh sách và 360 (bảng ngoài pilot).

## Quyết định phát sinh

Ghi ở ADR-004 "Bổ sung S4a" và `api-mapping.md` mục "Quy tắc khác hệ cũ".

- Chủ dự án chọn: lọc mảng dùng bảng mặc định trong code.
- Chủ dự án duyệt trong kế hoạch: chặn trùng MST cả khi sửa; `lien_he_id` phải trong phạm vi; giao người liên hệ chỉ trong nhóm; không nhập tay hình thức hệ thống.
- **Thêm sau review, chưa nằm trong kế hoạch đã duyệt**: không cho bỏ trống `nv_phu_trach` của khách và `nguoi_phu_trach` của người liên hệ khi sửa (bỏ trống là lách quy tắc "chỉ giao trong nhóm"). Hệ cũ cho phép.
- Xung đột version trả 409 (theo nghiệm thu P3), không dùng 412.
- Hành động có dấu hai chấm khai báo `':id([^:/]+)::move-stage'`; viết `:id::move-stage` thì Fastify đọc sai tên tham số.

## Cách kiểm tra

```powershell
pnpm i
```

```powershell
pnpm db:up
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int; pnpm build
```

Mong đợi: tất cả xanh.

Đã chạy tay trong phiên trên `dnl_anon` (dữ liệu ẩn danh), qua HTTP, trước các sửa đổi sau review:

- migrate thêm `0005`;
- 560 khách, 132 liên hệ, 86 cơ hội: trang chi tiết của mọi bản ghi trả 200;
- `:move-stage` 200, Thua thiếu lý do 400, ghi hoạt động 201, tạo cơ hội 201, `:convert` 200;
- mã mới nối tiếp bộ đếm của ETL (`CH00096`, `KH0459`).

Lần chạy tay để lại trong `dnl_anon`: một tài khoản `thu_s04a_…` (đã khóa), một liên hệ, một cơ hội, một khách thử, và một cơ hội cũ có thêm hoạt động "thử S4a" và đổi giai đoạn.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. **ETL có thể đè bản ghi tạo trên hệ mới.** API cấp mã tiếp theo bộ đếm, hệ cũ cũng cấp đúng mã đó, còn `load` upsert theo `code`. Trước khi pilot dùng chung một database với delta load (hoặc trước S8) cần chốt: dải mã riêng cho hệ mới, hoặc `load` từ chối mã không có trong `mig.load_ledger`.
2. **`CH_MangNghiepVu` thật** có thể khác bảng mặc định. Nên đối chiếu 12 dòng của sheet với `packages/domain/src/mang.ts`.
3. **Dữ liệu cũ sai định dạng**: PATCH gửi lại nguyên SĐT hoặc email sai sẽ bị 400. Web (S5) chỉ nên gửi trường người dùng đã đổi.
4. **`GET /v1/leads` không phân trang** (86 cơ hội). Xem lại khi vượt vài nghìn.
5. **Bảng `sys.idempotency_key`** chứa response (có dữ liệu cá nhân) tối đa 24 giờ, dọn ở lần ghi kế tiếp.
6. Như hệ cũ: chi tiết người liên hệ và cơ hội hiện tên, MST của doanh nghiệp liên quan dù ngoài phạm vi (có cờ `co_quyen` ở người liên hệ).
7. Còn mở từ S0–S3: xác nhận sao lưu `SECRET_KEY`, ngưỡng mồ côi, V1–V3, V8–V12, hosting, object storage.

## Phiên kế tiếp nên bắt đầu bằng

**S4b (Sonnet, high; Opus cho `quote_accept_` và thanh toán)**: đọc `CLAUDE.md`, file này, `docs/api-mapping.md`, legacy-map 1.3 (#4–#8).

- Dùng lại: `IdempotencyService`, `requireIfMatch`, `nextCode` (thêm `BG`, `DH`, `HD`, `DA`, `CV`, `PT` vào `code-sequence.ts`), `ScopeService`, `danhMucDichVu`.
- Nối scope `bg`, `da`, `da2`, `cv`.
- `:accept` phải gọi phần tương đương `ch_onQuote_` (cơ hội sang Thắng, ghi hoạt động).
- Mẫu test: `apps/api/test/support/crm.ts`.
- Web (S5) có thể bắt đầu từ giữa S4b.
