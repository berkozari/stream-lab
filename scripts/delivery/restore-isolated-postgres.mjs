#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { requireLocalDocker, run } from '../lib/database-recovery-docker.mjs';
import { parseArgs, parseRestoreEvidence, verifyDump } from '../lib/database-recovery-safety.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const image = 'postgres:17-alpine'; // Matches the local Compose PostgreSQL major version.

async function restoreStream(container, archive) {
  const child = spawn(
    'docker',
    [
      'exec',
      '-i',
      container,
      'pg_restore',
      '--no-owner',
      '--no-acl',
      '--single-transaction',
      '--exit-on-error',
      '-U',
      'postgres',
      '-d',
      'postgres',
    ],
    {
      cwd: root,
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  );
  child.stdout.resume();
  child.stderr.resume(); // Never echo restored schema or potentially sensitive archive contents.
  const exited = new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code) =>
      code === 0 ? ok() : fail(new Error('Isolated pg_restore failed')),
    );
  });
  try {
    await pipeline(createReadStream(archive), child.stdin);
    await exited;
  } catch (error) {
    child.kill();
    await exited.catch(() => {});
    throw error;
  }
}

async function main() {
  const archive = parseArgs(process.argv.slice(2), 'restore');
  const checksum = await verifyDump(archive);
  await requireLocalDocker(root);
  const name = `streamlab-0104-restore-${randomBytes(6).toString('hex')}`;
  const cleanup = async () => {
    await run('docker', ['rm', '--force', '--volumes', name], { cwd: root }).catch(() => {});
  };
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      process.exitCode = signal === 'SIGINT' ? 130 : 143;
      void cleanup().finally(() => process.exit());
    });
  }
  try {
    // No network, published ports, bind mounts or named volumes.
    // Image-created anonymous data volumes are removed by Docker --rm / rm --volumes.
    // Password is a random, throwaway credential; no production connection details are accepted.
    await run(
      'docker',
      [
        'run',
        '--detach',
        '--rm',
        '--pull',
        'never',
        '--network',
        'none',
        '--name',
        name,
        '--env',
        `POSTGRES_PASSWORD=${randomBytes(32).toString('hex')}`,
        image,
      ],
      { cwd: root },
    );
    let ready = false;
    for (let i = 0; i < 40; i += 1) {
      try {
        await run('docker', ['exec', name, 'pg_isready', '-U', 'postgres', '-d', 'postgres'], {
          cwd: root,
        });
        ready = true;
        break;
      } catch {
        await delay(1000);
      }
    }
    if (!ready) throw new Error('Disposable PostgreSQL did not become ready');
    await restoreStream(name, archive);

    // Only metadata/aggregate counts; no user records leave the isolated container.
    const evidence = await run(
      'docker',
      [
        'exec',
        name,
        'psql',
        '-U',
        'postgres',
        '-d',
        'postgres',
        '-AtXc',
        `SELECT
        (SELECT count(*) FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL),
        (SELECT count(*) FROM public."_prisma_migrations" WHERE migration_name = '20261127100000_analytics_retention_archive' AND finished_at IS NOT NULL AND rolled_back_at IS NULL),
        (SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('User', 'Video', 'PlaybackAnalyticsSession', 'VideoAnalyticsArchive'));
      `.replace(/\s+/gu, ' '),
      ],
      { cwd: root },
    );
    const parsed = parseRestoreEvidence(evidence);
    console.log(
      `[DATABASE_RECOVERY] PASS: isolated restore; ${parsed.migrations} migrations; analytics archive present`,
    );
    console.log(
      `[DATABASE_RECOVERY] PASS: checksum verified, ${checksum.bytes} bytes; network disabled; no host ports or volumes`,
    );
  } finally {
    await cleanup();
  }
}

main().catch((error) => {
  console.error(
    `[DATABASE_RECOVERY] FAIL: ${error instanceof Error ? error.message : 'restore failed'}`,
  );
  process.exitCode = 1;
});
