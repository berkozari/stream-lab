# Local browser and integration test plan

Start with safe source/HTTP checks and explicit browser read scenarios:

```bash
node scripts/run-fullstack-e2e.mjs --plan
node scripts/run-fullstack-e2e.mjs --public --web-port 8081
node scripts/run-fullstack-e2e.mjs --read --web-port 8081
```

Upload, playback writes, analytics writes and transcoding exercises use **disposable** PostgreSQL/S3 data and require explicit opt-in acknowledgements. Never run write suites against a valued local database, shared staging or production. Successful real-local tests have covered upload → QUEUED → durable outbox → BullMQ → FFmpeg → S3 → READY, including HLS rendition generation. This is runtime localhost evidence, not a public release certificate.

For current exact acknowledgement variables and preflight requirements, see `scripts/lib/fullstack-e2e-browser.mjs` and `scripts/run-fullstack-e2e.mjs`. Do not loosen guards to make E2E run.

CORS and a browser-reachable signed S3 endpoint must be configured separately from the internal
storage hostname. E2E writes operate only on disposable test fixtures.

Localhost at port 8081 is the test target. Browser S3 upload depends on CORS and signed URLs.
Actual backup/restore rehearsal and GitHub Actions artifacts are separate open gates; this is
not production evidence. Use only disposable test databases and storage fixtures.
