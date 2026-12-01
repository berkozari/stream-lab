# Security, performance and observability

Security boundaries include JWT access, rotating refresh sessions, CSRF checks where cookie authentication is involved, ownership-based authorization, Redis-backed shared rate limiting, trusted proxy configuration, guarded upload completion and worker resource budgets.

Operational signals:

- API structured logging with server-generated request ID and sensitive field redaction.
- PostgreSQL/Redis readiness probes; process liveness is a separate concern.
- Worker `job_failed`, `worker_error` and bounded `queue_metrics` events for waiting/active/delayed/failed counts.
- Health and queue counters are useful diagnostics, **not** evidence of external alerting or SLA compliance.

Do not emit bearer tokens, cookies, query-signed playback capabilities, arbitrary error objects or full job payloads to logs. Real public ingress, TLS, managed alerts, retention policies, SLO thresholds and disaster recovery require separate validation. Test rate limiting, IDOR protection, parser budgets, analytics retention and failure recovery using isolated data.

## Secure rollout and resource budgets

Worker startup validates `TRANSCODE_MIN_SCRATCH_FREE_BYTES` and the configured resource ceilings. An
`UnrecoverableError` represents a permanently invalid media/configuration boundary, while some
Scratch-space failures are retryable. FFmpeg CPU, elapsed time, source duration, dimensions and HLS
object budgets remain bounded. Check host/container executable paths before staging deployment;
production monitoring must not leak source URLs, credentials or job payloads. Observe the global
BullMQ queue snapshot (do not sum identical global queue counts from each worker replica).

The API should use `RATE_LIMIT_STORE=redis` for production. Redis unavailability must fail closed
for protected routes; read the configured trusted-proxy rules before changing forwarded IP handling.

## Analytics retention rollout and rollback

Do not purge until every API replica is archive-aware. First validate the additive migration, then
exercise retention against disposable staging PostgreSQL with Redis/worker interactions observed.
Rollback must stop the retention writer before reverting compatible application code; never truncate
archived totals or run a production purge in response to a failing smoke test. Analytics retention
is a separately approved data-lifecycle operation, not a default startup task.

## Availability, performance and recovery

Track PostgreSQL and Redis readiness, p95 API latency, worker shutdown, bounded queues and worker
failure reasons. A CI fixture or localhost probe does not establish production load capacity.
Real backup and restore tests, TLS configuration and alert routing need their own evidence and
operator approval. Offline test evidence and a missing production readiness gate mean approval is
NOT GRANTED; evidence remains UNVERIFIED until independently inspected. Local browser tests require
a disposable database; recovery must not touch the source environment.
