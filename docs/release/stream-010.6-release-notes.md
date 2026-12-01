# StreamLab — Draft release notes (STREAM-010.6)

**Status: DRAFT / NOT RELEASED.** Project package version remains `0.1.0` in `package.json`. No Git tag, GitHub Release, public deployment or production approval is asserted by this file.

## Highlights available in localhost builds

- Authentication and protected creator workflows with refresh sessions and CSRF protections.
- Video metadata, direct-to-S3 uploads, integrity verification, multipart upload and resume.
- Durable upload-to-transcode handoff using PostgreSQL outbox and Redis/BullMQ.
- FFprobe/FFmpeg processing and HLS output, with worker retry/lease/recovery logic.
- Signed HLS playback, discovery/search, watch progress/history and creator analytics.
- Session analytics retention/archive that preserves all-time aggregate counters.
- Security hardening (Redis rate limiting, proxy trust, secret example hygiene) and structured observability.
- Local Docker delivery, CI quality/security/PostgreSQL workflows, checksummed build artifact design, database backup/restore rehearsal tooling and Playwright E2E verification flows.

## Engineering fixes surfaced during validation

- Browser presigned S3 URL and CORS origin were aligned with localhost Docker port 8081, while the API kept its internal S3 connection.
- Playwright analytics and upload selection/assertions were made consistent with runtime behavior; disposable upload cleanup respects `VideoTranscodeOutbox` foreign keys.
- Docker worker executable settings were corrected locally to use `/usr/bin/ffprobe` and `/usr/bin/ffmpeg`, avoiding inherited macOS paths.

## Verification status

The user reported successful localhost HTTP, Playwright, S3 upload, HLS playback, analytics write and full transcoding roundtrip checks. The final transcoding output reported `READY`, one HLS rendition and baseline mode. **These are local integration results only.**

The actual GitHub Actions run/artifact, isolated PostgreSQL backup/restore result, staging configuration, release review and production deploy are **pending independent evidence or approval**. Detailed status: [release gates](stream-010.6-release-gates.md).

## Known limitations

- Local-only demo focus; no Internet-facing or production-ready claim.
- Public TLS ingress, complete secret rotation, external logging/alerts, high-load performance tests and disaster recovery evidence remain outside current verified scope.
- Media asset deletion/analytics retention must respect migration, backup, legal and operational policies. No destructive job is run as part of documenting the release.

## Candidate release procedure (not executed)

1. Complete STREAM-010.6 documentation and screenshots using only synthetic demo data.
2. Run the updated source/doc audit, lint, typecheck, formatting, build and the documented offline regression.
3. Verify the real GitHub workflow on the intended commit; review four jobs, artifact manifest and commit SHA.
4. Confirm disposable PostgreSQL migration and actual isolated backup/restore output, with sensitive results kept private.
5. Review PR/diff, security and operations checklist; record explicit reviewer/operator go/no-go.
6. Only after approval decide whether to create a tag/release or deployment (not performed by the scripts supplied here).
