# DNL CRM

Web, mobile và API thay cho CRM chạy trên Google Apps Script của một công ty dịch vụ kế toán, pháp lý, thuế.
Trước khi làm: đọc file này, handover mới nhất trong `docs/handover/` và ADR liên quan. Không dựa vào lịch sử chat.

## Ràng buộc chung (mọi phiên)

- **Không đọc hay ghi dữ liệu khách hàng thật.** Dev và staging chỉ dùng dữ liệu giả hoặc đã ẩn danh. Dữ liệu ẩn danh nằm ngoài repo (`E:\Home_PC\dnl-data\anon\`).
- `E:\Home_PC\DNL_CRM_v1` (mã Apps Script cũ) **chỉ đọc**: không sửa, không chạy `clasp`.
- Không push hay deploy gì lên Google.
- Làm trên nhánh riêng `sNN-<tên>`. Chủ dự án là người duyệt và merge mọi PR.
- Bắt đầu bằng plan mode và chờ chủ dự án duyệt.
- Kết thúc phiên bằng `docs/handover/SNN.md` theo mẫu ở `docs/KE_HOACH_DNL_CRM.md` mục 7.5.
- Không commit bí mật. Cấu hình lấy từ biến môi trường; `.env` không vào git.
- `packages/contracts` chỉ sửa trong phiên API. Hai phiên không sửa cùng một package cùng lúc.
- Máy dev chỉ có 12 GB RAM: trước khi chạy `test:int` hoặc `e2e`, kiểm tra không có vitest/playwright nào đang chạy (kể cả ở worktree khác); nếu có thì chờ, không tự tắt. Chạy `pnpm test:int --concurrency=1`.

## Cấu trúc

| Thư mục              | Gói              | Nội dung                                               |
| -------------------- | ---------------- | ------------------------------------------------------ |
| `apps/api`           | `@dnl/api`       | NestJS 12 + Fastify, ESM, REST dưới `/v1` (cổng 3001)  |
| `apps/web`           | `@dnl/web`       | Next.js 16 App Router, TanStack Query (cổng 3000)      |
| `apps/mobile`        | `@dnl/mobile`    | Expo SDK 58 + Expo Router, v1 chỉ cho nhân viên        |
| `packages/contracts` | `@dnl/contracts` | `openapi/openapi.yaml` (3.1) và client TS sinh ra      |
| `packages/domain`    | `@dnl/domain`    | Quy tắc nghiệp vụ thuần, không I/O, có unit test       |
| `packages/ui-tokens` | `@dnl/ui-tokens` | Màu, khoảng cách, cỡ chữ                               |
| `tools/migrate`      | `@dnl/migrate`   | ETL từ file export Google Sheets (ADR-005)             |
| `tools/legacy`       | —                | Script phân tích mã cũ của S0, không lint, không build |
| `docs`               | —                | Kế hoạch, ADR, legacy-map, schema cũ, handover         |

## Lệnh

Cần Node 22 LTS (`.nvmrc`), pnpm 10 (`npm i -g pnpm@10.34.9`), Docker.

| Lệnh                                              | Việc                                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm i`                                          | Cài đặt                                                                                                                               |
| `pnpm dev`                                        | Chạy API và web                                                                                                                       |
| `pnpm --filter @dnl/mobile dev:mobile`            | Chạy Expo                                                                                                                             |
| `pnpm test`                                       | Vitest unit cho mọi gói, không cần Docker                                                                                             |
| `pnpm test:int`                                   | Test cần Postgres + Redis (`*.int.test.ts`); chạy `pnpm db:up` trước                                                                  |
| `pnpm e2e`                                        | Playwright trên API thật (database `dnl_e2e` bị xóa tạo lại, dữ liệu giả); chạy `pnpm db:up` trước, cổng 3000 và 3001 phải trống      |
| `pnpm typecheck`                                  | Kiểm tra kiểu                                                                                                                         |
| `pnpm lint` / `pnpm format:check` / `pnpm format` | ESLint, Prettier                                                                                                                      |
| `pnpm build`                                      | Build mọi gói (mobile chưa có bước build)                                                                                             |
| `pnpm generate`                                   | Sinh lại client từ `openapi.yaml`; commit kết quả, CI kiểm tra khớp                                                                   |
| `pnpm db:up` / `pnpm db:down`                     | Postgres 16 (`127.0.0.1:5433`), Redis (`127.0.0.1:6379`), S3 giả (`127.0.0.1:7070`), Mailpit (SMTP `127.0.0.1:1025`, xem thư `:8025`) |

Một gói riêng: `pnpm turbo run test --filter=@dnl/domain` (turbo build trước các gói phụ thuộc).

API cần env (xem `.env.example`; `JWT_ACCESS_SECRET` tự sinh, không commit). `pnpm dev` của API và các lệnh bên dưới tự nạp `.env` ở thư mục gốc (`node --env-file-if-exists`; biến đã đặt trong shell được ưu tiên); `start` không nạp (production lấy env từ Compose). Lệnh của `@dnl/api` (chạy bằng `pnpm --filter @dnl/api <lệnh>`, cần `DATABASE_URL`):

| Lệnh                                  | Việc                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `db:generate`                         | Sinh migration SQL từ `src/db/schema` vào `apps/api/drizzle/` (commit, CI kiểm tra khớp)                                                                                                                                                                                                                                                                                                                                                                                                               |
| `db:migrate`                          | Chạy migration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `db:seed`                             | Seed vai trò, 53 mã quyền, ma trận mặc định (chạy lại an toàn)                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `db:seed-he-thong-tk`                 | Danh mục tài khoản TT 133 / TT 99 cho chế độ đang trống; chạy sau khi nạp dữ liệu cũ (`seed-he-thong-tk`)                                                                                                                                                                                                                                                                                                                                                                                              |
| `nap-mau-van-ban <thư mục>`           | Nạp bộ mẫu `docs/mau-van-ban`, đặt `ma_goc`; chạy sau khi nạp dữ liệu cũ, không ghi đè nếu thiếu `--ghi-de` (`--xem-truoc`; runbook staging mục 20)                                                                                                                                                                                                                                                                                                                                                    |
| `create-admin <username>`             | Tạo Admin, in mật khẩu ngẫu nhiên một lần, bắt buộc đổi khi đăng nhập                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `reset-password <username>`           | Cứu hộ: đặt lại mật khẩu, in mật khẩu tạm một lần, đăng xuất mọi thiết bị                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `jobs:daily`                          | Báo giá hết hạn, trạng thái hợp đồng, nhắc hẹn cơ hội, sinh việc định kỳ, nhắc báo cáo, nhắc gia hạn chữ ký số và dịch vụ (`NhacGiaHanTuDong`), nhắc mua thêm hóa đơn điện tử (`NhacHddtTuDong`), nhắc nộp báo cáo công việc (`NhacBaoCaoNvTuDong`), khảo sát hài lòng (`bat` trong `KhaoSat_CauHinh`), lập phí, nhắc nợ, email theo công việc (`EmailCV_TuDong`), rủi ro (chín bước cuối tắt mặc định); dọn hàng đợi tin đi. Thư chỉ được xếp vào `sys.tin_di`, tiến trình API gửi. Chạy lại an toàn. |
| `sao-luu:ghi <db\|tep> <ok\|loi>`     | Script sao lưu ghi kết quả cho màn Sức khỏe và cảnh báo của `jobs:daily` (runbook mục 9.1)                                                                                                                                                                                                                                                                                                                                                                                                             |
| `email:thu <địa chỉ>`                 | Một thư thử qua đúng cổng SMTP và hàng rào `EMAIL_CHE_DO` (mặc định `tat`; cần `EMAIL_*`, `DATABASE_URL`; ghi một dòng `sys.tin_di`; runbook mục 17)                                                                                                                                                                                                                                                                                                                                                   |
| `zalo:test`                           | Gọi thông tin OA, in tên OA và hạn token (cần `ZALO_CHE_DO` khác `tat`; runbook mục 18)                                                                                                                                                                                                                                                                                                                                                                                                                |
| `web:ky-thu <ping\|lead\|woo\|track>` | Gửi một yêu cầu giả ký như plugin WordPress (cần `WEB_KET_NOI_KHOA`; mặc định tới API trên máy; URL ngoài cần `MOI_TRUONG=staging`; runbook mục 19)                                                                                                                                                                                                                                                                                                                                                    |
| `tich-hop:doi-khoa`                   | Mã hóa lại bí mật Zalo bằng `TICH_HOP_KHOA` mới (khóa cũ ở `TICH_HOP_KHOA_CU`)                                                                                                                                                                                                                                                                                                                                                                                                                         |

Chuyển dữ liệu (`@dnl/migrate`, ADR-005, ánh xạ ở `docs/migration-mapping.md`): `pnpm --filter @dnl/migrate build`, rồi `pnpm --filter @dnl/migrate start <lệnh>`. Thư mục dữ liệu phải ngoài repo (`E:\Home_PC\dnl-data\…`); công cụ từ chối thư mục trong repo và từ chối dữ liệu chưa ẩn danh nếu không có `--cho-phep-du-lieu-that` (chỉ dùng khi chuyển hẳn).

| Lệnh        | Việc                                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `fake`      | Sinh dữ liệu giả cho mọi sheet đã chuyển (`--khach 200 --seed 42 [--dinh-dang csv] [--loi]`)                                                   |
| `extract`   | Đọc `.xlsx` hoặc thư mục CSV export (không gọi Google API) → CSV toàn chuỗi                                                                    |
| `anonymize` | Ẩn danh, giữ định dạng và tính duy nhất (env `ANON_KEY`, `ANON_TEST_PASSWORD`)                                                                 |
| `transform` | Áp `src/mapping/spec.ts` → JSONL theo bảng mới + `issues.jsonl`                                                                                |
| `load`      | Nạp trong một transaction, upsert theo `code`, chạy lại không đổi gì (cần `db:migrate`, `db:seed`); dừng nếu trùng mã với dòng tạo trên hệ mới |
| `verify`    | Số dòng, tổng tiền, FK, mẫu 1%, phạm vi khách, phân quyền; exit ≠ 0 khi FAIL                                                                   |
| `gen:docs`  | Script riêng (`pnpm --filter @dnl/migrate gen:docs`): sinh lại bảng cột trong `migration-mapping.md`                                           |

Zalo OA (S42): module `apps/api/src/tich-hop/zalo`, `ZALO_CHE_DO` mặc định `tat`; dev và test chỉ dùng `gia` (không gọi Zalo thật), `that` bị cấm trên staging (ADR-010 mục 4). Gửi cho khách (S43) đi qua `tich-hop/gui-khach` `guiChoKhach` (bảng kênh, dự phòng ZNS/email); giữ kết nối, ZNS, nhắc nợ qua Zalo tắt mặc định. Token mã hóa trong `sys.bi_mat_tich_hop`, không API nào trả ra. Cài đặt Email: `/v1/integrations/email` (`CAIDAT`, `tich-hop/email`), không trả tài khoản SMTP. Gửi lại tay `/v1/outbox/{id}:retry` cho cả email, Zalo, ZNS; điều kiện Zalo ở `tich-hop/hang-doi/gui-lai-zalo.ts`.

Khách sắp mất Zalo (K34, menu 06): `GET /v1/zalo/expiring-contacts` (`TD_GUI`, nhân viên; vai trò Nhân viên chỉ khách mình phụ trách), `apps/api/src/tich-hop/zalo/sap-mat.ts`, quy tắc ở `@dnl/domain` `zalo-sap-mat.ts`. Một dòng mỗi người liên hệ, không gửi tin, không trả uid. Thông báo mỗi ngày một lần trong 09:00–12:00 do vòng nền `ZaloWorker` gửi (không phải `jobs:daily`), chỉ có số đếm. Web: `/zalo-expiring`.

Chiến dịch ZNS (K35, menu 07): `/v1/zns/settings` (sửa `CAIDAT`), `/v1/zns/templates` (`:sync`), `/v1/zns/campaigns` (`ZNS_CD`; duyệt `ZNS_DUYET`, không tự duyệt; `/estimate` chỉ số đếm, `/messages` nhật ký từng tin **không kèm khách**), `/v1/zns/quota`, `/v1/zns/report`; web `/zns`, `/settings/zns`. Module `apps/api/src/zns`; sổ, ngân sách, vòng gửi ở `apps/api/src/tich-hop/zns`; quy tắc thuần ở `@dnl/domain` `zns.ts` (golden `docs/input/golden/zns`); bảng `crm.zns_*`. **Mọi đường phát ZNS phải kiểm và ghi `zns_gui` dưới `khoaNganSach`, lấy khóa trước khi xếp tin nào** trong transaction đó. Ô ngân sách bằng 0 là không chi, mẫu chưa có đơn giá bị chặn. Vòng gửi chiến dịch tắt mặc định (`ZNS_VongGui`).

Website WordPress (S65): `POST /v1/integrations/wordpress` (`@Public`, HMAC như `Web.js`, luôn 200 `{ok,…}`), cài đặt `GET`/`PATCH` cùng đường dẫn (`CAIDAT`); module `apps/api/src/tich-hop/web`, quy tắc lead ở `@dnl/domain` `web-lead.ts`. Khóa `WEB_KET_NOI_KHOA` chỉ ở env; không đưa thân yêu cầu vào log, Sentry. Đổi hình dạng phản hồi phải giữ khóa JSON mà plugin đang đọc.

Email khách theo công việc (S63): `apps/api/src/ops/email-cong-viec.ts`, `/v1/tasks/{id}/customer-email`, `/v1/task-emails` (`CV_SUA`), cài đặt `/v1/settings/task-emails` (`CAIDAT`), mẫu ở `/v1/task-templates` (`email_kh_*`). Quy tắc ở `@dnl/domain` `mau-email-cong-viec.ts`, `thong-bao-nop.ts`. Đường gửi mới phải giữ `khoaHanMuc` trước khi đọc lịch sử. Bước `jobs:daily` tắt mặc định (`EmailCV_TuDong`).

Công tắc job (S87): `GET`/`PATCH /v1/settings/jobs` (`CAIDAT`), `apps/api/src/cai-dat/cong-tac-job.service.ts`, sáu bước `LapPhiTuDong`, `SinhViecTuDong`, `NhacBaoCaoTuDong`, `NhacGiaHanTuDong`, `NhacHddtTuDong`, `NhacBaoCaoNvTuDong` (thiếu = tắt), ghi nhật ký `cai_dat.cong_tac_job`. Nhà cung cấp mặc định của dịch vụ là `dich_vu.doi_tac_code`; mã mới ghi phải có trong `crm.doi_tac`.

Thông tin công ty (S78): `GET`/`PATCH /v1/settings/company` (`CAIDAT`), `apps/api/src/cai-dat/thong-tin-cong-ty.service.ts`, web `/settings/company`. Logo là data URL trong `sys.cai_dat` `LogoCongTy` (web thu nhỏ còn ≤ 60.000 ký tự để lọt thân 64 KiB); tài khoản nhận tiền vẫn ở `/v1/settings/payment-account`, đổi ngân hàng thì ghi cả `NganHang`.

Đối tác, người giới thiệu, hoa hồng (K18): `/v1/partners`, `/v1/referrers`, `/v1/commissions`, `/v1/partner-referrals`; module `apps/api/src/doi-tac`, quy tắc thuần ở `@dnl/domain` `doi-tac.ts`, `hoa-hong.ts` (golden `docs/input/golden/hoa-hong`). Quyền `DT_QL`, `HH_QL`, không lọc theo mảng. Phiếu có `doi_tuong = 'doi_tac'` (kể cả hoa hồng NCC gắn đơn, khách) không phải tiền của khách: mọi chỗ cộng tiền khách phải loại.

Sổ thu chi, lãi lỗ (K20): `/v1/cash-entries` (xem `CN_XEM`, ghi `DT_QL`), `/v1/profit-loss` (`GIA_NHAP` hoặc `DT_QL`), module `apps/api/src/thu-chi`, quy tắc thuần ở `@dnl/domain` `thu-chi.ts`, `lai-lo.ts`. Một bảng `fin.thanh_toan`; trường được sửa, hủy tùy chứng từ gốc (`quyen_tren_phieu`), hủy là xóa mềm, mọi chỗ cộng tiền phải lọc `deleted_at`. Phiếu loại mới phải xét dòng lãi lỗ.

Đề xuất nội bộ (K22): `/v1/request-types` (ghi `CAIDAT`), `/v1/requests` (`DX_TAO`, chi và đảo `DX_CHI`, xem tất cả `DX_XEM`), module `apps/api/src/de-xuat`, quy tắc thuần ở `@dnl/domain` `de-xuat.ts` (golden `docs/input/golden/de-xuat`). Chi hộ thành phải thu khi xác nhận chi; hoàn ứng trừ vào phiếu tạm ứng; phiếu thu chi sinh từ đề xuất chỉ đảo ở đề xuất (`:reverse-payment`), không sửa ở sổ.

Báo cáo công việc, bàn giao (K23): `/v1/staff-reports` (`BCNV_LAP`, xem người khác `BCNV_XEM`), `/v1/staff-handovers` (`BG_NV`, chuyển giao thêm `CV_GIAO`), `/v1/customer-handovers` (`BG_KH`), `/v1/handover-templates`, `/v1/settings/handover`; module `apps/api/src/ban-giao`, quy tắc thuần ở `@dnl/domain` `bao-cao-nv.ts`, `ban-giao.ts` (golden `docs/input/golden/bao-cao-ban-giao`). Số liệu là bản chụp: báo cáo đã gửi, biên bản đã chốt không tính lại. Bàn giao hồ sơ khách không đổi chủ việc nội bộ. Bước `jobs:daily` nhắc nộp báo cáo tắt mặc định.

Hiệu suất, lương, thù lao, KPI kế toán (K26, menu 19–21): `/v1/performance`, `/v1/pay-sheets`, `/v1/pay-profiles`, `/v1/pay-attendance`, `/v1/pay-settings/*`, `/v1/projects/{id}/kpi`, `/v1/accounting-kpi`; module `apps/api/src/kpi`, bảng ở schema `hr`, quy tắc thuần ở `@dnl/domain` (`luong-3p.ts`, `thu-lao-cong-doan.ts`, `kpi-ke-toan.ts`, `kpi-chot.ts`). Id đưa vào domain là **mã** (`ND002`), không phải uuid. Bảng đã chốt là bản chụp, không tính lại khi đọc. Lương là dữ liệu nhạy cảm: sửa, chốt, chi chỉ trong cây cấp dưới và không cho chính mình (Admin: tất cả); không đưa số tiền vào thông báo, log, Sentry. Phiếu chi lương có `nguon_cu = 'kpi'`.

Khảo sát hài lòng (K28, menu 14): `/v1/surveys` (`KH_XEM`, theo phạm vi khách), `/v1/settings/surveys` và `/v1/surveys:run-auto` (`CAIDAT`), công khai `/v1/public/surveys/{token}`; module `apps/api/src/khao-sat`, quy tắc thuần ở `@dnl/domain` `khao-sat.ts` (golden `docs/input/golden/khao-sat`). Danh sách không trả link; mỗi lần lấy link ghi nhật ký vì điểm vào Bảng việc của người phụ trách. Tự gửi tắt mặc định, chỉ qua email (`guiChoKhach`); không có cổng email thì không tạo phiếu. Web: `/surveys`, `/settings/surveys`, trang khách `/khao-sat/[token]`.

Gia hạn dịch vụ có thời hạn và chữ ký số (S18): `/v1/term-services`, `/v1/digital-signatures`, `/v1/renewals` (không phải `/v1/extensions`, đó là gia hạn thanh toán); module `apps/api/src/gia-han-dich-vu`, quy tắc thuần ở `@dnl/domain` `gia-han-dich-vu.ts`. Job nhắc chỉ tạo việc và thông báo trong app, không gửi email. Mốc nhắc và ngưỡng tạo việc là cài đặt `GH_MocNhac`, `GH_NguongTaoViec` (`/v1/settings/renewals`, mặc định 60/30/15/7/0 và 30 ngày).

Hồ sơ & dữ liệu (K08, menu 22): `/v1/tax-debts`, `/v1/insurance-debts` (nợ thuế, BHXH/KPCĐ; mảng Pháp lý không xem), `/v1/einvoice-packages`, `/v1/customers/{id}/agencies`, `/v1/monthly-invoices/missing`, `/v1/monthly-invoices:mark-none`; module `apps/api/src/ho-so`, quy tắc thuần ở `@dnl/domain` `ho-so.ts`, `hddt.ts`. Không lưu mật khẩu thuế, BHXH của khách.

Đọc tờ khai XML, C12-TS, Thông báo nộp (K33, menu 22): `/v1/tax-debts:preview-declarations`/`:apply-declarations`, `/v1/insurance-debts:preview-notices`/`:import-notices` (`HS_SUA`), `/v1/debt-notices` (`CV_SUA`), `/v1/settings/tax-xml-rules`, `/v1/settings/insurance-debts`. File được đọc ở trình duyệt bằng `@dnl/domain` `to-khai.ts`, `c12.ts` (golden `docs/input/golden/ho-so`); API chỉ nhận số đã tách, không đưa nội dung file vào log. Email thông báo nộp đi qua `TaskEmailsService.guiLanDau` dưới `khoaHanMuc`. Web: tab Nợ thuế, Nợ BHXH và thẻ trên phiếu báo cáo thuế; `pdfjs-dist` chỉ nạp khi nhập C12.

Hướng dẫn, sức khỏe, sao lưu (K30, menu 35, 36, 33): `/v1/help`, `/v1/help-news` (nhân viên đọc theo vai trò, sửa `CAIDAT`; bài mặc định ở `@dnl/domain` `huong-dan.ts`, bản sửa ở `sys.huong_dan`; thêm màn web mới thì thêm bài theo đoạn đầu đường dẫn). `/v1/system-health`, `/data-checks`, `/file-checks` (`CAIDAT`, **chỉ đọc**, không trả bí mật hay giá trị CCCD/MST/SĐT; module `apps/api/src/suc-khoe`). Không có màn Sao lưu (C9): `ops/staging/backup-*.sh` ghi kết quả bằng `sao-luu:ghi`.

Xác thực và phân quyền: mọi route phải có `@Public`, `@Authenticated` hoặc `@RequirePermission` (`apps/api/src/auth/decorators.ts`); test `routes-declared` kiểm. Tài khoản quản lý ở `/v1/user-accounts` (`ND_QL`, quy tắc trong `@dnl/domain` `nguoi-dung.ts`); mật khẩu tạm không bao giờ được lưu hay ghi nhật ký. Lọc phạm vi bằng `ScopeService`, ẩn cột bằng `sanitize` (ADR-004, bổ sung S2). Không có cơ chế "đóng vai Admin": job dùng `defineSystemActor`.

File tải lên (ADR-003, bổ sung S8): kho S3-compatible (Cloudflare R2; dev, test dùng S3 giả), bucket private, chỉ truy cập bằng URL ký sẵn do `apps/api/src/tep` cấp sau khi kiểm quyền và phạm vi. Trường link nhận `tep:<id>`. Không ghi đè, không xóa file. Kiểm kho thật: `pnpm --filter @dnl/api check-storage`.

CI (`.github/workflows/ci.yml`) chạy lint, format, typecheck, test, test:int (service Postgres, Redis), build, kiểm client sinh và migration khớp schema trên mọi PR.

Web (`apps/web`): mọi lần gọi API đi qua `src/lib/api.ts` (phiên, refresh một lần một lúc); ghi bằng `useGhi` (Idempotency-Key), PATCH gửi `If-Match` và chỉ trường đã đổi. Lần đầu chạy e2e cần `pnpm --filter @dnl/web exec playwright install chromium`.

## Triển khai (ADR-002)

**Production** (chốt 2026-12-28) chạy trên VPS trước đây làm staging, thay hẳn staging: `compose.production.yaml`, `.env.production` (mẫu `.env.production.example`), unit ở `ops/production/`, từng bước ở `docs/runbook-production.md`. `MOI_TRUONG=production`; email, Zalo, job gửi mặc định tắt, ngân sách ZNS phải đặt về 0 bằng tay (mã mặc định 1.000.000 đ). Phiên Claude không SSH hay chạy lệnh trên máy chủ.

`compose.staging.yaml` giữ lại để dựng staging khi cần: **dữ liệu ẩn danh hoặc giả, không bao giờ dữ liệu khách thật**; từng bước: `docs/runbook-staging.md`. Caddyfile, `postgres.conf` và script sao lưu trong `ops/staging/` dùng chung cho cả hai.

| File                               | Nội dung                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `apps/api/Dockerfile`              | Multi-stage, Node 22, pnpm 10; `pnpm deploy --prod` nên image cuối không có devDeps |
| `apps/web/Dockerfile`              | Như trên; `NEXT_PUBLIC_API_URL` là **build arg** (gắn vào bundle lúc build)         |
| `tools/migrate/Dockerfile`         | Chạy `load`, `verify` trong mạng Compose vì Postgres không mở cổng ra ngoài         |
| `compose.staging.yaml`             | `caddy`, `web`, `api`, `postgres:16`, `redis:7`, `migrate` (profile `etl`)          |
| `ops/staging/Caddyfile`            | Một hostname: `/v1/*` sang api, còn lại sang web; TLS tự xin Let's Encrypt          |
| `ops/staging/postgres.conf`        | Tham số cho 8 GB RAM dùng chung với hai tiến trình Node                             |
| `ops/staging/backup-postgres.sh`   | `pg_dump -Fc` → GPG AES256; staging giữ 7 bản, production 30 ngày + 12 tháng        |
| `ops/staging/backup-files.sh`      | `rclone copy --immutable` kho R2 sang nơi khác, mã hóa `crypt`; chưa đặt thì bỏ qua |
| `ops/staging/dnl-*.service/.timer` | systemd timer: `jobs:daily` 06:00, sao lưu DB 02:00, tệp 03:00 `Asia/Ho_Chi_Minh`   |
| `.env.staging.example`             | Mẫu biến môi trường; file thật `.env.staging` ngoài git, quyền 600                  |

Quy ước khi sửa phần này:

- **Chỉ `caddy` publish cổng** (80, 443). `postgres` và `redis` không có `ports` — đừng thêm.
- **Một hostname duy nhất** cho web và API. Nhờ vậy cookie refresh `dnl_rt` (`SameSite=Lax`) vẫn cùng site và không cần CORS khác origin. Staging đặt `COOKIE_SECURE=true`, `TRUST_PROXY_HOPS=1` (đúng một proxy), `CORS_ORIGINS` và `WEB_BASE_URL` cùng là `https://<hostname>`.
- Trong image production **gọi `node dist/cli.js <lệnh>`**, không dùng pnpm script (`db:migrate`, `jobs:daily`… chạy `tsc` trước, image không có TypeScript).
- Mọi service có healthcheck, `restart: unless-stopped` và giới hạn log (5 × 10 MB).
- Build image **trên VPS** (`docker compose -f compose.staging.yaml build`), không qua registry.
- **Theo dõi (S6c, runbook mục 14):** Sentry bật khi có `SENTRY_DSN` (api), `SENTRY_DSN_WEB` và `NEXT_PUBLIC_SENTRY_DSN` (web; biến này gắn lúc build), tắt khi trống. Mọi sự kiện đi qua `an_du_lieu_su_kien` (`@dnl/domain`); đừng gửi body, header hay dữ liệu khách vào Sentry. Healthcheck container `api` là liveness `/v1/health`; readiness `/v1/health/ready` dành cho monitor ngoài. e2e Playwright chỉ chạy ở CI/máy dev, staging kiểm bằng `pnpm smoke:staging` chỉ đọc (ADR-006).

## Quy ước đặt tên

- **Thuật ngữ nghiệp vụ giữ tiếng Việt không dấu** trong domain, database và API schema, để khớp `docs/legacy-map.md`. Không dịch sang tiếng Anh.
  - `lien_he`, `co_hoi`, `co_hoi_hoat_dong`, `khach_hang`, `bao_gia`, `bao_gia_dong`, `hop_dong`, `don_hang`, `thanh_toan`, `cong_no`, `du_an`, `cong_viec`.
  - Bảng và cột: `snake_case`. Schema DB: `crm`, `sales`, `ops`, `fin`, `hr`, `sys`.
  - Hàm và biến domain: `snake_case` (`ky_cua_ngay`). Kiểu: `PascalCase` (`Ky`, `CoHoi`, `BaoGia`). Hằng: `HOA_HOA`.
- **Mã kỹ thuật dùng tiếng Anh**: `controller`, `service`, `repository`, `createApp`.
- Bảng xác thực và phân quyền theo ADR-004 dùng tên tiếng Anh (`users`, `roles`, `permissions`). Mã quyền giữ nguyên như hệ cũ (`KH_XEM`, `CO_HOI`).
- Đường dẫn REST theo tài nguyên, tiếng Anh như kế hoạch mục 3.3 (`/v1/leads`, `/v1/quotes/{id}:accept`).
- Tên file: `kebab-case` (`health.controller.ts`, `ung-dung.ts`).
- Giao diện và thông báo lỗi cho người dùng: tiếng Việt có dấu.

## Quy ước code

- TypeScript `strict`, ESM. Import tương đối trong gói NodeNext phải có đuôi `.js`.
- Gói trong `packages/` xuất từ `dist/`, nên cần build trước khi gói khác dùng (turbo tự làm).
- Test đặt cạnh mã (`*.test.ts`); test API đặt ở `apps/api/test`.
- Tiền: `numeric(18,0)` (VND). Ngày: `yyyy-MM-dd`, múi giờ `Asia/Ho_Chi_Minh`. Kỳ: `YYYY-MM`.
- MST, CCCD, SĐT luôn là chuỗi (giữ số 0 đầu).
- Công thức port từ hệ cũ ghi rõ nguồn `File.js:hàm` và có golden test.
