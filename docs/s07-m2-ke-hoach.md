# S7-M2: quyết định cần chốt, lát cắt cài đặt, rủi ro

Module 2 của P7 (`KE_HOACH_DNL_CRM.md` mục 4, dòng P7): **việc định kỳ + Bảng việc tháng + báo cáo thuế + cổng khách**.

Đi kèm [`legacy-map-viec-dinh-ky.md`](legacy-map-viec-dinh-ky.md) (quy tắc cũ),
[`adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md`](adr/ADR-008-viec-dinh-ky-bang-viec-bao-cao-thue.md) (mô hình dữ liệu),
[`adr/ADR-009-cong-khach.md`](adr/ADR-009-cong-khach.md) (cổng khách),
[`golden-test-viec-dinh-ky.md`](golden-test-viec-dinh-ky.md) (so số).
Trạng thái: **chờ chủ dự án chốt mục 1**. Cách chốt như `input/decisions.md`: ghi `Duyệt`, `Sửa: …` hoặc `Từ chối` vào cột cuối.

## 1. Quyết định chủ dự án cần chốt

Nguyên tắc chung của khuyến nghị: **giữ hành vi cũ** khi đổi sẽ làm lệch số liệu mà nhân viên và khách đã quen (đặc biệt điểm KPI dùng tính lương);
**sửa** khi hành vi cũ là lỗi rõ, là rủi ro bảo mật, hoặc chỉ ảnh hưởng nội bộ — và mỗi chỗ sửa thành một dòng "khác có chủ đích" trong golden test.
Q có ★ nên hỏi người làm kế toán hoặc trưởng nhóm trước khi chốt; Q có 🔒 là quyết định bảo mật.

### 1.1 Việc định kỳ và hạn

| #   | Quyết định                                                                                            | Lựa chọn                                                                                                                       | Khuyến nghị                                                                                                                                                 | Chốt |
| --- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Q1  | Sinh việc định kỳ tự động trên hệ mới                                                                 | (a) bật như hệ cũ (mỗi sáng, tự bù); (b) bật nhưng **tắt bằng cài đặt** tới khi chuyển hẳn module; (c) chỉ chạy tay              | **(b)**. Hai hệ cùng sinh việc trong thời gian chạy song song là rủi ro lớn nhất của module này (giống Q11 của S7-CN).                                        | **(b)** |
| Q2  | Cộng tháng để tính hạn (🐞 bản đồ 1.2: hệ cũ cộng từ **tháng chạy**)                                   | (a) giữ nguyên; (b) **sửa**: luôn cộng từ kỳ                                                                                    | **(b)**. Chạy đúng lịch thì hai cách trùng nhau; chỉ lệch khi sinh bù hoặc chạy tay, mà lúc đó hệ cũ cho hạn sai. Một dòng "khác có chủ đích".               | **(b)** |
| Q3  | `DenNgay` của dịch vụ khách so với ngày 01 của tháng (🐞 bản đồ 1.3) ★                                 | (a) giữ: dịch vụ kết thúc giữa tháng vẫn tính cả tháng; (b) so đúng ngày                                                        | **(a)**. Đây nhiều khả năng là cố ý (tính trọn tháng, khớp cách lập phí) và đổi sẽ lệch cả sinh việc lẫn công nợ. Ghi rõ thành quy tắc trong tài liệu.        | **(a)** |
| Q4  | Nguồn hạn chuẩn khi mẫu việc, lịch nghĩa vụ năm và `tk_han_` lệch nhau (🐞 bản đồ 2.2) ★                | (a) mẫu việc là nguồn duy nhất, lịch chỉ tra cứu (như hệ cũ); (b) lịch là nguồn, mẫu việc lấy hạn từ lịch; (c) (a) + **cảnh báo** khi lệch | **(c)**. Giữ số như cũ nhưng màn cài đặt mẫu việc hiện cảnh báo khi hạn lệch dòng lịch đã gắn, để kế toán tự sửa.                                     | **(c)** |
| Q5  | Khóa chống trùng khi sinh việc có tính việc đã `Hủy` và việc lưu trữ không                             | (a) có, như hệ cũ (không sinh lại việc đã hủy); (b) không                                                                       | **(a)**, thành ràng buộc unique thật trên `(khach_hang_id, mau_cong_viec_id, ky)`.                                                                           | **(a)** |
| Q6  | Việc nhập liệu PMKT: đầu việc chỉ áp dụng một số khách (`chiKhach`) và tháng bắt đầu (`pmktTu`)        | (a) chuyển nguyên hai cơ chế; (b) bỏ `chiKhach`, dùng điều kiện lĩnh vực/dịch vụ                                                | **(a)**: không biết trước danh sách khách đã chọn tay (⚠), bỏ sẽ sinh việc cho khách không nên có.                                                           | **(a)** |

### 1.2 Báo cáo thuế

| #   | Quyết định                                                                                                    | Lựa chọn                                                                                                           | Khuyến nghị                                                                                                                                                       | Chốt |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Q7  | Loại báo cáo **chưa có dòng `CH_QuyTrinhDuyet`** đang mặc định bật hết (khách duyệt + nộp CQ + chờ chấp nhận + bắt buộc file) (🐞 bản đồ 5.2) ★ | (a) giữ mặc định ngầm; (b) **ETL sinh dòng cấu hình tường minh** cho mọi loại đang có dữ liệu, mặc định mới của hệ là chỉ "Trưởng nhóm duyệt" | **(b)**. Số không đổi với dữ liệu hiện có, nhưng loại báo cáo mới thêm sau này sẽ không tự bật cả bốn bước. Cần chủ dự án xem danh sách loại trước khi chạy ETL. | **(b)** |
| Q8  | Xác nhận việc nhập liệu trên Bảng việc đang kéo phiếu báo cáo thẳng tới `Hoàn tất`, bỏ qua luồng duyệt (🐞 bản đồ 3.6) ★ | (a) giữ; (b) chỉ cho phép khi loại báo cáo đó không cần nộp cơ quan / không cần khách duyệt; (c) bỏ hẳn, hai luồng tách nhau | **(b)**. Hệ cũ có hai luồng chồng nhau trên một phiếu; (b) chặn ca "phiếu phải nộp cơ quan mà bị đóng qua Bảng việc" mà vẫn giữ tiện lợi cho việc nhập liệu. | **(b)** |
| Q9  | Hành động trong lịch sử báo cáo đang là **chuỗi tiếng Việt**, điểm chất lượng đếm bằng regex (🐞 bản đồ 3.7)   | (a) giữ chuỗi; (b) đổi sang enum, ETL ánh xạ                                                                       | **(b)**. Đếm bằng regex là nguồn sai điểm KPI âm thầm.                                                                                                            | **(b)** |
| Q10 | Nhắc báo cáo tự động (`bc_reminders_`) và email tổng hợp việc (`task_dailyDigest_`) trên hệ mới               | (a) bật; (b) tắt bằng cài đặt tới khi chuyển hẳn; (c) chỉ thông báo trong app, không email                          | **(b)**, và trên staging chỉ gửi vào hộp thư giả (ADR-002). Thông báo trong app bật được ngay vì không ra ngoài.                                                   | **(b)** |

### 1.3 Bảng việc tháng và KPI

| #   | Quyết định                                                                                                      | Lựa chọn                                                                                                      | Khuyến nghị                                                                                                                                                      | Chốt |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Q11 | Cấu hình Bảng việc đang là một chuỗi JSON không có hiệu lực theo thời gian, sửa là điểm tháng cũ đổi (🐞 bản đồ 3.1) ★ | (a) giữ; (b) **bảng cấu hình có `tu_ky`** (ADR-008 mục 3.6)                                                | **(b)**. Điểm này dùng để tính lương nên phải tái lập được.                                                                                                      | **(b)** |
| Q12 | Điểm Bảng việc theo tháng                                                                                       | (a) luôn tính lại khi đọc như hệ cũ; (b) tính lại khi chưa chốt, **chốt theo tháng** rồi thì đọc bản chốt       | **(b)**. Bản chốt là số đi vào lương; trước khi chốt vẫn thấy số động như cũ.                                                                                     | **(b)** |
| Q13 | Thao tác hệ cũ viết cứng vai trò (duyệt nhập liệu, khóa sổ, mở khóa, xem bảng nhóm) — ADR-004 không cho viết cứng | (a) thêm 5 mã quyền `BV_DUYET`, `BV_KHOASO`, `BV_MOKHOA`, `BV_XEMNHOM`, `BV_CHOT`; (b) tạm dùng mã sẵn có      | **(a)**, mặc định đúng như hệ cũ. Cần sửa `phan-quyen.ts`, seed, test vai trò — **cùng chỗ với Q13 của S7-CN**, phải làm tuần tự (mục 2.3).                        | **(a)** |
| Q14 | Trọng số nhóm và cách bỏ nhóm không có dữ liệu khỏi mẫu số                                                       | (a) giữ nguyên công thức cũ; (b) nhóm không có dữ liệu tính 100 điểm                                           | **(a)**. Golden test phải khớp điểm từng nhân viên từng tháng.                                                                                                    | **(a)** |

### 1.4 Cổng khách (🔒)

| #   | Quyết định                                                                      | Lựa chọn                                                                                                                | Khuyến nghị                                                                                                                                                                 | Chốt |
| --- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Q15 | **Có làm cổng khách trong đợt này không** 🔒 ★                                   | (a) làm đủ (lát f); (b) chỉ làm phần khách duyệt báo cáo qua **link công khai** (không có đăng nhập của khách); (c) hoãn sang đợt sau | **(b) trước, (a) sau khi có số liệu quy mô**. Link công khai đã có tiền lệ an toàn (`public-quotes.ts`); đăng nhập của khách là bề mặt mới, nên làm thành lát riêng có `/security-review`. ⚠ Cần biết hiện có bao nhiêu khách thật đang đăng nhập. | **(b trước; a sau)** |
| Q16 | Đăng nhập của khách 🔒                                                           | (a) username + mật khẩu như cũ; (b) OTP qua email/Zalo; (c) (a) + OTP khi thiết bị mới                                   | **(a) ở lát đầu**, cộng khóa tạm theo tài khoản **và IP**, nhật ký đăng nhập, màn "lần đăng nhập gần đây"; nền sẵn cho (c). Zalo chờ adapter (P7 mục 3).                      | **(a)** |
| Q17 | Khách xem mật khẩu tài khoản thuế / chữ ký số của mình (`TK_XEM`, 🐞 bản đồ 6.4) 🔒 ★ | (a) giữ như hệ cũ; (b) **không cho xem**, chỉ hiện tên đăng nhập; (c) cho xem nhưng ghi nhật ký mỗi lần và mã hóa bằng khóa trong secret manager (D12) | **(b)**. Nếu nghiệp vụ thực sự cần thì (c), và phải chốt D12 trước.                                                                                         | **(b)** |
| Q18 | Khách tự tải chứng từ lên 🔒                                                     | (a) bật như hệ cũ; (b) tắt, nhân viên nhận qua email/Zalo rồi tải lên                                                   | **(a)** với danh sách trắng phần mở rộng, giới hạn kích thước, tên file chuẩn hóa, không ghi đè bản cũ.                                                                       | **(a)** |
| Q19 | Khách hàng ngừng hợp tác                                                        | (a) giữ như hệ cũ (vẫn xem được lịch sử); (b) khóa tài khoản; (c) **chỉ đọc**                                            | **(c)**: giữ quyền xem lịch sử của khách nhưng không cho ghi (duyệt, upload).                                                                                               | **(c)** |
| Q20 | File gửi khách 🔒                                                                | (a) giữ zip chia sẻ `ANYONE_WITH_LINK` như hệ cũ; (b) phát file qua endpoint có kiểm quyền / URL có hạn                  | **(b)**. (a) là một trong các rủi ro đã ghi ở `legacy-map.md`.                                                                                                               | **(b)** |

### 1.5 Phạm vi module

| #   | Quyết định                                                                                                  | Lựa chọn                                                                               | Khuyến nghị                                                                                                                      | Chốt |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---- |
| Q21 | Nợ thuế / nợ bảo hiểm (`NoThue`, `NoBaoHiem`)                                                               | (a) làm cả màn nhập liệu trong module này; (b) **chỉ chuyển dữ liệu + đọc** cho ô "Thông báo nợ", màn nhập ở P7 mục 6 | **(b)**. Nhập XML tờ khai, C12-TS, bảng kê hóa đơn là một module riêng của P7.                                           | **(b)** |
| Q22 | Hệ thống tài khoản kế toán + đối chiếu tài khoản khi gửi duyệt (`pm_*` v3.16.23)                             | (a) làm trong module này; (b) để đợt sau, lát đầu chỉ có checklist 14 bước              | **(a)** cho phần dữ liệu (danh mục TK, khai báo của khách, tick đối chiếu) vì nó gắn chặt với gửi duyệt; màn cài đặt danh mục TK làm sau nếu hết thời gian. | **(a)** |

## 2. Lát cắt cài đặt

Theo `KE_HOACH` 7.3 (S7-khác: Sonnet 5.5 medium, Opus review riêng phần tích hợp; phần nào chạm tiền hoặc bảo mật dùng Opus) và 7.6
(mỗi phiên bắt đầu khi PR phụ thuộc đã merge; hai phiên không sửa cùng một package).

### 2.1 Các lát

| Lát | Nội dung                                                                                                                                                                                                                                                      | Package sửa                                                              | Model, effort            | Phụ thuộc                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------ | ---------------------------------------------------------------- |
| a   | **Domain + golden**: `viec-dinh-ky.ts` (kỳ, hạn, điều kiện áp dụng, chống trùng), `lich-nghia-vu.ts` (`lich_due_`, `tk_han_`), `bang-viec.ts` (ô, mức nặng, đơn vị KPI, điểm, chất lượng, điểm quản lý), `bao-cao-thue.ts` (quy trình, bước kế tiếp, checklist xác nhận, lọc khách thấy được), `khoa-so.ts`; mã quyền mới (Q13); harness `tools/legacy/golden-viec-dinh-ky`; vector bộ A | `packages/domain`, `tools/legacy`, `docs/input/golden/viec-dinh-ky`      | Opus 5.5, high           | PR này merge; Q1–Q14 chốt; **sau khi S7-CN lát a (PR #30) merge** (cùng `packages/domain`)    |
| b   | **Schema + ETL**: bảng ADR-008 (trừ `fin.hoa_don_thang`, `fin.cong_no`, `fin.no_thue` nếu S7-CN đã tạo), migration, `fake` mở rộng, `anonymize` (văn bản tự do), `transform`, `load`, `verify` mục `viec_dinh_ky`; cập nhật `migration-mapping.md`           | `apps/api/src/db`, `apps/api/drizzle`, `tools/migrate`, docs             | Opus 5.5, high           | ADR-008 duyệt; **sau khi S7-CN lát b (PR #29) merge**            |
| b2  | Vector bộ B từ dữ liệu giả của b; bộ C chạy trên máy chủ dự án                                                                                                                                                                                                 | `docs/input/golden/viec-dinh-ky`, `packages/domain` (chỉ test)           | Sonnet 5.5, high         | a, b merge; chủ dự án xuất bộ C                                  |
| c   | **API việc định kỳ + lịch**: `/v1` mẫu việc, lịch nghĩa vụ, xem trước và chạy sinh việc, chứng từ theo kỳ; bước `sinh_viec_dinh_ky` trong `jobs:daily` (tắt mặc định); seed quyền mới                                                                            | `apps/api`, `packages/contracts` (phiên API duy nhất sửa contracts)      | Sonnet 5.5, high (review Opus) | a, b merge                                                   |
| d   | **API Bảng việc + khóa sổ**: ma trận theo tháng, tab nhóm / toàn công ty, gửi duyệt – xác nhận – trả lại, tick đối chiếu tài khoản, khóa / mở khóa, chốt điểm tháng                                                                                             | `apps/api`, `packages/contracts`                                        | Opus 5.5, high           | c merge (cùng package contracts nên tuần tự sau c)               |
| e   | **API báo cáo thuế**: luồng duyệt nhiều cấp, trả về + yêu cầu bổ sung, gửi khách duyệt (link công khai qua `sys.public_link`), nộp cơ quan, kết quả, xác nhận, gửi kết quả; bước `nhac_bao_cao` trong job (tắt mặc định)                                        | `apps/api`, `packages/contracts`                                        | Opus 5.5, high           | c merge; **không chạy cùng lúc với d** (cùng `contracts`)        |
| f   | **Cổng khách** (ADR-009): guard khách, `/v1/portal/*`, trang công khai duyệt báo cáo, upload chứng từ, phát file có kiểm quyền, nhật ký đăng nhập, rate limit theo IP                                                                                            | `apps/api`, `packages/contracts`, `packages/domain` (`an-cot.ts`)        | Opus 5.5, xhigh + `/security-review` | e merge; Q15–Q20 chốt                                 |
| g   | **Web**: Bảng việc tháng (ma trận, ô, modal duyệt), Báo cáo & phê duyệt, Lịch nghĩa vụ năm, Theo dõi nhập liệu & khóa sổ, cài đặt Bảng việc                                                                                                                     | `apps/web`                                                              | Sonnet 5.5, medium       | d, e merge (hoặc mock từ contract). **Một phiên web một lúc**    |
| h   | **Web cổng khách**: layout riêng, menu theo dịch vụ, duyệt báo cáo, tải chứng từ, trang công khai                                                                                                                                                               | `apps/web`                                                              | Sonnet 5.5, medium       | f merge, g không còn PR mở                                       |
| i   | **Chạy song song và chuyển hẳn module** (ADR-005 mục 4): bộ C, `verify`, so tháng N, diễn tập rollback, bật job                                                                                                                                                 | `tools/migrate`, docs, runbook                                          | Opus 5.5, high           | a–h xong, pilot đồng ý                                           |

Đường găng: chốt quyết định → (a sau PR #30 ∥ b sau PR #29) → c → d → e → f → (g ∥ h) → i.
Trạng thái S7-CN khi viết tài liệu này (09/12/2026): lát a xong (PR #30, chờ duyệt), lát b xong (PR #29, chờ duyệt); lát c–f chưa bắt đầu.
Ước lượng thô: a 1 tuần, b 1 tuần, c 1 tuần, d 1 tuần, e 1 tuần, f 1 tuần, g 1,5 tuần, h 0,5 tuần, i 2–4 tuần lịch.
Nếu Q15 chốt (b) thì f và h gộp thành một lát nhỏ (chỉ link công khai), tiết kiệm ~1,5 tuần.

Mobile: không mở rộng cho module này (v1 chỉ nhân viên; Bảng việc trên mobile là tùy chọn sau lát g, Sonnet medium).

### 2.2 Chạm quyền và phạm vi dữ liệu khách

Những phần dưới đây **phải** được review riêng (Opus) và chạy `/security-review`; không gộp vào lát khác để "tiện":

| Phần                                                                   | Lát | Vì sao                                                                                   |
| ---------------------------------------------------------------------- | --- | ---------------------------------------------------------------------------------------- |
| 5 mã quyền mới và seed ma trận (Q13)                                   | a   | Sửa `phan-quyen.ts` dùng chung; đụng test vai trò S6d và cả Q13 của S7-CN                |
| Quy tắc "không tự duyệt", "người nộp không tự xác nhận"                | a   | Kiểm soát nội bộ; phải là hàm thuần có test, không nằm trong controller                  |
| Cột ẩn với khách (`an-cot.ts`) cho `bao_cao`, `cong_viec`, `ho_so_chung_tu` | a, f | Khách thấy quy trình nội bộ là rò dữ liệu                                            |
| `ScopeService` nhánh actor khách (`nv`, `da`, `ch`, `lh` → rỗng)        | f   | Một nhánh thiếu = khách thấy dữ liệu khách khác                                          |
| Guard "mặc định chặn khách" + test `routes-declared` mở rộng           | f   | Hệ cũ chặn bằng `if` rải rác; đây là chỗ sửa gốc                                         |
| Link công khai duyệt báo cáo (`sys.public_link`, rate limit, dùng một lần) | e   | Bề mặt không đăng nhập                                                                   |
| Phát và nhận file của khách (Q18, Q20)                                 | f   | Bỏ zip chia sẻ công khai của hệ cũ; kiểm phần mở rộng, kích thước, tên file              |
| Nhật ký: `sys.audit_log` cho mọi ghi của khách + lần đăng nhập         | f   | Hệ cũ không có                                                                            |

### 2.3 Song song với S7-CN và chỗ phải chờ

| Quan hệ                                                                                                   | Kết luận                                                                                                                      |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `fin.hoa_don_thang`, `fin.cong_no`, `fin.no_thue` (ADR-007, S7-CN lát b – PR #29)                         | **Phải chờ merge**. Ô "Hóa đơn tháng" và "Phí dịch vụ" của Bảng việc đọc hai bảng đầu; lát b của module này không tạo lại     |
| `packages/domain` – S7-CN lát a (PR #30) cũng sửa package này                                             | **Chờ PR #30 merge rồi rebase**. Hai lát a sửa cùng package, dù khác file: theo CLAUDE.md, hai phiên không sửa cùng một package |
| `phan-quyen.ts` – Q13 của S7-CN (`CN_GIAMTRU`, `CN_DUYET`) và Q13 của module này (5 mã `BV_*`)            | **Tuần tự**, lát nào sau thì rebase và cộng mã của lát trước; test vai trò đọc từ `MA_TRAN_MAC_DINH` nên tự cập nhật           |
| `packages/contracts`                                                                                      | **Tuần tự tuyệt đối** (chỉ một phiên API sửa contracts): c → d → e → f, và không trùng với lát c, e của S7-CN                 |
| `apps/web`                                                                                                | **Tuần tự**: lát g, h chỉ bắt đầu khi không còn phiên web nào mở PR chưa merge (gồm lát d, e của S7-CN)                       |
| `ky.ts` (`KyThu` do ADR-007 thêm)                                                                         | Module này **dùng lại** bản của PR #30; nếu PR #30 chưa có thì lát a của module này tự thêm `KyThu` và S7-CN rebase            |
| `tools/legacy` harness                                                                                    | **Song song được**: hai thư mục con khác nhau (`golden-cong-no`, `golden-viec-dinh-ky`), nhưng cùng package → vẫn tuần tự      |
| Thiết kế (ADR, bản đồ, kế hoạch, golden spec)                                                             | **Song song hoàn toàn** – chỉ tài liệu, như phiên này đã làm                                                                   |
| `fin.cong_no` cho tab công nợ của cổng khách                                                              | Lát f **chờ** S7-CN lát c (API công nợ) nếu muốn hiện công nợ; không thì cổng khách bỏ tab đó ở lát đầu                       |

Việc có thể làm **ngay, không chờ gì**: lát a phần `lich-nghia-vu.ts` và `bao-cao-thue.ts` (không chạm `fin.*`), và bộ vector golden bộ A.

## 3. Điều kiện nghiệm thu

| Lát | Xong khi                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a   | Bộ A 100% khớp (trừ "khác có chủ đích" đã duyệt); mỗi nhánh `tpl_period_`, `lich_due_`, `tk_han_`, mỗi trạng thái ô `BV_SEV`, mỗi thành phần điểm có vector; coverage domain mới ≥ 90%; `pnpm test`, `typecheck`, `lint` xanh; handover                 |
| b   | Migration sinh khớp schema (CI); `fake` sinh đủ bảng mới; `load` chạy lại không đổi gì; `verify` PASS trên bộ giả (số việc theo kỳ × mẫu, FK việc ↔ phiếu hai chiều, số tháng khóa sổ, ánh xạ enum hành động); `migration-mapping.md` cập nhật         |
| b2  | Bộ B 100% khớp; bộ C: tự kiểm harness ≥ 99%, hệ mới khớp harness 100% (trừ danh sách đã duyệt); chỉ ghi số đếm vào handover                                                                                                                             |
| c   | Mọi route khai báo quyền (`routes-declared`); test tích hợp: sinh việc chạy hai lần không tạo thêm dòng, xem trước khớp kết quả chạy thật, chạy chọn lọc theo mẫu/khách/NV, phạm vi 404/403 như S4a; client sinh khớp                                    |
| d   | Test tích hợp: gửi duyệt thiếu checklist bị chặn, thiếu tick đối chiếu TK bị chặn, không tự duyệt việc mình, trả lại bỏ tick đúng bước, khóa sổ chặn sửa, mở khóa bắt lý do và đưa việc về `Đang làm`, chốt điểm tháng rồi sửa dữ liệu thì điểm không đổi |
| e   | Test tích hợp: mỗi nhánh quy trình (có/không GĐ, có/không khách, có/không nộp CQ, có/không chờ chấp nhận) đi đúng trạng thái; trả về bắt mục bổ sung; gửi lại chặn khi còn mục mở; link công khai hết hạn và dùng lại bị từ chối                        |
| f   | `/security-review` không còn phát hiện mức cao; test: actor khách gọi endpoint nội bộ → 403, đọc bản ghi khách khác → 404, thấy đúng tập cột, upload sai loại file bị chặn, rate limit có tác dụng; nhật ký đăng nhập ghi đủ                            |
| g   | e2e Playwright: sinh việc (xem trước → chạy) → nhập chứng từ → gửi duyệt → quản lý xác nhận / trả lại → khóa sổ, theo vai trò NV, TN, QL; lịch nghĩa vụ hiện đúng hạn đã lùi ngày lễ; a11y không lỗi serious                                            |
| h   | e2e: khách đăng nhập → thấy đúng dữ liệu của mình → duyệt báo cáo → tải chứng từ lên; trang công khai duyệt được bằng link và từ chối link hết hạn                                                                                                      |
| i   | Golden bộ C PASS; hệ mới sinh việc tháng N khớp hệ cũ (số việc, hạn, người thực hiện); điểm Bảng việc tháng N khớp; `verify` PASS sau chuyển hẳn; rollback đã diễn tập; chủ dự án ký                                                                     |

## 4. Rủi ro

| Rủi ro                                                                                               | Giảm thiểu                                                                                                                              |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Hai hệ cùng sinh việc định kỳ hoặc cùng gửi email cho nhân viên / khách khi chạy song song            | Job sinh việc, nhắc báo cáo, email tổng hợp **tắt mặc định** (Q1, Q10); staging chỉ hộp thư giả; bật ở bước chuyển hẳn (lát i)           |
| Điểm KPI mới khác hệ cũ → ảnh hưởng lương, nhân viên phản ứng                                        | Golden so điểm từng người từng tháng (G9–G12); chạy song song một tháng, công bố bảng so sánh trước khi dùng số mới để trả lương        |
| Cấu hình thật `BangViec_CauHinh` khác giả định (⚠ bản đồ mục 7.1)                                    | Chủ dự án xuất cài đặt này **trước lát a**; vector bộ A thêm ca theo cấu hình thật                                                      |
| Cổng khách là bề mặt mới: rò dữ liệu khách sang khách khác                                           | Guard mặc định chặn + `ScopeService` nhánh khách + cột ẩn, cả ba có test; lát f riêng, Opus xhigh, `/security-review`; Q15 cho phép hoãn |
| Mật khẩu tài khoản thuế / CKS của khách đi qua cổng khách (Q17)                                       | Mặc định không cho xem; nếu giữ thì phải chốt D12 trước và ghi nhật ký mỗi lần xem                                                      |
| Khách tải lên file độc hại hoặc quá lớn (Q18)                                                        | Danh sách trắng phần mở rộng, giới hạn kích thước, tên file chuẩn hóa, không bao giờ phát theo đường dẫn client truyền                   |
| Sửa 🐞 làm số khác hệ cũ (hạn tính từ kỳ, mặc định quy trình duyệt, enum hành động)                  | Mỗi sửa là một Q có chốt và một dòng "khác có chủ đích"; thông báo trước cho kế toán                                                     |
| Hai phiên cùng sửa `packages/domain`, `packages/contracts`, `apps/web` với S7-CN                     | Bảng phụ thuộc mục 2.3; mỗi lát chỉ bắt đầu khi PR của lát chặn đã merge                                                                |
| `CH_QuyTrinhDuyet` thật thiếu nhiều loại → ETL sinh cấu hình sai (Q7)                                | Chủ dự án xem danh sách `loai_bc` × cấu hình do `transform` in ra trước khi `load`                                                      |
| Lịch nghĩa vụ năm chưa được rà soát căn cứ pháp lý (cột `NgayRaSoat` trống)                          | Chuyển nguyên cột rà soát, màn hình hiện rõ "chưa rà"; không dùng lịch làm nguồn hạn (Q4)                                               |
| Khối lượng ô Bảng việc lớn (khách × cột × tháng) làm API chậm                                        | Gom dữ liệu một lần như `bv_ctx_` (một truy vấn mỗi bảng theo tháng), đo trên bộ giả 200 khách; chốt điểm tháng để không tính lại        |

## 5. Ngoài phạm vi module này

- Nhập dữ liệu từ file: XML tờ khai (`TaxData.js:tk_parse_`), bảng kê hóa đơn GDT (`hd_import_`), thông báo C12-TS (`nb_c12Save_`),
  tra cứu MST — thuộc P7 mục 6 (Q21). Module này chỉ **chuyển dữ liệu và đọc** `NoThue`, `NoBaoHiem`.
- KPI và lương 3P (`Kpi.js`, `Manage.js`, `L3P_*`): module này chỉ ghi **bản chốt điểm Bảng việc**; cách dùng điểm đó để tính lương thuộc P7 mục 5.
- Đề xuất nội bộ, bàn giao, chứng từ in (`Workflow.js:dx_*`, `Handover.js`, `Docs.js`): P7 mục 4.
- Zalo OA / ZNS cho gửi khách duyệt báo cáo và nhắc việc: chờ Zalo adapter (P7 mục 3); lát đầu chỉ email + thông báo trong app.
- Trao đổi (`kh-chat`, bảng `TraoDoi`), khảo sát hài lòng (`KhaoSat`): cổng khách chỉ **hiện** mục trao đổi; điểm chất lượng đọc `KhaoSat`
  nếu đã có dữ liệu (⚠ bản đồ mục 7.10), không làm màn khảo sát.
- Dự án và quy trình mẫu dự án (`ops.du_an`, `mau_du_an`) đã có từ S4b: module này không sửa, chỉ hiện tiến độ trong cổng khách.
- Cấu hình mẫu email gửi khách theo mẫu việc (`CH_MauCongViec.EmailKH*`): chuyển dữ liệu, **không bật gửi** ở module này.
- Hợp đồng, báo giá, đơn hàng: đã có pilot; cổng khách chỉ đọc.
