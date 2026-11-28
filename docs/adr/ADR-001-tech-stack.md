# ADR-001: Tech stack và cấu trúc repo

- Trạng thái: **Chấp nhận** (D1, D9, D14 – duyệt 2026-11-27)
- Phiên: S0

## Bối cảnh
- Hệ thống cũ là một Apps Script khoảng 40.000 dòng, giao diện SPA viết tay (`AppCore.html`), dữ liệu trong 78 sheet.
- Toàn bộ lệnh ghi đi qua một khóa chung (`Db.js:withLock_`). Tác vụ hằng ngày bị giới hạn 6 phút (`Setup.js:chayHangNgay`).
- Cần web và mobile dùng chung một API. Đội phát triển là chủ dự án cùng Claude Code: cần một stack phổ biến, có type chặt và dễ kiểm thử.
- Quy mô dữ liệu nhỏ: khoảng 12.300 dòng, 151 khách hàng, 18 người dùng (`input/headers-diff.md`).

## Quyết định
- **Ngôn ngữ**: TypeScript cho toàn bộ hệ thống, chạy trên Node 22 LTS.
- **Monorepo**: pnpm workspaces + Turborepo, repo GitHub private `dnl-crm`. Chủ dự án là người duyệt và merge mọi PR.
  ```
  apps/api      NestJS (adapter Fastify), REST /v1, OpenAPI 3.1
  apps/web      Next.js (App Router), TanStack Query
  apps/mobile   Expo (React Native, Expo Router) – v1 chỉ cho nhân viên
  packages/contracts  OpenAPI + client TS sinh tự động (dùng chung cho web và mobile)
  packages/domain     quy tắc nghiệp vụ thuần (giá, VAT, công nợ, KPI, state machine) + unit/golden test
  packages/ui-tokens  màu, khoảng cách, chữ dùng chung
  tools/migrate       ETL từ Google Sheets (đọc file export, không gọi Google API)
  ```
- **Database**: PostgreSQL 16. ORM/migration chọn ở S1 (Prisma hoặc Drizzle), ghi bổ sung vào ADR này.
- **Hàng đợi và cache**: Redis + BullMQ, thay cho trigger thời gian của Apps Script.
- **Kiểm thử**: Vitest (unit, integration), Playwright (web e2e), Maestro (mobile e2e).
- **CI**: GitHub Actions (lint, typecheck, test, build).
- **Quy ước đặt tên**: thuật ngữ nghiệp vụ giữ tiếng Việt không dấu trong domain và DB (`co_hoi`, `bao_gia`, `cong_no`), để khớp trực tiếp với legacy-map. Mã kỹ thuật dùng tiếng Anh.
- **Phạm vi mobile v1**: chỉ cho nhân viên. Khách hàng và nhà cung cấp dùng web responsive (D9).

## Hệ quả
- Web và mobile dùng chung type và client, nên một lần đổi API sẽ bị kiểm tra ở cả hai nơi lúc build.
- Công thức nghiệp vụ nằm tập trung trong `packages/domain`, golden test so với số liệu của hệ thống cũ.
- Cần người duy trì Node, Postgres, Redis, hoặc dùng dịch vụ managed (xem ADR-002).

## Phương án đã loại
- **Giữ Apps Script và chỉ thay giao diện**: không gỡ được khóa ghi chung, giới hạn 6 phút và giới hạn ô của Sheets.
- **Firebase/Supabase làm backend chính**: nhanh lúc đầu, nhưng phân quyền theo cây quản lý (`Auth.js:scopeUsers_`) và giao dịch tiền phức tạp thì dễ kiểm soát hơn trong backend riêng. Có thể dùng Supabase làm Postgres managed nếu muốn.
- **Flutter cho mobile**: không chia sẻ được type và client với web TypeScript.

## Bổ sung S1 (2026-11-27)

### Phiên bản đã dùng
Node 22 LTS, pnpm 10, Turborepo 2, TypeScript 6.0 (typescript-eslint chưa hỗ trợ 7), NestJS 12 (ESM), Next.js 16, Expo SDK 58, Vitest 5, ESLint 10.

### ORM và migration
- Trạng thái: **Chấp nhận** (chủ dự án duyệt khi merge PR #1, 2026-11-27).
- Đề xuất **Drizzle** (`drizzle-orm` + `drizzle-kit`):
  - phạm vi dữ liệu của ADR-004 cần recursive CTE và điều kiện SQL ghép động, viết được trong query builder;
  - cần nhiều schema (`crm`, `sales`, `fin`…) và tên bảng tiếng Việt không dấu, khai báo trực tiếp bằng TypeScript;
  - migration là file SQL, dễ review.
- Phương án còn lại: Prisma (API cao cấp, công cụ chín hơn, nhưng truy vấn đệ quy phải viết raw SQL).
- S2 đã cài trong `apps/api`: `drizzle-orm` + driver `pg` (node-postgres), `drizzle-kit` sinh migration SQL vào `apps/api/drizzle/`. Migration chạy bằng `drizzle-orm/node-postgres/migrator` (`pnpm --filter @dnl/api db:migrate`).
