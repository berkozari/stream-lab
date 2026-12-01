#!/usr/bin/env node
/** Run *existing* StreamLab E2E suites against localhost Docker, never dev webServer. */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { runLocalSmoke } from './lib/stream-010-2-checks.mjs';
import {
  commandForMode,
  missingRequirements,
  parseCli,
  planLines,
} from './lib/stream-010-5-browser.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let options;
try {
  options = parseCli(process.argv.slice(2));
} catch (error) {
  console.error(`[STREAM-010.5] FAIL: ${error.message}`);
  process.exit(2);
}
if (options.help || options.mode === '--plan') {
  console.log('[STREAM-010.5] Local Docker E2E plan; no requests or mutations executed.');
  for (const line of planLines()) console.log(`  ${line}`);
  process.exit(0);
}
if (
  !existsSync(resolve(root, 'pnpm-workspace.yaml')) ||
  !existsSync(resolve(root, 'playwright.docker.config.ts'))
) {
  console.error('[STREAM-010.5] FAIL: missing workspace or Docker Playwright config');
  process.exit(2);
}
const missing = missingRequirements(options.mode);
if (missing.length) {
  console.error(`[STREAM-010.5] Refusing ${options.mode}: missing explicit E2E setup:`);
  for (const name of missing) console.error(`  ${name}`);
  console.error('[STREAM-010.5] Use dedicated, disposable local data only.');
  process.exit(2);
}

const checks = await runLocalSmoke({ webPort: options.webPort, apiPort: 4000 });
const failures = checks.filter(([, pass]) => !pass).map(([name]) => name);
if (failures.length) {
  console.error(
    `[STREAM-010.5] FAIL: 010.2 local health preflight ${checks.length - failures.length}/${checks.length}`,
  );
  for (const name of failures) console.error(`  ${name}`);
  process.exit(1);
}
console.log(`[STREAM-010.5] PASS: localhost health preflight ${checks.length}/${checks.length}`);
console.log(
  `[STREAM-010.5] Running ${options.mode} against 127.0.0.1:${options.webPort} (API 4000)`,
);
const [command, args] = commandForMode(options.mode);
const env = {
  ...process.env,
  STREAMLAB_E2E_DOCKER_WEB_PORT: String(options.webPort),
};
const result = spawnSync(command, args, { cwd: root, env, stdio: 'inherit' });
if (result.error || result.status !== 0) {
  console.error(
    `[STREAM-010.5] FAIL: ${options.mode}; ${result.error?.message ?? `exit ${result.status}`}`,
  );
  process.exit(result.status && result.status > 0 ? result.status : 1);
}
console.log(`[STREAM-010.5] PASS: ${options.mode} browser/integration checks.`);
console.log('[STREAM-010.5] This is localhost integration evidence, not production certification.');
