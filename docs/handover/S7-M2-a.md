# S7-M2-a – Việc định kỳ, Bảng việc, báo cáo thuế: domain và golden bộ A (2026-12-10, model Sonnet 5.5; plan rà bằng Opus 5.5)

## Mục tiêu

Lát a của S7-M2 (`docs/s07-m2-ke-hoach.md`): quy tắc thuần trong `@dnl/domain`, port từ mã cũ (chỉ đọc), kèm golden chứng minh khớp.
Không sửa `apps/api`, `apps/web`, `packages/contracts`, `tools/migrate`.

## Đã làm

Nhánh `s07-m2-a-domain`, một PR vào `main` (chủ dự án duyệt và merge). **Merge trước PR lát b.**

| File (`packages/domain/src`) | Nội dung |
| --- | --- |
| `enum-viec-dinh-ky.ts` | Enum của module, gộp vào `ENUM_NGHIEP_VU` (commit riêng cho lát b) |
| `viec-dinh-ky.ts` | Kỳ, hạn, điều kiện áp dụng, bước nhập liệu, chứng từ, kế hoạch sinh việc (G1–G4, G14) |
| `lich-nghia-vu.ts` | Lịch nghĩa vụ năm, hạn tờ khai, cảnh báo lệch hạn (G5, G6) |
| `bang-viec.ts` | Cấu hình, ô và mức nặng, đơn vị và điểm KPI, hạn duyệt, gửi duyệt / xác nhận / trả lại, đối chiếu TK (G7–G16) |
| `bao-cao-thue.ts` | Quy trình duyệt, chuyển trạng thái, thao tác cho phép, khách thấy được, mốc nhắc (G18–G22) |
| `khoa-so.ts` | Ô nhập liệu, khóa / mở, chặn sửa (G17, G23) |
| `phan-quyen.ts` | `MA_QUYEN_BANG_VIEC_MOI`: `BV_DUYET`, `BV_KHOASO`, `BV_MOKHOA`, `BV_XEMNHOM`, `BV_CHOT` (Q13) |
| `an-cot.ts` | Khách không thấy `mau_cong_viec_id`, `nguoi_thuc_hien`, `lich_su_duyet`, `so_lan_tra_lai`, `nguoi_duyet`, `doi_chieu_tk` của công việc, và `nguoi_cap_nhat` của hồ sơ chứng từ (ADR-009 mục 3.3) |

Golden: `tools/legacy/golden-viec-dinh-ky/` (harness), `docs/input/golden/viec-dinh-ky/` (342 vector, dữ liệu bịa, và
`khac-co-chu-dich.md`), `viec-dinh-ky.golden.test.ts`. 5 module có ngưỡng coverage ≥ 90%.

## Chưa làm / để lại (lý do)

- **Lát c (API):** gộp `MA_QUYEN_BANG_VIEC_MOI` vào `MA_QUYEN` (44 → 49) cùng `openapi.yaml`, `db:seed`, test vai trò. Chưa gộp vì
  contracts chỉ sửa trong phiên API.
- **Lát c:** hàm domain nhận cờ `co_quyen`, `trong_pham_vi`, `duoc_sua`, `la_nguoi_lap`, `cho_tu_duyet`. API tự tính từ quyền và
  `ScopeService`, không nhận từ client. `cho_tu_duyet` chỉ đúng với quản trị toàn công ty, không suy từ `BC_DUYET2`.
- **Lát c / cổng khách:** `khach_quyet_bao_cao` chưa bắt ghi chú khi nhân viên ghi nhận hộ (hệ cũ bắt kênh, người xác nhận và file) và
  chưa bắt họ tên trên link công khai: route phải kiểm.
- **Cổng khách:** ADR-009 còn yêu cầu ẩn cột của `khach_hang`, `cong_no` và chặn khách đọc lịch sử, yêu cầu bổ sung của báo cáo.
- **Lát d:** tab "toàn công ty" của Bảng việc cần cờ riêng (hệ cũ không cho trưởng nhóm xem), không gộp với `BV_XEMNHOM`.
- **Lát b2 / ETL:** lưu cấu hình Bảng việc **đã mở rộng** (`chuan_hoa_cau_hinh`) theo `tu_ky` (Q11); quy trình duyệt dùng
  `doc_quy_trinh_cu`, loại báo cáo đang có dữ liệu mà chưa cấu hình thì gọi với `{}` (Q7); lịch sử báo cáo dùng `phan_loai_hanh_dong`.
- Chưa có bộ B và bộ C của golden (cần dữ liệu và cấu hình thật đã ẩn danh).

## Quyết định phát sinh

- **Q2:** "lỗi" bản đồ 1.2 không xảy ra. Mốc cộng tháng là tháng sinh việc đúng lịch của kỳ; đã đính chính ADR-008 mục 2, bản đồ, golden spec.
- **Q8:** chặn xác nhận trên Bảng việc khi phiếu kèm theo còn phải nộp cơ quan hoặc khách duyệt.
- **Q3, Q4, Q7 là chốt tạm, chờ kế toán.** Đổi thì sửa: Q3 `dich_vu_dang_hieu_luc`; Q4 `canh_bao_lech_han`; Q7 `QUY_TRINH_MAC_DINH`.
- Khác hệ cũ có chủ đích: xem `docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md` (**merge PR là duyệt các dòng đó**).

## Cách kiểm tra

```powershell
pnpm i
```

```powershell
pnpm lint; pnpm format:check; pnpm typecheck; pnpm test; pnpm build
```

Sinh lại vector (cần mã cũ trên máy, chỉ đọc); file phải không đổi:

```powershell
node tools/legacy/golden-viec-dinh-ky/sinh.mjs
```

Đã chạy ngày 2026-12-10: `build`, `typecheck`, `lint`, `format:check`, `test:int` xanh; `test` xanh theo từng gói (domain 799 test). Chạy cả
repo cùng lúc trên máy đang tải nặng thì hai test API khởi tạo app quá 10 giây; chạy riêng `@dnl/api` 148/148 xanh.

Thêm enum làm bảng sinh tự động trong `docs/migration-mapping.md` đổi (đã chạy `pnpm --filter @dnl/migrate gen:docs`, không sửa mã
`tools/migrate`).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Cấu hình thật `BangViec_CauHinh` chưa xuất: golden dùng cấu hình mặc định và tự bịa. So cấu hình thật ở lát b2.
- Hệ cũ chuyển dữ liệu cũ sang `*_LT`; bộ A không mô phỏng. Điểm và chống trùng ở tháng cũ có thể lệch khi so bộ C.
- Hệ cũ ghi lịch sử "Gửi duyệt" cả khi gửi lại sau bổ sung (do đọc lại đối tượng đã ghi đè); dữ liệu chuyển sang sẽ không có `gui_lai`.
- Golden spec nhắc `ThangApDung`, `KyLui` mà mã cũ không có.
- Có sẵn từ hệ cũ, giữ nguyên chờ chủ dự án quyết:
  - Người duyệt bấm "Hoàn thành" (`xac_nhan_truc_tiep`) đóng việc nhưng không đụng phiếu báo cáo gắn kèm, nên phiếu vẫn dở dang. Q8 chỉ
    chặn khi phiếu còn phải nộp cơ quan hoặc khách duyệt.
  - "Yêu cầu kiểm tra lại" ở bước quản lý xác nhận đưa cả phiếu không nộp cơ quan sang `da_nop_cho_chap_nhan`.
- Câu hỏi: kế toán xác nhận Q3, Q4, Q7.
- Câu hỏi (giữ như hệ cũ và đúng Q8 đã duyệt, chưa siết):
  1. Xác nhận trên Bảng việc vẫn hoàn tất được phiếu còn chờ giám đốc duyệt, chờ quản lý xác nhận, đang Trả về hoặc còn Nháp, và phiếu
     do chính người xác nhận lập, miễn không phải nộp cơ quan hay khách duyệt. Có chặn thêm không?
  2. "Không tự duyệt" chỉ so người thực hiện **hiện tại**: đổi người thực hiện sau khi gửi thì người gửi cũ duyệt được. Có so thêm
     người gửi không?
  3. Một người có đủ hai quyền duyệt được cả cấp 1 và cấp 2 của cùng phiếu. Giữ không?

## Phiên kế tiếp nên bắt đầu bằng

Đọc file này, ADR-008, ADR-009, `docs/s07-m2-ke-hoach.md`. Lát b merge sau PR này; lát c bắt đầu khi cả hai đã merge.
