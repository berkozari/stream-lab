# Local PostgreSQL backup and isolated restore

This procedure validates backups without restoring into the source database. It is not a production disaster-recovery authorization.

## Safety

- Use a local Docker context, not a remote host.
- Backup reads the Compose PostgreSQL service through `pg_dump -Fc`, writes a private archive plus SHA-256 outside Git, checks archive structure and refuses existing destination files.
- Restore runs inside a freshly created disposable PostgreSQL container with `--network none`, no published ports, a disposable password and explicit acknowledgement. Cleanup removes the container and anonymous volumes after validation.
- A SHA-256 companion detects accidental corruption, not malicious replacement of both files.

## Procedure

```bash
pnpm --filter @streamlab/api db:migrate:status
mkdir -p "$HOME/streamlab-backups"
chmod 700 "$HOME/streamlab-backups"
ARCHIVE="$HOME/streamlab-backups/streamlab-local-$(date -u +%Y%m%dT%H%M%SZ).dump"
node scripts/delivery/backup-local-postgres.mjs --out "$ARCHIVE"
node scripts/delivery/restore-isolated-postgres.mjs --archive "$ARCHIVE" --ack disposable-local-container
```

Backups can contain real user data, credentials stored in application rows and other private information. Never commit them, send them to a chat or test in production. Record only redacted PASS/FAIL evidence and confirm no disposable restore container remains. If the restore does not succeed, preserve the release gate as unverified; do not bypass isolation or apply migrations to compensate.

**Never restore into the source database.** No migration is performed automatically. Until a real
isolated restore and schema check has run, recovery status remains **UNVERIFIED**. Container
network isolation, lack of host ports and cleanup (including anonymous volumes) are non-negotiable.
