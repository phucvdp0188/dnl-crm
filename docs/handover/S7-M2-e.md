# S7-M2-e – Luồng báo cáo thuế: API (2026-12-11, model Opus 5.5)

## Mục tiêu

Lát e của S7-M2 (`docs/s07-m2-ke-hoach.md`): đưa luồng báo cáo thuế (`Reports.js:bc_*`) lên API `/v1`: lập, sửa, gửi
duyệt, duyệt hai cấp, trả về và yêu cầu bổ sung, gửi khách duyệt qua link công khai, nộp cơ quan, kết quả, xác nhận, gửi
kết quả; bước `nhac_bao_cao` trong `jobs:daily`. Kèm ba điểm chủ dự án chốt 2026-12-10 sau review lát d. Gỡ việc có phiếu
Nháp đang kẹt từ lát d. Không migration, không sửa web, mobile, ETL.

## Đã làm

Nhánh `s07-m2-e-api`, PR vào `main`.

- **Ba điểm chốt 2026-12-10**:
  1. Nới "người đã làm": bỏ đọc `before.nguoiThucHien` trong nhật ký (`bang-viec/duyet-viec.service.ts`, `nguCanh`,
     `hangCho`). Người chỉ từng được giao rồi đổi, chưa làm gì, duyệt được; người đã tick, đã gửi duyệt rồi giao lại vẫn
     bị chặn. Câu lỗi `tu_duyet` đổi thành "đã làm hoặc đã gửi duyệt".
  2. Giữ chặn rời Chờ duyệt (`kiem_roi_cho_duyet`): không đổi mã, chỉ sửa tài liệu.
  3. Việc cần xác nhận: chỉ người duyệt hợp lệ (`duoc_duyet_viec`) bớt hoặc đổi tên bước checklist
     (`@dnl/domain` `kiem_bot_buoc_checklist`, mã `chi_nguoi_duyet_bot_buoc`; gọi trong `ops/tasks.service.ts:update`).
     Thêm bước, đổi thứ tự vẫn tự do; việc không cần xác nhận không đổi.
- `packages/domain/src/bao-cao-thue.ts`: `hanh_dong_lich_su` (thao tác → mã `HANH_DONG_BC`, quan trọng cho điểm chất
  lượng KPI đếm `HANH_DONG_TRA_VE`) và `dong_bo_viec_tu_phieu` (patch việc theo quyết định đồng bộ bên dưới). Unit test
  `bao-cao-thue.test.ts`.
- `apps/api/src/bao-cao/` (module mới):
  - `bao-cao.service.ts`, `bao-cao.controller.ts`: `/v1/reports` — `GET` danh sách, chi tiết (kèm `lich_su`, `yeu_cau`,
    `thao_tac`, `muc_xac_nhan`), `POST` lập, `PATCH` (chỉ Nháp / Trả về), `:submit`, `:approve`, `:return`,
    `/requests/{requestId}:resolve`, `:send-customer`, `:customer-decision`, `:file`, `:authority-result`, `:confirm`,
    `:send-result`. Ánh xạ hàm cũ ở `docs/api-mapping.md` mục "Báo cáo thuế".
  - `public-bao-cao.ts`: `GET /v1/public/reports/{token}` và `POST …:decide` (`@Public`, giới hạn 60 lần/phút/IP,
    `no-store`, khóa phiếu rồi gọi lại `moLink`, version cũ → 409, link thu hồi sau khi quyết).
  - `nhac-bao-cao.ts`: bước `nhac_bao_cao` của `jobs:daily` (`chon_moc_nhac_bao_cao`), chỉ thông báo trong app, khóa
    trùng `bc:<code>:<mốc>:<ngày>`, tắt mặc định (`NhacBaoCaoTuDong`).
  - Thứ tự khóa theo quyết định 8 lát d: `khoaPhieu` = advisory khóa sổ (`DuyetViecService.khoaSoTruoc`) → việc
    `FOR UPDATE` → phiếu `FOR UPDATE`, rồi kiểm lại `cong_viec_id` và version.
  - Đồng bộ việc qua `TasksService.dongBoTuBaoCao` (action nhật ký `cong_viec.dong_bo_bao_cao`, không thuộc
    `NHAT_KY_DA_LAM`), cùng transaction; việc nhập liệu tháng đã khóa sổ → `thang_da_khoa`; việc vừa đóng thì mở bước sau.
  - Thông báo `loai: 'bc'`: chờ cấp 1 → người duyệt cấp 1 (quản lý trực tiếp người lập, rồi trưởng nhóm khách); chờ cấp 2
    → người có `BC_DUYET2` trừ người duyệt cấp 1; chờ QL xác nhận → người có `BC_XACNHAN` trừ người lập; trả về, đã duyệt,
    chờ khách, hoàn tất → người lập.
- `common/gioi-han-ip.ts`: giới hạn theo IP dùng chung cho báo giá, đối chiếu, báo cáo (trước chép hai nơi).
- `openapi.yaml` (16 path, schema `Report*`, `PublicReport*`) và client sinh; `routes-declared`, `contract.test.ts`.
- Test tích hợp `apps/api/test/bao-cao.int.test.ts` (16 ca): phạm vi, If-Match, quy trình mặc định Q7, đủ bước (GĐ,
  khách qua link, nộp, chấp nhận, kiểm tra lại, xác nhận, gửi kết quả), hai cấp một người kể cả Admin, Admin không tự
  duyệt, trả về / mục mở / gửi lại, khách yêu cầu sửa, link dùng lại 404, hết hạn 410, rate limit 429, cơ quan không
  chấp nhận, đồng bộ việc hai loại, khóa song song (`Promise.all` duyệt phiếu + xác nhận việc), tháng đã khóa sổ, job
  nhắc tắt / bật / chạy lại không trùng. `bang-viec.int.test.ts`: điểm 1 (hai ca), điểm 3.
- Tài liệu: ADR-008 mục 6, `khac-co-chu-dich.md`, `docs/handover/S7-M2-d.md` (quyết định 10, 11, rủi ro checklist ghi đã
  chốt), `docs/api-mapping.md`, `CLAUDE.md` (`jobs:daily`), `docs/runbook-staging.md` mục 8.

## Chưa làm / để lại

- Web cho luồng báo cáo (lát sau, phiên web). Trang `/duyet-bao-cao/{token}` trên web **chưa có**: link API trả về trỏ tới
  đường dẫn đó, phiên web phải làm trang gọi `/v1/public/reports/{token}`.
- Khách duyệt trong app (`KH_DUYETBC`, `bc_customerDecide_`) và phát file có kiểm quyền: lát f (Q20). Trang công khai hiện
  chỉ cho biết **số** file.
- Ghi giấy phép ĐKDN mới vào khách khi cơ quan chấp nhận (`bc_accepted_`), zip nhiều phiếu (`bc_zip_`), upload file
  (file vẫn là link text như các module trước).
- Email tự động gửi khách / gửi kết quả: API chỉ trả nội dung mẫu, nhân viên tự gửi; nối kênh email ở S7-M3.

## Quyết định phát sinh (→ ADR-008 mục 6, `khac-co-chu-dich.md`)

1. (Chủ dự án chốt 2026-12-11) **Đồng bộ việc ↔ phiếu**: việc cần quản lý xác nhận trên Bảng việc không bị luồng báo cáo
   đưa sang Chờ duyệt hay Hoàn thành; chỉ Trả về, khách yêu cầu sửa, cơ quan không chấp nhận đưa việc về Đang làm. Việc
   đóng qua Xác nhận trên Bảng việc. Việc không cần xác nhận đồng bộ như hệ cũ.
2. (Chủ dự án chốt 2026-12-11) **Gửi khách, gửi kết quả**: tạo link + nội dung tin, nhân viên tự gửi, như báo giá và đối
   chiếu.
3. (Chủ dự án chốt 2026-12-11) Đổi tên bước checklist tính là bớt bước; người được bớt là người duyệt hợp lệ của việc.
4. (Mặc định, sửa được khi review) `cho_tu_duyet` luôn `false`: Admin không tự duyệt, tự xác nhận phiếu mình lập (hệ cũ
   cho). Không vector golden nào đổi vì harness vẫn truyền cờ như hệ cũ.
5. (Mặc định) Ma trận quyền theo `phan-quyen.ts`: Trưởng nhóm **không** có `BC_XACNHAN`, nên không xác nhận sau nộp.
6. (Mặc định) Tên action `:return` thay `:reject` (quy ước `/v1/tasks`). `:approve` và `:return` chỉ đòi `KH_XEM` ở
   decorator, cấp duyệt (`BC_DUYET1` / `BC_DUYET2`) kiểm trong domain.
7. (Mặc định) Link khách duyệt `muc_dich = duyet_bao_cao`, hạn `BC_HanLinkNgay` (mặc định 14 ngày), gửi lại thì thu hồi link
   cũ, khách quyết hoặc nhân viên ghi thay thì thu hồi ngay (dùng một lần).
8. (Mặc định, như hệ cũ `bc_submit_`) Gửi lại không xóa người duyệt cũ.
9. Lát e chỉ cho nhân viên (`chiNhanVien`); khách gọi `/v1/reports` → 403.
10. (Chủ dự án chốt 2026-12-11) Người **đã gửi duyệt hoặc sửa file** của phiếu không duyệt phiếu đó (vẫn trả về được), kể cả
    qua Xác nhận trên Bảng việc; người **đã nộp cơ quan** không xác nhận. Không ngoại lệ cho Admin
    (`bao-cao/nguoi-tham-gia.ts`).

## Cách kiểm tra

PowerShell: `$env:PATH = "C:\dev\node22;$env:PATH"`, `pnpm db:up`.

- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`: sạch.
- `pnpm test`: domain 853, api 153, web 89, mobile 166, migrate 341 — qua.
- `pnpm --filter @dnl/api exec vitest run --config vitest.int.config.ts test/bao-cao.int.test.ts test/bang-viec.int.test.ts test/ops.int.test.ts test/viec-dinh-ky.int.test.ts --testTimeout=300000`:
  62 test qua.
- `pnpm --filter @dnl/api db:generate`: "No schema changes".
- `pnpm generate`: client sinh khớp.
- `pnpm test:int` toàn bộ và `pnpm build` để CI chạy (máy dev chậm, như lát d).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Bốn quyết định mặc định 4–7 ở trên: chủ dự án xem lại khi review PR.
- Việc cần xác nhận mà phiếu chỉ cần trưởng nhóm duyệt: hai đường đóng cùng tồn tại (duyệt phiếu trên luồng Báo cáo rồi
  Xác nhận việc, hoặc Xác nhận việc kéo phiếu sang Hoàn tất theo điểm kiểm soát 1). Đúng thiết kế lát d; test khóa song song
  cho thấy không deadlock, một trong hai lệnh có thể nhận 400 / 409 và người dùng thử lại.
- `/security-review` (2026-12-11): không có lỗ hổng mức tin cậy ≥ 8. Điểm dưới ngưỡng ("không tự duyệt" chỉ so người lập)
  đã được chủ dự án chốt siết, xem quyết định 10.
- `/code-review` (2026-12-11), đã sửa trong PR: "kiểm tra lại" báo người lập và xóa kết quả cơ quan; cơ quan từ chối giữ file
  thông báo và báo thêm người duyệt cấp 1; lịch sử giữ file của lần gửi, nộp, kết quả.
- Còn lại từ review, chưa sửa: trang công khai vẫn trả `kh_duyet_luc` của vòng trước; hai bước checklist trùng tên thì bớt
  được một; thông báo `bc` chưa bấm mở được trên web (`lien-ket.ts`) và chưa bật push được (`PUSH_LOAI`); "kiểm tra lại"
  phiếu không nộp cơ quan rơi vào "Đã nộp – chờ chấp nhận" (giống hệ cũ).
- Job nhắc chỉ thông báo trong app; khi bật cần tắt nhắc của hệ cũ để không nhắc hai lần.
- Thông báo cấp 2 và xác nhận gửi mọi người có quyền (`BC_DUYET2`, `BC_XACNHAN`), chưa lọc phạm vi khách: ít người có quyền
  này nên chấp nhận; nếu đông người cần lọc.

## Phiên kế tiếp nên bắt đầu bằng

Merge PR lát e. Phiên web: màn hình phiếu báo cáo (danh sách, chi tiết, thao tác theo `thao_tac`) và trang công khai
`/duyet-bao-cao/{token}`; hoặc lát f (khách duyệt trong app, phát file có kiểm quyền).
