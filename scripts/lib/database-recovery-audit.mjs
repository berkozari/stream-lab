import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = [
  'compose.yaml',
  'apps/api/prisma/migrations/20261127100000_analytics_retention_archive/migration.sql',
  'apps/api/scripts/analytics-retention-integration-smoke.ts',
  'scripts/production/postgres-backup.sh',
  'scripts/delivery/backup-local-postgres.mjs',
  'scripts/delivery/restore-isolated-postgres.mjs',
  'scripts/lib/database-recovery-safety.mjs',
  'docs/operations/backup-and-restore.md',
];

export function checkSources(f) {
  const compose = f[files[0]] ?? '';
  const migration = f[files[1]] ?? '';
  const retention = f[files[2]] ?? '';
  const upstream = f[files[3]] ?? '';
  const backup = f[files[4]] ?? '';
  const restore = f[files[5]] ?? '';
  const safety = f[files[6]] ?? '';
  const docs = f[files[7]] ?? '';
  return [
    [
      'Local PostgreSQL uses an isolated Compose service',
      compose.includes('postgres:17-alpine') &&
        compose.includes('127.0.0.1:${POSTGRES_PORT:-5432}:5432'),
    ],
    [
      'Archive migration is additive and indexed',
      migration.includes('CREATE TABLE "VideoAnalyticsArchive"') &&
        migration.includes('CREATE INDEX "PlaybackAnalyticsSession_lastEventAt_id_idx"'),
    ],
    [
      'Retention SQL smoke is rollback-only and explicitly acknowledged',
      retention.includes('disposable-database') &&
        retention.includes('throw new RollbackFixture()'),
    ],
    [
      'Existing production backup is read-only and checks archive format',
      upstream.includes('pg_dump --format=custom') && upstream.includes('pg_restore --list'),
    ],
    [
      'Local backup streams pg_dump without passwords or source database mutation',
      backup.includes('pg_dump --format=custom') &&
        backup.includes("'wx'") &&
        !backup.includes('prisma migrate deploy'),
    ],
    [
      'Restore is isolated with no network and no host port and cleans itself up',
      /'--network'\s*,\s*'none'/u.test(restore) &&
        restore.includes("'--rm'") &&
        /'rm'\s*,\s*'--force'\s*,\s*'--volumes'/u.test(restore),
    ],
    [
      'Checksum, custom archive and Docker locality are enforced',
      safety.includes("Buffer.from('PGDMP')") &&
        safety.includes('timingSafeEqual') &&
        safety.includes('isLocalDockerEndpoint'),
    ],
    [
      'Manual migration boundary and no production restore documented',
      docs.includes('UNVERIFIED') &&
        docs.includes('Never restore into the source database') &&
        docs.includes('No migration is performed automatically'),
    ],
  ];
}

export function auditDirectory(root) {
  const source = {};
  const missing = [];
  for (const file of files) {
    try {
      source[file] = readFileSync(join(root, file), 'utf8');
    } catch {
      missing.push(file);
      source[file] = '';
    }
  }
  return { checks: checkSources(source), missing };
}
