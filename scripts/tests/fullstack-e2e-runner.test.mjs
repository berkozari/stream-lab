import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commandForMode,
  missingRequirements,
  parseCli,
  planLines,
} from '../lib/fullstack-e2e-browser.mjs';

const base = { STREAMLAB_LOCAL_WEB_PORT: '8081' };

test('plan is available without running a scenario', () => {
  assert.equal(parseCli(['--plan'], base).mode, '--plan');
  assert.ok(planLines().length >= 6);
});

test('local web port supports prior Docker 8081 deployment', () => {
  assert.deepEqual(parseCli(['--public'], base), { mode: '--public', webPort: 8081 });
  assert.equal(parseCli(['--public', '--web-port', '8081'], {}).webPort, 8081);
});

test('bad ports and unknown options are refused', () => {
  for (const args of [
    ['--read', '--web-port', '0'],
    ['--read', '--web-port', '65536'],
    ['--read', '--web-port', 'abc'],
    ['--read', '--api-port', '4000'],
    ['--something'],
    [],
  ])
    assert.throws(() => parseCli(args, {}));
});

test('public and plan require no secrets and no approvals', () => {
  assert.deepEqual(missingRequirements('--public', {}), []);
  assert.deepEqual(missingRequirements('--plan', {}), []);
});

test('read needs login credentials, no write opt-in', () => {
  assert.deepEqual(missingRequirements('--read', {}), [
    'STREAMLAB_E2E_PLAYBACK_EMAIL',
    'STREAMLAB_E2E_PLAYBACK_PASSWORD',
  ]);
  assert.deepEqual(
    missingRequirements('--read', {
      STREAMLAB_E2E_PLAYBACK_EMAIL: 'test@example.invalid',
      STREAMLAB_E2E_PLAYBACK_PASSWORD: 'a secure test password',
    }),
    [],
  );
});

test('upload requires explicit consent and does not run the large multipart case', () => {
  assert.deepEqual(missingRequirements('--upload', {}), ['STREAMLAB_E2E_UPLOAD_WRITE=1']);
  const command = commandForMode('--upload').join(' ');
  assert.match(command, /single PUT/u);
  assert.doesNotMatch(command, /LARGE_UPLOAD/u);
});

test('playback requires READY fixture and independent write acknowledgement', () => {
  assert.deepEqual(missingRequirements('--playback', {}), [
    'STREAMLAB_E2E_PLAYBACK_VIDEO_ID',
    'STREAMLAB_E2E_PLAYBACK_WRITE=1',
  ]);
  assert.deepEqual(
    missingRequirements('--playback', {
      STREAMLAB_E2E_PLAYBACK_VIDEO_ID: 'fixture',
      STREAMLAB_E2E_PLAYBACK_WRITE: '1',
    }),
    [],
  );
});

test('analytics write requires creator credentials and both video/consent', () => {
  const names = missingRequirements('--analytics-write', {});
  assert.equal(names.length, 4);
  assert.ok(names.includes('STREAMLAB_E2E_ANALYTICS_WRITE=1'));
});

test('transcoding requires explicit flag and disposable database acknowledgement', () => {
  assert.deepEqual(missingRequirements('--transcoding', {}), [
    'STREAMLAB_E2E_TRANSCODING=1',
    'STREAMLAB_E2E_DISPOSABLE_DB=1',
  ]);
  assert.deepEqual(
    missingRequirements('--transcoding', {
      STREAMLAB_E2E_TRANSCODING: '1',
      STREAMLAB_E2E_DISPOSABLE_DB: '1',
    }),
    [],
  );
});

test('read mode excludes seek-progress write scenario', () => {
  const [, args] = commandForMode('--read');
  const grep = new RegExp(args[args.indexOf('--grep') + 1]);
  const invert = new RegExp(args[args.indexOf('--grep-invert') + 1]);
  assert.match('[auth] history and continue lists load for the signed-in viewer', grep);
  assert.match(
    '[auth] seek persists, history/continue update and video resumes at saved position',
    invert,
  );
  assert.doesNotMatch('[auth] history and continue lists load for the signed-in viewer', invert);
  assert.match('[public] creator analytics is protected for anonymous visitors', grep);
});

test('public mode excludes all authenticated checks', () => {
  const [, args] = commandForMode('--public');
  const grep = args[args.indexOf('--grep') + 1];
  assert.match('[public] creator analytics is protected for anonymous visitors', new RegExp(grep));
  assert.doesNotMatch('[auth] owner can inspect a selected video', new RegExp(grep));
});

test('all browser test selections use the Docker-only config', () => {
  for (const mode of ['--public', '--read', '--upload', '--playback', '--analytics-write']) {
    const [command, args] = commandForMode(mode);
    assert.equal(command, 'pnpm');
    assert.ok(args.includes('--config=playwright.docker.config.ts'));
    assert.ok(args.includes('--workers=1'));
  }
});

function titleSelected(mode, fullTitle) {
  const [, args] = commandForMode(mode);
  const grep = args[args.indexOf('--grep') + 1];
  const invertIndex = args.indexOf('--grep-invert');
  const excluded = invertIndex === -1 ? false : new RegExp(args[invertIndex + 1]).test(fullTitle);
  return new RegExp(grep).test(fullTitle) && !excluded;
}

test('read selection matches six real Playwright-prefixed titles, never writing scenarios', () => {
  const analytics = 'chromium creator-analytics.spec.ts ';
  const history = 'chromium discovery-watch-history.spec.ts ';
  const titles = [
    analytics + '[public] creator analytics is protected for anonymous visitors',
    analytics + '[auth] creator overview returns owner-scoped KPIs for all three ranges',
    analytics + '[auth] owner can inspect a selected video, date ranges and UTC trend',
    analytics + '[write] real playback qualifies a fresh session and increases creator totals',
    history + '[public] discovery search, categories and history navigation stay synchronized',
    history + '[public] unauthenticated viewer cannot open personal history pages',
    history + '[auth] history and continue lists load for the signed-in viewer',
    history + '[auth] seek persists, history/continue update and video resumes at saved position',
  ];
  const selected = titles.filter((title) => titleSelected('--read', title));
  assert.equal(selected.length, 6);
  assert.ok(
    selected.every((title) => !title.includes('[write]') && !title.includes('seek persists')),
  );
});

test('upload selection matches four intended prefixed titles, not multipart', () => {
  const prefix = 'chromium upload-security.spec.ts ';
  const titles = [
    'single PUT: real browser sends bytes to S3, then backend verifies the original',
    'anonymous and second user cannot sign or complete owner upload',
    'invalid file stays in browser: no upload session is created',
    'single PUT: an interrupted browser upload can resume without creating a second session',
    'multipart: browser interruption, reload, resume and S3 verification (>100 MiB)',
  ];
  assert.deepEqual(
    titles.filter((title) => titleSelected('--upload', prefix + title)),
    titles.slice(0, 4),
  );
});

test('playback selection matches just READY video HLS prefixed title', () => {
  const prefix = 'chromium playback-flow.spec.ts ';
  const titles = [
    'unknown video cannot be watched',
    'READY video plays HLS and fetches a segment directly from storage',
    'ABR fixture supports manual quality and returning to automatic mode',
    'playback capability renews before expiry without resetting the playhead',
  ];
  assert.deepEqual(
    titles.filter((title) => titleSelected('--playback', prefix + title)),
    [titles[1]],
  );
});
