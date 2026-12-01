# STREAM-010.6 — Delivery evidence ledger and release gates

**Evidence snapshot:** 2026-11-27, user-reported results in conversation. **Release status: NOT_APPROVED.** This is a handoff for STREAM-010.7; it must not turn unverified items into PASS automatically.

## Verified locally / user reported

| Gate                                   | Status             | Grounded evidence                                                                                                  |
| -------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| STREAM-009 offline regression          | USER_REPORTED_PASS | 009.6 11/11 and 009.8 14/14 offline gates                                                                          |
| STREAM-010.1 source inventory          | USER_REPORTED_PASS | 8/8 static delivery checks; CI/Docker/PG/backup were originally unverified                                         |
| STREAM-010.2 localhost stack           | USER_REPORTED_PASS | 4/4 HTTP smoke; localhost API, PostgreSQL/Redis readiness, Nginx proxy and web; port 8081                          |
| STREAM-010.3 local tests               | USER_REPORTED_PASS | User said local controls showed no issues; actual GitHub-hosted jobs not shown                                     |
| STREAM-010.4 offline validation        | USER_REPORTED_PASS | Unit/static tests passed after macOS path and whitespace-audit fixes; _real restore not shown_                     |
| STREAM-010.5 public browser            | USER_REPORTED_PASS | 3/3 Playwright                                                                                                     |
| STREAM-010.5 creator analytics         | USER_REPORTED_PASS | Two originally timing-out tests rerun 2/2 PASS; remaining four previously PASS individually                        |
| STREAM-010.5 browser S3 upload         | USER_REPORTED_PASS | User confirmed tests successful after CORS, signing, finalization and cleanup fixes; no final full output supplied |
| STREAM-010.5 HLS playback              | USER_REPORTED_PASS | `--playback` reported PASS                                                                                         |
| STREAM-010.5 qualified analytics write | USER_REPORTED_PASS | One browser test PASS, 6.5 seconds                                                                                 |
| STREAM-010.5 real transcoding          | USER_REPORTED_PASS | `upload → QUEUED → outbox → BullMQ → FFmpeg → S3 → READY`, `renditions=1`, baseline mode                           |

## Open / do not certify

| Gate                                          | Current status                     | Required evidence before release approval                                                                                                          |
| --------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actual GitHub CI and artifact                 | **UNVERIFIED**                     | Real run URL/commit SHA and `quality`, `security-regression`, `analytics-postgres`, `artifact-delivery` all green; artifact hash/manifest verified |
| Real local PostgreSQL backup/restore          | **UNVERIFIED**                     | Backup artifact checksum, isolated `pg_restore` rehearsal and schema check; never post dump or secret                                              |
| Disposable analytics migration/rollback       | **UNVERIFIED outside reported CI** | Explicit output on disposable PostgreSQL 17, migration state and rollback test                                                                     |
| Production ingress / secrets / Redis failover | **UNVERIFIED**                     | Reviewed secure configuration, authenticated TLS components, alerting and fault injection                                                          |
| Production scale and observability            | **UNVERIFIED**                     | Representative load testing, resource budgets, external logs and alerts with targets                                                               |
| Staging deployment                            | **UNVERIFIED**                     | Staging startup, health/readiness, HLS permissions, rollback and backup drill                                                                      |
| Public release                                | **NOT_APPROVED**                   | Human-reviewed PR, CI, operational sign-off and an explicit release decision                                                                       |

## Operator checklist for STREAM-010.7

- [ ] Review `git status -sb`, staged diff, tracked files and new docs; ensure no credentials, browser traces or `.dump` files are staged.
- [ ] Re-run offline regression and STREAM-010.6 audit on the exact commit.
- [ ] Verify the GitHub CI run and artifact against the exact commit SHA; do not substitute local test results.
- [ ] Perform real backup **and isolated restore** only on approved disposable/local data; record result without exposing contents.
- [ ] Verify confirmed migrations and any pending retention database risks.
- [ ] Capture sanitized screenshots and review portfolio claims against actual UI.
- [ ] Decide explicitly whether the scope is **engineering completion** or an approved **public release**. The latter is not implied.

**Evidence handling:** Keep run IDs, dates, sanitized test summaries and reviewer decisions; omit real credentials, presigned media URLs, dumps, PII and plaintext tokens. A checkmark is not created by this document itself.
