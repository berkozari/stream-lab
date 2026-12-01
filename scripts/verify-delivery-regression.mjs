#!/usr/bin/env node
/** DELIVERY_REGRESSION: source/Git inspection and optional local offline regression only.
 * NEVER deploys, tags, migrates, restores, starts Docker or executes browser tests.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory, classifyGitPaths, parseMode } from './lib/delivery-regression-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const say = (message) => console.log(`[DELIVERY_REGRESSION] ${message}`);
const fail = (message, exitCode = 1) => {
  console.error(`[DELIVERY_REGRESSION] FAIL: ${message}`);
  process.exit(exitCode);
};

let mode;
try {
  mode = parseMode(process.argv.slice(2));
} catch (error) {
  fail(error.message, 2);
}

const tests = readdirSync(resolve(root, 'scripts/tests'))
  .filter((file) =>
    /^(?:verify-delivery-|database-recovery-|fullstack-e2e-|browser-s3-|upload-cleanup-|build-artifacts)\S*\.test\.mjs$/u.test(
      file,
    ),
  )
  .sort()
  .map((file) => `scripts/tests/${file}`);

const offlineGates = [
  ...[
    ['Delivery baseline', 'scripts/verify-delivery-baseline.mjs'],
    ['Local Docker', 'scripts/verify-local-docker.mjs'],
    ['CI artifact contracts', 'scripts/verify-ci-artifacts.mjs'],
    ['Database recovery safeguards', 'scripts/verify-database-recovery.mjs'],
    ['Browser and full-stack E2E policies', 'scripts/verify-fullstack-e2e.mjs'],
    ['Documentation completeness', 'scripts/verify-documentation.mjs'],
  ].map(([label, entry]) => [label, 'node', [entry]]),
  ['Delivery regression tests', 'node', ['--test', ...tests]],
  ['ESLint', 'pnpm', ['lint']],
  ['TypeScript', 'pnpm', ['typecheck']],
  ['Prettier', 'pnpm', ['format:check']],
  ['Build', 'pnpm', ['build']],
  ['Unstaged whitespace', 'git', ['diff', '--check']],
  ['Staged whitespace', 'git', ['diff', '--cached', '--check']],
];

if (mode === 'help') {
  say(
    'Usage: node scripts/verify-delivery-regression.mjs [--plan|--inspect-only|--offline|--help]',
  );
  say(
    '--offline executes quality/build locally but does NOT run Docker, migrations, backup/restore, Playwright or release.',
  );
  process.exit(0);
}
if (mode === 'plan') {
  offlineGates.forEach(([label], index) =>
    say(`Gate ${index + 1}/${offlineGates.length}: ${label}`),
  );
  say(
    'External evidence: GitHub CI/artifact, real isolated restore and release approval remain separate.',
  );
  process.exit(0);
}

function run(command, args, label, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    fail(
      `${label} (exit ${result.status ?? 'unknown'}${result.error ? `: ${result.error.message}` : ''})`,
    );
  }
  return result.stdout ?? '';
}

const { checks, missing } = auditDirectory(root);
missing.forEach((file) => say(`MISSING: ${file}`));
checks.forEach(([label, ok]) => say(`${ok ? 'PASS' : 'FAIL'}: ${label}`));
if (missing.length || checks.some(([, ok]) => !ok)) fail('Closure source checks not satisfied.');
say(`PASS: ${checks.length}/${checks.length} closure source checks.`);

run('git', ['rev-parse', '--is-inside-work-tree'], 'Git checkout', true);
const tracked = run('git', ['ls-files', '--cached', '-z'], 'Tracked paths', true)
  .split('\0')
  .filter(Boolean);
if (!tracked.length) fail('No tracked paths found.');
const staged = run('git', ['diff', '--cached', '--name-only', '-z'], 'Staged paths', true)
  .split('\0')
  .filter(Boolean);
const { blocked, review } = classifyGitPaths([...new Set([...tracked, ...staged])]);
blocked.forEach((file) => say(`BLOCKED: ${file}`));
review.forEach((file) => say(`REVIEW: certificate/public key path: ${file}`));
if (blocked.length)
  fail('Sensitive or generated content is staged/tracked. Remove it before closure.');
run('git', ['diff', '--check'], 'Unstaged whitespace');
run('git', ['diff', '--cached', '--check'], 'Staged whitespace');
const branch = run('git', ['branch', '--show-current'], 'Branch', true).trim();
say(`Current branch: ${branch || '(detached HEAD)'}`);
if (!branch || ['main', 'master'].includes(branch)) {
  say('WARN: verify the intended feature branch and PR before merge.');
}
say(`Staged paths: ${staged.length}; manually review git diff --cached before commit.`);

if (mode === 'inspect') {
  say('PASS: read-only Git and source inspection.');
  say(
    'External GitHub CI, isolated restore and release approval remain UNVERIFIED / NOT_APPROVED.',
  );
  process.exit(0);
}

for (const [index, [label, command, args]] of offlineGates.entries()) {
  say(`Gate ${index + 1}/${offlineGates.length}: ${label}`);
  run(command, args, label);
}
say(`PASS: ${offlineGates.length}/${offlineGates.length} offline regression gates.`);
say('Offline completion is NOT production or public release certification.');
say(
  'External GitHub CI, isolated PostgreSQL restore and release approval remain UNVERIFIED / NOT_APPROVED.',
);
