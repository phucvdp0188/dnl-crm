# Image cho @dnl/web (Next.js 16 App Router, output standalone). Build từ gốc monorepo:
#   docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://crm.mocongty.net .
# `NEXT_PUBLIC_API_URL` được gắn vào bundle lúc build, nên mỗi môi trường phải build riêng.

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
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
COPY packages/ui-tokens/package.json packages/ui-tokens/
# `--filter=dnl-crm` để có turbo ở gốc; không cài apps/api và apps/mobile.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter=@dnl/web... --filter=dnl-crm

# ---------- build ----------
FROM deps AS build
# Dùng cùng một hostname với API (reverse proxy chuyển /v1/* sang api), nên cùng site:
# cookie refresh `dnl_rt` (SameSite=Lax) hoạt động và không cần CORS khác origin.
ARG NEXT_PUBLIC_API_URL=https://crm.mocongty.net
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
# Sentry phía trình duyệt (tùy chọn, bỏ trống = tắt). Cũng gắn vào bundle lúc build.
ARG NEXT_PUBLIC_SENTRY_DSN=
ENV NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN}
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging
ENV NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT}
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
COPY tsconfig.base.json turbo.json ./
COPY packages/contracts packages/contracts
COPY packages/domain packages/domain
COPY packages/ui-tokens packages/ui-tokens
COPY apps/web apps/web
RUN pnpm turbo run build --filter=@dnl/web

# ---------- runtime ----------
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Next standalone đọc HOSTNAME; trong container phải nghe trên mọi địa chỉ.
ENV HOSTNAME=0.0.0.0
ENV TZ=Asia/Ho_Chi_Minh
WORKDIR /app
# `standalone` đã gom sẵn node_modules cần thiết: không có devDependencies.
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
