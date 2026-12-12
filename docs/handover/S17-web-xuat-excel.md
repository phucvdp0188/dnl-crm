# S17 – Web: xuất Excel, danh sách hợp đồng (2026-12-12, model Claude Sonnet 5.5)

## Mục tiêu

Việc 1.5, 2.3, 2.4 của `docs/ke-hoach-hoan-thien.md`; phần "file xuất cùng phạm vi" của U01 (S15 để lại). Chỉ sửa `apps/web`
(và `pnpm-lock.yaml` vì thêm `exceljs` làm devDependency cho test). Không đụng `apps/api`, `packages/contracts`.

## Đã làm

- **Xuất Excel dùng chung, không cần API mới.** Nút "Xuất Excel" (`components/nut-xuat.tsx`) ở Công việc, Đơn hàng, Công nợ,
  Bảng việc.
  - Danh sách (công việc, đơn, công nợ): gọi lại **cùng GET, cùng bộ lọc** với màn hình và đi hết các trang (`layHetTrang`,
    `lib/xuat.ts`), vì màn chỉ giữ các trang đã bấm "Tải thêm". Máy chủ đã lọc phạm vi khách và ẩn cột nên file đúng quyền.
  - Trần 5 000 dòng; vượt thì báo lỗi, không xuất cụt.
  - Công nợ: số dòng và các tổng của file phải bằng `tong` API trả cho bộ lọc (số trên màn hình); lệch (dữ liệu đổi giữa chừng)
    thì không cho tải file và báo xuất lại.
  - Bảng việc: file hai sheet, "Ma trận" đúng các khách qua bộ lọc ma trận đang chọn (`locMaTran`) và "Tổng hợp".
  - Mỗi file có dòng Tổng; tiền là số thật (định dạng `#,##0`); tên file `<màn>-<yyyy-MM-dd>.xlsx`, không có tên khách hay người.
- `lib/xlsx.ts`: bộ ghi `.xlsx` tối thiểu, không thêm thư viện chạy. Chữ ghi `inlineStr` nên ô bắt đầu bằng `= + - @` không bị
  hiểu là công thức; mã, MST, SĐT giữ chuỗi.
- **Danh sách hợp đồng** `/contracts` (tìm, trạng thái, khách), mục menu "Hợp đồng" (`HD_XEM`), icon `but`.
- **Nhãn tab** "Gia hạn" → "Gia hạn thanh toán".
- **Nhãn nút lọt Sentry**: `aria-label` chứa tên khách ở ô chọn khóa sổ chuyển sang `aria-labelledby` (đọc màn hình vẫn nghe
  tên). Cùng lỗi ở hai chỗ khác nên sửa luôn: giai đoạn cơ hội trong kanban (tên cơ hội, nối bằng `aria-describedby`), nút "Bỏ" khách ở việc định kỳ
  (`viec-dinh-ky/chung.tsx`).
- Test: unit `xlsx`, `xuat`, bốn bộ dựng bảng (đọc lại file bằng `exceljs`); e2e `xuat-excel.spec.ts` (9 test); toàn bộ e2e 103/103 đạt (kanban: nhãn giai đoạn đổi sang `aria-label="Giai đoạn"` + `aria-describedby`, vì thêm chữ ẩn làm tràn ngang trên điện thoại); thêm `/contracts`
  vào a11y và menu vào `vai-tro.spec.ts`.

## Kết quả U01

| Kịch bản | Kết quả | Phần chưa kiểm |
| --- | --- | --- |
| U01 "file xuất cùng phạm vi" | Đạt trên dữ liệu giả: công nợ, công việc, đơn hàng, Bảng việc xuất đúng bộ lọc và phạm vi của người xuất, tổng khớp | Chưa mở bằng Excel thật (mới đọc bằng exceljs) |

## Chưa làm / để lại

- Hợp đồng chưa có nút xuất (không thuộc 1.5). Các màn khác (khách hàng, báo giá, rủi ro nợ…) chưa có nút xuất; dùng lại `NutXuat`
  + `bangPhang`.
- Bảng việc nhóm / toàn công ty, khóa sổ: chưa xuất.
- Xuất vài nghìn dòng chạy hết ở trình duyệt (nhiều lượt gọi API 50 dòng). Cần xuất lớn hơn 5 000 dòng thì phiên API thêm
  endpoint xuất; `apps/api` không đổi ở phiên này.
- Mở file bằng Excel, LibreOffice thật chưa thử trên máy; chỉ kiểm bằng exceljs.

## Quyết định phát sinh

Không có ADR mới. Tự viết bộ ghi xlsx nhỏ thay vì thêm `exceljs` vào bundle web (khoảng 1 MB); `exceljs` chỉ ở devDependency.

## Cách kiểm tra

```powershell
pnpm i; pnpm db:up
```

```powershell
pnpm typecheck; pnpm test; pnpm e2e
```

Một mình file mới: `pnpm --filter @dnl/web exec playwright test e2e/xuat-excel.spec.ts` (cần `pnpm turbo run build` trước).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Xuất công nợ có thể từ chối (báo xuất lại) nếu có người ghi trong lúc tải; hiếm, nhưng là hành vi cố ý.
2. Chủ dự án mở thử một file xuất bằng Excel trên máy kế toán (đặc biệt định dạng tiền, cột rộng).

## Phiên kế tiếp nên bắt đầu bằng

Merge PR này; chạy U01 trên staging (việc 1.6) kèm bước xuất.
