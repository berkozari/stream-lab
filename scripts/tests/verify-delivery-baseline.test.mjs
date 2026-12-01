import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditBundle,
  auditDirectory,
  parseMode,
  runtimeGates,
  sourceFiles,
} from '../lib/delivery-baseline-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bundle = () =>
  Object.fromEntries(sourceFiles.map((path) => [path, readFileSync(join(root, path), 'utf8')]));
const fails = (source, name) =>
  auditBundle(source).find(([label]) => label === name)?.[1] === false;

test('baseline source inventory has eight gates', () => {
  const { checks, missing } = auditDirectory(root);
  assert.deepEqual(missing, []);
  assert.equal(checks.length, 8);
  assert.equal(checks.filter(([, pass]) => pass).length, 8, JSON.stringify(checks));
});

test('rejects a local published port bound on all interfaces', () => {
  const source = bundle();
  source['compose.yaml'] = source['compose.yaml'].replace(
    '127.0.0.1:${POSTGRES_PORT',
    '0.0.0.0:${POSTGRES_PORT',
  );
  assert.equal(fails(source, 'Local-only infrastructure exposes all ports on loopback'), true);
});

test('rejects a stateful service silently added to production Compose', () => {
  const source = bundle();
  source['deploy/compose.production.yml'] += '\n  redis:\n    image: redis:7\n';
  assert.equal(
    fails(source, 'Production Compose does not silently start stateful services or migrations'),
    true,
  );
});

test('rejects an absent CI security regression job', () => {
  const source = bundle();
  source['.github/workflows/streamlab-ci.yml'] = source[
    '.github/workflows/streamlab-ci.yml'
  ].replace('security-regression:', 'security-regression-removed:');
  assert.equal(fails(source, 'Existing GitHub CI has three bounded validation jobs'), true);
});

test('rejects populated production example secret', () => {
  const source = bundle();
  source['deploy/production.env.example'] = source['deploy/production.env.example'].replace(
    'AUTH_CSRF_SECRET=',
    'AUTH_CSRF_SECRET=not-blank',
  );
  assert.equal(
    fails(source, 'Production example and Git ignore separate unpopulated secrets'),
    true,
  );
});

test('rejects missing backup shape validation', () => {
  const source = bundle();
  source['scripts/production/postgres-backup.sh'] = source[
    'scripts/production/postgres-backup.sh'
  ].replace('pg_restore --list', 'pg_restore --skipped-list');
  assert.equal(
    fails(source, 'Database safety includes explicit backup and migration approval boundaries'),
    true,
  );
});

test('explicitly lists runtime checks as unverified instead of granting release approval', () => {
  assert.ok(runtimeGates.length >= 6);
  assert.equal(runtimeGates.find((gate) => gate.id === 'release')?.status, 'NOT_APPROVED');
  assert.ok(runtimeGates.filter((gate) => gate.status === 'UNVERIFIED').length >= 5);
  assert.ok(runtimeGates.every((gate) => gate.status !== 'PASS'));
});

test('argument parser rejects unknown modes and combined operations', () => {
  assert.equal(parseMode([]), 'inspect');
  assert.equal(parseMode(['--inspect']), 'inspect');
  assert.equal(parseMode(['--plan']), 'plan');
  assert.equal(parseMode(['--help']), 'help');
  assert.throws(() => parseMode(['--deploy']));
  assert.throws(() => parseMode(['--plan', '--inspect']));
});
