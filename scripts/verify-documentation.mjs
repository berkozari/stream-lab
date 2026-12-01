#!/usr/bin/env node
/** DOCUMENTATION: static documentation coherence; no network, Git or DB mutations. */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditStream0106 } from './lib/documentation-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== '--plan')) {
  console.error('Usage: node scripts/verify-documentation.mjs [--plan]');
  process.exit(2);
}
const gates = auditStream0106(root);
if (args[0] === '--plan') {
  console.log('[DOCUMENTATION] Static documentation audit plan (no file mutations):');
  for (const [name] of gates) console.log(`  ${name}`);
  process.exit(0);
}
let passing = 0;
for (const [name, success] of gates) {
  if (success) passing += 1;
  console.log(`[DOCUMENTATION] ${success ? 'PASS' : 'FAIL'}: ${name}`);
}
if (passing !== gates.length) {
  console.error(`[DOCUMENTATION] FAIL: ${passing}/${gates.length} documentation source checks.`);
  process.exit(1);
}
console.log(`[DOCUMENTATION] PASS: ${passing}/${gates.length} documentation source checks.`);
console.log(
  '[DOCUMENTATION] This is a static audit, not remote CI, real restore or release approval.',
);
