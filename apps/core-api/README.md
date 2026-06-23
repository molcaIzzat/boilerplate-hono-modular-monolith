# core-api

The core domain API (Hono + Node + Drizzle/PostgreSQL). It exposes JWT-protected resources under
`/api/v1/*` (e.g. posts) and validates bearer tokens issued by the IdP. It is **not** exposed to the
browser directly — the `bff` proxy reaches it.

- **Port:** `3002`
- **Build output:** `dist/index.js` (deps externalized → needs `node_modules` at runtime)
- **Data:** PostgreSQL via `drizzle-orm`; migrations via `drizzle-kit`

## Prerequisites

- Node `>=22.12.0`, pnpm `11.8.0` (via `corepack enable`)
- A reachable PostgreSQL database
- [Vite+](https://viteplus.dev) — the `vp` CLI (installed automatically by `pnpm install`)

## Environment variables

Copy/adjust `apps/core-api/.env`. **Required** (startup fails if missing):

| Variable                                         | Description                  |
| ------------------------------------------------ | ---------------------------- |
| `APPLICATION_ALIAS`                              | Logical app name             |
| `DATABASE_URL`                                   | PostgreSQL connection string |
| `OIDC_HOST` / `OIDC_BASE_URI` / `OIDC_TOKEN_URI` | IdP endpoints                |
| `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET`          | OIDC client credentials      |
| `KEYCLOAK_REALMS`                                | Realm name(s)                |
| `REGION_CODE`                                    | Region tag                   |

**Optional:** `PORT` (default 3002), `CORS_ALLOWED_ORIGINS`, `DATABASE_MAX_CONN`,
`DATABASE_IDLE_TIMEOUT_MS`, `DATABASE_CONN_TIMEOUT_MS`, `KEYCLOAK_TIMEOUT`, plus the `S3_*` /
`SERVICE_*` values in `.env` used by individual features.

## Local development

```bash
pnpm install          # from the repo root
pnpm dev:core-api     # or: vp run core-api#dev
```

## Database migrations

Migrations are **not** run automatically on startup — run them as a separate step (locally, or as a
deploy/CI step) before rolling out a new schema:

```bash
pnpm --filter core-api db:gen     # drizzle-kit generate (from schema changes -> migration SQL)
pnpm --filter core-api db:push    # drizzle-kit migrate (apply pending migrations)
```

`drizzle-kit` is a **devDependency**, so it is intentionally absent from the production image. Run
migrations from a CI job or a one-off task container that has dev deps installed.

## Checks, tests, build

```bash
pnpm --filter core-api run check   # format + lint + types
pnpm --filter core-api run test    # vitest
pnpm --filter core-api run build   # tsc && vp build -> dist/index.js
pnpm --filter core-api start       # node dist/index.js
```

## Docker

Built from the **repo root**:

```bash
docker build -f apps/core-api/Dockerfile -t template-core-api .
docker run --rm -p 3002:3002 --env-file apps/core-api/.env template-core-api
```

> **Note:** `docker run --env-file` does **not** strip quotes — use unquoted values there (Compose /
> Kubernetes handle quoting correctly). The image does not run migrations; do that separately.

Multi-stage (`node:22-alpine`); runtime carries only production `node_modules` + `dist` and runs as
the non-root `node` user.

CI: `.github/workflows/core-api.yaml`. The `release-image` job pushes to Docker Hub and **requires
the `DOCKERHUB_*` secrets/variable** in the [root README](../../README.md#cicd--docker-hub).
