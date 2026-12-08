# S6g – Web: màn hình bổ sung (2026-12-08, model Sonnet 5.5)

## Mục tiêu

Thêm các màn hình web còn thiếu cho API đã có (S5 "chưa làm", S4b): hợp đồng (sửa, kích hoạt, thanh lý), dự án (sửa), công việc (sửa),
gắn đơn hàng, dự án vào cơ hội (`:link`), đơn hàng (tạo thủ công, sửa đầu đơn và dòng). Chỉ sửa `apps/web` và docs;
không sửa `packages/contracts`, `apps/api`. Chủ dự án chọn làm cả bốn nhóm khi duyệt kế hoạch.

## Đã làm

Nhánh `s06g-web-man-hinh-bo-sung`, PR vào `main` (chủ dự án duyệt và merge). Logic thuần tách ra `quy-tac.ts` cạnh form để Vitest.

| Màn hình | Nơi | Endpoint | Quyền (nút ẩn theo `me.permissions`, API vẫn là nơi chặn) |
| --- | --- | --- | --- |
| Hợp đồng: Sửa | `features/contracts/hanh-dong.tsx` | `PATCH /v1/contracts/{id}` | `HD_SUA`; Nháp sửa mọi trường, sau Nháp chỉ ghi chú và link file (ô khác bị khóa, API 409 `hop_dong_khong_sua`) |
| Hợp đồng: Kích hoạt | như trên | `POST …:activate` | `HD_SUA`, chỉ Nháp; thiếu gì thì API báo gộp và web hiện nguyên văn |
| Hợp đồng: Thanh lý | như trên | `POST …:liquidate` | `HD_SUA`, mọi trạng thái trừ Thanh lý; hộp xác nhận nêu "khó hoàn tác", phải tick và ghi lý do |
| Dự án: Sửa | `features/projects/form-sua.tsx` | `PATCH /v1/projects/{id}` | Người không phải quản lý (NV, hoặc TN/QL ngoài phạm vi) chỉ sửa được kết luận (ô khác khóa); đổi doanh thu tay phải ghi lý do |
| Công việc: Sửa | `features/tasks/form-sua.tsx` | `PATCH /v1/tasks/{id}` | `CV_SUA`; đổi người thực hiện, hạn cần `CV_GIAO` hoặc là quản lý dự án (API trả 403, web hiện câu của API) |
| Gắn đơn / dự án | `features/leads/form-gan.tsx` | `POST /v1/leads/{id}:link` | `CO_HOI`, cơ hội đã có khách; danh sách đơn cần `DH_XEM`, dự án cần `DA_XEM`; hộp thoại nói trước cơ hội sẽ sang Thắng |
| Đơn hàng: Tạo thủ công, Sửa đơn | `features/orders/form.tsx` | `POST /v1/orders`, `PATCH /v1/orders/{id}` | `DH_SUA`; chỉ đơn chưa đóng và đã có khách |

- Quy ước giữ nguyên: gọi qua `src/lib/api.ts`, ghi bằng `useGhi` (Idempotency-Key), PATCH gửi `If-Match` của phiên bản lúc mở form và **chỉ trường đã đổi**
  (`thayDoi`), 409 hiện câu của API ("Bản ghi đã được người khác sửa. Tải lại rồi sửa tiếp."; đóng và mở lại hộp thoại là có bản mới).
  Không thêm thư viện, không sửa API.
- **Sửa dòng đơn**: PATCH thay cả danh sách dòng nên web gửi dòng cũ chỉ với `id`, `ma_dv` và trường đã đổi; trường không gửi thì API giữ nguyên
  (giá nhập, ngày hết hạn, NCC, hoa hồng). Bỏ dòng trong form = API xóa mềm dòng đó (form nói rõ). Dòng mới lấy giá danh mục khi bỏ trống đơn giá.
- **Test**: Vitest `contracts`, `projects`, `tasks`, `leads/gan`, `orders` `quy-tac.test.ts` ;
  Playwright `e2e/man-hinh-bo-sung.spec.ts` (đường đúng bằng Admin; NV, TN, QL: nút theo ma trận, API 403, 404 ngoài phạm vi, 409 trạng thái, 409 phiên bản);
  axe (`e2e/a11y.spec.ts`) quét thêm trang chi tiết và từng hộp thoại mới. Hàm dựng dữ liệu e2e ở `e2e/ho-tro.ts` (`taoDon`, `taoHopDongNhap`).

## Sửa sau review PR #27

1. **Ô tiền** (`phanTichTien` trong `lib/dinh-dang.ts`, dùng ở hợp đồng, dự án, đơn giá dòng đơn): rỗng = xóa; có nội dung phải là số nguyên không âm (cho phép khoảng trắng, ₫, chấm hoặc phẩy ngăn nghìn đúng nhóm 3 số). "-5.000.000", "12.5", "abc" báo lỗi tiếng Việt và **không gửi**. `docTien` giữ nguyên cho nơi khác. Vitest các ca "-5.000.000", "12.5", "abc", "", "5.000.000 ₫".
2. **Số lượng** (`docSo`): "1.000" bị từ chối (mơ hồ); chỉ nhận số thập phân tối đa hai chữ số ("1,5" hoặc "1.5").
3. **409**: form giữ `version` lúc mở, nên sau 409 hiện câu hướng dẫn và nút "Dùng bản mới nhất, giữ phần đã nhập" (`XungDotPhienBan` trong `components/ui.tsx`). Cha tự truy vấn lại sau 409 (`useGhi`), nút nhận `version` mới; phần đã nhập còn nguyên và chỉ trường đã đổi được gửi, nên không ghi đè trường người kia sửa mà mình không đụng. Nếu cả hai cùng sửa một trường thì bản của người dùng thắng (họ chủ động bấm). Áp dụng cho hợp đồng, dự án, công việc, sửa đơn. e2e kiểm trên hợp đồng.
4. **Thanh lý**: câu "đang hiệu lực" thay theo trạng thái (Nháp: "chưa có hiệu lực"). Quy tắc cho thanh lý hợp đồng Nháp giữ như API.
5. **Gắn cơ hội**: danh sách đơn, dự án tải thêm theo cursor (nút "Tải thêm"), không cắt âm thầm ở 100.
6. **Khóa dòng mới** dùng bộ đếm, không dùng `crypto.randomUUID()`.
7. **Nút "Sửa" dự án: giữ cho mọi người xem được dự án.** Lý do: API cho phép bất kỳ ai thấy dự án ghi `ket_luan` (kiểm `duocSua` chỉ khi đụng trường khác; e2e xác nhận NV được 200); form khóa các ô còn lại và nói rõ. Ẩn nút theo `duoc_sua` sẽ làm người tham gia mất đường ghi kết luận.

## Chưa làm / để lại (lý do)

- **Chưa kiểm gì trên staging** (`crm.mocongty.net`): chỉ chạy e2e với dữ liệu giả ở máy dev và CI.
- Sửa đơn: không sửa `ty_le_hh`, cách bán, nhà cung cấp thu tiền (NCC), giá nhập, ngày hết hạn dòng, khách hàng cuối. Cần `GIA_NHAP`/`HH_QL` và thiết kế riêng; đơn có dòng "NCC thu trực tiếp"
  mà danh mục chưa có NCC thì API từ chối với câu tiếng Việt, web chỉ hiện lại.
- Sửa công việc: chưa sửa người phối hợp; không có khóa sổ tháng hay việc nối tiếp vì API chưa có (S4b), web không hứa.
- Hợp đồng: chưa có phụ lục, chưa có thao tác "kích hoạt lại" sau thanh lý.
- Tạo đơn: mở bằng hộp thoại trong `/orders`, không có trang `/orders/new` riêng như kế hoạch (đủ dùng, ít mã hơn).

## Quyết định phát sinh

Không có ADR mới. Web ẩn "Sửa đơn" khi đơn Hoàn thành hoặc Hủy (`don_da_dong`) dù API không chặn (xem câu hỏi 1).

## Cách kiểm tra

```powershell
pnpm db:up
pnpm --filter @dnl/web exec playwright install chromium   # lần đầu
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build; pnpm e2e
```

Cổng 3000, 3001 phải trống. Riêng spec mới: `pnpm --filter @dnl/web exec playwright test e2e/man-hinh-bo-sung.spec.ts e2e/a11y.spec.ts`.

## Kết quả chạy (máy dev, dữ liệu giả, chưa chạy trên staging)

- `pnpm typecheck`, `pnpm lint`, `format:check`, `pnpm build`: xanh. Vitest web: xanh (Test Files và Tests in ở lần chạy cuối, gồm 5 file `quy-tac`/`gan` mới).
- `pnpm e2e` lần đầu: 30 pass, 8 fail do lỗi trong spec mới (ô `required` bị trình duyệt chặn nên không có thông báo; ô tìm khách là `searchbox`; `If-Match: "0"` trả 428 chứ không phải 409;
  hai chỗ giả định sai về cờ quyền). Đã sửa spec và một lỗi thật: nút "Thanh lý hợp đồng" đổi chữ thành "Đang gửi…" khi chưa tick xác nhận (thêm prop `voHieu` cho `Form`).
  Sau đó chạy lại riêng `man-hinh-bo-sung.spec.ts`: 15 pass ở lần chạy gần nhất, test còn lại sửa xong và chạy riêng pass. Các spec cũ (a11y 3, vai-tro, luong-pilot, nguoi-dung, co-ban) pass ở lần chạy đầy đủ.
  **Chưa chạy lại toàn bộ `pnpm e2e` một lượt sau lần sửa cuối**: CI của PR sẽ chạy.
- axe: không có vi phạm serious/critical ở trang chi tiết và hộp thoại mới.


## Rủi ro, nợ kỹ thuật, câu hỏi

Câu hỏi cho phiên API (không tự sửa):

1. `PATCH /v1/orders/{id}` không kiểm trạng thái đơn: đơn Hoàn thành hoặc Hủy vẫn sửa được dòng, tổng, hoa hồng. Hệ cũ (`don_save_`) có khóa không? Web đang ẩn nút cho đơn đã đóng.
2. `PATCH /v1/projects/{id}`: quyền route là `DA_XEM`, việc "chỉ quản lý sửa" nằm trong service; `OpenAPI` không ghi. Web phải suy từ `duoc_sua`.
3. `POST /v1/leads/{id}:link` không kiểm đơn, dự án có cùng khách với cơ hội (S4a/S4b "hệ cũ không kiểm đích"); web chỉ liệt kê đơn, dự án của đúng khách của cơ hội.
4. Chưa có API xem lịch sử sửa (audit) của hợp đồng, đơn để hiện trên web.
5. Task: `CV_GIAO`/quản lý dự án chỉ biết khi gửi (403); API chưa trả cờ `duoc_giao`, nên web không ẩn ô "Người thực hiện", "Hạn xử lý" trước.

Rủi ro:

- Câu hỏi cho chủ dự án: thanh lý được cả hợp đồng Nháp (khớp API, có hộp xác nhận); có nên chỉ cho thanh lý khi đã Hiệu lực, còn Nháp thì xóa/hủy không? Web chưa đổi quy tắc.

- Thanh lý hợp đồng tạo từ `:accept` có thể gồm dịch vụ định kỳ đang dùng (S4b rủi ro 7): hộp xác nhận có nói; quyết định có đổi quy tắc là của chủ dự án.
- Sửa dòng đơn tính lại mọi tổng, hoa hồng, lợi nhuận (S4b rủi ro 2): đơn ETL có thể đổi số sau lần lưu đầu tiên.

## Phiên kế tiếp nên bắt đầu bằng

Thử bằng tay trên staging (dữ liệu ẩn danh) với NV, TN, QL: sửa và kích hoạt hợp đồng nháp, sửa dự án và việc, gắn đơn vào cơ hội, tạo và sửa đơn tay.
Sau đó quyết các câu hỏi 1 và 3 cho phiên API.

## Kết quả chạy sau sửa review

- `pnpm lint`, `pnpm format:check`, `pnpm test` (web 62 test), `pnpm build`, typecheck: xanh.
- `pnpm e2e`: 39 pass. Hai lần đầu hỏng vì môi trường (Postgres dùng chung bị phiên khác khởi động lại; máy chậm nên API quá 300 giây mới sẵn sàng), nên lần cuối tôi tự chạy API và web rồi chạy Playwright với cấu hình cục bộ (không commit).
