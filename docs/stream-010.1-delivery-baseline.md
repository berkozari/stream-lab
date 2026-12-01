# STREAM-010.1 — Local Delivery Baseline & Release Gate Inventory

**Objective:** Move from STREAM-009 engineering completion to a reproducible **localhost-only** delivery process. This is an evidence/integration milestone, not public deployment approval. Existing STREAM-009.6 CI and STREAM-009.7 Docker assets are reused. No production code, dependency, Prisma schema, or migration changes are required by this audit package.

## Baseline: what exists in the source checkout

| Component              | Current file(s)                                                  | Next work                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Local infrastructure   | `compose.yaml`                                                   | PostgreSQL/Redis/S3 loopback bindings; validate with the local Docker engine and smoke tests                                    |
| Image definitions      | `deploy/Dockerfile`                                              | Build `api`, `worker`, `migrate`, `web`; inspect images, startup, FFmpeg support                                                |
| Production template    | `deploy/compose.production.yml`, `deploy/production.env.example` | **Not** a direct localhost substitute. Depends on external PostgreSQL/Redis/S3 and secure HTTPS / `rediss:` production settings |
| CI                     | `.github/workflows/streamlab-ci.yml`                             | On actual PR/commit verify `quality`, `security-regression`, `analytics-postgres`; don't infer green CI from source text        |
| Runtime health         | `scripts/production/healthcheck.mjs`, API `/api/v1/health/ready` | Check real readiness with local dependencies and account for request timeouts                                                   |
| Backup                 | `scripts/production/postgres-backup.sh`                          | Read-only dump + checksum exists; _restore rehearsal_ still missing evidence                                                    |
| Engineering acceptance | `scripts/verify-stream-009-8.mjs`                                | User reported 14/14 offline PASS; not evidence of live infrastructure                                                           |
| Browser checks         | `apps/web/tests/e2e/`                                            | Run read-only smoke first; any modifying E2E needs explicit opt-in and disposable data                                          |

## Work sequence / proposed STREAM-010 scope

1. **010.1 Delivery inventory:** confirm intended release checkout, review Git tracked files and config; retain unresolved runtime gates.
2. **010.2 Docker/local deployment:** build four images and validate a localhost-only full-stack run, without weakening existing production fail-closed rules.
3. **010.3 CI/artifact delivery:** actually verify GitHub Action jobs on the intended commit and decide whether immutable GHCR images are useful; do not publish/deploy without explicit approval.
4. **010.4 Database recovery:** isolated migration, analytics retention rollback, backup/checksum and test restore, with documented rollback steps.
5. **010.5 Local smoke/E2E:** API/worker/storage integration, upload/transcode/playback, read-only Playwright first; separate write-test approval.
6. **010.6 Documentation/release preparation:** README, architecture/ERD, operating guide, screenshots, security/deployment limitations, release notes.
7. **010.7 Closure:** combine verified evidence, review staged diff/CI, merge, and optionally publish a tagged release after approval.

## Important environment separation

- `compose.yaml` only boots local **dependencies** (PostgreSQL, Redis, S3-compatible storage); web/API/worker currently run on host in that dev flow.
- `deploy/compose.production.yml` is a hardened **application-only** template with external dependencies. Its preflight requires production secrets, HTTPS origins and TLS Redis. Never paste demo/local secrets into it or disable its checks just to make it boot on localhost.
- 010.2 should use a dedicated opt-in local integration deployment/smoke flow rather than run the production template as if it were the development stack.
- Bind developer-accessible ports to `127.0.0.1`; do not expose storage console, PostgreSQL, Redis, API or web to the Internet.

## Evidence ledger (do not mark PASS without outputs)

| Gate                            | Status at 010.1 handoff | Required evidence                                                       |
| ------------------------------- | ----------------------- | ----------------------------------------------------------------------- |
| STREAM-009.8 offline regression | **USER_REPORTED_PASS**  | Terminal output: 14/14 and 009.6 11/11 (reported by user)               |
| GitHub CI                       | **UNVERIFIED**          | PR URL, commit SHA, three jobs green, action/log review                 |
| Real Docker                     | **UNVERIFIED**          | Images built, Compose configuration validates, localhost runtime health |
| Disposable PostgreSQL           | **UNVERIFIED**          | Migration status/deploy, retention rollback smoke, test DB identifier   |
| Local dependencies and worker   | **UNVERIFIED**          | PostgreSQL/Redis/S3 health; retry, shutdown and FFmpeg HLS fixture      |
| Backup and restore              | **UNVERIFIED**          | Dump integrity, checksum verification, isolated restore result          |
| Browser E2E                     | **UNVERIFIED for 010**  | Read-only Playwright results; write tests opt-in only                   |
| Release                         | **NOT_APPROVED**        | Reviewer and operator decision, Git/CI evidence, documentation          |

## First commands (read-only, safe)

```bash
# From the intended feature branch; review uncommitted changes before merge.
git status -sb
git diff --check
git diff --cached --check
git diff --cached --stat

# 010.1 source inventory; does not connect to or mutate Docker, Git or DB.
node --test scripts/tests/verify-stream-010-1.test.mjs
node scripts/verify-stream-010-1.mjs
node scripts/verify-stream-010-1.mjs --plan
```

To start the next milestone after reviewed/approved merge:

```bash
git switch main
git pull --ff-only origin main
git switch -c feature/stream-010-delivery
```

If STREAM-009 has not been merged yet, **do not discard or rebase uncommitted 009 changes** and do not create a new feature branch from an unreviewed worktree. Finish PR/CI decisions first.

## What this does _not_ certify

The verifier reads file contents only. It cannot prove that CI ran, Docker images built, secrets were provisioned, PostgreSQL migrations succeeded, Redis failed closed, FFmpeg worked under load, backups restored, or a release was approved. Keep these explicitly open until verified on the intended environment.
