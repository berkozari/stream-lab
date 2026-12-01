#!/usr/bin/env node
/** Tests only: reuse ANALYTICS_DATA_QUALITY regression and add HTTP + analytics frontend checks. */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const required = [
  'pnpm-workspace.yaml',
  'scripts/verify-analytics-data-quality.mjs',
  'apps/api/tests/integration/creator-analytics.http.test.mjs',
  'apps/web/tests/e2e/creator-analytics.spec.ts',
  'scripts/run-analytics-e2e.mjs',
];
const missing = required.filter((entry) => !existsSync(resolve(root, entry)));
if (missing.length) {
  console.error('[ANALYTICS_E2E] Missing files:', missing.join(', '));
  process.exit(1);
}
if (process.argv.includes('--check') && process.argv.length === 3) {
  console.log('[ANALYTICS_E2E] CHECK PASS: required files are present.');
  process.exit(0);
}
if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-analytics-e2e.mjs [--check]');
  process.exit(2);
}
const gates = [
  [
    'Existing ANALYTICS_DATA_QUALITY regression (9 gates)',
    'node',
    ['scripts/verify-analytics-data-quality.mjs'],
  ],
  [
    'Creator analytics HTTP integration',
    'pnpm',
    [
      '--filter',
      '@streamlab/api',
      'exec',
      'node',
      '--import',
      'tsx',
      '--test',
      'tests/integration/creator-analytics.http.test.mjs',
    ],
  ],
  [
    'Frontend analytics contracts',
    'pnpm',
    [
      '--filter',
      '@streamlab/web',
      'exec',
      'node',
      '--experimental-strip-types',
      '--test',
      'tests/creator-analytics-client.test.ts',
      'tests/creator-video-analytics-client.test.ts',
    ],
  ],
  [
    'Playback event tracker + queue',
    'pnpm',
    [
      '--filter',
      '@streamlab/web',
      'exec',
      'node',
      '--experimental-strip-types',
      '--test',
      'tests/playback-analytics-tracker.test.ts',
      'tests/playback-analytics-queue.test.ts',
    ],
  ],
  ['Git diff whitespace validation', 'git', ['diff', '--check']],
];
for (const [index, [name, command, args]] of gates.entries()) {
  console.log(`\n[ANALYTICS_E2E] ${index + 1}/${gates.length}: ${name}`);
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: process.env });
  if (result.error || result.status !== 0) {
    console.error(
      `[ANALYTICS_E2E] FAIL: ${name} (${result.error?.message ?? `exit ${result.status ?? 'unknown'}`})`,
    );
    process.exit(result.status && result.status > 0 ? result.status : 1);
  }
}
console.log(
  `\n[ANALYTICS_E2E] PASS: ${gates.length}/${gates.length} offline gates (including the existing 9 checks).`,
);
console.log(
  '[ANALYTICS_E2E] Live browser E2E: node scripts/run-analytics-e2e.mjs --public|--read|--full',
);
