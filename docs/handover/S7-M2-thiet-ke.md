# S7-M2-thiet-ke – Thiết kế module việc định kỳ, Bảng việc, báo cáo thuế, cổng khách (2026-12-09, model Opus 5)

## Mục tiêu

Chuẩn bị cho module thứ hai của P7 (`Tasks.js`, `BangViec.js`, `Reports.js`, `TaxData.js`, `Portal.js`): bản đồ nghiệp vụ có nguồn `File.js:hàm`,
ADR mô hình dữ liệu, ADR riêng cho cổng khách (bề mặt bảo mật mới), kế hoạch golden test, danh sách quyết định cho chủ dự án, lát cắt cài đặt, rủi ro.
**Chỉ tài liệu**: không sửa `apps`, `packages`, `tools`, không migration, không sửa tài liệu của S7-CN. Chạy song song với các phiên cài đặt S7-CN.

## Đã làm

Nhánh `claude/s07-m2-thiet-ke-c18f7d` cắt từ `origin/main` (`e8c9f35`), PR vào `main` (chủ dự án duyệt và merge).

- `docs/legacy-map-viec-dinh-ky.md`: 7 mục — sinh việc định kỳ (`Tasks.js:task_generate_`, `tpl_period_`, `tpl_match_`, `kh_activeServices_`),
  lịch nghĩa vụ năm (`BangViec.js:lich_*`, `CH_LichNam`, `TaxData.js:tk_han_`), Bảng việc tháng (ô, mức nặng `BV_SEV`, trọng số nhóm, điểm, chất lượng,
  điểm quản lý, duyệt và trả lại), theo dõi nhập liệu PMKT và khóa sổ (`pm_*`, đối chiếu hệ thống tài khoản), báo cáo thuế và duyệt nhiều cấp
  (`Reports.js:bc_*`, `CH_QuyTrinhDuyet`), cổng khách (`Portal.js`, `Auth.js`, link token 14 ngày), và bảng 12 điểm **chưa xác minh** (⚠).
  Ví dụ số tự bịa. 🐞 các chỗ nghi lỗi, đáng chú ý: hạn cộng tháng tính từ **tháng chạy** chứ không từ kỳ; dịch vụ so `DenNgay` với ngày 01;
  ba nguồn hạn song song không đối chiếu; cấu hình Bảng việc không có hiệu lực theo thời gian nên sửa là điểm tháng cũ đổi; điểm KPI không bao giờ
  được chốt; xác nhận việc trên Bảng việc kéo phiếu báo cáo thẳng tới Hoàn tất; loại báo cáo chưa cấu hình thì bật mặc định gần hết các bước;
  `BaoCao.KH_Token` lưu **chuỗi thường**; zip hồ sơ chia sẻ `ANYONE_WITH_LINK`; khóa đăng nhập khách theo username nên khóa được người khác;
  `TK_XEM` cho khách xem mật khẩu tài khoản thuế / chữ ký số; `HanhDong` là chữ tự do mà điểm chất lượng đếm bằng regex.
- `docs/adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md` (**Đề xuất**): `ops.mau_cong_viec`, `ops.lich_nghia_vu`, `ops.ho_so_chung_tu`,
  `ops.bao_cao` + `ops.bao_cao_lich_su` (`hanh_dong` là enum) + `ops.bao_cao_yeu_cau`, `sys.quy_trinh_duyet` (5 cờ NOT NULL, seed tường minh thay cho
  mặc định ngầm), `ops.khoa_so` + nhật ký, `ops.pmkt_thong_tin`, `sys.he_thong_tk`, `sys.mau_tk`, `sys.cau_hinh_bang_viec` (một dòng mỗi lần đổi,
  có `tu_ky`, bất biến theo tháng), `ops.diem_bang_viec` (điểm **đã chốt** theo tháng), `fin.no_thue`, `fin.no_bao_hiem`, `ops.cong_viec_khoan_no`,
  `ops.cong_viec_email_kh`; bổ sung `mau_cong_viec_id`, `bao_cao_id`, `ngay_dau_ky` cho `ops.cong_viec` (ba cột mã dạng chữ đang khai mà chưa có bảng đối ứng);
  hạn tính **từ kỳ**, một nguồn hạn duy nhất; ba bước job mới **tắt mặc định**; chống trùng bằng unique `(khach_hang_id, mau_cong_viec_id, ky)`;
  5 mã quyền mới `BV_DUYET`, `BV_KHOASO`, `BV_MOKHOA`, `BV_XEMNHOM`, `BV_CHOT`; ETL / verify / fake / anonymize; `fin.hoa_don_thang` và `fin.cong_no`
  của ADR-007 chỉ **đọc**; `BaoCao.KH_Token` **không chuyển**.
- `docs/adr/ADR-009-cong-khach.md` (**Đề xuất**): khách vẫn ở `sys.users` với `khach_hang_id` và vai trò `pham_vi='khach_hang'` (không bảng riêng,
  không luồng xác thực riêng), CHECK buộc hai thứ đi cùng nhau; guard **mặc định chặn** khách với `@KhachHangDuocDung()` và mở rộng test `routes-declared`;
  khóa đăng nhập theo **tài khoản + IP**, nhật ký đăng nhập, màn "lần đăng nhập gần đây"; ba lớp chặn dữ liệu (thu hẹp `ScopeService` về đúng
  `khach_hang_id`, 404 theo bản ghi, ẩn cột bằng `an-cot.ts` — khách chỉ thấy kết quả, không thấy quy trình nội bộ); bảng khách làm được gì;
  trang công khai duyệt báo cáo dùng `sys.public_link` (hạn 14 ngày, dùng một lần, rate limit, payload tối thiểu, không upload, không "im lặng là đồng ý");
  bỏ zip `ANYONE_WITH_LINK`, phát file qua URL có hạn; chuyển tài khoản khách bằng `legacy_pbkdf2` + buộc đổi mật khẩu; nhóm contract `/v1/portal/*`;
  đợt này **không** làm cổng khách trên mobile; lát cài đặt bắt buộc chạy `/security-review`.
- `docs/s07-m2-ke-hoach.md`: 22 quyết định Q1–Q22 (lựa chọn, khuyến nghị, cột `Chốt` trống, ★ nên hỏi kế toán, 🔒 quyết định bảo mật);
  lát cắt a, b, b2, c, d, e, f, g, h, i với package sửa, model, effort, phụ thuộc; điều kiện nghiệm thu từng lát; rủi ro; ngoài phạm vi;
  **mục 2.2 "chạm quyền và phạm vi dữ liệu khách"** và **mục 2.3 "song song với S7-CN và chỗ phải chờ"**.
- `docs/golden-test-viec-dinh-ky.md`: 23 nhóm số so (G1–G23), ba bộ dữ liệu A / B / C, harness `node:vm` chạy mã cũ **chỉ đọc** (không `clasp`,
  không gọi Google), ca biên bắt buộc, danh sách "khác có chủ đích", nghiệm thu (điểm Bảng việc phải lệch 0).
- `docs/legacy-map.md`: dòng 9, 10 và mục cổng khách trỏ sang bản đồ mới (chỉ thêm tham chiếu).

Nguồn đã đọc (chỉ đọc, không chạy `clasp`, không mở dữ liệu khách thật): `Tasks.js`, `BangViec.js` (toàn bộ 1371 dòng), `Reports.js`,
`TaxData.js:1-260`, `Portal.js`, `Auth.js:100-310`, `Config.js` (SCHEMA các bảng liên quan, `PERMISSIONS`, `TABLE_ACL`), `Workflow.js` phần
`wf_onTaskDone_`, `cv_assertUnlocked_`. Trong repo: `apps/api/src/db/schema/ops.ts`, `sys.ts`, `apps/api/src/sales/public-link.ts`,
`packages/domain/src/phan-quyen.ts` và danh sách export của `@dnl/domain`.

## Chưa làm / để lại (lý do)

- Không viết mã, không sinh vector golden: thuộc lát a, b (`s07-m2-ke-hoach.md` mục 2).
- Chưa đọc `AppBangViec.html`, `AppPortal.html`, `Web.js` ngoài mức tra tham chiếu: giao diện cũ không quyết định mô hình dữ liệu; lát g, h sẽ xem.
- `Kpi.js`, `Manage.js` (dùng điểm Bảng việc để tính lương): chỉ ghi ở "ngoài phạm vi", thuộc P7 mục 5.
- 12 điểm ⚠ ở bản đồ mục 7 chưa xác minh được từ mã — cần chủ dự án xuất cài đặt `BangViec_CauHinh`, `CH_QuyTrinhDuyet`, `CH_LichNam`.
- Chưa biết hiện có bao nhiêu khách thật đang dùng cổng khách; con số này quyết định Q15 (làm đủ cổng khách hay chỉ link công khai).

## Quyết định phát sinh

- ADR-008 và ADR-009 ở trạng thái **Đề xuất**. Q1–Q22 chờ chủ dự án chốt. Lát a và b chỉ nên bắt đầu khi Q1–Q14 đã chốt và ADR-008 được duyệt;
  lát f chỉ nên bắt đầu khi Q15–Q20 đã chốt và ADR-009 được duyệt.
- Tách cổng khách thành ADR riêng (ADR-009) thay vì một mục của ADR-008: nó là bề mặt bảo mật mới, cần review và vòng duyệt riêng.
- Hai chỗ cố ý khác hệ cũ mà vẫn giữ số liệu hiện có: cấu hình Bảng việc có `tu_ky` (Q11) và seed tường minh cho `sys.quy_trinh_duyet` (Q7).

## Cách kiểm tra

```powershell
pnpm format:check
```

```powershell
git diff origin/main --stat
```

Mong đợi: format xanh; diff chỉ có file dưới `docs/`.

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

1. Chốt Q1–Q22. ★ nên hỏi kế toán hoặc trưởng nhóm: Q3 (`DenNgay` so ngày 01), Q4 (nguồn hạn chuẩn), Q7 (mặc định quy trình duyệt),
   Q8 (xác nhận nhập liệu đóng phiếu báo cáo), Q11 (cấu hình theo kỳ), Q15 và Q17 (cổng khách, mật khẩu tài khoản thuế).
2. Xuất **cài đặt `BangViec_CauHinh`** (bắt buộc trước lát a: thiếu nó thì không so được điểm nào) và các bảng `CH_MauCongViec`, `CH_LichNam`,
   `CH_QuyTrinhDuyet`, `CH_HeThongTK`, `CH_MauTK` (D11 đã cho phép xuất cấu hình).
3. Rủi ro lớn nhất khi chạy song song: hai hệ cùng sinh việc định kỳ, cùng nhắc báo cáo, cùng gửi email. Thiết kế để cả ba bước job **tắt mặc định**.
4. Rủi ro thứ hai: điểm KPI mới khác hệ cũ ảnh hưởng lương. Golden yêu cầu lệch 0 cho mọi nhân viên × 12 tháng; cần chạy song song một tháng
   và công bố bảng so sánh trước khi dùng số mới.
5. Nghi lỗi hệ cũ quan trọng: `BaoCao.KH_Token` lưu chuỗi thường và zip hồ sơ chia sẻ công khai (xử lý ở ADR-009); khóa đăng nhập khách
   theo username nên khóa được người khác; loại báo cáo chưa cấu hình thì bật gần hết các bước duyệt.
6. Phụ thuộc chéo với S7-CN (chi tiết ở `s07-m2-ke-hoach.md` mục 2.3): lát a chờ PR #30 merge (cùng `packages/domain`), lát b chờ PR #29 merge
   (`fin.hoa_don_thang`, `fin.cong_no`); `packages/contracts` và `apps/web` mỗi lúc một phiên.

## Phiên kế tiếp nên bắt đầu bằng

Sau khi chốt Q1–Q14 và duyệt ADR-008, và sau khi PR #29, PR #30 đã merge: mở **S7-M2-a** (domain + harness + vector bộ A; Opus 5.5 high;
chỉ `packages/domain`, `tools/legacy`, `docs/input/golden/viec-dinh-ky`) và **S7-M2-b** (schema + ETL; Opus 5.5 high; `apps/api/src/db`, `tools/migrate`).
Prompt theo mẫu `KE_HOACH` 7.4 "S7-x", đọc thêm bốn tài liệu của phiên này. Cổng khách (lát f) chỉ mở sau khi Q15–Q20 chốt và ADR-009 được duyệt.
