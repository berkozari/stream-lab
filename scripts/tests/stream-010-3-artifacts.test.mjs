import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { prepareBundle, verifyBundle } from '../lib/stream-010-3-artifacts.mjs';

const SHA = 'a'.repeat(40);
const OUTPUT = 'test-results/streamlab-build-artifact';
const ENTRIES = [
  'apps/api/dist/index.js',
  'apps/worker/dist/index.js',
  'apps/web/dist/index.html',
  'apps/web/dist/assets/site.css',
  'packages/contracts/dist/index.js',
  'packages/contracts/dist/index.d.ts',
];

async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), 'streamlab-0103-'));
  for (const name of ENTRIES) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), `fixture:${name}`);
  }
  return { root, outputRoot: join(root, OUTPUT) };
}

test('package allowlisted API, worker, web and contracts outputs with SHA-256', async () => {
  const { root, outputRoot } = await createFixture();
  const manifest = await prepareBundle({ root, outputRoot, sourceSha: SHA });
  assert.equal(manifest.scope, 'build-output-only-not-a-release');
  assert.equal(manifest.files.length, ENTRIES.length);
  assert.equal(manifest.sourceSha, SHA);
  assert.match(manifest.files[0].sha256, /^[a-f\d]{64}$/u);
  assert.equal((await verifyBundle({ outputRoot, expectedSha: SHA })).fileCount, ENTRIES.length);
});

test('reject missing build entrypoints before touching an existing artifact', async () => {
  const { root, outputRoot } = await createFixture();
  await writeFile(join(root, 'apps/web/dist/index.html'), '');
  await prepareBundle({ root, outputRoot });
  const { rm } = await import('node:fs/promises');
  await rm(join(root, 'apps/api/dist/index.js'));
  await assert.rejects(prepareBundle({ root, outputRoot }), /Missing entrypoint/u);
  assert.ok(await readFile(join(outputRoot, 'manifest.json'), 'utf8'));
});

test('skip source maps in build outputs to avoid shipping source references', async () => {
  const { root, outputRoot } = await createFixture();
  await writeFile(join(root, 'apps/web/dist/assets/site.js.map'), 'sensitive source map');
  const manifest = await prepareBundle({ root, outputRoot });
  assert.equal(
    manifest.files.some((entry) => entry.path.endsWith('.map')),
    false,
  );
  assert.equal((await verifyBundle({ outputRoot })).fileCount, ENTRIES.length);
});

test('reject sensitive filenames rather than shipping them', async () => {
  const { root, outputRoot } = await createFixture();
  await writeFile(join(root, 'apps/api/dist/.env'), 'SECRET=example');
  await assert.rejects(prepareBundle({ root, outputRoot }), /Disallowed artifact path/u);
});

test('reject symlink entries in the build tree', async () => {
  const { root, outputRoot } = await createFixture();
  await symlink(join(root, 'apps/api/dist/index.js'), join(root, 'apps/api/dist/link.js'));
  await assert.rejects(prepareBundle({ root, outputRoot }), /Symlinks/u);
});

test('reject content altered after the candidate artifact is prepared', async () => {
  const { root, outputRoot } = await createFixture();
  await prepareBundle({ root, outputRoot });
  await writeFile(join(outputRoot, 'apps/api/dist/index.js'), 'tampered');
  await assert.rejects(verifyBundle({ outputRoot }), /integrity check failed/u);
});

test('reject an unexpected extra file in a downloaded artifact', async () => {
  const { root, outputRoot } = await createFixture();
  await prepareBundle({ root, outputRoot });
  await writeFile(join(outputRoot, 'extra.txt'), 'unapproved');
  await assert.rejects(verifyBundle({ outputRoot }), /Unexpected artifact file/u);
});

test('reject a mismatched commit identity', async () => {
  const { root, outputRoot } = await createFixture();
  await prepareBundle({ root, outputRoot, sourceSha: SHA });
  await assert.rejects(
    verifyBundle({ outputRoot, expectedSha: 'b'.repeat(40) }),
    /commit identity/u,
  );
});

test('reject forged manifest paths even if data is present', async () => {
  const { root, outputRoot } = await createFixture();
  await prepareBundle({ root, outputRoot });
  const manifestPath = join(outputRoot, 'manifest.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  manifest.files[0].path = '../secret.txt';
  await writeFile(manifestPath, JSON.stringify(manifest));
  await assert.rejects(verifyBundle({ outputRoot }), /Disallowed artifact path/u);
});

test('reject unsupported file extensions in build output', async () => {
  const { root, outputRoot } = await createFixture();
  await writeFile(join(root, 'apps/api/dist/leak.sql'), 'SELECT secret FROM tables;');
  await assert.rejects(prepareBundle({ root, outputRoot }), /outside the allowlist/u);
});

test('reject an output path that could erase the input build directory', async () => {
  const { root } = await createFixture();
  await assert.rejects(
    prepareBundle({ root, outputRoot: join(root, 'apps/api/dist') }),
    /cannot overwrite/u,
  );
});
