import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The release gates are intentionally not inferred from a successful source audit.
// An operator must attach independent evidence from the correct commit/environment.
export const runtimeGates = Object.freeze([
  {
    id: 'github-ci',
    label: 'GitHub Actions quality / security-regression / analytics-postgres',
    status: 'UNVERIFIED',
  },
  {
    id: 'docker',
    label: 'Local Docker API / worker / web / migration image builds and Compose validation',
    status: 'UNVERIFIED',
  },
  {
    id: 'postgres',
    label: 'Disposable PostgreSQL migration / analytics retention rollback',
    status: 'UNVERIFIED',
  },
  {
    id: 'dependencies',
    label: 'Local PostgreSQL / Redis / S3 readiness and worker recovery',
    status: 'UNVERIFIED',
  },
  {
    id: 'browser',
    label: 'Local read-only Playwright E2E; write flows require separate approval',
    status: 'UNVERIFIED',
  },
  { id: 'backup', label: 'Isolated PostgreSQL backup and restore rehearsal', status: 'UNVERIFIED' },
  {
    id: 'release',
    label: 'Reviewed merge, release approval and release artifact integrity',
    status: 'NOT_APPROVED',
  },
]);

export const sourceFiles = Object.freeze([
  'compose.yaml',
  'deploy/compose.production.yml',
  'deploy/Dockerfile',
  'deploy/production.env.example',
  '.github/workflows/streamlab-ci.yml',
  '.gitignore',
  'scripts/production/preflight.mjs',
  'scripts/production/healthcheck.mjs',
  'scripts/production/postgres-backup.sh',
  'scripts/verify-hardening-regression.mjs',
  'docs/operations/security-and-monitoring.md',
  'apps/api/src/routes/health.routes.ts',
  'apps/web/tests/e2e/playback-flow.spec.ts',
]);

const hasAll = (haystack, needles) => needles.every((needle) => haystack.includes(needle));
const localPortsAreBound = (compose) => {
  // Check every published port mapping, not merely one exemplary port.
  const lines = compose.split(/\r?\n/u);
  const mapped = lines
    .map((line) => line.trim())
    .filter((line) => /^-\s*['"]?[^'"\s]+:\d+['"]?(?:\s*#.*)?$/u.test(line));
  return mapped.length >= 4 && mapped.every((line) => /^-\s*['"]127\.0\.0\.1:/u.test(line));
};

export function auditBundle(source) {
  const local = source['compose.yaml'] ?? '';
  const prod = source['deploy/compose.production.yml'] ?? '';
  const docker = source['deploy/Dockerfile'] ?? '';
  const workflow = source['.github/workflows/streamlab-ci.yml'] ?? '';
  const env = source['deploy/production.env.example'] ?? '';
  const gitignore = source['.gitignore'] ?? '';
  const preflight = source['scripts/production/preflight.mjs'] ?? '';
  const ready = source['scripts/production/healthcheck.mjs'] ?? '';
  const backup = source['scripts/production/postgres-backup.sh'] ?? '';
  const final = source['scripts/verify-hardening-regression.mjs'] ?? '';
  const closure = source['docs/operations/security-and-monitoring.md'] ?? '';
  const routes = source['apps/api/src/routes/health.routes.ts'] ?? '';
  const e2e = source['apps/web/tests/e2e/playback-flow.spec.ts'] ?? '';
  return [
    [
      'Local-only infrastructure exposes all ports on loopback',
      hasAll(local, ['postgres:', 'redis:', 'storage:', '127.0.0.1:']) && localPortsAreBound(local),
    ],
    [
      'Production Compose does not silently start stateful services or migrations',
      !/^ {2}(?:postgres|redis|storage):/mu.test(prod) &&
        hasAll(prod, [
          '127.0.0.1:${STREAMLAB_API_BIND_PORT',
          '127.0.0.1:${STREAMLAB_WEB_BIND_PORT',
          'profiles: [migration]',
          'target: migrate',
        ]),
    ],
    [
      'Existing Docker build targets cover delivery components',
      hasAll(docker, ['AS api', 'AS worker', 'AS migrate', 'AS web', 'USER node']),
    ],
    [
      'Existing GitHub CI has three bounded validation jobs',
      hasAll(workflow, [
        'quality:',
        'security-regression:',
        'analytics-postgres:',
        'contents: read',
        'persist-credentials: false',
        'pnpm install --frozen-lockfile',
      ]),
    ],
    [
      'Production example and Git ignore separate unpopulated secrets',
      hasAll(env, [
        'DATABASE_URL=',
        'REDIS_URL=',
        'AUTH_ACCESS_TOKEN_SECRET=',
        'AUTH_CSRF_SECRET=',
        'PLAYBACK_SIGNING_SECRET=',
      ]) &&
        [
          'DATABASE_URL',
          'REDIS_URL',
          'AUTH_ACCESS_TOKEN_SECRET',
          'AUTH_CSRF_SECRET',
          'PLAYBACK_SIGNING_SECRET',
        ].every((key) => new RegExp(`^${key}=$`, 'mu').test(env)) &&
        hasAll(gitignore, ['.env.*', '!.env.example']),
    ],
    [
      'Readiness and production preflight exist, but need runtime evidence',
      hasAll(ready, ['/api/v1/health/ready', 'result.status !== 200']) &&
        hasAll(routes, ["router.get('/ready'", '503']) &&
        hasAll(preflight, ['RATE_LIMIT_STORE', 'INDEPENDENT_SECRETS', 'process.exitCode = 1']),
    ],
    [
      'Database safety includes explicit backup and migration approval boundaries',
      hasAll(backup, ['pg_dump --format=custom', 'pg_restore --list', 'umask 077']) &&
        hasAll(closure, ['disposable', 'UNVERIFIED', 'restore', 'approval']),
    ],
    [
      'Final offline verification and browser scenario exist, without release certification',
      hasAll(final, ['--offline', '--inspect-only', 'NOT certified']) &&
        hasAll(e2e, ['test(', 'page']) &&
        hasAll(closure, ['NOT GRANTED', 'production readiness']),
    ],
  ];
}

export function auditDirectory(root) {
  const source = {};
  const missing = [];
  for (const path of sourceFiles) {
    try {
      source[path] = readFileSync(join(root, path), 'utf8');
    } catch {
      source[path] = '';
      missing.push(path);
    }
  }
  return { checks: auditBundle(source), missing };
}

export function parseMode(args) {
  if (args.length === 0 || (args.length === 1 && args[0] === '--inspect')) return 'inspect';
  if (args.length === 1 && args[0] === '--plan') return 'plan';
  if (args.length === 1 && args[0] === '--help') return 'help';
  throw new Error('Usage: node scripts/verify-delivery-baseline.mjs [--inspect|--plan|--help]');
}
