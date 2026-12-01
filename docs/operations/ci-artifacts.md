# CI and validated build artifacts

The repository GitHub Actions workflow `.github/workflows/streamlab-ci.yml` gates artifact delivery behind quality, security-regression and disposable PostgreSQL analytics jobs. Published build artifacts require integrity checking (SHA-256). A local source audit verifies only that the workflow/policy exists, **not** that a remote job ran or produced a valid artifact.

For evidence, record the commit SHA, workflow run URL, each required job conclusion, artifact name and verified checksum. Keep generated bundles free of `.env`, storage secrets, database dumps and Playwright traces. Use the actual GitHub run as the source of truth; a user's report that checks are green should not be silently converted into a verified artifact checksum.

The delivered artifact is **not a release**. GitHub Actions may be reported green by a developer,
but independent artifact-integrity verification remains **UNVERIFIED** unless the exact run,
checksum and commit identity are inspected.
