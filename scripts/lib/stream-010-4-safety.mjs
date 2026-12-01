import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, open, readFile, realpath, stat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';

const HEADER = Buffer.from('PGDMP');
const SHA_LINE = /^([0-9a-fA-F]{64}) {2}([^\r\n]+)\r?\n?$/u;

export function parseArgs(args, mode) {
  if (!['backup', 'restore'].includes(mode)) throw new Error('Unsupported mode');
  const allowed = mode === 'backup' ? ['--out'] : ['--archive', '--ack'];
  const parsed = {};
  for (let index = 0; index < args.length; index += 2) {
    const name = args[index];
    const value = args[index + 1];
    if (!name || !allowed.includes(name) || !value || value.startsWith('--') || parsed[name]) {
      throw new Error(`Invalid ${mode} option; see docs/stream-010.4-database-backup-restore.md`);
    }
    parsed[name] = value;
  }
  const path = parsed[mode === 'backup' ? '--out' : '--archive'];
  if (!path || !isAbsolute(path) || !path.endsWith('.dump')) {
    throw new Error('Provide an absolute path ending in .dump');
  }
  if (mode === 'restore' && parsed['--ack'] !== 'disposable-local-container') {
    throw new Error('Explicit --ack disposable-local-container is required');
  }
  return resolve(path);
}

export function isLocalDockerEndpoint(endpoint) {
  const candidate = endpoint.trim();
  return candidate.startsWith('unix://') || candidate.startsWith('npipe://');
}

function insideDirectory(file, root) {
  const rel = relative(root, file);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

export async function assertSafeBackupDestination(file, root) {
  const parent = await realpath(dirname(file));
  const fullPath = resolve(parent, basename(file));
  const canonicalRoot = await realpath(root);
  if (insideDirectory(fullPath, canonicalRoot)) {
    throw new Error('Database backups must be stored outside the Git repository');
  }
  for (const candidate of [fullPath, `${fullPath}.sha256`]) {
    try {
      await lstat(candidate);
      throw new Error('Refusing to overwrite an existing backup or checksum');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  return fullPath;
}

async function assertRegularFile(path) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink()) {
    throw new Error('Backup and checksum must be regular files, not symbolic links');
  }
  return info;
}

export async function verifyDump(file) {
  const dumpInfo = await assertRegularFile(file);
  if (dumpInfo.size < HEADER.length) throw new Error('Backup archive is empty or truncated');
  await assertRegularFile(`${file}.sha256`);
  const checksumText = await readFile(`${file}.sha256`, 'utf8');
  const match = SHA_LINE.exec(checksumText);
  if (!match || match[2] !== basename(file)) {
    throw new Error('Backup checksum file is invalid or names a different archive');
  }
  const handle = await open(file, 'r');
  try {
    const buffer = Buffer.alloc(HEADER.length);
    await handle.read(buffer, 0, HEADER.length, 0);
    if (!buffer.equals(HEADER)) throw new Error('Not a PostgreSQL custom-format archive');
  } finally {
    await handle.close();
  }
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  const actual = Buffer.from(digest.digest('hex'), 'hex');
  const expected = Buffer.from(match[1], 'hex');
  if (!timingSafeEqual(actual, expected)) throw new Error('Backup checksum mismatch');
  const finalInfo = await stat(file);
  if (finalInfo.size !== dumpInfo.size || finalInfo.mtimeMs !== dumpInfo.mtimeMs) {
    throw new Error('Backup changed during checksum verification');
  }
  return { bytes: dumpInfo.size, sha256: match[1].toLowerCase() };
}

export function parseRestoreEvidence(output) {
  const parts = output.trim().split('|');
  if (parts.length !== 3 || parts.some((value) => !/^\d+$/u.test(value))) {
    throw new Error('Restored database verification returned invalid evidence');
  }
  const [migrations, archiveMigration, tables] = parts.map(Number);
  if (migrations < 1 || archiveMigration !== 1 || tables < 4) {
    throw new Error('Restored database is missing required migrations or tables');
  }
  return { migrations, archiveMigration, tables };
}
