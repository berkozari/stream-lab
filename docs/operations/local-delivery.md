# Local Docker delivery boundaries

The Compose overlay `compose.yaml` + `deploy/compose.local-apps.yml` builds API, worker and static web images for localhost use. PostgreSQL, Redis and S3-compatible storage are supporting local services. Source images may include explicit production build targets, but a local Docker smoke check does not certify a production deployment.

```bash
docker compose -f compose.yaml -f deploy/compose.local-apps.yml config --quiet
docker compose -f compose.yaml -f deploy/compose.local-apps.yml up -d postgres redis storage api worker web
node scripts/smoke-local-docker.mjs --web-port 8081
```

Use local `.env` values and select a free web port; 8081 worked where 8080 was occupied. Before any schema change, independently check migration status. Do not run migrations or deletion/purge tasks as an implicit side effect of smoke tests.

For auditability the Compose preflight uses `config --quiet`. Local smoke does not run any
migration, nor does it grant a production release. Use the browser-reachable presigned storage
endpoint and verify credentials remain private. Runtime certification stays **UNVERIFIED** until
actual evidence is attached. Stop local containers without -v to preserve local Docker volumes.

The local smoke allows no migration and does not approve a release.
