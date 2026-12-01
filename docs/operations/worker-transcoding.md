# Transcoding worker and reliable processing

Upload completion creates a `VideoTranscodeOutbox` record, dispatched into Redis/BullMQ. The dedicated worker claims a database lease, obtains the verified original from private storage, probes with FFprobe and transcodes bounded HLS renditions with FFmpeg. It uploads manifests/segments and commits video `READY` with lease fencing. Retries, stale jobs and duplicate jobs are controlled; a failed attempt does not imply a READY video.

Worker runtime boundaries:

- Enforce duration, pixel, scratch-space and FFmpeg process-time budgets.
- Require writable isolated scratch and trusted container-level executable paths.
- In Docker, `FFPROBE_PATH=/usr/bin/ffprobe` and `FFMPEG_PATH=/usr/bin/ffmpeg`; macOS host executable paths must not leak into worker containers.
- Do not log raw job data, unbounded stderr, signed S3 URLs or user credentials.

For a failed job, inspect the BullMQ state, attempt count and sanitized failure code. Do not reset video status or force retries in a valuable database. See [local operations](../development/localhost-operations.md) and [security](security-and-monitoring.md).

## Isolated queue/recovery tests

A dedicated failure-recovery integration suite verifies PostgreSQL lease reconciliation and
BullMQ waiting/failed/completed job states without running a production FFmpeg worker. Use only
a migrated disposable database whose name ends in `_test`, and explicitly acknowledge both DB
and Redis testing (`STREAMLAB_TEST_DB=1` and `STREAMLAB_TEST_REDIS=1`):

```bash
STREAMLAB_TEST_DB=1 STREAMLAB_TEST_REDIS=1 pnpm --filter @streamlab/api test:transcoding:failure:live
```

This test must not interrupt shared Redis, touch production buckets or change job keys outside
its own temporary queue names. Physical service outages and full FFmpeg termination recovery
need a separately authorized staging exercise.
