#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/stream-010-3-audit.mjs';

if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-stream-010-3.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const path of missing) console.error(`[STREAM-010.3] MISSING: ${path}`);
for (const [label, ok] of checks) console.log(`[STREAM-010.3] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const pass = checks.filter(([, ok]) => ok).length;
console.log(
  `[STREAM-010.3] ${pass}/${checks.length} static CI/artifact checks ${pass === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log('[STREAM-010.3] GitHub CI runs and artifact uploads remain UNVERIFIED locally.');
if (pass !== checks.length || missing.length > 0) process.exitCode = 1;
