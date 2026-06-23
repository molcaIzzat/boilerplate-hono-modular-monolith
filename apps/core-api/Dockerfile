# syntax=docker/dockerfile:1.7
# Build from the REPO ROOT:  docker build -f apps/core-api/Dockerfile -t template-core-api .
#
# NOTE: database migrations are NOT run by this image. Run them separately, e.g.
#   pnpm --filter core-api db:push      (drizzle-kit migrate)
# drizzle-kit is a devDependency, so it is intentionally absent from this prod image.

# ---- builder: install all deps + build the bundle ----
FROM node:22-alpine AS builder
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
# Resilient package fetches (slow/flaky registry mirrors, CI runners).
ENV npm_config_fetch_timeout=600000 \
    npm_config_fetch_retries=5 \
    npm_config_fetch_retry_maxtimeout=120000
# git is required by the root `prepare` script (vp config sets up git hooks).
RUN apk add --no-cache git && corepack enable
WORKDIR /repo

# Copy manifests first so the install layer is cached until a manifest changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/bff/package.json       apps/bff/package.json
COPY apps/core-api/package.json  apps/core-api/package.json
COPY apps/web/package.json       apps/web/package.json
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Build (tsc && vp build -> dist/index.js, with deps externalized).
COPY . .
RUN pnpm --filter core-api run build
# Produce a self-contained, prod-only node_modules (no symlinks) for the runtime stage.
# --legacy: deploy without injected workspace deps (pnpm v10+ requires it / there are none here).
RUN pnpm --filter core-api deploy --prod --legacy /out

# ---- runtime: slim image with only prod deps + the bundle ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production PORT=3002
WORKDIR /app
COPY --from=builder /out/node_modules ./node_modules
# dist is gitignored, so it may be omitted by `pnpm deploy` — copy it explicitly.
COPY --from=builder /repo/apps/core-api/dist ./dist
COPY --from=builder /repo/apps/core-api/package.json ./package.json
# OTel preload — installs instrumentation hooks before the bundle loads.
COPY --from=builder /repo/apps/core-api/instrumentation.mjs ./instrumentation.mjs
USER node
EXPOSE 3002
CMD ["node", "--import", "./instrumentation.mjs", "dist/index.js"]
