# S7-M2-d – Bảng việc tháng, duyệt việc, khóa sổ: API (2026-12-10, model Opus 5.5)

## Mục tiêu

Lát d của S7-M2 (`docs/s07-m2-ke-hoach.md`): đưa Bảng việc tháng, xác nhận / trả lại việc, đối chiếu tài khoản, khóa sổ
nhập liệu và chốt điểm tháng lên API `/v1`; siết ba điểm kiểm soát chủ dự án chốt ngày 2026-12-10; chặn đường vòng
đóng thẳng việc cần duyệt ở API công việc (lát c để lại). Không migration, không sửa web, mobile, ETL.

## Đã làm

Nhánh `s07-m2-d-api`, PR vào `main`.

- `packages/domain`:
  - **Điểm kiểm soát 1** (`bang-viec.ts`, `phieu_khi_dong_viec`): xác nhận việc, kể cả người duyệt bấm Hoàn thành trực
    tiếp, chỉ hoàn tất phiếu báo cáo đang chờ trưởng nhóm duyệt, không còn bước sau, người xác nhận khác người lập và có
    `BC_DUYET1`. Phiếu Nháp, Trả về, chờ cấp khác: chặn (`phieu_do_dang`, `tu_duyet`, `khong_co_quyen`,
    `phai_qua_luong_bao_cao`).
  - **Điểm 2** (`nguoi_da_lam_viec`): không tự duyệt so người thực hiện, mọi người đã gửi duyệt, đã tick bước, đã tick
    đối chiếu. Người duyệt đã làm bấm Hoàn thành thì thành gửi duyệt.
  - **Điểm 3** (`bao-cao-thue.ts`, `duoc_duyet_cap_2`): người duyệt cấp 1 không duyệt cấp 2; `duyet_bao_cao`,
    `thao_tac_cho_phep` dùng. Chưa có route (lát e).
  - Hàm thuần mới: `tong_hop_bang` (đầu bảng, việc cần làm), `khach_can_chu_y`, `nhom_toan_cong_ty`.
  - Mã quyền `BV_XEMCTY` (Quản lý, Admin): 49 → 50.
- `apps/api/src/bang-viec/` (chỉ nhân viên):

  | Route | Quyền |
  | --- | --- |
  | `GET /v1/work-board?ky&nhan_vien_id` | `KH_XEM`; người khác cần `BV_XEMNHOM` và trong phạm vi. Tiền ô phí chỉ khi có `CN_XEM` |
  | `GET /v1/work-board/team?ky` | `BV_XEMNHOM` |
  | `GET /v1/work-board/company?ky` | `BV_XEMCTY` (toàn công ty, không lọc phạm vi) |
  | `GET /v1/work-board/review-queue` | `BV_DUYET` |
  | `POST /v1/work-board:close-month` | `BV_CHOT`; tháng đã qua, người đã chốt giữ nguyên, chưa có bỏ chốt |
  | `GET /v1/tasks/{id}/review` | `KH_XEM`, theo phạm vi việc |
  | `POST /v1/tasks/{id}:submit`, `:reconcile` | `CV_SUA` |
  | `POST /v1/tasks/{id}:confirm`, `:return` | `BV_DUYET` |
  | `GET /v1/period-locks?ky` | `KH_XEM`, theo phạm vi khách; mặc định tháng trước |
  | `POST /v1/period-locks:lock` | `BV_KHOASO`; tối đa 300 dòng, lỗi từng dòng trong `loi` |
  | `POST /v1/period-locks:unlock` | `BV_MOKHOA`; bắt lý do, việc nhập liệu về Đang làm, báo người làm |

  - `du-lieu-thang.ts`: nạp dữ liệu một tháng (mỗi bảng một truy vấn, như `tools/migrate/src/lenh/bang-viec-du-lieu.ts`),
    đọc cấu hình dòng `tu_ky` lớn nhất `<= ky` (khóa snake_case của `so`, cả `pmkt_mau`, `pmkt_tu`).
  - `duyet-viec.service.ts`: gửi duyệt, xác nhận, trả lại, đối chiếu, xem duyệt, hàng chờ; kiểm khóa sổ dùng advisory lock
    `khoa_so.<khách>|<kỳ>` chung với khóa sổ.
  - `khoa-so.service.ts`, `bang-viec.service.ts`.
- `ops/tasks.service.ts`: `move-status` sang `hoan_thanh` / `cho_duyet` của việc cần xác nhận đi chung logic `:submit`;
  việc không cần xác nhận mà phiếu chưa hoàn tất thì chặn hoàn thành; việc nhập liệu của tháng đã khóa không sửa, không đổi
  trạng thái, không tick.
- Sửa sau khi rà plan bằng Opus 5.5 (chủ dự án duyệt lại 2026-12-10):
  - **Thứ tự khóa** một chiều: advisory `khoa_so.<khách>|<tháng>` → dòng việc → dòng phiếu báo cáo
    (`DuyetViecService.khoaSoTruoc` chạy trước mọi `FOR UPDATE` việc); lô khóa sổ sắp, bỏ trùng theo (khách, tháng).
    Trước đó sửa việc và khóa sổ lấy khóa ngược chiều nhau, có thể deadlock.
  - Việc cần xác nhận đang Chờ duyệt: không tick, không thay checklist (`kiem_sua_checklist`); `:confirm` xét lại
    checklist và đối chiếu.
  - "Người đã làm" (điểm 2) đọc thêm `sys.audit_log` (`cong_viec.tick`, `cong_viec.doi_chieu`, `cong_viec.gui_duyet`):
    bỏ tick, trả lại hay cắt `lich_su_duyet` không xóa được dấu vết.
  - Điểm D: người duyệt bấm Hoàn thành phải đủ checklist và đối chiếu; việc đã Chờ duyệt thì phải dùng `:confirm`
    (`dung_xac_nhan`). Vector `G15-G6` đổi kết quả, có trong `khac-co-chu-dich.md`.
  - Sinh việc định kỳ bỏ qua (khách, tháng) đã khóa sổ với mẫu nhập liệu (đếm vào `bo_qua.da_co`).
  - Chốt điểm: từ chối khi còn việc của tháng đang Chờ duyệt (`con_viec_cho_duyet`); tab Nhóm / Toàn công ty lấy số
    theo nhóm từ bản chốt.
- `openapi.yaml` và client sinh; ADR-008 mục 6; `docs/input/golden/viec-dinh-ky/khac-co-chu-dich.md` (`G15-X10` và bảng
  ba điểm); `CLAUDE.md`, runbook (50 mã, chạy lại `seed`).

## Chưa làm / để lại

- Luồng báo cáo (lát e): gửi duyệt phiếu, duyệt hai cấp qua API. Tới lúc đó việc có phiếu Nháp **kẹt**: không xác nhận,
  không hoàn thành được (hủy vẫn được). Đã chấp nhận khi duyệt plan. **Xong ở lát e** (`docs/handover/S7-M2-e.md`).
- Web, mobile cho Bảng việc và khóa sổ.
- Sửa cấu hình Bảng việc, khai tài khoản PMKT của khách qua API; khảo sát hài lòng (điểm chất lượng chưa có cộng thưởng).
- Bỏ chốt điểm tháng.

## Quyết định phát sinh

1. `:submit` luôn chỉ gửi duyệt (không tự xác nhận như `bv_submit_` cũ khi người gửi là người duyệt hợp lệ). `move-status`
   giữ hành vi cũ: người duyệt hợp lệ chưa làm thì xác nhận luôn.
2. Cấu hình dùng để quyết việc cần duyệt và việc nhập liệu là cấu hình của tháng của việc.
3. Được xem Bảng việc của một nhân viên thì thấy mọi khách trên bảng đó (tên, mã khách).
4. Tab toàn công ty bỏ qua phạm vi (đúng nghĩa `BV_XEMCTY`).
5. Hoàn tất phiếu qua điểm 1 cũng đòi `BC_DUYET1` của người xác nhận.
6. Mã mới của `bao_cao_lich_su`, `khoa_so` dùng UUID (chưa có dãy mã cho hai bảng này).
7. Bộ nạp tháng chép logic của ETL; đề xuất sau: chuyển phần dựng `DuLieuThang` sang `@dnl/domain` dùng chung.
8. **Lát e phải giữ thứ tự khóa**: luồng báo cáo đóng việc thì khóa (advisory nếu là việc nhập liệu →) dòng việc trước dòng
   phiếu; ngược lại sẽ deadlock với Xác nhận trên Bảng việc (đang khóa việc rồi mới khóa phiếu).
9. Bỏ tick cũng tính là "đã làm" (thận trọng): người duyệt muốn sửa bước thì dùng Trả lại.
10. Theo `/security-review`: mọi người từng là người thực hiện (đọc `before.nguoiThucHien` trong nhật ký kiểm toán) cũng là
    "người đã làm", chặn cách làm xong rồi giao cho cấp dưới để tự bấm Hoàn thành. Tính cả người chỉ được giao nhầm rồi đổi
    (câu lỗi đã nói "từng được giao"). **Đã chốt 2026-12-10, sửa ở lát e**: nới, người chỉ từng được giao (chưa làm gì) duyệt
    được; người đã tick, đã gửi duyệt rồi giao lại vẫn bị chặn.
11. Review PR #48: việc cần xác nhận đang Chờ duyệt chỉ rời trạng thái qua `:confirm` / `:return` (`kiem_roi_cho_duyet`,
    `viec_dang_cho_duyet`). Hệ cũ cho rời tự do, nên trước đây rút về Đang làm rồi Hoàn thành là xác nhận thẳng không tick mục
    kiểm tra. Đang chặn cả người làm tự rút lại và Hủy thẳng. **Đã chốt 2026-12-10: giữ chặn** (lát e chỉ sửa tài liệu).
12. Review PR #48: chốt điểm chặn khi còn việc Chờ duyệt chọn bằng `viec_trong_thang` trên dữ liệu điểm vừa nạp (hạn trong
    tháng và việc tồn, của người được chốt và thành viên tính vào điểm quản lý), thay cho "kỳ hoặc hạn trong tháng". Việc có kỳ
    tháng này mà hạn tháng sau không còn chặn.
13. Review PR #48: tháng đã chốt, tab Nhóm và Toàn công ty gộp thêm người có điểm chốt của tháng (tab Nhóm vẫn lọc phạm vi),
    nhóm theo thành viên lúc chốt. Hàng chờ duyệt nạp theo lô (cấu hình, mẫu, checklist, nhật ký, phạm vi, ngày lễ một lần).

## Cách kiểm tra

Cần `pnpm db:up`. Máy dev quá tải (ổ HDD dùng chung với phiên web lát g1), nên theo chủ dự án chỉ chạy một phần trên máy,
phần còn lại để CI của PR chạy. Kết quả ngày 2026-12-10 trên nhánh này:

| Lệnh | Chạy ở | Kết quả |
| --- | --- | --- |
| `pnpm generate` | Máy | Xanh; chạy lại sau lần sửa `openapi.yaml` cuối (review PR #48), client sinh đã commit |
| `db:generate` | Không cần | Lát d không đổi schema, không migration |
| `pnpm typecheck`, `pnpm lint`, `pnpm format:check` | Máy | Xanh ở commit đầu. Sau sửa review PR #48: `tsc` của domain, api xanh; ESLint và Prettier trên các file đổi xanh |
| `pnpm test` | Máy | Domain 846/846 và các gói khác xanh; `@dnl/api` đỏ 3 file do hết thời gian chờ (`health`, `routes-declared`, `sentry`), giống lát c khi máy tải nặng |
| `pnpm --filter @dnl/domain exec vitest run` | Máy | 846/846 sau sửa review |
| `bang-viec.int.test.ts` | Máy | 17/17 sau sửa review, có ca việc tồn chặn chốt, rời Chờ duyệt, đổi khách sau chốt (`vitest.int.config.ts`, `--testTimeout=300000`) |
| `pnpm test:int` toàn bộ, `pnpm build` | CI | Không chạy hết trên máy (đã dừng `build` theo yêu cầu) |

Không chạy e2e (không đổi web).

## Rủi ro, nợ kỹ thuật, câu hỏi cho chủ dự án

- Ít người đủ quyền thì việc nằm ở Chờ duyệt: người duy nhất có `BV_DUYET` đã làm hoặc đã gửi thì Admin phải xác nhận;
  người duyệt mặc định bị chặn vẫn bị tính trễ hạn duyệt (công thức giữ nguyên).
- Tính bảng và điểm khi đọc: tab Toàn công ty nạp dữ liệu mọi nhân viên mỗi lần mở. Chấp nhận ở quy mô hiện tại (vài chục
  nhân viên, vài trăm khách); lớn hơn thì cần đệm.
- Chưa chạy trên dữ liệu ẩn danh từ dữ liệu thật.
- Khách đổi người phụ trách **trước** khi chốt: người mất hết khách không còn trong danh sách chốt của tháng đó (danh sách lấy
  từ người phụ trách hôm nay, như `bv_company_` cũ). Sửa đúng cần lịch sử phụ trách theo tháng; chưa làm.
- Nợ golden: `tong_hop_bang`, `khach_can_chu_y`, `nhom_toan_cong_ty` (port từ `bv_team_`, `bv_company_`) mới có unit test viết
  tay, chưa có vector golden từ hệ cũ như CLAUDE.md yêu cầu. Cần sinh vector bằng harness `tools/legacy` ở phiên sau.
- Có từ trước lát d, giữ như hệ cũ (`Tasks.js:cl_merge_` thay checklist tự do): khi việc chưa Chờ duyệt, PATCH
  `checklist` xóa được bước chưa làm rồi gửi duyệt. **Đã chốt 2026-12-10, sửa ở lát e**: việc cần xác nhận chỉ người duyệt
  hợp lệ bớt hoặc đổi tên bước (`kiem_bot_buoc_checklist`).

## Phiên kế tiếp nên bắt đầu bằng

Merge PR lát d (chạy lại `seed` trên staging), rồi lát e (luồng báo cáo) để gỡ việc có phiếu đang kẹt, hoặc web Bảng việc.
