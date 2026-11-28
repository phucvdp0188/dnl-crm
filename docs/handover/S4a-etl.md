# S4a-etl – ETL không đè bản ghi tạo trên hệ mới (2026-11-28, model Sonnet 5.5)

## Mục tiêu

Xử lý rủi ro 1 của S4a: `load` upsert theo `code` có thể ghi đè bản ghi người dùng tạo trên hệ mới. Xong khi: test tái hiện xanh, `pnpm test` và `pnpm test:int` xanh, ADR-005 ghi quyết định.

## Đã làm

Nhánh `s04a-etl-trung-ma`, tách từ `main`, không phụ thuộc PR 6.

- `tools/migrate/src/lenh/load.ts`: `tim_trung_ma` tìm mã nguồn trùng dòng ngoài `mig.load_ledger`; `load` khóa `sys.code_sequence`, kiểm trước mọi lệnh ghi, có trùng thì ghi issue `trung_ma_he_moi` và dừng.
- `tools/migrate/src/lenh/verify.ts`: mục `trung_ma`.
- `tools/migrate/test/etl.int.test.ts`: kịch bản hai hệ cấp cùng mã (đỏ trước khi sửa).
- ADR-005 mục "Bổ sung S4a (ETL)", gồm cách xử lý khi bị chặn.

## Chưa làm / để lại

- Dải mã riêng cho hệ mới: chủ dự án duyệt phương án chặn, không kèm dải mã.

## Quyết định phát sinh

ADR-005 "Bổ sung S4a (ETL)".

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

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Vì hai hệ cấp mã giống nhau, sau khi người dùng tạo `LH`, `KH`, `CH`, `HCH` trên hệ mới, lần nạp lại vào cùng database gần như chắc chắn bị chặn. Cần nạp delta thường xuyên thì phải làm thêm dải mã riêng.
2. Dòng ETL từng nạp mà người dùng **sửa** trên hệ mới vẫn bị lần nạp sau ghi đè (đúng ADR-005: hệ cũ là nguồn chính). Dòng con do hệ mới thêm vào dòng cha của ETL cũng bị `upsert_con` xóa.
3. Database đã bị đè trước bản sửa này không tự phát hiện được; nghi ngờ thì nạp vào database sạch.

## Phiên kế tiếp nên bắt đầu bằng

S4b theo `docs/handover/S4a.md`. Khi S4b thêm mã `BG`, `DH`, `HD`, `DA`, `CV`, `PT` thì quy tắc chặn đã bao gồm các bảng đó.
