#!/usr/bin/env node
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { link, open, rm } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireLocalDocker } from '../lib/database-recovery-docker.mjs';
import {
  assertSafeBackupDestination,
  parseArgs,
  verifyDump,
} from '../lib/database-recovery-safety.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const compose = ['compose', '-f', 'compose.yaml', 'exec', '-T', 'postgres'];

async function streamedDocker(args, outputFile, hasher) {
  const child = spawn('docker', args, { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.end();
  child.stderr.resume(); // Intentionally never print output that may contain configuration details.
  const exited = new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code) =>
      code === 0 ? ok() : fail(new Error('Docker PostgreSQL command failed')),
    );
  });
  const sink = createWriteStream(outputFile, { flags: 'wx', mode: 0o600 });
  try {
    await pipeline(
      child.stdout,
      new Transform({
        transform(chunk, _encoding, callback) {
          hasher.update(chunk);
          callback(null, chunk);
        },
      }),
      sink,
    );
    await exited;
  } catch (error) {
    child.kill();
    await exited.catch(() => {});
    throw error;
  }
}

async function archiveIsReadable(path) {
  const child = spawn('docker', [...compose, 'pg_restore', '--list'], {
    cwd: root,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  child.stdout.resume();
  child.stderr.resume();
  const exited = new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code) =>
      code === 0 ? ok() : fail(new Error('pg_restore --list failed')),
    );
  });
  try {
    await pipeline(createReadStream(path), child.stdin);
    await exited;
  } catch (error) {
    child.kill();
    await exited.catch(() => {});
    throw error;
  }
}

async function main() {
  const output = parseArgs(process.argv.slice(2), 'backup');
  const path = await assertSafeBackupDestination(output, root);
  await requireLocalDocker(root);
  const temp = `${path}.partial-${randomBytes(8).toString('hex')}`;
  let ownsDestination = false;
  let ownsChecksum = false;
  const digest = createHash('sha256');
  try {
    await streamedDocker(
      [
        ...compose,
        'sh',
        '-ec',
        'exec pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"',
      ],
      temp,
      digest,
    );
    await archiveIsReadable(temp);
    await link(temp, path); // Atomic no-overwrite hard link to avoid racing another backup.
    ownsDestination = true;
    await rm(temp);
    const checksumFile = await open(`${path}.sha256`, 'wx', 0o600);
    ownsChecksum = true;
    try {
      await checksumFile.writeFile(`${digest.digest('hex')}  ${basename(path)}\n`);
    } finally {
      await checksumFile.close();
    }
    const result = await verifyDump(path);
    console.log(
      `[DATABASE_RECOVERY] PASS: local PostgreSQL backup verified (${result.bytes} bytes)`,
    );
    console.log(`[DATABASE_RECOVERY] Archive: ${path}`);
  } catch (error) {
    await rm(temp, { force: true });
    if (ownsDestination) await rm(path, { force: true });
    if (ownsChecksum) await rm(`${path}.sha256`, { force: true });
    throw error;
  }
}

main().catch((error) => {
  console.error(
    `[DATABASE_RECOVERY] FAIL: ${error instanceof Error ? error.message : 'backup failed'}`,
  );
  process.exitCode = 1;
});
