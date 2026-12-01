import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { auditStream0106 } from '../lib/stream-010-6-audit.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const files = [
  'README.md',
  'package.json',
  'apps/api/prisma/schema.prisma',
  'docs/README.md',
  'docs/architecture/current-system.md',
  'docs/database/current-er-diagram.md',
  'docs/development/localhost-operations.md',
  'docs/portfolio/streamlab-case-study.md',
  'docs/portfolio/screenshots/README.md',
  'docs/release/stream-010.6-release-notes.md',
  'docs/release/stream-010.6-release-gates.md',
];
const temporaryRoots = [];

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), 'streamlab-0106-'));
  temporaryRoots.push(root);
  for (const file of files) {
    const dest = join(root, file);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(repoRoot, file), dest);
  }
  return root;
}

function mutate(root, file, transform) {
  const path = join(root, file);
  writeFileSync(path, transform(readFileSync(path, 'utf8')));
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test('all eight documentation source checks pass on the patch checkout', () => {
  const results = auditStream0106(createFixture());
  assert.equal(results.length, 8);
  assert.deepEqual(
    results.filter(([, pass]) => !pass),
    [],
  );
});

test('stale scaffold README is rejected', () => {
  const root = createFixture();
  mutate(root, 'README.md', () => '# STREAM-001.2 — Monorepo skeleton\n');
  assert.equal(auditStream0106(root)[0][1], false);
});

test('missing architecture navigation is rejected', () => {
  const root = createFixture();
  mutate(root, 'docs/README.md', (value) =>
    value.replace('architecture/current-system.md', 'missing.md'),
  );
  assert.equal(auditStream0106(root)[1][1], false);
});

test('omitted outbox architecture is rejected', () => {
  const root = createFixture();
  mutate(root, 'docs/architecture/current-system.md', (value) =>
    value.replaceAll('VideoTranscodeOutbox', 'UNMAPPED'),
  );
  assert.equal(auditStream0106(root)[2][1], false);
});

test('the ERD must include a newly added Prisma model', () => {
  const root = createFixture();
  mutate(
    root,
    'apps/api/prisma/schema.prisma',
    (value) => `${value}\nmodel FutureAuditEntity {\n  id String @id\n}\n`,
  );
  assert.equal(auditStream0106(root)[3][1], false);
});

test('incomplete container FFprobe runbook is rejected', () => {
  const root = createFixture();
  mutate(root, 'docs/development/localhost-operations.md', (value) =>
    value.replaceAll('/usr/bin/ffprobe', 'missing-binary'),
  );
  assert.equal(auditStream0106(root)[4][1], false);
});

test('missing portfolio screenshot privacy checklist is rejected', () => {
  const root = createFixture();
  rmSync(join(root, 'docs/portfolio/screenshots/README.md'));
  assert.equal(auditStream0106(root)[5][1], false);
});

test('draft notes cannot describe a released version without matching package', () => {
  const root = createFixture();
  mutate(root, 'package.json', (value) =>
    value.replace('"version": "0.1.0"', '"version": "9.9.9"'),
  );
  assert.equal(auditStream0106(root)[6][1], false);
});

test('release gate document must retain unverified status', () => {
  const root = createFixture();
  mutate(root, 'docs/release/stream-010.6-release-gates.md', (value) =>
    value.replaceAll('UNVERIFIED', 'APPROVED'),
  );
  assert.equal(auditStream0106(root)[7][1], false);
});

test('missing repository fails all gate checks without throwing', () => {
  const root = mkdtempSync(join(tmpdir(), 'streamlab-missing-'));
  temporaryRoots.push(root);
  const results = auditStream0106(root);
  assert.equal(results.length, 8);
  assert.ok(results.every(([, success]) => success === false));
});
