# Video and upload API

The API manages video ownership, metadata, publication state, upload sessions, signed storage operations and completion. Browser-uploaded bytes do **not** pass through the application server: the web client sends them to private S3-compatible storage using narrowly scoped presigned operations. The API verifies original object properties before accepting upload completion.

## Core endpoints and implementation

- API routes and validation: `apps/api/src/routes`, `apps/api/src/controllers`, `apps/api/src/schemas`
- OpenAPI: `apps/api/docs/openapi/openapi.yaml`
- Shared contracts: `packages/contracts/src/api`
- Creator upload UI: `apps/web/src/features/videos`

Sign / complete / multipart endpoints must enforce user authentication, video ownership and upload-state validation. Completion persists original metadata and a durable processing intent for the worker. Client-declared MIME, size, checksum or object identity are never sufficient without server-side verification.

## Quality gates

Check contract tests, upload authorization, invalid media, interrupted browser upload and resume, duplicate completion and S3 staging isolation. Signed URLs are bearer capabilities; do not log or commit them. See the [upload threat model](../security/upload-threat-model.md).
