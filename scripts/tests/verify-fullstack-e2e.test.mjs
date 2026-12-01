import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory, auditSources } from '../lib/fullstack-e2e-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('all eight FULLSTACK_E2E static gates pass', () => {
  const { checks, missing } = auditDirectory(root);
  assert.deepEqual(missing, []);
  assert.equal(checks.length, 8);
  assert.deepEqual(
    checks.filter(([, pass]) => !pass).map(([label]) => label),
    [],
  );
});

test('missing source files cannot be silently considered passing', () => {
  const checks = auditSources({});
  assert.equal(checks.length, 8);
  assert.ok(checks.every(([, pass]) => !pass));
});
