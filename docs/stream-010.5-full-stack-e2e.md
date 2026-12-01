# STREAM-010.5 — Local Docker Full-Stack Smoke & Playwright E2E

## Scope and trust boundary

STREAM-010.2 proved four localhost GETs. This task reuses the existing browser specs to verify navigation, auth/creator analytics, browser uploads to S3, signed HLS playback and optionally an actual API-outbox/worker transcoding roundtrip. It does **not** add API endpoints, dependencies, database migrations or a public deployment. The original `playwright.config.ts` is left unchanged: `playwright.docker.config.ts` targets the already-running Docker web container and does not start development servers.

**These tests are not production certification.** Use a disposable localhost database, storage buckets and test creator, especially for write modes. Do not run these scenarios against production or shared user data. User reported STREAM-010.4 offline tests passing; the **real backup/restore** remains open until explicitly run, as do GitHub Actions results.

## Environment: Docker on localhost

Already validated by STREAM-010.2: `127.0.0.1:4000` direct API; web `127.0.0.1:8081` (user chose 8081 to avoid a port conflict); PostgreSQL, Redis and S3 localhost services. Worker must be running for transcoding. Check status using the existing overlay; do not run `down -v` (it destroys named-volume data).

```sh
docker compose -f compose.yaml -f deploy/compose.local-apps.yml ps
node scripts/smoke-stream-010-2.mjs --web-port 8081
```

The E2E runner performs these four GET-only smoke checks before starting any browser or FFmpeg scenario. Its target is always **127.0.0.1**; API port is fixed at 4000 to match existing E2E specs. If your API is on another port, first align your environment rather than silently pointing scripts at an unexpected host. The runner never creates containers, runs migration, performs a retention purge or executes a release.

Before E2E, ensure the Docker app and the _host-side_ test cleanup scripts agree on the disposable DB and S3 credentials. The browser upload test calls `apps/api/scripts/upload-e2e-cleanup.ts` from the host to clean disposable test identities; missing/mismatched host `.env` can leave test data behind. Do not disable the cleanup to force a pass. A static `healthy` container does not validate the browser's ability to resolve signed S3 URLs.

## 1. Offline validation (no service interaction)

```sh
node --test scripts/tests/stream-010-5-runner.test.mjs scripts/tests/verify-stream-010-5.test.mjs
node scripts/verify-stream-010-5.mjs
node scripts/run-stream-010-5.mjs --plan
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
git diff --check
```

## 2. Browser modes and evidence

Run in the project root. `--web-port 8081` matches the current localhost Docker deployment. The `--plan` option does not call any service.

**Public navigation (3 tests, no application writes):**

```sh
node scripts/run-stream-010-5.mjs --public --web-port 8081
```

Requires demo catalog category data for the discovery test. Expect creator auth redirect, discovery search/filter navigation, history auth redirect.

**Authenticated creator/history read (6 tests, no watch-progress update):**

```sh
export STREAMLAB_E2E_PLAYBACK_EMAIL='creator-e2e@example.invalid'
read -rs 'STREAMLAB_E2E_PLAYBACK_PASSWORD?E2E password: '
echo
export STREAMLAB_E2E_PLAYBACK_PASSWORD
node scripts/run-stream-010-5.mjs --read --web-port 8081
```

The test creator must own at least one video for the analytics-detail test. Login can still refresh authentication sessions/cookies; “read” means no _video/content/analytics write scenario_. Progress-seek is excluded. Avoid sharing credentials or browser traces.

**Small browser S3 upload (4 tests; writes disposable data):**

```sh
export STREAMLAB_E2E_UPLOAD_WRITE=1
node scripts/run-stream-010-5.mjs --upload --web-port 8081
unset STREAMLAB_E2E_UPLOAD_WRITE
```

Uses existing upload-security E2E with unique `@example.invalid` test users, direct browser PUT to S3, owner-isolation checks, invalid file checks and interrupted-upload resume. Tests create DB records/storage objects and invoke the existing cleanup. The >100-MiB multipart scenario is **not** selected. Browser origin (`http://127.0.0.1:8081`) must be allowed by the S3 bucket CORS for PUT/OPTIONS and ETag; signed S3 URLs must resolve from the browser. A presigned URL containing the Docker-only hostname `storage` cannot resolve in host Chromium. Fix the endpoint/signing setup using the existing configuration guidance; never disclose signed URLs or weaken ownership/CORS to make tests pass.

**Real READY video / signed HLS (1 browser test, may write progress/analytics):**

```sh
export STREAMLAB_E2E_PLAYBACK_VIDEO_ID='<EXISTING-READY-UUID>'
export STREAMLAB_E2E_PLAYBACK_WRITE=1
node scripts/run-stream-010-5.mjs --playback --web-port 8081
unset STREAMLAB_E2E_PLAYBACK_WRITE
```

Requires a playable READY video and browser-reachable S3 segment URLs. To view a private video, use matching test creator credentials. Verifies media becomes playable and a non-proxied segment returns 200. Does not prove new transcoding occurred in this invocation.

**Analytics write (1 browser test, persistent counters):**

```sh
export STREAMLAB_E2E_ANALYTICS_VIDEO_ID='<CREATOR-OWNED-READY-UUID>'
export STREAMLAB_E2E_ANALYTICS_WRITE=1
node scripts/run-stream-010-5.mjs --analytics-write --web-port 8081
unset STREAMLAB_E2E_ANALYTICS_WRITE
```

Requires the same test creator email/password and a creator-owned sufficiently long READY video; expects a qualifying playback event and increased all-time creator totals. It intentionally does not undo the analytics aggregates.

**Actual FFmpeg / outbox / worker (integration, not browser):**

```sh
export STREAMLAB_E2E_TRANSCODING=1
export STREAMLAB_E2E_DISPOSABLE_DB=1
node scripts/run-stream-010-5.mjs --transcoding --web-port 8081
unset STREAMLAB_E2E_TRANSCODING STREAMLAB_E2E_DISPOSABLE_DB
```

Reuses the existing `pnpm --filter @streamlab/api smoke:transcoding:e2e` (real FFmpeg and DB/storage writes, with existing cleanup). Requires FFmpeg on the host, host-accessible PostgreSQL/S3 credentials and an independently running worker/API dispatcher. A synthetic 2-second video exercises upload -> outbox -> worker -> HLS asset. Use a disposable database and storage and review the existing script's cleanup semantics before running. This is separate from browser upload because the browser upload test's minimal MP4 signature is **not** a decodable video.

## 3. Known limits and troubleshooting

- **S3 signed host mismatch:** Docker API can reach `http://storage:9000`, host Chromium cannot. Do not claim HLS or upload PASS until the browser actually requests S3; review public signing endpoint and bucket CORS. Never print signed URL or credentials in logs.
- **No sample data:** Public discovery needs seeded categories. Creator analytics needs a creator with at least one video. READY playback and analytics writes need an existing playable fixture.
- **Port mismatch:** Docker web is on 8081, not 5173. The new Docker Playwright config and upload fixture fix handle this without touching the existing Vite test config.
- **Auth rate limiting:** Existing E2E upload registers two disposable identities; avoid running multiple suites concurrently or weakening limits. The runner uses one browser worker.
- **Persistent effects:** Browser upload and transcoding have cleanup scripts, but process failures can leave records or storage objects. Playback/watch progress and analytics events can persist even when tests pass.
- **Unverified delivery gates:** Real STREAM-010.4 backup/restore, GitHub Actions `quality`, `security-regression`, `analytics-postgres`, and `artifact-delivery`, any Redis failover, and release approval require separate evidence.

## 4. Acceptance and handoff

Record sanitized results for the four read-only HTTP checks, browser `--public` and `--read`, optionally `--upload`, `--playback`, `--analytics-write`, and `--transcoding` when fixture and opt-ins are available. Report exact passed/failed/skipped counts per selected suite; do not call an opted-out test successful. Keep authenticated, signed URL, DB dump, and browser trace material private. Any failed E2E test blocks that respective acceptance gate but does not invalidate earlier 010.2 liveness.

The next task, STREAM-010.6, covers README, architecture/ERD, operational documentation, screenshots and release preparation; STREAM-010.7 combines evidence without asserting production certification.
