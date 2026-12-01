#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/local-docker-checks.mjs';

if (process.argv.length !== 2) {
  console.error('[LOCAL_DOCKER] Usage: node scripts/verify-local-docker.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const path of missing) console.error(`[LOCAL_DOCKER] MISSING: ${path}`);
for (const [label, ok] of checks) console.log(`[LOCAL_DOCKER] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const passed = checks.filter(([, ok]) => ok).length;
console.log(
  `[LOCAL_DOCKER] ${passed}/${checks.length} static Docker delivery checks ${passed === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log(
  '[LOCAL_DOCKER] Static checks do NOT certify actual image builds, containers, migrations, or browser uploads.',
);
if (passed !== checks.length || missing.length > 0) process.exitCode = 1;
