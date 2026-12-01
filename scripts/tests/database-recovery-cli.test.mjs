import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, chmod, readFile, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

async function execute(script, args, env) {
  return new Promise((accept, reject) => {
    const child = spawn(process.execPath, [join(root, 'scripts/delivery', script), ...args], {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (part) => {
      stdout += part.toString();
    });
    child.stderr.on('data', (part) => {
      stderr += part.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => accept({ code, stdout, stderr }));
  });
}

const fakeDocker = `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'context') { console.log('unix:///mock/docker.sock'); }
else if (args[0] === 'compose' && args.includes('sh')) {
  process.stdout.write('PGDMPunit-test-fixture-only');
} else if (args[0] === 'compose' && args.includes('pg_restore')) {
  process.stdin.resume();
  process.stdin.on('end', () => process.exit(0));
} else if (args[0] === 'run') { console.log('fake-disposable-container'); }
else if (args[0] === 'exec' && args.includes('pg_restore')) {
  process.stdin.resume();
  process.stdin.on('end', () => process.exit(0));
} else if (args[0] === 'exec' && args.includes('psql')) { console.log('6|1|4'); }
else if (args[0] === 'exec' && args.includes('pg_isready')) { process.exit(0); }
else if (args[0] === 'rm') { process.exit(0); }
else process.exit(41);
`;

test('backup and disposable restore command orchestration uses no real Docker', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'delivery4-fakedocker-'));
  const archive = join(dir, 'mock.dump');
  try {
    const docker = join(dir, 'docker');
    await writeFile(docker, fakeDocker);
    await chmod(docker, 0o700);
    const env = { PATH: `${dir}:${process.env.PATH}`, DOCKER_HOST: 'unix:///mock/docker.sock' };
    const backup = await execute('backup-local-postgres.mjs', ['--out', archive], env);
    assert.equal(backup.code, 0, backup.stderr);
    assert.match(backup.stdout, /PASS: local PostgreSQL backup verified/u);
    assert.match(await readFile(archive, 'utf8'), /^PGDMP/u);
    const restore = await execute(
      'restore-isolated-postgres.mjs',
      ['--archive', archive, '--ack', 'disposable-local-container'],
      env,
    );
    assert.equal(restore.code, 0, restore.stderr);
    assert.match(restore.stdout, /PASS: isolated restore/u);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('remote Docker host is rejected before any backup file is created', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'delivery4-remote-'));
  const archive = join(dir, 'unused.dump');
  try {
    const result = await execute('backup-local-postgres.mjs', ['--out', archive], {
      DOCKER_HOST: 'ssh://untrusted-host',
    });
    assert.notEqual(result.code, 0);
    assert.match(result.stderr, /Remote Docker hosts are not permitted/u);
    await assert.rejects(readFile(archive));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
