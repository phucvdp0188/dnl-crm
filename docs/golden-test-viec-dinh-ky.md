# Kế hoạch golden test: việc định kỳ, Bảng việc, báo cáo thuế (S7-M2)

Mục tiêu (KE_HOACH mục 4 P7, ADR-005 bước 6): mọi **kỳ, hạn, trạng thái ô và điểm** mà module mới tính ra khớp **chính xác** với hệ cũ trên
cùng đầu vào. Điểm Bảng việc đi vào lương nên sai một điểm cũng là sai. Lệch chỉ được chấp nhận khi nằm trong danh sách "khác có chủ đích"
đã được chủ dự án duyệt.
Quy tắc nguồn: [`legacy-map-viec-dinh-ky.md`](legacy-map-viec-dinh-ky.md). Mô hình dữ liệu: [`adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md`](adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md).
Cùng cách làm với [`golden-test-cong-no.md`](golden-test-cong-no.md); harness dùng lại được phần lớn.

## 1. Số nào được so

| #   | Hàm cũ (nguồn)                                                        | Hàm mới (`@dnl/domain`, tên đề xuất)            | So                                                                                                        |
| --- | --------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| G1  | `Tasks.js:tpl_period_`                                                | `ky_va_han_cua_mau`                             | `ky`, `han` (ngày), có áp dụng tháng này hay không                                                        |
| G2  | `Tasks.js:tpl_match_`                                                 | `mau_ap_dung_cho`                               | khớp / không khớp theo lĩnh vực, loại khách, dịch vụ, danh sách khách chỉ định                            |
| G3  | `Tasks.js:kh_activeServices_`                                         | `dich_vu_dang_hieu_luc`                         | tập `MaDV` hiệu lực tại ngày tham chiếu                                                                   |
| G4  | `Tasks.js:task_plan_` (một tháng, nhiều khách)                        | `lap_ke_hoach_viec_dinh_ky`                     | tập việc dự kiến: khóa `(MaKH, MaMau, Ky)`, `HanHoanThanh`, `NguoiThucHien`, `TieuDe`, lý do bỏ qua       |
| G5  | `BangViec.js:lich_due_`, `lich_pad_`, `lich_holidays_`                | `han_nghia_vu`                                  | hạn sau khi lùi ngày lễ / cuối tuần                                                                       |
| G6  | `TaxData.js:tk_han_`, `tk_rules_`                                     | `han_nop_to_khai`                               | hạn theo loại tờ khai × kỳ (tháng, quý, năm, quyết toán)                                                  |
| G7  | `BangViec.js:bv_hanDuyet_`                                            | `han_duyet`                                     | ngày hạn gửi duyệt / hạn duyệt theo cấu hình (`hanDuyet`, `hanDuyetNgay`, `hanPMKT`)                      |
| G8  | `BangViec.js:bv_taskCell_`, `bv_worst_`, `BV_SEV`                     | `o_cong_viec`, `muc_nang_nhat`                  | trạng thái ô, mức nặng, nhãn hiển thị, ngày hoàn thành dùng để chấm                                       |
| G9  | `BangViec.js:bv_ctCell_`, `bv_hdCell_`, `bv_phiCell_`, `bv_tbCell_`, `bv_qCell_` | `o_chung_tu`, `o_hoa_don`, `o_phi`, `o_thong_bao`, `o_chat_luong` | trạng thái và mức nặng từng loại ô                                 |
| G10 | `BangViec.js:bv_taskUnit_`, `bv_unitOkFail_`                          | `don_vi_kpi`                                    | `ok`, `fail` của từng đơn vị chấm                                                                         |
| G11 | `BangViec.js:bv_compute_`, `bv_score_`                                | `tinh_diem_bang_viec`                           | điểm từng nhóm, trọng số áp dụng, điểm tổng của từng nhân viên từng tháng                                 |
| G12 | `BangViec.js:bv_quality_`, `bv_qIdx_`, `bv_histTasks_`                | `diem_chat_luong`                               | điểm chất lượng, số lần trả lại được tính                                                                 |
| G13 | `BangViec.js:bv_reviewScore_`, `bv_kpi_`                              | `diem_quan_ly`, `kpi_thang`                     | điểm riêng, điểm nhóm, điểm duyệt, điểm KPI cuối                                                          |
| G14 | `BangViec.js:bv_stepsFor_`, `bv_checklistFor_`, `bv_skipTpl_`         | `buoc_cua_viec`, `checklist_cua_viec`           | danh sách bước / mục checklist sinh ra cho một việc                                                       |
| G15 | `BangViec.js:bv_canReview_`, `bv_needReview_`, `bv_reviewer_`         | `ai_duyet_duoc`                                 | có cần duyệt không, ai duyệt được (gồm quy tắc không tự duyệt)                                            |
| G16 | `BangViec.js:pm_cell_`, `pm_dcState_`, `pm_stepQt_`                   | `o_nhap_lieu`, `trang_thai_doi_chieu`           | trạng thái ô nhập liệu, đủ / thiếu tick đối chiếu tài khoản, bước quy trình                               |
| G17 | `BangViec.js:pm_locked_`, `pm_canLock_`, `pm_canUnlock_`, `pm_kyMac_` | `khoa_so`                                       | tháng có bị khóa, được khóa / mở khóa hay không, kỳ mặc định                                              |
| G18 | `Reports.js:bc_rule_`, `bc_needGD_`, `bc_nop_`, `bc_cn_`              | `quy_trinh_bao_cao`                             | 5 cờ quy trình cho một loại báo cáo                                                                       |
| G19 | `Reports.js:bc_afterOK_`, `bc_approver1_`, `bc_actions_`              | `trang_thai_ke_tiep`, `thao_tac_cho_phep`       | trạng thái sau mỗi thao tác, tập thao tác cho phép theo vai trò và trạng thái                             |
| G20 | `Reports.js:bc_checklist_`, `bc_resolve_`                             | `kiem_hoan_tat`, `kiem_yeu_cau_mo`              | chặn / cho phép hoàn tất, mục yêu cầu còn mở                                                              |
| G21 | `Reports.js:BC_VISIBLE_KH`, `Auth.js:sanitize_` phần `bc`             | `bao_cao_khach_thay_duoc`, `an_cot_khach`       | phiếu khách thấy được, tập cột còn lại sau khi ẩn                                                         |
| G22 | `Reports.js:bc_reminders_` (phần quyết định)                          | `chon_moc_nhac_bao_cao`                         | phiếu được nhắc, mốc, người nhận dự kiến (không gửi email thật)                                           |
| G23 | `Workflow.js:wf_onTaskDone_`, `cv_assertUnlocked_`                    | `trang_thai_sau_tick`, `kiem_khoa_so`           | trạng thái việc sau khi tick đủ checklist; chặn sửa khi tháng đã khóa                                     |

Không so: nội dung email và HTML (`bc_sendKH_`, `bc_sendResult_`, `task_dailyDigest_`), file zip (`bc_zip_`), thông báo đẩy, nhật ký.
Những phần đó kiểm bằng test tích hợp ở phiên API, không phải golden.

## 2. Bộ dữ liệu

| Bộ  | Nguồn                                                                                                                                                          | Nằm ở                                                               | Chạy ở                                                                                              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A   | **Vector tay**: ca biên tự bịa cho từng quy tắc (mục 4)                                                                                                        | `docs/input/golden/viec-dinh-ky/a-*.jsonl` (commit)                 | `pnpm test` (CI)                                                                                    |
| B   | **Dữ liệu giả**: `tools/migrate fake --khach 200 --seed 42` mở rộng thêm `CH_MauCongViec`, `CH_LichNam`, `CongViec`, `HoSoChungTu`, `BaoCao`, `BaoCao_LichSu`, `PMKT_*`, `CH_QuyTrinhDuyet`; chạy 12 tháng × 10 nhân viên | `docs/input/golden/viec-dinh-ky/b-*.jsonl` (commit, vì là dữ liệu giả) | `pnpm test` (CI)                                                                                |
| C   | **Ẩn danh từ export thật**: chủ dự án xuất bản sao (mục 5), chạy `extract` → `anonymize`                                                                        | ngoài repo `E:\Home_PC\dnl-data\anon\golden\viec-dinh-ky\`          | máy chủ dự án, `GOLDEN_DIR=… pnpm --filter @dnl/domain test:golden`; không có thư mục thì bỏ qua     |

Bộ C không vào git và không vào CI. Kết quả chạy C chỉ ghi **số lượng** dòng khớp / lệch vào handover, không chép số liệu.

## 3. Harness chạy mã cũ chỉ đọc

Giống `golden-test-cong-no.md` mục 3 (runtime V8, `node:vm`, không `clasp`, không gọi Google), thêm:

1. Thư mục `tools/legacy/golden-viec-dinh-ky/`.
2. Đọc **tại chỗ** từ `LEGACY_DIR` (mặc định `E:\Home_PC\DNL_CRM_v1`), chế độ chỉ đọc: `Config.js`, `Db.js`, `Tasks.js`, `BangViec.js`,
   `Reports.js`, `TaxData.js`, `Workflow.js` (phần `wf_onTaskDone_`, `cv_assertUnlocked_`), `Auth.js` (phần `sanitize_`, `scopeFilterBase_`).
   Ghi `sha256` từng file và `BUILD_` tương ứng vào đầu file vector.
3. Stub thêm so với bộ công nợ:
   - `setting_('BangViec_CauHinh')` nạp từ bộ dữ liệu — **bắt buộc** vì mọi điểm phụ thuộc cấu hình này (bản đồ mục 3.1);
   - `bv_cfg_` không được đọc cache `_MEMO`: xóa cache giữa các kịch bản, nếu không kịch bản sau dùng cấu hình của kịch bản trước;
   - `lich_holidays_` đọc `CH_DanhMuc` nhóm `NgayLe` từ bộ dữ liệu;
   - `nv_list_`, `nv_byUser_` (danh sách nhân viên, nhóm) từ bộ dữ liệu;
   - `tb_push_`, `doc_send_`, `bc_notify_`, `bc_notifyConfirmers_`, `bc_notifyCustomerUsers_`, `file_upload_`, `DriveApp`: ghi lại lời gọi, không làm gì;
   - `withLock_ = fn => fn()`; `__TODAY__` cố định; `TZ=Asia/Ho_Chi_Minh`.
4. Mỗi kịch bản xuất một dòng JSONL
   `{ "id", "mo_ta", "ham", "hom_nay", "cau_hinh", "dau_vao", "ket_qua", "nguon": { "BangViec.js": "… sha256:…" } }`.
   Kịch bản chấm điểm xuất cả **điểm từng nhóm** chứ không chỉ điểm tổng, để lệch chỉ ra đúng nhóm nào sai.
5. **Tự kiểm harness**: với bộ C, gọi `bv_compute_` cho 12 tháng gần nhất và so điểm với `bv_board_` đang lưu / báo cáo KPI đã chốt của hệ cũ
   nếu có; gọi `tpl_period_` cho mọi dòng `CongViec` sinh tự động và so `HanHoanThanh` đang lưu. Ghi tỷ lệ khớp vào handover.
   Lệch cao ở hạn là **dấu hiệu của 🐞 bản đồ 1.2** (hệ cũ cộng tháng từ tháng chạy), không phải harness sai — phân loại theo `Ky` so với tháng tạo dòng.
6. Test phía mới (`packages/domain/src/*.golden.test.ts`): đọc JSONL, ánh xạ nhãn cũ sang enum mới (`'Chờ duyệt'` → `cho_duyet`,
   `'Đã nộp'` → `da_nop`, mức nặng `BV_SEV` → `muc_nang`), gọi hàm mới, so bằng nhau tuyệt đối (số nguyên điểm, chuỗi ngày `yyyy-MM-dd`).

Vector A, B sinh lại bằng `node tools/legacy/golden-viec-dinh-ky/sinh.mjs`; CI chỉ đọc file đã commit, **không** cần thư mục mã cũ.

## 4. Ca biên bắt buộc trong bộ A

- **Kỳ và hạn mẫu việc** (G1): chu kỳ `Tháng`, `Quý`, `Năm`, `1 lần`; `HanNgay` = 20 và = 31 cho tháng 2; `HanCongThang` = 0, 1, 2;
  `HanCongThang` khi sinh đúng tháng và khi sinh bù tháng trước (**ca cho 🐞 1.2, Q2**); mẫu `ThangApDung` lẻ (1,4,7,10) và trống;
  mẫu có `KyLui` (kỳ trước tháng chạy).
- **Áp dụng cho khách** (G2, G3): khách có `chiKhach` và không; dịch vụ hết hạn ngày 15 trong tháng (**ca cho 🐞 1.3, Q3**), hết hạn ngày 01,
  bắt đầu ngày 20; khách `Ngừng`, `Tạm dừng`, `Đã thanh lý`; khách thiếu lĩnh vực; mẫu không điều kiện (áp dụng tất cả).
- **Chống trùng** (G4): đã có việc cùng `(MaKH, MaMau, Ky)` ở trạng thái `Đang làm`, `Hoàn thành`, `Hủy`; việc tạo tay cùng kỳ không có `MaMau`;
  chạy `task_plan_` hai lần liên tiếp (lần hai phải rỗng).
- **Lịch nghĩa vụ và hạn thuế** (G5, G6): hạn 20 rơi Chủ nhật; hạn 30/4 kèm 1/5 (hai ngày lễ liền nhau); 31/01 rơi thứ Bảy; ngày lễ bù
  (nghỉ bù thứ Hai); hạn quyết toán năm 31/03 năm nhuận; tờ khai quý hạn ngày cuối tháng đầu quý sau; loại tờ khai không có quy tắc (trả rỗng);
  kỳ sai định dạng.
- **Ô Bảng việc** (G8, G9): việc chưa tới hạn; đúng hạn hôm nay; quá hạn 1, 5, 30 ngày; hoàn thành trước hạn; hoàn thành sau hạn;
  bị trả lại 1, 5, 6 lần (vượt `traVeToiDa`); không có việc nào (ô rỗng); nhiều việc cùng ô lấy mức nặng nhất; ô chứng từ đủ / thiếu / trễ
  `ngayCT`; ô hóa đơn tháng chưa có dòng; ô phí chờ số liệu; ô thông báo nợ thuế có và không; ô chất lượng chưa có khảo sát.
- **Điểm** (G11, G12, G13): nhân viên không có việc nhóm nào (mẫu số bằng 0 — kiểm cách hệ cũ loại nhóm); nhân viên có đúng một nhóm;
  đủ 8 nhóm; trọng số cấu hình khác mặc định; cấu hình đổi giữa tháng (**ca cho 🐞 3.1, Q11**: cùng dữ liệu, hai cấu hình → hai điểm);
  điểm ngay dưới / trên mốc làm tròn; quản lý có 0 thành viên; quản lý duyệt trễ hạn; `pmktTu` ở giữa dải tháng kiểm tra.
- **Duyệt** (G14, G15, G19, G20): việc không cần duyệt; người thực hiện là chính người duyệt (phải chặn); người duyệt rời nhóm;
  phiếu báo cáo thiếu file khi `file=true`; loại báo cáo **không có dòng cấu hình** (**ca cho 🐞 5.2, Q7**: cờ mặc định cũ so với cờ seed mới);
  trả về rồi gửi lại khi còn mục yêu cầu mở; mọi nhánh `gd × kh × nop × cn` (16 tổ hợp, ít nhất 8 tổ hợp có dữ liệu thật).
- **Nhập liệu, khóa sổ** (G16, G17, G23): tháng đã khóa (chặn sửa); tháng mở; khóa khi còn ô thiếu; mở khóa không lý do (chặn);
  tick đối chiếu thiếu 1 tài khoản; hệ thống TK 133 so với 99; tick đủ rồi bỏ một tick; checklist tick đủ → trạng thái tự đổi;
  checklist bỏ tick sau khi hoàn thành.
- **Khách thấy gì** (G21): phiếu ở từng trạng thái (chỉ 5 trạng thái được thấy); phiếu của khách khác (không thấy); cột nội bộ
  (`NguoiDuyet`, `GhiChuNoiBo`, `SoLanTraLai`) phải bị ẩn — ca này cũng là test bảo mật, không chỉ golden.

## 5. Bộ C: chủ dự án cần xuất (một lần, theo ADR-005 D11)

Bản sao Sheet tải `.xlsx`, đặt `E:\Home_PC\dnl-data\raw\` (Claude không mở). Cần thêm so với pilot và so với bộ công nợ:
`CH_MauCongViec`, `CV_EmailKH`, `CH_LichNam`, `CH_QuyTrinhDuyet`, `CH_HeThongTK`, `CH_MauTK`, `CongViec` (đủ cột `LichSuDuyet`, `SoLanTraLai`,
`DoiChieuTK`), `HoSoChungTu`, `BaoCao`, `BaoCao_LichSu`, `BaoCao_YeuCau`, `PMKT_KhoaSo`, `PMKT_ThongTin`, `NoThue`, `NoBaoHiem`,
`CH_DanhMuc` nhóm `NgayLe`, và **khóa cài đặt `BangViec_CauHinh`** (bắt buộc; thiếu khóa này thì mọi điểm không so được).
Không xuất `BaoCao.KH_Token` (ADR-009: không chuyển) và các khóa bí mật khác (lọc như ADR-005).

Phiên cài đặt mở rộng `anonymize` cho các bảng này: giữ ngày, số lần trả lại, mã mẫu, trạng thái, loại báo cáo; thay tên khách, tên nhân viên,
MST, email, nội dung ghi chú và `HanhDong` phần chữ tự do (**nhưng giữ động từ đầu câu**, vì `bv_quality_` của hệ cũ đếm bằng regex — bản đồ 3.7).

## 6. Khác có chủ đích

Ca nào hệ mới cố ý khác hệ cũ (sửa 🐞 sau khi chủ dự án chốt ở [`s07-m2-ke-hoach.md`](s07-m2-ke-hoach.md)) ghi ở
`docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md`: id vector, giá trị cũ, giá trị mới, quyết định (Qn), ngày duyệt.
Test đọc danh sách này và so với **giá trị mới**. Chỉ chủ dự án thêm dòng vào file này (ghi rõ trong PR).

Dự kiến có mặt trong danh sách (tùy Q chốt): Q2 (hạn cộng từ kỳ), Q7 (cờ quy trình mặc định), Q8 (xác nhận nhập liệu không đóng phiếu phải nộp),
Q9 (enum hành động thay chuỗi), Q11 (cấu hình theo kỳ), Q12 (điểm đã chốt không tính lại).

## 7. Nghiệm thu

1. Bộ A, B: 100% vector khớp (trừ danh sách mục 6). Mỗi nhánh `tpl_period_`, mỗi trạng thái `BV_SEV`, mỗi nhóm điểm, mỗi tổ hợp cờ quy trình
   báo cáo có ít nhất một vector.
2. Bộ C: tự kiểm harness ≥ 99% dòng khớp (phần lệch giải thích được: sửa tay, cấu hình đã đổi, 🐞 1.2); hệ mới khớp harness 100% (trừ mục 6).
3. Điểm Bảng việc: với mọi nhân viên × 12 tháng của bộ C, điểm tổng lệch **0**. Đây là điều kiện chặn của lát a.
4. Sau `load` bộ C vào staging: `verify` mục `viec_dinh_ky` PASS.
5. Chạy song song (trước chuyển hẳn, lát i): hệ mới sinh việc tháng N và chấm điểm tháng N−1 trên dữ liệu đã nạp, so với hệ cũ: lệch 0.
