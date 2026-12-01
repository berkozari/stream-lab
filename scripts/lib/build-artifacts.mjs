import { createHash } from 'node:crypto';
import { copyFile, lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';

const COMPONENT_DIRS = Object.freeze([
  'apps/api/dist',
  'apps/worker/dist',
  'apps/web/dist',
  'packages/contracts/dist',
]);

const REQUIRED = Object.freeze([
  'apps/api/dist/index.js',
  'apps/worker/dist/index.js',
  'apps/web/dist/index.html',
  'packages/contracts/dist/index.js',
]);

const ALLOWED_EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs',
  '.json',
  '.css',
  '.html',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.avif',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.wasm',
  '.txt',
  '.xml',
  '.webmanifest',
]);

const MAX_FILES = 5000;
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_TOTAL_BYTES = 150 * 1024 * 1024;

function isDeniedName(filename) {
  const name = filename.toLowerCase();
  return (
    filename.startsWith('.') ||
    name.endsWith('.map') ||
    /^(?:\.env(?:\.|$)|credentials?(?:\.|$)|secrets?(?:\.|$)|private(?:\.|$))/u.test(name) ||
    /\.(?:pem|p12|pfx|key|crt|log|sqlite|db)$/u.test(name)
  );
}

function isAllowedFile(filePath) {
  const filename = basename(filePath);
  if (isDeniedName(filename)) return false;
  if (/\.d\.(?:ts|cts|mts)$/u.test(filename)) return true;
  return ALLOWED_EXTENSIONS.has(extname(filename).toLowerCase());
}

function checkRelativeFileName(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.startsWith('/')) {
    throw new Error('Unsafe artifact path');
  }
  const segments = value.split('/');
  if (segments.some((part) => !part || part === '.' || part === '..' || isDeniedName(part))) {
    throw new Error('Disallowed artifact path');
  }
  if (!COMPONENT_DIRS.some((dir) => value.startsWith(`${dir}/`)) || !isAllowedFile(value)) {
    throw new Error('Artifact file is outside the allowlist');
  }
  return value;
}

function inside(root, path) {
  const suffix = relative(root, path);
  return suffix && suffix !== '..' && !suffix.startsWith(`..${sep}`) && !suffix.startsWith('/');
}

async function filesUnder(source, sourceRoot) {
  const result = [];
  async function visit(folder) {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error('Symlinks cannot enter a delivery artifact');
      const full = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.')) throw new Error('Hidden build directory is not allowed');
        await visit(full);
      } else if (entry.isFile()) {
        const path = relative(sourceRoot, full).split(sep).join('/');
        if (path.endsWith('.map')) continue; // Never publish source maps in this candidate bundle.
        checkRelativeFileName(path);
        result.push({ full, path });
      } else {
        throw new Error('Unexpected build filesystem entry');
      }
    }
  }
  await visit(source);
  return result;
}

async function ensureSafeOutput(outputRoot) {
  try {
    const stat = await lstat(outputRoot);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error('Artifact output must be a real directory');
    }
    await rm(outputRoot, { recursive: true, force: true });
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  await mkdir(outputRoot, { recursive: true });
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export async function prepareBundle({ root, outputRoot, sourceSha = null }) {
  const sourceRoot = resolve(root);
  const destination = resolve(outputRoot);
  if (
    destination === sourceRoot ||
    COMPONENT_DIRS.some((dir) => {
      const input = resolve(sourceRoot, dir);
      return destination === input || inside(input, destination);
    })
  ) {
    throw new Error('Artifact output cannot overwrite build inputs');
  }
  if (sourceSha !== null && !/^[a-f\d]{40}$/iu.test(sourceSha)) {
    throw new Error('GITHUB_SHA must be a full 40-character commit hash');
  }
  const candidates = [];
  for (const dir of COMPONENT_DIRS) {
    const folder = resolve(sourceRoot, dir);
    if (!(await lstat(folder).catch(() => null))?.isDirectory()) {
      throw new Error(`Missing build directory: ${dir}; run pnpm build first`);
    }
    candidates.push(...(await filesUnder(folder, sourceRoot)));
  }
  candidates.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const paths = new Set(candidates.map((entry) => entry.path));
  for (const path of REQUIRED) {
    if (!paths.has(path)) throw new Error(`Missing entrypoint: ${path}`);
  }
  if (candidates.length > MAX_FILES) throw new Error('Build contains too many files');

  // Validate and hash everything before touching the destination directory.
  const fileBuffers = [];
  let totalBytes = 0;
  for (const file of candidates) {
    const stat = await lstat(file.full);
    if (!stat.isFile() || stat.size > MAX_FILE_BYTES) throw new Error('Build file is too large');
    const data = await readFile(file.full);
    totalBytes += data.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error('Build artifact exceeds size limit');
    fileBuffers.push({ path: file.path, size: data.byteLength, sha256: sha256(data) });
  }

  await ensureSafeOutput(destination);
  for (const file of candidates) {
    const target = resolve(destination, file.path);
    if (!inside(destination, target)) throw new Error('Unsafe output path');
    await mkdir(dirname(target), { recursive: true });
    await copyFile(file.full, target);
  }
  const manifest = {
    schemaVersion: 1,
    scope: 'build-output-only-not-a-release',
    sourceSha,
    files: fileBuffers,
  };
  await writeFile(join(destination, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export async function verifyBundle({ outputRoot, expectedSha = null }) {
  const root = resolve(outputRoot);
  if (expectedSha !== null && !/^[a-f\d]{40}$/iu.test(expectedSha)) {
    throw new Error('Expected SHA is invalid');
  }
  const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'));
  if (
    manifest.schemaVersion !== 1 ||
    manifest.scope !== 'build-output-only-not-a-release' ||
    (manifest.sourceSha !== null &&
      (typeof manifest.sourceSha !== 'string' || !/^[a-f\d]{40}$/iu.test(manifest.sourceSha))) ||
    !Array.isArray(manifest.files) ||
    manifest.files.length === 0 ||
    manifest.files.length > MAX_FILES ||
    (expectedSha !== null && manifest.sourceSha !== expectedSha)
  ) {
    throw new Error('Invalid artifact manifest or commit identity');
  }
  const expectedPaths = new Set();
  let totalBytes = 0;
  for (const item of manifest.files) {
    const path = checkRelativeFileName(item.path);
    if (expectedPaths.has(path)) throw new Error('Duplicate manifest entry');
    if (
      !Number.isSafeInteger(item.size) ||
      item.size < 0 ||
      item.size > MAX_FILE_BYTES ||
      typeof item.sha256 !== 'string' ||
      !/^[a-f\d]{64}$/u.test(item.sha256)
    ) {
      throw new Error('Invalid artifact file metadata');
    }
    const fullPath = resolve(root, path);
    if (!inside(root, fullPath)) throw new Error('Unsafe resolved artifact path');
    const stat = await lstat(fullPath);
    if (!stat.isFile()) throw new Error('Manifest references a non-file');
    const file = await readFile(fullPath);
    if (file.byteLength !== item.size || sha256(file) !== item.sha256) {
      throw new Error(`Artifact file integrity check failed: ${path}`);
    }
    totalBytes += file.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error('Artifact too large');
    expectedPaths.add(path);
  }
  for (const entrypoint of REQUIRED) {
    if (!expectedPaths.has(entrypoint)) throw new Error('Artifact is missing required entrypoint');
  }
  const present = new Set();
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error('Unexpected symlink in artifact');
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await visit(full);
      else if (entry.isFile()) present.add(relative(root, full).split(sep).join('/'));
      else throw new Error('Unexpected file type in artifact');
    }
  }
  await visit(root);
  present.delete('manifest.json');
  if (
    present.size !== expectedPaths.size ||
    [...present].some((path) => !expectedPaths.has(path))
  ) {
    throw new Error('Unexpected artifact file or missing manifest entry');
  }
  return { fileCount: expectedPaths.size, totalBytes, sourceSha: manifest.sourceSha };
}
