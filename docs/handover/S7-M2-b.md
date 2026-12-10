# S7-M2-b – Việc định kỳ, Bảng việc, báo cáo thuế: schema và ETL (2026-12-10, model Sonnet 5.5, effort cao; kế hoạch rà bằng Opus 5.5)

## Mục tiêu

Lát b của S7-M2 (`docs/s07-m2-ke-hoach.md` mục 2.1): bảng theo ADR-008, migration, `fake`, `anonymize`, `transform`,
`load`, `verify` mục `viec_dinh_ky`, `migration-mapping.md`. Không sửa `packages/domain`, `packages/contracts`,
`tools/legacy`, `apps/web`.

## Đã làm

Nhánh `s07-m2-b-schema`, PR vào `main`.

- Schema: `ops.{mau_cong_viec, lich_nghia_vu, ho_so_chung_tu, bao_cao, bao_cao_lich_su, bao_cao_yeu_cau, khoa_so,
  khoa_so_nhat_ky, pmkt_thong_tin, diem_bang_viec, cong_viec_khoan_no, cong_viec_email_kh}`,
  `sys.{quy_trinh_duyet, he_thong_tk, mau_tk, cau_hinh_bang_viec}` (`schema/sys-viec-dinh-ky.ts`),
  `fin.{no_thue, no_bao_hiem}`; `ops.cong_viec` thêm `mau_cong_viec_id`, `bao_cao_id`, `ngay_dau_ky`.
- ETL: 14 sheet mới (và 4 sheet `_LT`), ánh xạ trong `mapping/spec.ts`, bước dẫn xuất trong `lenh/viec-dinh-ky.ts`;
  dữ liệu giả trong `lenh/fake-viec-dinh-ky.ts` (Faker riêng, dữ liệu giả cũ không đổi trừ `CongViec.MaMau/Ky/MaBC/MaNo`
  và vài dòng thêm cuối `CH_DanhMuc`); ẩn danh khai đủ mọi cột của sheet mới; `verify` mục `viec_dinh_ky`.
- `docs/migration-mapping.md` mục 4.26–4.39, 5.7, 5.8, 6, 7.

Enum và `phan_loai_hanh_dong` là của lát a (`packages/domain/src/enum-viec-dinh-ky.ts`); lát b chỉ dùng. Lát b cherry-pick commit `21754ad` của lát a.

## Chưa làm / để lại

- **b2**: so điểm Bảng việc và đếm bước checklist nhập liệu trong `verify`; mở rộng `BangViec_CauHinh` thành cấu hình
  đầy đủ (giá trị mặc định nằm trong mã cũ) để điểm tháng cũ thật sự bất biến. Cần `bang-viec.ts` của lát a.
- **Sau khi lát a merge**: cho ETL gọi `doc_quy_trinh_cu` (đã đối chiếu, cùng quy tắc) và `chuan_hoa_cau_hinh` của
  `@dnl/domain` thay cho phần viết riêng trong `lenh/viec-dinh-ky.ts`.
- **Lát c**: tiền tố mã của các bảng mới trong `apps/api/src/common/code-sequence.ts`; API phải ghi
  `mau_cong_viec_id`, `bao_cao_id`, `ngay_dau_ky` khi tạo việc; seed danh mục tài khoản TT 133 / TT 99 nếu dữ liệu
  chuyển sang không có.
- **Lát i**: chủ dự án rà danh sách loại báo cáo × cấu hình (Q7) mà `transform` ghi vào `issues.jsonl`
  (`ma_loi = quy_trinh`).

## Quyết định phát sinh (khác ADR-008, chủ dự án duyệt trong kế hoạch phiên)

1. Unique (khách, mẫu, kỳ) chỉ áp cho việc **định kỳ**: việc sự vụ cùng mẫu cùng kỳ là hợp lệ (`Tasks.js:252-260`).
2. CHECK dạng `ky` chỉ áp cho việc định kỳ có mẫu: hệ cũ ghi chuỗi khác kỳ vào `Ky` (`Assets.js:97,330`).
3. Chưa tạo unique mềm của `bao_cao` (để lát e, khi có báo cáo sinh tự động).
4. Phân quyền PMKT lưu `co | chua | khong_ap_dung` đúng nhãn cũ; `quy_trinh_duyet` có 7 cờ.
5. Không seed danh mục tài khoản và quy trình mặc định ở lát này.

Chọn thêm khi viết mã:

- `ops.bao_cao.gui_ket_qua_toi`: hệ cũ ghi "thời điểm → nơi nhận" chung một ô.
- `cot[].mau` trong `sys.cau_hinh_bang_viec` giữ **mã** mẫu (`M02`), không đổi sang UUID.
- Mẫu việc lưu `ap_dung_linh_vuc` bằng mã enum `LINH_VUC` để so được với khách.
- Dữ liệu vi phạm CHECK thì ETL sửa và cảnh báo thay vì bỏ dòng (lịch thiếu căn cứ, số ngoài khoảng).

## Cách kiểm tra

Cần `pnpm db:up`. Kết quả ngày 2026-12-10 trên nhánh này:

| Lệnh | Kết quả |
| --- | --- |
| `pnpm --filter @dnl/api db:generate` | Không sinh thêm migration (`0011` sinh từ schema, `0012` viết tay cho FK DEFERRABLE) |
| `pnpm build`, `lint`, `format:check`, `typecheck` | Xanh |
| `pnpm test` | Xanh theo từng gói. Chạy chung, `@dnl/api` đỏ 2 suite (`health`, `routes-declared`) một lần; chạy riêng 148/148 xanh |
| `pnpm test:int` | API 526/526, ETL 14/14 |
| `pnpm e2e` | 47/47 |

Test tích hợp của ETL chạy `fake → extract → anonymize → transform → load` ba lần (lần sau không đổi gì) `→ verify`
PASS, có kiểm riêng mục `viec_dinh_ky`, và bộ `--loi`.

## Sửa theo review PR #42 (2026-12-10)

- `chiKhach` không còn khách nào tồn tại → tắt mẫu (`chi_khach_rong`) thay vì để rỗng (rỗng = mọi khách).
- Cờ trống: chỉ phiếu nháp lấy theo quy trình; phiếu đã gửi duyệt đọc như `Reports.js`.
- Trùng khóa sổ, thông tin PMKT giữ dòng cuối sheet; việc định kỳ trùng ưu tiên việc chưa hủy; chứng từ trùng ưu
  tiên dòng đã nhận.
- `load` nhả khóa cũ trước khi upsert (`mau_cong_viec.sinh_ho_so_chung_tu`, liên kết mẫu của `cong_viec`).
- `anonymize` giữ số hiệu tài khoản có chữ hoặc dấu chấm.

Sau sửa: unit ETL 332/332, ETL tích hợp 15/15, API tích hợp 526/526 (một lần chạy chung đỏ ở bước dựng
`customers.int.test.ts`, chạy riêng xanh), `pnpm test`, `typecheck`, `lint`, `format:check` xanh. Không chạy lại e2e
trên máy (dữ liệu giả không đổi).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Chưa chạy trên dữ liệu thật hay ẩn danh từ dữ liệu thật: định dạng `BangViec_CauHinh`, `CH_QuyTrinhDuyet`,
  `NgayGuiKetQua`, cột file lấy theo mã cũ, có thể lệch dữ liệu thật.
- `fake` đổi nên người đang dùng database dev cũ cần nạp lại.

## Phiên kế tiếp nên bắt đầu bằng

Merge PR lát a trước, rồi PR lát b (lát b cherry-pick commit enum của lát a). Sau đó lát b2 hoặc lát c.
