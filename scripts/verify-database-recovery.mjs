#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/database-recovery-audit.mjs';

if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-database-recovery.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const file of missing) console.error(`[DATABASE_RECOVERY] MISSING: ${file}`);
for (const [label, ok] of checks)
  console.log(`[DATABASE_RECOVERY] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const passed = checks.filter(([, ok]) => ok).length;
console.log(
  `[DATABASE_RECOVERY] ${passed}/${checks.length} static checks ${passed === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log(
  '[DATABASE_RECOVERY] Live backup, restore, migration and GitHub CI remain UNVERIFIED until executed.',
);
if (passed !== checks.length || missing.length) process.exitCode = 1;
