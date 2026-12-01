import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const paths = Object.freeze({
  readme: 'README.md',
  index: 'docs/README.md',
  architecture: 'docs/architecture/current-system.md',
  erd: 'docs/database/current-er-diagram.md',
  operations: 'docs/development/localhost-operations.md',
  portfolio: 'docs/portfolio/streamlab-case-study.md',
  screenshotChecklist: 'docs/portfolio/screenshots/README.md',
  releaseNotes: 'docs/release/stream-010.6-release-notes.md',
  releaseGates: 'docs/release/stream-010.6-release-gates.md',
  schema: 'apps/api/prisma/schema.prisma',
  packageJson: 'package.json',
});

function read(root, file) {
  const path = join(root, file);
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

function containsAll(source, values) {
  return values.every((value) => source.includes(value));
}

export function auditStream0106(root) {
  const entries = Object.fromEntries(
    Object.entries(paths).map(([key, file]) => [key, read(root, file)]),
  );
  const models = [...entries.schema.matchAll(/^model\s+(\w+)\s*\{/gmu)].map((match) => match[1]);
  let packageVersion = null;
  try {
    packageVersion = JSON.parse(entries.packageJson).version;
  } catch {
    // The package manifest gate below will fail if it is unavailable/invalid.
  }

  return [
    [
      'Current README covers localhost features and avoids obsolete scaffold claims',
      containsAll(entries.readme, [
        'Video on Demand',
        'STREAM-010.5',
        'docs/architecture/current-system.md',
        'docs/release/stream-010.6-release-gates.md',
      ]) &&
        !entries.readme.includes('STREAM-001.2 — Monorepo skeleton') &&
        !entries.readme.includes('queue integration pending'),
    ],
    [
      'Documentation index links architecture, operations, portfolio and release',
      containsAll(entries.index, [
        'architecture/current-system.md',
        'database/current-er-diagram.md',
        'development/localhost-operations.md',
        'portfolio/streamlab-case-study.md',
        'release/stream-010.6-release-gates.md',
      ]),
    ],
    [
      'Current architecture describes upload, outbox, worker, HLS and trust boundaries',
      containsAll(entries.architecture, [
        'VideoTranscodeOutbox',
        'BullMQ',
        'FFprobe',
        'FFmpeg',
        'S3',
        'PlaybackAnalyticsSession',
        'VideoAnalyticsArchive',
        'Docker',
      ]),
    ],
    [
      'ER diagram references every current Prisma model',
      models.length >= 10 &&
        entries.erd.includes('erDiagram') &&
        models.every((model) => new RegExp(`\\b${model}\\b`, 'u').test(entries.erd)),
    ],
    [
      'Local runbook has safe Compose, FFprobe and migration boundaries',
      containsAll(entries.operations, [
        'deploy/compose.local-apps.yml',
        'scripts/smoke-stream-010-2.mjs',
        '/usr/bin/ffprobe',
        '/usr/bin/ffmpeg',
        'db:migrate:status',
        'disposable',
      ]),
    ],
    [
      'Portfolio case study includes proven local flow and screenshot privacy checklist',
      containsAll(entries.portfolio, [
        'QUEUED',
        'BullMQ',
        'READY',
        'localhost',
        'screenshots/README.md',
      ]) && containsAll(entries.screenshotChecklist, ['Synthetic', 'No', 'signed']),
    ],
    [
      'Draft release notes match repository version and do not claim release',
      packageVersion === '0.1.0' &&
        entries.releaseNotes.includes('0.1.0') &&
        entries.releaseNotes.includes('NOT RELEASED') &&
        entries.releaseNotes.includes('NOT_APPROVED') === false &&
        !entries.releaseNotes.includes('Production certified'),
    ],
    [
      'Release ledger preserves unverified external gates and absent approval',
      containsAll(entries.releaseGates, [
        'USER_REPORTED_PASS',
        'UNVERIFIED',
        'NOT_APPROVED',
        'GitHub',
        'backup/restore',
        'READY',
      ]) && !entries.releaseGates.includes('PRODUCTION_CERTIFIED'),
    ],
  ];
}
