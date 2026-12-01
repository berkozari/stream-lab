/** DELIVERY_REGRESSION release-readiness source and Git-path checks. Pure; no I/O on import. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const sourcePaths = Object.freeze([
  'scripts/verify-delivery-baseline.mjs',
  'scripts/verify-local-docker.mjs',
  'scripts/verify-ci-artifacts.mjs',
  'scripts/verify-database-recovery.mjs',
  'scripts/verify-fullstack-e2e.mjs',
  'scripts/verify-documentation.mjs',
  'scripts/run-fullstack-e2e.mjs',
  'scripts/lib/fullstack-e2e-browser.mjs',
  'scripts/delivery/backup-local-postgres.mjs',
  'scripts/delivery/restore-isolated-postgres.mjs',
  'scripts/lib/database-recovery-safety.mjs',
  'scripts/delivery/verify-build-artifact.mjs',
  '.github/workflows/streamlab-ci.yml',
  'compose.yaml',
  'deploy/compose.local-apps.yml',
  'deploy/compose.production.yml',
  'deploy/Dockerfile',
  '.gitignore',
  'docs/architecture/current-system.md',
  'docs/database/current-er-diagram.md',
  'docs/portfolio/streamlab-case-study.md',
  'docs/release/evidence-and-approval.md',
  'docs/release/release-notes.md',
  'docs/release/evidence-and-approval.md',
]);

const includesAll = (value, needles) => needles.every((needle) => value.includes(needle));
const verificationEntries = [
  'verify-delivery-baseline.mjs',
  'verify-local-docker.mjs',
  'verify-ci-artifacts.mjs',
  'verify-database-recovery.mjs',
  'verify-fullstack-e2e.mjs',
  'verify-documentation.mjs',
];

export function auditSources(sources) {
  const read = (path) => sources[path] ?? '';
  const workflow = read('.github/workflows/streamlab-ci.yml');
  const browserPolicy = read('scripts/lib/fullstack-e2e-browser.mjs');
  const restore = read('scripts/delivery/restore-isolated-postgres.mjs');
  const backup = read('scripts/delivery/backup-local-postgres.mjs');
  const ledger = read('docs/release/evidence-and-approval.md');
  const closure = read('docs/release/evidence-and-approval.md');
  const ignore = read('.gitignore');
  const localCompose = read('deploy/compose.local-apps.yml');
  const productionCompose = read('deploy/compose.production.yml');

  return [
    [
      'All six previous DELIVERY verification entrypoints are present',
      verificationEntries.every((name) => read(`scripts/${name}`).length > 0),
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
      ]) && read('scripts/delivery/verify-build-artifact.mjs').includes('SHA-256'),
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
        read('scripts/lib/database-recovery-safety.mjs').includes('disposable-local-container') &&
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
        includesAll(read('scripts/run-fullstack-e2e.mjs'), [
          'missingRequirements',
          'runLocalSmoke',
        ]),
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
        /draft|taslak|not yet released|not approved/iu.test(read('docs/release/release-notes.md')),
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
    'Usage: node scripts/verify-delivery-regression.mjs [--plan|--inspect-only|--offline|--help]',
  );
}
