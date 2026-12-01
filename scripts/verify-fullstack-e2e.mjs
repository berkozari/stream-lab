#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/fullstack-e2e-audit.mjs';

if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-fullstack-e2e.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const file of missing) console.error(`[FULLSTACK_E2E] MISSING: ${file}`);
for (const [label, pass] of checks) {
  console.log(`[FULLSTACK_E2E] ${pass ? 'PASS' : 'FAIL'}: ${label}`);
}
const passed = checks.filter(([, pass]) => pass).length;
console.log(
  `[FULLSTACK_E2E] ${passed}/${checks.length} static gates ${passed === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log(
  '[FULLSTACK_E2E] Static checks do NOT certify real browser, worker, Redis, or S3 behavior.',
);
if (passed !== checks.length || missing.length) process.exitCode = 1;
