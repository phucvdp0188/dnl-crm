# Image cho @dnl/api (NestJS 12 + Fastify, ESM). Build từ gốc monorepo:
#   docker build -f apps/api/Dockerfile .
# Image cuối chỉ có dependencies prod, chạy bằng user `node`.

# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- deps: chỉ cài @dnl/api và các gói workspace nó phụ thuộc ----------
FROM ${NODE_IMAGE} AS deps
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=1
RUN corepack enable
WORKDIR /app

# Copy manifest trước để tận dụng cache lớp cài đặt.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
# `--filter=dnl-crm` để có turbo và typescript ở gốc; không cài apps/mobile và apps/web.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter=@dnl/api... --filter=dnl-crm

# ---------- build: turbo build contracts + domain trước, rồi api ----------
FROM deps AS build
COPY tsconfig.base.json turbo.json ./
COPY packages/contracts packages/contracts
COPY packages/domain packages/domain
COPY apps/api apps/api
RUN pnpm turbo run build --filter=@dnl/api

# Gom @dnl/api + node_modules prod (không devDependencies) vào /out.
RUN pnpm deploy --filter=@dnl/api --prod --legacy /out

# ---------- runtime ----------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
# Trong container phải nghe trên mọi địa chỉ để reverse proxy gọi được.
ENV HOST=0.0.0.0
ENV PORT=3001
ENV TZ=Asia/Ho_Chi_Minh
WORKDIR /app
# User `node` (uid 1000) có sẵn trong image chính thức; không chạy bằng root.
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3001
# Lệnh CLI (migrate, seed, create-admin, jobs:daily) gọi trực tiếp:
#   docker compose ... exec api node dist/cli.js migrate
# Không dùng pnpm script vì script chạy `tsc` trước, image này không có TypeScript.
CMD ["node", "dist/main.js"]
