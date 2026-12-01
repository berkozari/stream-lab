import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory, checkSources } from '../lib/stream-010-3-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('all eight CI and artifact source checks pass', () => {
  const { checks, missing } = auditDirectory(root);
  assert.deepEqual(missing, []);
  assert.equal(checks.length, 8);
  assert.ok(
    checks.every(([, valid]) => valid),
    JSON.stringify(checks),
  );
});

test('missing GitHub workflow cannot pass the CI audit', () => {
  assert.equal(
    checkSources({}).every(([, valid]) => !valid),
    true,
  );
});

test('artifact gate fails if verification is bypassed', () => {
  const { checks } = auditDirectory(root);
  assert.equal(checks[4][1], true);
  const checked = checkSources({
    '.github/workflows/streamlab-ci.yml': 'artifact-delivery:\n needs: []',
  });
  assert.equal(checked[4][1], false);
});
