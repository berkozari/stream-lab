# STREAM-010.2 — Local Docker Build & Deployment Validation

**Scope:** Optional, localhost-only integration of existing API, worker, and web Docker targets with the existing local `compose.yaml` PostgreSQL, Redis, and S3 services. This adds a Compose overlay, local Nginx `/api/` proxy, offline source checks, and a read-only HTTP smoke. It is NOT a production deployment or a substitute for STREAM-010.3–010.7 validation.

## Boundaries / safety

- **Do not use `deploy/compose.production.yml` for local development.** It intentionally requires production secrets, TLS Redis, external dependencies, and HTTPS origin configuration. The local overlay uses `NODE_ENV: development` and explicitly overrides production-only image startup commands. No changes to the production Dockerfile, Compose, preflight, or authentication/security code.
- Local services are published on **127.0.0.1 only**. Ports 4000 (API), 8080 (web), 5432 (PostgreSQL), 6379 (Redis), 9000 (S3), and 9001 (S3 console) may conflict with prior local projects. Review `docker compose ... config --quiet` and choose safe, unoccupied ports through `.env`. The _container-to-container_ ports are fixed.
- The base `compose.yaml` has named persistent volumes. **Never use `docker compose down -v`** to undo this check: `-v` would delete PostgreSQL, Redis, and storage data. `docker compose ... down` without -v also removes containers and the network; review whether your existing local services are shared before running it.
- Builds may download dependencies and change local Docker cache; `docker compose up` creates/starts containers and can write worker data. This is opt-in, not automatic. There is **no migration**, `seed`, analytics purge, backup, or cleanup command in the overlay. Do not run `prisma migrate deploy` against an existing database just for a smoke test. Review migration status and obtain approval for any migration separately.
- All commands assume a **local-only `.env` with valid, distinct generated auth/playback secrets**. It is ignored by Git and Docker build context. `POSTGRES_PASSWORD` is interpolated into `DATABASE_URL`; for characters like `@`, `/`, `:`, `#`, `%` use URI percent-encoding in a separately reviewed overlay or disposable dev credentials before proceeding. Never print `docker compose config` without `--quiet` because that exposes credentials.
- Nginx is HTTP-only. It proxies `/api/` to the API (no external TLS/proxy semantics). The API does not trust forwarded IP headers by default. **Presigned S3 URL browser reachability/signature correctness is NOT verified** by these four GETs; container endpoint `http://storage:9000` can yield a container-only hostname in a presigned URL. The full upload/HLS flows require STREAM-010.5 and a validated browser-accessible storage URL strategy. Do not mistake green healthchecks for successful transcoding.

## 1. Checkout and static verification (no Docker mutation)

```bash
git status -sb
node --test scripts/tests/verify-stream-010-2.test.mjs
node scripts/verify-stream-010-2.mjs
```

Expect nine unit tests and eight source checks; source checks are not Docker runtime evidence.

## 2. Compose configuration inspection (no containers started)

```bash
# Keep the repo-root compose.yaml first: relative paths are resolved against its directory.
docker compose -f compose.yaml -f deploy/compose.local-apps.yml config --quiet
```

A failed config indicates missing `.env`, bad interpolation, unsupported Docker Compose, or invalid YAML. **Do not use** a plaintext `config` dump with secrets in terminal logs/CI.

## 3. Build existing targets (no database changes)

```bash
docker compose -f compose.yaml -f deploy/compose.local-apps.yml build api worker web
# Optional fourth build target; never runs migrations:
docker build -f deploy/Dockerfile --target migrate -t streamlab-migrate:0102-local .
```

This reuses STREAM-009.7 targets; it doesn't build a new server implementation. Inspect errors (e.g., pnpm workspace install, Prisma generation, ffmpeg) rather than weakening the production Dockerfile/preflight. Docker itself was unavailable in the preparation environment, so these builds are **UNVERIFIED** until run locally.

## 4. Start localhost dependencies and application (opt-in, potential persistent writes)

Check that local ports are free and your root `.env` is correct. Back up your existing local data if it matters. For an existing database, review Prisma migration status before starting API or worker; the API readiness only checks PostgreSQL/Redis reachability, **not schema completeness**.

```bash
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d postgres redis storage
# Do NOT run migration or seed automatically.
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d api worker web
# Read-only inspection. Avoid printing env variables or sensitive logs.
docker compose -f compose.yaml -f deploy/compose.local-apps.yml ps
```

API becomes `http://127.0.0.1:4000`, web becomes `http://127.0.0.1:8080`. Worker has no exposed port. If local port variables are overridden, pass matching `--api-port` and `--web-port` to the smoke.

## 5. Read-only HTTP smoke (four GET requests)

```bash
node scripts/smoke-stream-010-2.mjs
# or if ports were overridden:
node scripts/smoke-stream-010-2.mjs --api-port 4100 --web-port 8081
```

Required **4/4 PASS**: API liveness, API readiness checking actual PostgreSQL/Redis, same-origin Nginx `/api/` with generated request ID, and static web HTML. Observe worker process and `queue_metrics` events through controlled logs, but do not print secrets or signed URLs. S3 container readiness is not an S3 upload integration test.

Inspect container status without making changes:

```bash
docker compose -f compose.yaml -f deploy/compose.local-apps.yml ps
# Keep shutdown/cleanup separate from smoke. Never pass -v.
```

If you need to stop only new application services (leave stateful dependencies and named volumes intact):

```bash
docker compose -f compose.yaml -f deploy/compose.local-apps.yml stop web worker api
```

## Evidence / follow-up

Record sanitized `docker compose ps` output, three target build results, optional migrate image build result, four HTTP smoke results, and whether worker is running without startup failures. Do not paste `.env`, a full Docker config, credentials, or signed URLs. A passing **8/8 source audit** is not proof of these checks.

The following remain **UNVERIFIED** until separate evidence: GitHub CI, disposable PostgreSQL migration and archive rollback, backup/restore, Redis failover, S3 browser-presigned URL flows, FFmpeg/worker HLS processing, Playwright E2E, staging and release approval. STREAM-010.3 will address CI; STREAM-010.4 recovery; STREAM-010.5 browser and end-to-end upload/playback. A localhost deployment is not a production security certification.
