#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/stream-010-2-checks.mjs';

if (process.argv.length !== 2) {
  console.error('[STREAM-010.2] Usage: node scripts/verify-stream-010-2.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const path of missing) console.error(`[STREAM-010.2] MISSING: ${path}`);
for (const [label, ok] of checks) console.log(`[STREAM-010.2] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const passed = checks.filter(([, ok]) => ok).length;
console.log(
  `[STREAM-010.2] ${passed}/${checks.length} static Docker delivery checks ${passed === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log(
  '[STREAM-010.2] Static checks do NOT certify actual image builds, containers, migrations, or browser uploads.',
);
if (passed !== checks.length || missing.length > 0) process.exitCode = 1;
