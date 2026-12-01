import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const source = (path) => readFileSync(new URL(path, root), 'utf8');

// Source-level regression checks only; real PostgreSQL and S3 need the Playwright run.
test('single PUT asserts queued completion and allows asynchronous transcoding states', () => {
  const body = source('apps/web/tests/e2e/upload-security.spec.ts');
  assert.match(body, /expect\(completed\.data\.status\)\.toBe\('QUEUED'\)/u);
  assert.match(
    body,
    /expect\(\['QUEUED', 'PROCESSING', 'READY', 'FAILED'\]\)\.toContain\(body\.data\.status\)/u,
  );
  assert.doesNotMatch(body, /expect\(body\.data\.status\)\.toBe\('UPLOADED'\)/u);
});

test('cleanup removes only owned outbox children before parent video', () => {
  const body = source('apps/api/scripts/upload-e2e-cleanup.ts');
  assert.match(body, /streamlab-upload-e2e-/u);
  assert.match(body, /const ids = videos\.map\(\(video\) => video\.id\)/u);
  assert.match(
    body,
    /tx\.videoTranscodeOutbox\.deleteMany\(\{ where: \{ videoId: \{ in: ids \} \} \}\)/u,
  );
  const child = body.indexOf('await tx.videoTranscodeOutbox.deleteMany');
  const parent = body.indexOf('await tx.video.deleteMany');
  assert.ok(child > 0 && parent > child, 'Delete Restrict child before parent');
  assert.match(body, /await prisma\.\$transaction\(async \(tx\) => \{/u);
});
