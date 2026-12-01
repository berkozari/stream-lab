# STREAM-010.3 — GitHub Actions CI & Artifact Delivery

**Purpose:** Extend the existing three-job GitHub Actions CI with gated, checksummed build-output handoff. This work is **not a release**, deployment, container registry publication, or production approval. It is intended to provide CI evidence for the localhost-only StreamLab workflow.

## Existing gates and new artifact flow

1. `quality` retains the prior lint, TypeScript, Prettier, production-source check and `pnpm build` steps. After build, it stages only `apps/api/dist`, `apps/worker/dist`, `apps/web/dist`, and `packages/contracts/dist`. It computes SHA-256 for each file and writes `manifest.json` containing `sourceSha` (`GITHUB_SHA`).
2. The temporary `streamlab-candidate-${{ github.sha }}` artifact is stored with **1-day retention**. It is explicitly unapproved because other jobs may still fail.
3. `security-regression` retains its existing offline security/worker gates. `analytics-postgres` retains its isolated ephemeral PostgreSQL migration and analytics rollback test.
4. `artifact-delivery` has `needs: [quality, security-regression, analytics-postgres]`: it can only run after all three jobs succeed. It downloads the candidate from the same run, validates the exact commit hash and independently rehashes **every file**. It rejects missing files, extra files, duplicate paths, source-map additions, symlinks, disallowed types, invalid manifests and oversized content.
5. On success, the immutable `streamlab-validated-build-${{ github.sha }}` artifact is retained for **14 days**. Its label means "passed these CI gates," **not release approved**, production ready, or independently deployable.

The workflow retains `permissions: contents: read`, checkout without persisted credentials, Node 24 and pnpm 10. There is **no repository write, Docker push, release tag, deployment, secret access, migration against persistent databases, or registry login**. Upload/download use official GitHub artifact actions. Artifact retention is short and bounded.

## Important artifact limitations

- These are **build outputs only**, **not standalone application distributions**. API/worker builds may require runtime dependencies, generated Prisma clients, environment configuration, FFmpeg and separately managed data services. Continue to use reviewed Docker targets for actual local runtime.
- Source maps (`*.map`) are never added to this bundle. Unknown file extensions, secret-like filenames, hidden files/directories, symbolic links and unusually large files cause the packaging step to fail rather than silently publishing them. This is **not a complete secret scanner**; review frontend build-time environment variables and secrets as well.
- SHA-256 manifest checks protect artifact integrity between jobs. They are **not cryptographic signing/attestation of provenance**, nor a substitute for trusted build dependencies, GitHub branch rules or code review.
- GitHub Actions build artifacts may be downloadable by repository collaborators with sufficient access. Do not put real `.env`, tokens, private keys, signed URLs, `.map` bundles, production database dumps, or user data into build output.
- Successful local tests cannot certify GitHub-hosted jobs. Check the actual GitHub workflow execution and artifacts on a PR/branch after push.

## Local test workflow (no network and no persistent database changes)

```bash
node --test scripts/tests/verify-stream-010-3.test.mjs scripts/tests/stream-010-3-artifacts.test.mjs
node scripts/verify-stream-010-3.mjs
pnpm lint
pnpm typecheck
pnpm format:check
pnpm build
node scripts/delivery/prepare-stream-010-3.mjs
node scripts/delivery/verify-stream-010-3.mjs
git diff --check
```

`pnpm build` may generate files but does not run a database migration. The two delivery scripts use the Git-ignored `test-results/streamlab-build-artifact/` folder; the **prepare** step replaces only that folder. Inspect its manifest and file list before sharing. On a local machine without `GITHUB_SHA`, `sourceSha` will be `null` and the verifier checks contents only. CI requires a 40-character commit SHA match.

## Real GitHub CI acceptance — UNVERIFIED until run

Push a PR branch (after reviewing `git diff` and keeping secrets out of Git). Open GitHub Actions → **StreamLab CI — Security and Quality**. Verify that:

1. `quality`, `security-regression`, `analytics-postgres` all report success.
2. `artifact-delivery` runs (not skipped) and reports success, including the SHA verification step.
3. The Actions run contains `streamlab-validated-build-<40-character SHA>` with `manifest.json` and the four build-output trees. Verify the manifest `sourceSha` matches the commit.
4. A deliberately failed gate must **not** cause `artifact-delivery` to run. The 1-day `candidate` artifact is not a release artifact and must not be treated as approved.
5. Re-run/check using the same revision when necessary; check required branch rules and human PR review separately.

For reference, the source-code check `node scripts/verify-stream-010-3.mjs` verifies wiring only. It cannot prove any remote job ran or that a download exists.

## Out of scope / handoff

**UNVERIFIED:** GitHub-hosted CI, real artifact delivery, disposable database runtime outside CI, backup/restore, Redis failover, browser E2E, signed S3 upload/playback, staging and release approval until corresponding evidence is supplied.

**STREAM-010.4:** PostgreSQL migration, backup and restore validation with disposable infrastructure. **STREAM-010.5:** full-stack/Playwright verification. **STREAM-010.6–010.7:** documentation, release evidence and final milestone closure.
