#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/stream-010-4-audit.mjs';

if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-stream-010-4.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const file of missing) console.error(`[STREAM-010.4] MISSING: ${file}`);
for (const [label, ok] of checks) console.log(`[STREAM-010.4] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const passed = checks.filter(([, ok]) => ok).length;
console.log(
  `[STREAM-010.4] ${passed}/${checks.length} static checks ${passed === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log(
  '[STREAM-010.4] Live backup, restore, migration and GitHub CI remain UNVERIFIED until executed.',
);
if (passed !== checks.length || missing.length) process.exitCode = 1;
