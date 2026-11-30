# Image cho @dnl/migrate (ETL theo ADR-005). Build từ gốc monorepo:
#   docker build -f tools/migrate/Dockerfile .
#
# Chỉ cần trên staging cho bước `load` và `verify`: Postgres không publish cổng nào
# ra ngoài, nên hai lệnh này phải chạy trong mạng của Compose.
# Các bước `extract`, `anonymize`, `transform` chạy trên máy dev, nơi có dữ liệu
# (thư mục dữ liệu phải nằm ngoài repo; công cụ từ chối thư mục trong repo).

# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- deps ----------
FROM ${NODE_IMAGE} AS deps
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=1
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tools/migrate/package.json tools/migrate/
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter=@dnl/migrate... --filter=dnl-crm

# ---------- build ----------
FROM deps AS build
COPY tsconfig.base.json turbo.json ./
COPY packages/contracts packages/contracts
COPY packages/domain packages/domain
COPY apps/api apps/api
COPY tools/migrate tools/migrate
RUN pnpm turbo run build --filter=@dnl/migrate
RUN pnpm deploy --filter=@dnl/migrate --prod --legacy /out

# ---------- runtime ----------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
ENV TZ=Asia/Ho_Chi_Minh
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
# Dữ liệu đã ẩn danh được mount read-only vào /data (xem compose.staging.yaml).
ENTRYPOINT ["node", "dist/main.js"]
