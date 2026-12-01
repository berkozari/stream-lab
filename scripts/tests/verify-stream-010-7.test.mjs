import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  auditDirectory,
  classifyGitPaths,
  parseMode,
  sourcePaths,
} from '../lib/stream-010-7-closure.mjs';

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const roots = [];

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'streamlab-0107-'));
  roots.push(root);
  for (const file of sourcePaths) {
    const output = join(root, file);
    mkdirSync(dirname(output), { recursive: true });
    cpSync(join(sourceRoot, file), output);
  }
  return root;
}

function edit(root, file, callback) {
  const output = join(root, file);
  writeFileSync(output, callback(readFileSync(output, 'utf8')));
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test('eight final source gates pass with a complete candidate checkout', () => {
  const result = auditDirectory(fixture());
  assert.deepEqual(result.missing, []);
  assert.equal(result.checks.length, 8);
  assert.deepEqual(
    result.checks.filter(([, ok]) => !ok),
    [],
  );
});

test('missing milestone verifier fails closure', () => {
  const root = fixture();
  rmSync(join(root, 'scripts/verify-stream-010-5.mjs'));
  assert.ok(auditDirectory(root).missing.includes('scripts/verify-stream-010-5.mjs'));
  assert.equal(auditDirectory(root).checks[0][1], false);
});

test('artifact delivery cannot be detached from CI dependencies', () => {
  const root = fixture();
  edit(root, '.github/workflows/streamlab-ci.yml', (s) =>
    s.replace('needs: [quality, security-regression, analytics-postgres]', 'needs: [quality]'),
  );
  assert.equal(auditDirectory(root).checks[1][1], false);
});

test('restore must retain no-network and disposal boundaries', () => {
  const mutations = [
    {
      name: 'network isolation',
      pattern: /(['"])--network\1\s*,\s*(['"])none\2/u,
      replacement: "'--network', 'host'",
    },
    {
      name: 'automatic container removal',
      pattern: /(['"])--rm\1/u,
      replacement: "'--keep-container'",
    },
    {
      name: 'anonymous volume removal',
      pattern: /(['"])--volumes\1/u,
      replacement: "'--keep-volumes'",
    },
  ];

  for (const { name, pattern, replacement } of mutations) {
    const root = fixture();
    edit(root, 'scripts/delivery/restore-stream-010-4.mjs', (source) => {
      assert.match(source, pattern, `Expected restore option for ${name} not found`);
      const modified = source.replace(pattern, replacement);
      assert.notEqual(modified, source, `Restore mutation did not apply: ${name}`);
      return modified;
    });
    assert.equal(
      auditDirectory(root).checks[3][1],
      false,
      `Audit accepted unsafe restore: ${name}`,
    );
  }
});

test('missing analytics write acknowledgement fails the audit', () => {
  const root = fixture();
  edit(root, 'scripts/lib/stream-010-5-browser.mjs', (s) =>
    s.replaceAll('STREAMLAB_E2E_ANALYTICS_WRITE', 'DISABLED_ACK'),
  );
  assert.equal(auditDirectory(root).checks[4][1], false);
});

test('release must retain unverified restore evidence', () => {
  const root = fixture();
  edit(root, 'docs/release/stream-010.7-final-closure.md', (s) =>
    s.replaceAll('UNVERIFIED', 'APPROVED'),
  );
  assert.equal(auditDirectory(root).checks[5][1], false);
});

test('draft release notes must not be replaced by published notes', () => {
  const root = fixture();
  edit(root, 'docs/release/stream-010.6-release-notes.md', () => '# Fully published release\n');
  assert.equal(auditDirectory(root).checks[6][1], false);
});

test('tracked environment and test evidence paths are blocked', () => {
  const result = classifyGitPaths([
    'apps/api/.env.production',
    'test-results/trace.zip',
    'reports/streamlab.dump',
    'secrets/server.key',
    'apps/web/.env.example',
    'deploy/production.env.example',
    'apps/api/prisma/migrations/20261127/migration.sql',
  ]);
  assert.deepEqual(result.blocked, [
    'apps/api/.env.production',
    'test-results/trace.zip',
    'reports/streamlab.dump',
    'secrets/server.key',
  ]);
});

test('certificates are marked for review, not automatically rejected', () => {
  assert.deepEqual(classifyGitPaths(['docs/public.crt']), {
    blocked: [],
    review: ['docs/public.crt'],
  });
});

test('only read-only inspection and explicitly requested offline modes are allowed', () => {
  assert.equal(parseMode([]), 'inspect');
  assert.equal(parseMode(['--plan']), 'plan');
  assert.equal(parseMode(['--offline']), 'offline');
  assert.throws(() => parseMode(['--release']), /Usage:/u);
  assert.throws(() => parseMode(['--offline', '--deploy']), /Usage:/u);
});
