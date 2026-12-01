# Creator analytics

The system records qualified playback sessions, deduplicates retries and aggregates creator-level and per-video metrics with supported date windows. It maintains `PlaybackAnalyticsSession` and `VideoAnalyticsArchive` data to preserve meaningful all-time totals after raw-event retention.

- Session writes require valid viewer/session capability and must reject unauthorized or duplicate cross-viewer writes.
- Creator read APIs check video ownership and safe filter inputs.
- Retention/archive processing has dry-run and explicit apply boundaries; it is **not** a normal startup action.
- Integration tests use disposable PostgreSQL when database writes are involved.

See [ER diagram](../database/current-er-diagram.md), [system overview](../architecture/current-system.md) and [security controls](../operations/security-and-monitoring.md).
