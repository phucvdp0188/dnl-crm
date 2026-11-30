# S5 (ETL) – Đơn "Đã thanh toán" nhưng còn nợ (2026-11-30, model Sonnet 5.5)

## Mục tiêu

Tìm nguyên nhân rủi ro S5 nêu (`DH000108`: "Đã thanh toán" mà `con_lai` > 0), sửa nếu lỗi nằm trong mã.

## Kết luận

- **Lỗi ở bộ sinh giả** (`tools/migrate/src/lenh/fake.ts`): `TrangThaiTT` chọn ngẫu nhiên và không tính lại sau vòng phiếu thu; đơn đã hủy vẫn nhận tiền.
- **Quy tắc chuyển không lỗi**: `transform` và `load` chép nguyên `ConLai`, `TrangThaiTT`.
- Trước khi sửa, `fake --khach 40 --seed 42` (108 đơn): 56 sai `trang_thai_tt`, 16 sai `con_lai`, 25 đơn "Đã thanh toán" còn nợ, 9 phiếu 0 đồng.
- **Bản ẩn danh** `E:\Home_PC\dnl-data\anon` (chỉ đếm tổng hợp): 410 đơn, 0 lệch.

## Đã làm

Nhánh `s05-etl-trang-thai-tt`, PR vào `main`.

- `fake`: `ConLai`, `TrangThaiTT` suy từ số đã thu; phiếu chỉ gắn vào đơn chưa hủy và còn nợ. Cùng seed thì chỉ `DonHang` và `ThanhToan` khác trước.
- `verify`: mục `cong_thuc_don` (`da_thu`, `con_lai`, `trang_thai_tt`), chỉ cảnh báo `lech_cong_thuc_don`. ADR-005 thêm một dòng.
- Test: `src/lenh/fake.test.ts`, một ca trong `test/etl.int.test.ts`.

## Cách kiểm tra

```powershell
pnpm db:up
```

```powershell
pnpm build; pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm test:int
```

Đã chạy, đều xanh. `pnpm e2e` (PR 9) chạy trên bản ghép tạm `s05-web-pilot` với nhánh này: 4 passed.

## Rủi ro, nợ kỹ thuật, câu hỏi

- Bộ sinh giả vẫn cộng cả dòng "NCC thu trực tiếp" vào `TongTien` của đơn, trái `tinh_don`: thu tiền trên đơn giả như vậy thì API tính lại và tổng đơn đổi.
- `verify` không kiểm tổng đơn so với dòng đơn.
- Có muốn đơn lệch công thức làm `verify` FAIL khi chuyển hẳn không? Hiện chỉ cảnh báo.
- Database dev đã nạp bộ giả cũ: nạp lại từ bộ mới nếu cần số đúng.
