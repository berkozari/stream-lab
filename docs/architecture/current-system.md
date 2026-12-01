# StreamLab — Current system architecture (STREAM-010.6)

This document describes the **implemented** localhost VOD system in the checked-out source, rather than the original STREAM-001 design proposal. It complements, and does not retroactively replace, the accepted [ADRs](../adr/README.md).

## Components and trust boundaries

```mermaid
flowchart LR
  Browser[React / Vite browser]
  Nginx[Nginx local static web and API proxy]
  API[Express API / auth / ownership]
  PG[(PostgreSQL / Prisma)]
  Redis[(Redis / BullMQ)]
  Worker[Node worker / FFprobe / FFmpeg]
  S3[(S3-compatible object storage)]

  Browser -->|same-origin /api requests| Nginx
  Nginx --> API
  Browser -->|presigned PUT and signed media requests| S3
  API -->|durable metadata / outbox| PG
  API -->|dispatch and shared rate-limit counters| Redis
  API -->|verify original / generate signed access| S3
  Worker -->|consume jobs| Redis
  Worker -->|leases / media state / renditions| PG
  Worker -->|original download and HLS publish| S3
```

In the localhost Compose overlay, web/API, PostgreSQL, Redis and storage use **loopback-bound host ports**; the worker has no exposed port. An S3 host reachable _inside Docker_ (for example `storage:9000`) is not necessarily reachable by Chromium on the host: direct browser uploads and HLS URLs need a separately configured browser-reachable endpoint.

## Main flows

1. **Account/auth:** Express routes handle login/registration and JWT-based access sessions; refresh-token sessions are persisted in PostgreSQL, with CSRF protection on applicable cookie-auth flows. Authentication and resource ownership remain API decisions.
2. **Creator upload:** Create video/upload records, request signed single/multipart operations, upload bytes directly from browser to S3, then complete on API. The API verifies the stored object; the browser is never trusted to declare integrity.
3. **Reliable processing:** Completion writes a durable `VideoTranscodeOutbox` intent in PostgreSQL. Dispatcher/BullMQ passes versioned jobs to the worker. The worker uses a lease, verifies original media with FFprobe, enforces resource budgets, transcodes HLS via FFmpeg, publishes output to S3 and advances to `READY`. Retry/failure and orphan cleanup are explicit.
4. **Watch/playback:** API authorization gates video availability; signed HLS manifest/segment delivery supports playback. Client stores per-user `WatchProgress` separately from playback analytics.
5. **Analytics:** `PlaybackAnalyticsSession` records qualified sessions with deduplication. Retention rolls old aggregate totals into `VideoAnalyticsArchive` before purging raw sessions, keeping all-time creator counters coherent.

## Ownership boundaries

| Component             | Responsibilities                                                                  | Avoid                                                      |
| --------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Web                   | UI, auth flows, query state, browser upload, player                               | Credentials for object storage or trusted processing state |
| API                   | Auth, authorization, validation, metadata, upload completion, playback, analytics | Running FFmpeg in an HTTP request                          |
| Worker                | FFprobe/FFmpeg, retry, lease/recovery, HLS delivery objects                       | Owning Prisma migrations or serving public API             |
| PostgreSQL            | Durable application state and outbox                                              | Raw video binary                                           |
| Redis                 | Queue delivery and shared rate limits                                             | Being the only durable processing intent                   |
| S3-compatible storage | Original and transcoded objects                                                   | Accepting unsigned, unrestricted browser changes           |

## Security, operability and limitations

- Local API uses correlation IDs and request logging; worker writes structured logs and bounded queue snapshots. Queue counters alone do not supply an alerting service.
- API trusted proxy CIDRs are explicit; production requires shared Redis rate-limit counters and vetted secrets.
- Docker worker paths must refer to **container** binaries (`/usr/bin/ffprobe`, `/usr/bin/ffmpeg`). Host-specific paths in a root `.env` caused a local transcoding failure and are not portable into containers.
- Source code and localhost E2E tests do not certify public TLS ingress, persistent monitoring/alerting, cross-instance scaling or disaster recovery.

See [local operator guide](../development/localhost-operations.md) and [release evidence](../release/stream-010.6-release-gates.md).
