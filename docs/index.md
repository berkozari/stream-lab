# StreamLab technical documentation

The repository [README](../README.md) is the project entry point. This index routes readers to maintained domain and operational guidance; it does not preserve temporary installer steps.

## Architecture and data

- [Current system and trust boundaries](architecture/current-system.md)
- [Authentication flow](architecture/auth-flow.md)
- [Prisma entity relationships](database/current-er-diagram.md)
- [Architecture decisions](adr/index.md)

## User-facing features and contracts

- [API, video management and uploads](api/videos-and-uploads.md)
- [HLS playback](features/playback.md)
- [Search, categories and watch history](features/discovery-and-history.md)
- [Creator analytics](features/creator-analytics.md)

## Security and operations

- [Upload threat model](security/upload-threat-model.md)
- [Security and monitoring controls](operations/security-and-monitoring.md)
- [Transcoding worker](operations/worker-transcoding.md)
- [Local Docker](development/localhost-operations.md)
- [Full-stack testing](operations/e2e-testing.md)
- [Backup and isolated restore](operations/backup-and-restore.md)
- [CI artifacts](operations/ci-artifacts.md)
- [Local delivery boundaries](operations/local-delivery.md)

## Portfolio and release

- [Case study](portfolio/streamlab-case-study.md)
- [Screenshot privacy checklist](portfolio/screenshots/checklist.md)
- [Release evidence and approval status](release/evidence-and-approval.md)
- [Draft release notes](release/release-notes.md)

Only runtime evidence from the environment actually tested may be marked verified. An offline source check is not a production release approval.
