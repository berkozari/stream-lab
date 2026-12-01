import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, realpath, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseArgs,
  isLocalDockerEndpoint,
  verifyDump,
  assertSafeBackupDestination,
  parseRestoreEvidence,
} from '../lib/database-recovery-safety.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function fixture(callback) {
  const dir = await mkdtemp(join(tmpdir(), 'delivery4-test-'));
  const archive = join(dir, 'local.dump');
  const content = Buffer.concat([Buffer.from('PGDMP'), Buffer.from('fixture-only')]);
  await writeFile(archive, content, { mode: 0o600 });
  await writeFile(`${archive}.sha256`, `${sha(content)}  local.dump\n`, { mode: 0o600 });
  try {
    return await callback({ archive, dir, content });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('valid PostgreSQL archive header and checksum pass integrity check', () =>
  fixture(async ({ archive }) => {
    assert.ok((await verifyDump(archive)).bytes > 5);
  }));

test('backup hash mismatch is rejected', () =>
  fixture(async ({ archive }) => {
    await writeFile(archive, 'PGDMPtampered');
    await assert.rejects(verifyDump(archive), /checksum mismatch/u);
  }));

test('checksum naming another file is rejected', () =>
  fixture(async ({ archive }) => {
    await writeFile(`${archive}.sha256`, `${'a'.repeat(64)}  other.dump\n`);
    await assert.rejects(verifyDump(archive), /different archive/u);
  }));

test('invalid checksum format is rejected', () =>
  fixture(async ({ archive }) => {
    await writeFile(`${archive}.sha256`, 'not a checksum\n');
    await assert.rejects(verifyDump(archive), /checksum file is invalid/u);
  }));

test('invalid PostgreSQL archive magic is rejected', () =>
  fixture(async ({ archive, content }) => {
    const modified = Buffer.from(content);
    modified.write('OTHER', 0);
    await writeFile(archive, modified);
    await writeFile(`${archive}.sha256`, `${sha(modified)}  local.dump\n`);
    await assert.rejects(verifyDump(archive), /custom-format archive/u);
  }));

test('checksum symlink is rejected', () =>
  fixture(async ({ archive, dir }) => {
    await rm(`${archive}.sha256`);
    await writeFile(join(dir, 'real.sha256'), `${'a'.repeat(64)}  local.dump\n`);
    await symlink(join(dir, 'real.sha256'), `${archive}.sha256`);
    await assert.rejects(verifyDump(archive), /symbolic links/u);
  }));

test('restore demands a typed disposable-container acknowledgement', () => {
  assert.throws(() => parseArgs(['--archive', '/tmp/a.dump'], 'restore'), /Explicit --ack/u);
  assert.equal(
    parseArgs(['--archive', '/tmp/a.dump', '--ack', 'disposable-local-container'], 'restore'),
    '/tmp/a.dump',
  );
});

test('backup refuses relative paths and unknown flags', () => {
  assert.throws(() => parseArgs(['--out', 'backup.dump'], 'backup'), /absolute path/u);
  assert.throws(
    () => parseArgs(['--out', '/tmp/a.dump', '--overwrite', '1'], 'backup'),
    /Invalid/u,
  );
});

test('Docker context must use local socket and rejects SSH/TCP', () => {
  assert.equal(isLocalDockerEndpoint('unix:///Users/example/.docker/run/docker.sock'), true);
  assert.equal(isLocalDockerEndpoint('tcp://127.0.0.1:2375'), false);
  assert.equal(isLocalDockerEndpoint('ssh://prod-server'), false);
});

test('backup destination outside repository can be used once only', () =>
  fixture(async ({ dir }) => {
    const project = join(dir, 'repository');
    const external = join(dir, 'outside');
    await mkdir(project);
    await mkdir(external);

    const requested = join(external, 'new.dump');
    const canonical = join(await realpath(external), 'new.dump');
    assert.equal(await assertSafeBackupDestination(requested, project), canonical);

    await writeFile(canonical, 'PGDMPfixture-only');
    await assert.rejects(assertSafeBackupDestination(requested, project), /Refusing to overwrite/u);
    await assert.rejects(
      assertSafeBackupDestination(join(project, 'new.dump'), project),
      /outside the Git repository/u,
    );
  }));

test('existing backup destination cannot be overwritten', () =>
  fixture(async ({ dir }) => {
    const project = join(dir, 'repository');
    await mkdir(project);
    await assert.rejects(
      assertSafeBackupDestination(join(dir, 'local.dump'), project),
      /Refusing to overwrite/u,
    );
  }));

test('restore evidence checks archive migration and expected schema', () => {
  assert.deepEqual(parseRestoreEvidence('6|1|4'), {
    migrations: 6,
    archiveMigration: 1,
    tables: 4,
  });
  assert.throws(() => parseRestoreEvidence('6|0|4'), /missing required/u);
  assert.throws(() => parseRestoreEvidence('invalid'), /invalid evidence/u);
});
