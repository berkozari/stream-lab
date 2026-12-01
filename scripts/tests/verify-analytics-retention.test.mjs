import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { auditAnalyticsLifecycle } from '../lib/analytics-retention-audit.mjs';

const results = await auditAnalyticsLifecycle(resolve(process.cwd()));
for (const result of results) {
  test(`ANALYTICS_RETENTION: ${result.name}`, () => {
    assert.equal(result.passed, true, result.reason ?? result.name);
  });
}
