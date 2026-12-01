#!/usr/bin/env node
// Four read-only GET requests to fixed loopback ports. No docker commands, writes or credentials.
import { parsePorts, runLocalSmoke } from './lib/local-docker-checks.mjs';

let options;
try {
  options = parsePorts(process.argv.slice(2));
} catch (error) {
  console.error(`[LOCAL_DOCKER] FAIL: ${error.message}`);
  process.exit(2);
}
if (options.help) {
  console.log(
    '[LOCAL_DOCKER] Usage: node scripts/smoke-local-docker.mjs [--api-port NUMBER] [--web-port NUMBER]',
  );
  process.exit(0);
}
const checks = await runLocalSmoke(options);
for (const [name, pass] of checks) console.log(`[LOCAL_DOCKER] ${pass ? 'PASS' : 'FAIL'}: ${name}`);
const count = checks.filter(([, pass]) => pass).length;
console.log(
  `[LOCAL_DOCKER] ${count}/${checks.length} localhost HTTP smoke gates ${count === checks.length ? 'PASS' : 'FAILED'}.`,
);
if (count !== checks.length) process.exitCode = 1;
