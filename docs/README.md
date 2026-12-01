# StreamLab documentation index

Start with [the repository README](../README.md) for current features, local setup and tests. Historic `STREAM-001`–`STREAM-009` documents intentionally remain as engineering records; some reflect the state _at the time of that milestone_ and should not be treated as the current installation guide.

## Current reference

| Topic                                        | Reference                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Runtime responsibilities / data flow         | [Current architecture](architecture/current-system.md)                                          |
| Prisma entities and relationships            | [Current data model](database/current-er-diagram.md)                                            |
| Local startup, smoke, troubleshooting        | [Localhost operations](development/localhost-operations.md)                                     |
| Portfolio narrative and screenshot checklist | [Case study](portfolio/streamlab-case-study.md), [screenshots](portfolio/screenshots/README.md) |
| Draft change summary                         | [STREAM-010.6 release notes](release/stream-010.6-release-notes.md)                             |
| Verified evidence versus open release gates  | [STREAM-010.6 release gates](release/stream-010.6-release-gates.md)                             |

## Implemented milestone references

- [STREAM-009 engineering closeout](stream-009-milestone-closure.md), including unverified production dependencies.
- [STREAM-010.2 local Docker](stream-010.2-local-docker-validation.md).
- [STREAM-010.3 GitHub CI/artifact design](stream-010.3-ci-artifact-delivery.md).
- [STREAM-010.4 backup/restore rehearsal](stream-010.4-database-backup-restore.md).
- [STREAM-010.5 full-stack E2E](stream-010.5-full-stack-e2e.md).
- [Architecture decision records](adr/README.md).

**Evidence rule:** A source-audit PASS establishes the presence of code and policy; a localhost E2E PASS establishes only that specific local runtime flow. Neither is production certification. Do not paste secrets, signed URLs, full browser traces or database backups into public documentation.
