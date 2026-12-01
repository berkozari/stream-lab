# StreamLab — Localhost operator guide (STREAM-010.6)

**Scope:** opt-in local Docker app stack (`compose.yaml` + `deploy/compose.local-apps.yml`). This guide does **not** authorize production deployments, migrations, restoration into an existing DB, analytics purges, or deleting Docker volumes.

## 1. Prerequisites and safety

- Use local Docker Desktop with a **local** context; never target a remote production Docker host for E2E/restore scripts.
- `.env` is git-ignored. Compare with `.env.example`; use generated, development-only auth/playback secrets and separate database/storage passwords. Do not print `.env` or publish signed S3 URLs.
- Node 24, pnpm from the repository `packageManager`, Docker Compose and project dependencies installed.
- Ensure ports 4000, 5432, 6379 and 9000–9001 are only exposed locally; choose a free web port (8081 was used to avoid an 8080 collision).

## 2. Local build and start

```sh
# Root .env: STREAMLAB_LOCAL_WEB_PORT=8081 if 8080 is taken.
docker compose -f compose.yaml -f deploy/compose.local-apps.yml config --quiet
docker compose -f compose.yaml -f deploy/compose.local-apps.yml build api worker web
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d postgres redis storage
# Before starting a new checkout, verify its Prisma migration status separately.
pnpm --filter @streamlab/api db:migrate:status
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d api worker web
docker compose -f compose.yaml -f deploy/compose.local-apps.yml ps
node scripts/smoke-stream-010-2.mjs --web-port 8081
```

`--web-port` must match the configured `.env` override. The local API is `127.0.0.1:4000` and Docker web was tested at `127.0.0.1:8081`. Do not copy `deploy/compose.production.yml` into local deployment just to bypass preflight.

## 3. Media processing / upload troubleshooting

| Symptom                           | First check                                                                                 | Safe next step                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Browser upload waits indefinitely | Presigned S3 host uses container-only `storage:9000`; CORS missing browser localhost origin | Confirm browser-reachable signing endpoint and the allowlisted origin; keep private credentials hidden |
| `FFPROBE_EXECUTION_FAILED`        | `FFPROBE_PATH` points to macOS directory inside Docker                                      | Local worker override to `/usr/bin/ffprobe` and `/usr/bin/ffmpeg`; recreate worker only                |
| `FAILED` after retries            | BullMQ `failedReason`, attempts and job id                                                  | Inspect target job state read-only; do not mass-retry or delete unknown jobs                           |
| Not `READY` just after complete   | Outbox/worker moves video through `QUEUED`/`PROCESSING`                                     | Wait for expected state transition; do not force metadata to `READY`                                   |
| S3 signed HLS fails in browser    | Segment URL reachability/authorization and network response                                 | Check browser trace carefully; never post entire signed URLs publicly                                  |

Example _read-only_ worker executable inspection:

```sh
docker compose -f compose.yaml -f deploy/compose.local-apps.yml \
  exec -T worker sh -lc 'printf "FFPROBE=%s\\nFFMPEG=%s\\n" "$FFPROBE_PATH" "$FFMPEG_PATH"; command -v ffprobe; command -v ffmpeg'
```

If `.env` contains `/Users/...` FFmpeg paths (for host scripts), use **local Compose worker environment overrides** for container paths; do not change the host executable to a Docker path. Confirm the resolved override without printing other environment variables.

## 4. Browser and integration evidence

```sh
node scripts/run-stream-010-5.mjs --plan
node scripts/run-stream-010-5.mjs --public --web-port 8081
node scripts/run-stream-010-5.mjs --read --web-port 8081
```

The `--read` mode needs creator test credentials. It can update auth sessions but is not a write scenario for analytics/video records. `--upload`, `--playback`, `--analytics-write` and `--transcoding` are **write modes** and require exact opt-in variables plus disposable database/storage. Follow [the E2E procedure](../stream-010.5-full-stack-e2e.md), not generic force flags.

## 5. Database, backups and stop procedure

- Read-only migration check: `pnpm --filter @streamlab/api db:migrate:status`.
- Back up using the [STREAM-010.4](../stream-010.4-database-backup-restore.md) tool only with a private destination outside Git; an isolated restore rehearsal requires its explicit acknowledgement.
- `pnpm --filter @streamlab/api analytics:retention` is **dry-run by default**. Do not enable destructive retention in this workflow.
- Stop application services without destroying local databases:

  ```sh
  docker compose -f compose.yaml -f deploy/compose.local-apps.yml stop web worker api
  ```

**Never run `docker compose down -v` as a smoke-test cleanup**: it removes named-volume data. Keep dumps, credentials, Playwright traces, object URLs and actual PII out of Git, CI artifacts and portfolio screenshots.

## 6. Release boundary

The local Docker and browser E2E checks establish localhost integration functionality. Actual GitHub Actions execution, backup/restore rehearsal, staging, observability alerting, disaster recovery and human release approval remain separately assessed in [release gates](../release/stream-010.6-release-gates.md).
