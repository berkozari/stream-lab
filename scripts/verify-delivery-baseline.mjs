#!/usr/bin/env node
/** DELIVERY_BASELINE: read-only source inventory; never deploys, migrates, restores or opens sockets. */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory, parseMode, runtimeGates } from './lib/delivery-baseline-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const report = (message) => console.log(`[DELIVERY_BASELINE] ${message}`);

let mode;
try {
  mode = parseMode(process.argv.slice(2));
} catch (error) {
  console.error(`[DELIVERY_BASELINE] FAIL: ${error.message}`);
  process.exit(2);
}

if (mode === 'help') {
  report('Usage: node scripts/verify-delivery-baseline.mjs [--inspect|--plan|--help]');
  report(
    'Inspect is the default. It reads source files only. No Git mutation, DB, Docker or network calls.',
  );
  process.exit(0);
}

if (mode === 'plan') {
  report('Runtime release gates (no checks executed):');
  for (const gate of runtimeGates) report(`${gate.status}: ${gate.id} — ${gate.label}`);
  process.exit(0);
}

const { checks, missing } = auditDirectory(root);
for (const path of missing) console.error(`[DELIVERY_BASELINE] MISSING: ${path}`);
for (const [label, pass] of checks) report(`${pass ? 'PASS' : 'FAIL'}: ${label}`);
const count = checks.filter(([, pass]) => pass).length;
report(
  `${count}/${checks.length} static delivery inventory checks ${count === checks.length && !missing.length ? 'PASS' : 'FAILED'}.`,
);
report('Static audit is not an execution/production certification.');
for (const gate of runtimeGates) report(`${gate.status}: ${gate.id}`);
if (missing.length || count !== checks.length) process.exitCode = 1;
