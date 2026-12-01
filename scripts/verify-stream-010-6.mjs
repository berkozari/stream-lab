#!/usr/bin/env node
/** STREAM-010.6: static documentation coherence; no network, Git or DB mutations. */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditStream0106 } from './lib/stream-010-6-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--plan')) {
  console.error('Usage: node scripts/verify-stream-010-6.mjs [--plan]');
  process.exit(2);
}
const gates = auditStream0106(root);
if (args[0] === '--plan') {
  console.log('[STREAM-010.6] Static documentation audit plan (no file mutations):');
  for (const [name] of gates) console.log(`  ${name}`);
  process.exit(0);
}
let passing = 0;
for (const [name, success] of gates) {
  if (success) passing += 1;
  console.log(`[STREAM-010.6] ${success ? 'PASS' : 'FAIL'}: ${name}`);
}
if (passing !== gates.length) {
  console.error(`[STREAM-010.6] FAIL: ${passing}/${gates.length} documentation source checks.`);
  process.exit(1);
}
console.log(`[STREAM-010.6] PASS: ${passing}/${gates.length} documentation source checks.`);
console.log(
  '[STREAM-010.6] This is a static audit, not remote CI, real restore or release approval.',
);
