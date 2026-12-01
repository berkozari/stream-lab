# Release-readiness evidence and approvals

## What has been observed

- Source documentation/architecture audits passed on the developer's workstation.
- Offline quality / source / Git checks completed on the developer workstation.
- Local Docker + browser upload/resume, HLS playback, creator analytics and transcoding reached the expected READY state.
- The feature branch was merged, and the developer reported GitHub Actions appearing green. Artifact checksum and job-by-job execution evidence have **not** been independently inspected here.

## Outstanding release gates

| Gate                                       | Evidence / state                                                    |
| ------------------------------------------ | ------------------------------------------------------------------- |
| Local functional smoke                     | Developer-reported PASS                                             |
| GitHub-hosted CI run                       | Developer-reported green; validate actual run URL and required jobs |
| Build artifact integrity                   | Not independently verified                                          |
| Isolated real PostgreSQL restore rehearsal | UNVERIFIED                                                          |
| Production / public release                | NOT_APPROVED                                                        |

A passing static audit is not a backup recovery test. A green GitHub workflow is not production approval. There is no release approval until a human owner reviews actual local evidence, real backup restoration and deployment boundaries. Do not label public release READY until the owner approves it and validates deployment, secrets, ingress, storage policy, monitoring and recovery.

## Gate vocabulary

`USER_REPORTED_PASS` is local/CI evidence from the developer, not independent inspection.
`UNVERIFIED` applies to real PostgreSQL backup/restore, artifact integrity and production
infrastructure where direct evidence is missing. `NOT_APPROVED` applies to production and public
release. The HLS pipeline reached `READY` in reported local tests; no production deployment is
inferred from that result.
