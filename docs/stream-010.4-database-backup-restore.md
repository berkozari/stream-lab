# STREAM-010.4 — Local migration, backup and restore evidence

## Scope and boundaries

This task validates the localhost Docker PostgreSQL setup created in STREAM-010.2. It extends (does not replace) `scripts/production/postgres-backup.sh` from STREAM-009.7. **No migration is performed automatically.** Existing user/video data, Redis, and S3 buckets are not intentionally changed by these scripts.

The host-side backup command is **read-only against PostgreSQL** (`pg_dump -Fc` via `docker compose exec -T postgres`). It writes a private `.dump` and `.dump.sha256` to a caller-selected directory **outside the Git repository**; the directory must already exist. `pg_restore --list` checks archive structure. Backup outputs can contain personal information and credentials stored in application rows: never upload them to ChatGPT/GitHub or commit them. Use encrypted storage, strict permissions, retention and secure disposal.

The restore rehearsal **never targets the source database**. It starts a fresh `postgres:17-alpine` container with `--network none`, no published ports, no bind mounts and no named Docker volume, restores the archive through standard input, checks migration metadata and four required tables, then forcibly removes the container **and its anonymous data volumes** in `finally`. The only password used for this container is freshly generated, throwaway, unrelated to your environment. `pg_restore` uses a single transaction and `--exit-on-error`. A typed `--ack` is required. The scripts refuse remote Docker contexts and Docker hosts.

The SHA-256 companion detects corruption between capture and verification, **not malicious replacement of both the archive and checksum**. The `PGDMP` magic and `pg_restore --list` alone do not guarantee a successful recovery: the isolated restore rehearsal is required.

## Exact local procedure

Prerequisites: Docker Desktop is using a **local Unix-socket context**; `streamlab-postgres-1` is running and healthy; the database has the intended schema. Do not change Docker context to a remote daemon for these commands. Run from the repository root.

1. Check actual Prisma migration status (read-only). This is evidence, not permission to migrate:

   ```bash
   pnpm --filter @streamlab/api db:migrate:status
   docker compose -f compose.yaml ps postgres
   ```

   Confirm migration `20261127100000_analytics_retention_archive` is applied. If not, stop: plan an approved schema migration separately. **Do not run `migrate dev`, `migrate deploy`, retention `--apply`, or a seed as part of this task.**

2. Create a private destination **outside** the source tree, and run the local backup:

   ```bash
   mkdir -p "$HOME/streamlab-backups"
   chmod 700 "$HOME/streamlab-backups"
   ARCHIVE="$HOME/streamlab-backups/streamlab-local-$(date -u +%Y%m%dT%H%M%SZ).dump"
   node scripts/delivery/backup-stream-010-4.mjs --out "$ARCHIVE"
   ```

   This streams from the known Compose `postgres` service, using the container's PostgreSQL environment rather than putting `DATABASE_URL` in CLI arguments. It refuses overwrites, symlinks and in-repository output paths. If the service is not healthy or archiving fails, the command fails and does not report success.

3. Practice restore into an isolated **disposable local container**:

   ```bash
   node scripts/delivery/restore-stream-010-4.mjs \
     --archive "$ARCHIVE" \
     --ack disposable-local-container
   ```

   Expect two PASS messages: SHA-256 validation and actual restore/migration schema evidence. The container has no network or port publishing; any image-created anonymous volumes are removed during cleanup. The verification requires at least one completed migration, completed archive migration and presence of `User`, `Video`, `PlaybackAnalyticsSession` and `VideoAnalyticsArchive` tables. Failure to find these means the backup is older than the target schema or incompatible.

4. Record **redacted evidence only**: migration status (without connection URLs), backup/restore PASS messages, and Docker container status. Do not paste user records or backup file contents. Verify there is no lingering `streamlab-0104-restore-*` container:

   ```bash
   docker ps --filter name=streamlab-0104-restore
   git status --short
   ```

5. Validate analytics rollback behavior **only in a disposable test database** or the dedicated `analytics-postgres` GitHub Actions job:

   ```bash
   ANALYTICS_INTEGRATION_ACK=disposable-database pnpm --filter @streamlab/api smoke:analytics:retention
   ```

   This integration smoke uses real PostgreSQL inside a rollback-only transaction, but it still writes and locks rows while running. **Never run it against a valuable local/staging/production database.** The backup restore rehearsal cannot substitute for this test. A CI job cannot be counted as passing until its real run is confirmed.

## Failure and recovery decisions

- If migration status is behind, obtain approval, verify backups and maintenance window; `migrate deploy` is a schema-changing operation requiring a separate decision. Prisma migrations are not automatically reversed.
- If `pg_restore --list`, SHA-256, schema checks or the isolated restore fails, reject the backup as unverified, investigate, and take a new one after repairs. **Never restore into the source database** or any production/staging database from this rehearsal.
- If a backup/restore tool exits prematurely, check for leftover disposable containers and remove only a container whose name begins with `streamlab-0104-restore-` after verifying ownership. The scripts clean up on normal failures and SIGTERM/SIGINT; SIGKILL or host crashes still require operator review.
- If application data need actual recovery, this rehearsal is not a DR procedure. Secure approvals, downtime, data loss window, object storage consistency, backup provenance, and Redis/worker reconciliation must be considered separately. An actual restore may overwrite subsequent writes.

## Static and runtime acceptance

```bash
node --test scripts/tests/stream-010-4-*.test.mjs scripts/tests/verify-stream-010-4.test.mjs
node scripts/verify-stream-010-4.mjs
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
git diff --check
```

All offline gates may pass without any database or Docker runtime: **UNVERIFIED** must remain for actual migration status, real local backup and isolated restore until the above runtime steps complete. Even a successful local restore does not certify production backups, remote TLS, scheduling, S3 recovery or release approval. STREAM-010.5 will separately address browser E2E and full stack flows.
