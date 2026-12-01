# StreamLab — Full-stack VOD case study

**Project type:** self-directed full-stack video platform / engineering portfolio. **Stage:** localhost demo and delivery preparation; **not a public production service**.

## Problem

Video streaming is not a single upload endpoint. A reliable VOD platform must accept media without proxying huge files through an API, survive queue/worker failures, protect restricted content, and keep creator/watch analytics meaningful even as raw events age out.

## Implementation

- **React / TypeScript frontend:** creator upload/dashboard, discovery, search, video detail, HLS playback, watch history and resumable user-facing flows.
- **Express / Prisma backend:** session-aware auth, ownership checks, upload-session integrity, playback authorization, per-user watch state and creator analytics.
- **Durable asynchronous transcoding:** PostgreSQL `VideoTranscodeOutbox` bridges DB state with Redis/BullMQ dispatch. A separate worker handles FFprobe, FFmpeg/HLS output, resource budgets, leases, retries and cleanup.
- **Direct object storage:** browser single/multipart PUTs use short-lived signed operations. Backend completion verifies uploaded media; original and HLS assets use S3-compatible storage.
- **Data lifecycle:** raw playback sessions are archived to aggregate all-time counters before retention purge, avoiding accidental creator KPI loss.
- **Operational foundation:** Docker localhost stack, structured logs/request correlation, Redis-backed rate-limit policy, Playwright tests, CI artifact integrity checks and recovery tooling.

## Architecture and design decisions

See [current architecture](../architecture/current-system.md), [ER diagram](../database/current-er-diagram.md), and [ADRs](../adr/README.md). Notable trade-offs are durable PostgreSQL intent versus transient Redis job state; direct-to-storage rather than API upload proxying; user watch progress versus analytics sessions; and host-compatible signed URLs alongside Docker-internal service endpoints.

## Evidence, not performance claims

User-reported localhost results from STREAM-010.2/010.5:

| Scope                                      | Result                                                                                      |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| API readiness, reverse proxy and web smoke | 4/4 PASS                                                                                    |
| Public Playwright navigation/security      | 3/3 PASS                                                                                    |
| Creator analytics browser scenarios        | Previously failing two tests retested: 2/2 PASS; other four reported PASS separately        |
| Browser S3 upload ownership/resume         | Reported successful after host-reachable signing, CORS and E2E cleanup fixes                |
| HLS playback                               | Reported PASS                                                                               |
| Qualified analytics write                  | 1/1 PASS, observed 6.5-second test duration                                                 |
| Real FFmpeg pipeline                       | `upload → QUEUED → outbox → BullMQ → FFmpeg → S3 → READY`; 1 rendition, baseline mode, PASS |

A separate local `/health` micro-sample earlier measured 40/40 valid GET responses, p50 ~0.4 ms and p95 ~1.8 ms. **This is not a capacity/load-test result or a production latency guarantee.**

The first transcoding E2E failed because Docker inherited host-specific `/Users/.../ffprobe` and `/Users/.../ffmpeg` paths. The local container override to `/usr/bin/...` resolved the reported failure. This illustrates the value of testing real host/container boundaries rather than relying on mocks.

## Screenshots / demo media

Capture only sanitized, locally generated demo content. Suggested images: creator dashboard, upload/resume, watch page/HLS playback, discovery and watch history. Use [the screenshots checklist](screenshots/README.md); no screenshots are included in the repository until supplied and reviewed. Never include developer `.env`, test credentials, signed URLs, unredacted browser traces or real user content.

## What remains

Real GitHub Actions/validated artifact confirmation and PostgreSQL isolated backup/restore are not yet evidenced in this conversation. A public release, production monitoring/SLOs, security assessment, real scale tests and operator approval are **not claimed**. See [release evidence ledger](../release/stream-010.6-release-gates.md).
