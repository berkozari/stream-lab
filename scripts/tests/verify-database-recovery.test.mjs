import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditDirectory, checkSources } from '../lib/database-recovery-audit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('all eight DATABASE_RECOVERY static gates pass', () => {
  const { checks, missing } = auditDirectory(root);
  assert.deepEqual(missing, [], `Missing audit files: ${missing.join(', ')}`);
  assert.equal(checks.length, 8);
  const failures = checks.filter(([, pass]) => !pass).map(([label]) => label);
  assert.deepEqual(
    failures,
    [],
    `Static audit failures: ${failures.join('; ')}. Run node scripts/verify-database-recovery.mjs for details.`,
  );
});

test('an empty project cannot pass any database delivery gate', () => {
  assert.ok(checkSources({}).every(([, pass]) => !pass));
});

test('restore isolation audit accepts Prettier line breaks but rejects unsafe flags', () => {
  const compact = `
    await run('docker', ['run', '--detach', '--rm', '--network', 'none', '--name', name]);
    await run('docker', ['rm', '--force', '--volumes', name]);
  `;
  const passesRestoreGate = (source) =>
    checkSources({ 'scripts/delivery/restore-isolated-postgres.mjs': source })[5][1];

  assert.equal(passesRestoreGate(compact), true);
  assert.equal(
    passesRestoreGate(
      compact
        .replace("'--network', 'none'", "'--network',\n      'none'")
        .replace("'rm', '--force', '--volumes'", "'rm',\n      '--force',\n      '--volumes'"),
    ),
    true,
  );
  assert.equal(passesRestoreGate(compact.replace("'none'", "'bridge'")), false);
  assert.equal(passesRestoreGate(compact.replace("'--rm',", '')), false);
  assert.equal(passesRestoreGate(compact.replace("'--volumes',", '')), false);
});
