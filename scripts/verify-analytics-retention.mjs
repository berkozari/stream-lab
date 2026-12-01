import { resolve } from 'node:path';
import { auditAnalyticsLifecycle } from './lib/analytics-retention-audit.mjs';

const results = await auditAnalyticsLifecycle(resolve(process.cwd()));
for (const result of results) {
  console.log(
    `[ANALYTICS_RETENTION] ${result.passed ? 'PASS' : 'FAIL'}: ${result.name}${result.reason ? ` (${result.reason})` : ''}`,
  );
}
const passing = results.filter((result) => result.passed).length;
console.log(
  `[ANALYTICS_RETENTION] ${passing}/${results.length} static source checks. Does not prove live PostgreSQL behavior.`,
);
if (passing !== results.length) process.exitCode = 1;
