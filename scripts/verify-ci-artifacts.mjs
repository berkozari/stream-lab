#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory } from './lib/ci-artifact-audit.mjs';

if (process.argv.length !== 2) {
  console.error('Usage: node scripts/verify-ci-artifacts.mjs');
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { checks, missing } = auditDirectory(root);
for (const path of missing) console.error(`[CI_ARTIFACTS] MISSING: ${path}`);
for (const [label, ok] of checks) console.log(`[CI_ARTIFACTS] ${ok ? 'PASS' : 'FAIL'}: ${label}`);
const pass = checks.filter(([, ok]) => ok).length;
console.log(
  `[CI_ARTIFACTS] ${pass}/${checks.length} static CI/artifact checks ${pass === checks.length && missing.length === 0 ? 'PASS' : 'FAILED'}.`,
);
console.log('[CI_ARTIFACTS] GitHub CI runs and artifact uploads remain UNVERIFIED locally.');
if (pass !== checks.length || missing.length > 0) process.exitCode = 1;
