import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { auditWorkerHardening } from '../lib/worker-reliability-audit.mjs';

const results = await auditWorkerHardening(resolve(process.cwd()));
for (const result of results) {
  test(`WORKER_RELIABILITY: ${result.name}`, () => {
    assert.equal(result.passed, true, result.reason ?? result.name);
  });
}
