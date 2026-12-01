#!/usr/bin/env node
// Four read-only GET requests to fixed loopback ports. No docker commands, writes or credentials.
import { parsePorts, runLocalSmoke } from './lib/stream-010-2-checks.mjs';

let options;
try {
  options = parsePorts(process.argv.slice(2));
} catch (error) {
  console.error(`[STREAM-010.2] FAIL: ${error.message}`);
  process.exit(2);
}
if (options.help) {
  console.log(
    '[STREAM-010.2] Usage: node scripts/smoke-stream-010-2.mjs [--api-port NUMBER] [--web-port NUMBER]',
  );
  process.exit(0);
}
const checks = await runLocalSmoke(options);
for (const [name, pass] of checks) console.log(`[STREAM-010.2] ${pass ? 'PASS' : 'FAIL'}: ${name}`);
const count = checks.filter(([, pass]) => pass).length;
console.log(
  `[STREAM-010.2] ${count}/${checks.length} localhost HTTP smoke gates ${count === checks.length ? 'PASS' : 'FAILED'}.`,
);
if (count !== checks.length) process.exitCode = 1;
