/** STREAM-010.7 release-readiness source and Git-path checks. Pure; no I/O on import. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sourcePaths = Object.freeze([
  'scripts/verify-stream-010-1.mjs',
  'scripts/verify-stream-010-2.mjs',
  'scripts/verify-stream-010-3.mjs',
  'scripts/verify-stream-010-4.mjs',
  'scripts/verify-stream-010-5.mjs',
  'scripts/verify-stream-010-6.mjs',
  'scripts/run-stream-010-5.mjs',
  'scripts/lib/stream-010-5-browser.mjs',
  'scripts/delivery/backup-stream-010-4.mjs',
  'scripts/delivery/restore-stream-010-4.mjs',
  'scripts/lib/stream-010-4-safety.mjs',
  'scripts/delivery/verify-stream-010-3.mjs',
  '.github/workflows/streamlab-ci.yml',
  'compose.yaml',
  'deploy/compose.local-apps.yml',
  'deploy/compose.production.yml',
  'deploy/Dockerfile',
  '.gitignore',
  'docs/architecture/current-system.md',
  'docs/database/current-er-diagram.md',
  'docs/portfolio/streamlab-case-study.md',
  'docs/release/stream-010.6-release-gates.md',
  'docs/release/stream-010.6-release-notes.md',
  'docs/release/stream-010.7-final-closure.md',
]);

const includesAll = (value, needles) => needles.every((needle) => value.includes(needle));
const stageNames = ['010-1', '010-2', '010-3', '010-4', '010-5', '010-6'];

export function auditSources(sources) {
  const read = (path) => sources[path] ?? '';
  const workflow = read('.github/workflows/streamlab-ci.yml');
  const browserPolicy = read('scripts/lib/stream-010-5-browser.mjs');
  const restore = read('scripts/delivery/restore-stream-010-4.mjs');
  const backup = read('scripts/delivery/backup-stream-010-4.mjs');
  const ledger = read('docs/release/stream-010.6-release-gates.md');
  const closure = read('docs/release/stream-010.7-final-closure.md');
  const ignore = read('.gitignore');
  const localCompose = read('deploy/compose.local-apps.yml');
  const productionCompose = read('deploy/compose.production.yml');

  return [
    [
      'All six previous STREAM-010 verification entrypoints are present',
      stageNames.every((name) =>
        read(`scripts/verify-stream-${name}.mjs`).includes(`STREAM-${name.replace('-', '.')}`),
      ),
    ],
    [
      'CI delivery remains gated by quality, security and disposable PostgreSQL checks',
      includesAll(workflow, [
        'quality:',
        'security-regression:',
        'analytics-postgres:',
        'artifact-delivery:',
        'needs: [quality, security-regression, analytics-postgres]',
        'contents: read',
      ]) && read('scripts/delivery/verify-stream-010-3.mjs').includes('SHA-256'),
    ],
    [
      'Local stack and production Compose have separate trust boundaries',
      includesAll(read('compose.yaml'), ['postgres:', 'redis:', 'storage:']) &&
        includesAll(localCompose, ['api:', 'worker:', 'web:']) &&
        includesAll(productionCompose, ['target: migrate', 'profiles: [migration]']) &&
        includesAll(read('deploy/Dockerfile'), ['AS api', 'AS worker', 'AS web']),
    ],
    [
      'Backup/restore utilities retain isolated disposable restore and explicit consent',
      includesAll(backup, ['parseArgs', 'requireLocalDocker', 'pg_dump']) &&
        includesAll(restore, ['parseArgs', 'docker']) &&
        read('scripts/lib/stream-010-4-safety.mjs').includes('disposable-local-container') &&
        /['"]--network['"]\s*,\s*['"]none['"]/u.test(restore) &&
        /['"]--rm['"]/u.test(restore) &&
        /['"]--volumes['"]/u.test(restore),
    ],
    [
      'Browser and transcoding write paths still require explicit opt-in',
      includesAll(browserPolicy, [
        'STREAMLAB_E2E_UPLOAD_WRITE',
        'STREAMLAB_E2E_ANALYTICS_WRITE',
        'STREAMLAB_E2E_TRANSCODING',
        'STREAMLAB_E2E_DISPOSABLE_DB',
      ]) &&
        includesAll(read('scripts/run-stream-010-5.mjs'), ['missingRequirements', 'runLocalSmoke']),
    ],
    [
      'Release evidence ledger retains GitHub CI and real restore as unverified',
      includesAll(ledger, ['UNVERIFIED', 'NOT_APPROVED', 'GitHub', 'backup', 'restore']) &&
        includesAll(closure, ['UNVERIFIED', 'NOT_APPROVED', 'GitHub', 'backup', 'restore']),
    ],
    [
      'Portfolio and architecture are current; release notes remain a draft',
      includesAll(read('docs/architecture/current-system.md'), [
        'VideoTranscodeOutbox',
        'BullMQ',
      ]) &&
        read('docs/database/current-er-diagram.md').includes('erDiagram') &&
        read('docs/portfolio/streamlab-case-study.md').length > 400 &&
        /draft|taslak|not yet released|not approved/iu.test(
          read('docs/release/stream-010.6-release-notes.md'),
        ),
    ],
    [
      'Gitignore protects local environment and generated browser evidence',
      includesAll(ignore, ['.env', 'test-results/', 'playwright-report/']) &&
        includesAll(closure, ['no release', 'human', 'local']),
    ],
  ];
}

export function auditDirectory(root) {
  const sources = {};
  const missing = [];
  for (const path of sourcePaths) {
    try {
      sources[path] = readFileSync(join(root, path), 'utf8');
    } catch {
      sources[path] = '';
      missing.push(path);
    }
  }
  return { checks: auditSources(sources), missing };
}

/** Refuse paths that should never appear in a commit. Migration .sql files are valid. */
export function classifyGitPaths(paths) {
  const blocked = [];
  const review = [];
  for (const original of paths) {
    const path = original.replaceAll('\\', '/').replace(/^\.\//u, '');
    const basename = path.split('/').at(-1) ?? '';
    const example =
      basename === '.env.example' ||
      basename === '.env.test.example' ||
      basename === 'production.env.example';
    if (
      (!example && /^\.env(?:\..+)?$/u.test(basename)) ||
      /(?:^|\/)(?:test-results|playwright-report|coverage)(?:\/|$)/u.test(path) ||
      /\.(?:dump|bak|p12|pfx|pem|key|har)$/iu.test(basename) ||
      /(?:^|\/)\.DS_Store$/u.test(path)
    ) {
      blocked.push(original);
    } else if (/\.(?:crt|cer|pub)$/iu.test(basename)) {
      review.push(original);
    }
  }
  return { blocked, review };
}

export function parseMode(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--inspect-only')) {
    return 'inspect';
  }
  if (args.length === 1 && args[0] === '--plan') return 'plan';
  if (args.length === 1 && args[0] === '--offline') return 'offline';
  if (args.length === 1 && args[0] === '--help') return 'help';
  throw new Error(
    'Usage: node scripts/verify-stream-010-7.mjs [--plan|--inspect-only|--offline|--help]',
  );
}
