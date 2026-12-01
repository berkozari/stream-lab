# STREAM-010.5 — Browser S3 Reachability Fix (localhost only)

## Symptom and scope

Two Playwright `--upload` tests (small PUT and retry/resume) hit the 45s limit waiting for `/uploads/:id/complete`. The two authorization and invalid-file cases passed. This alone does **not** prove the S3 PUT failure's precise runtime cause. Source inspection showed two independent configuration mismatches that can prevent completion:

1. Docker API generates S3 presigned PUTs using `S3_ENDPOINT=http://storage:9000`, a Docker-only DNS name. Host Chromium cannot resolve `storage`. AWS SigV4 signs the host, so **never modify the hostname of an already-signed URL**.
2. Bucket CORS XML and storage environment only listed Vite origins on port 5173; Docker web runs at `http://127.0.0.1:8081`.

The fix adds `S3_UPLOAD_PUBLIC_ENDPOINT` to API configuration. It is used **only for generating single/multipart presigned PUT URLs**. All server-side Head/Get/Copy/Delete/Initiate/List/Complete requests still use `S3_ENDPOINT=http://storage:9000`. The Docker local overlay sets `S3_UPLOAD_PUBLIC_ENDPOINT=http://127.0.0.1:${S3_PORT:-9000}`. Browser-origin CORS is restricted to explicitly listed 5173/8080/8081 localhost origins. No wildcard, anonymous object access, public ACL, or production port binding is introduced.

## Apply and verify

Only use this in the existing disposable localhost stack. Review the diff before replacing files. No migration or volume deletion is required.

```sh
unzip -o ~/Desktop/streamlab-STREAM-010.5-s3-browser-fix.zip -d .
pnpm exec prettier --write apps/api/src/config/storage-env.ts apps/api/src/services/storage.service.ts apps/api/src/services/upload-multipart-storage.service.ts apps/api/tests/unit/upload-public-signing.test.ts scripts/tests/stream-010-5-s3-config.test.mjs docs/stream-010.5-browser-s3-reachability.md
node --test scripts/tests/stream-010-5-s3-config.test.mjs
pnpm --filter @streamlab/api exec node --import tsx --test tests/unit/upload-public-signing.test.ts
pnpm --filter @streamlab/api test:upload:storage
pnpm --filter @streamlab/api test:upload:multipart
pnpm lint && pnpm typecheck && pnpm format:check
```

Check the merged Docker config (it must not reveal secrets or contain errors):

```sh
docker compose -f compose.yaml -f deploy/compose.local-apps.yml config --quiet
```

Rebuild the API and recreate the local storage service (SILO's origin environment has changed). Data volumes are preserved. **Do not use `down -v`**:

```sh
docker compose -f compose.yaml -f deploy/compose.local-apps.yml build api
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d storage api
bash scripts/init-storage.sh
bash scripts/smoke-infra.sh
```

The `init-storage` script reapplies the explicit per-bucket CORS from the bind-mounted XML files; storage remains private. Read-only browser S3 CORS preflight can be probed without disclosing any signed URL:

```sh
curl -sS -D - -o /dev/null -X OPTIONS 'http://127.0.0.1:9000/streamlab-uploads/' \
  -H 'Origin: http://127.0.0.1:8081' \
  -H 'Access-Control-Request-Method: PUT' \
  -H 'Access-Control-Request-Headers: content-type'
```

Look for `Access-Control-Allow-Origin: http://127.0.0.1:8081` and PUT permission. If S3_PORT is not 9000, use the configured local host port. If this check fails, stop: the browser test will not prove direct S3 delivery.

Then run the gated upload suite **only against disposable database/storage data**:

```sh
STREAMLAB_E2E_UPLOAD_WRITE=1 node scripts/run-stream-010-5.mjs --upload --web-port 8081
```

If PUT still fails, inspect the Playwright trace **locally** for the PUT URL's **hostname only**, CORS browser console error, and storage PUT status. Do not share full presigned URLs, request headers, signed query strings, credentials, traces, or user data. Capture sanitized host/status/error type only. Do not increase the 45s timeout or relax authorization to conceal the cause. API and worker need not be restarted separately if the overlay recreates API; rerun `docker compose ... ps` afterward to ensure services are healthy.
