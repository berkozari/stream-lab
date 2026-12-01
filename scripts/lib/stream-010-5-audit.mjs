import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = [
  'playwright.config.ts',
  'playwright.docker.config.ts',
  'apps/web/tests/e2e/upload-security.spec.ts',
  'scripts/run-stream-010-5.mjs',
  'scripts/lib/stream-010-5-browser.mjs',
  'scripts/smoke-stream-010-2.mjs',
  'apps/api/scripts/transcoding-e2e-smoke.ts',
  'docs/stream-010.5-full-stack-e2e.md',
];

export function auditSources(src) {
  const existing = src['playwright.config.ts'] ?? '';
  const docker = src['playwright.docker.config.ts'] ?? '';
  const upload = src['apps/web/tests/e2e/upload-security.spec.ts'] ?? '';
  const runner = src['scripts/run-stream-010-5.mjs'] ?? '';
  const policy = src['scripts/lib/stream-010-5-browser.mjs'] ?? '';
  const smoke = src['scripts/smoke-stream-010-2.mjs'] ?? '';
  const transcode = src['apps/api/scripts/transcoding-e2e-smoke.ts'] ?? '';
  const docs = src['docs/stream-010.5-full-stack-e2e.md'] ?? '';
  return [
    [
      'Docker Playwright config never starts development web servers',
      docker.includes('defineConfig') &&
        !/^\s*webServer\s*:/mu.test(docker) &&
        existing.includes('webServer:') &&
        docker.includes('STREAMLAB_E2E_DOCKER_WEB_PORT'),
    ],
    [
      'Browser target stays on 127.0.0.1 with validated port',
      docker.includes('127.0.0.1:') &&
        docker.includes('65535') &&
        policy.includes('65535') &&
        runner.includes('webPort: options.webPort'),
    ],
    [
      'Existing upload E2E supports Docker browser origin without changing Vite default',
      upload.includes('browserBaseURL') &&
        upload.includes('STREAMLAB_E2E_DOCKER_WEB_PORT') &&
        upload.includes('http://127.0.0.1:5173') &&
        upload.includes('baseURL: browserBaseURL'),
    ],
    [
      'Read-only modes exclude mutation and seek-progress tests',
      policy.includes('--public') &&
        policy.includes('--read') &&
        policy.includes('seek persists') &&
        policy.includes('commandForMode'),
    ],
    [
      'Every media-writing test requires independent opt-in',
      [
        'STREAMLAB_E2E_UPLOAD_WRITE',
        'STREAMLAB_E2E_PLAYBACK_WRITE',
        'STREAMLAB_E2E_ANALYTICS_WRITE',
        'STREAMLAB_E2E_TRANSCODING',
        'STREAMLAB_E2E_DISPOSABLE_DB',
      ].every((item) => policy.includes(item)),
    ],
    [
      'Runner gates tests on existing read-only localhost smoke',
      runner.includes('runLocalSmoke') &&
        runner.includes('missingRequirements') &&
        smoke.includes('runLocalSmoke') &&
        !runner.includes('docker compose up'),
    ],
    [
      'Real transcoding smoke is reused without automatic migrations or destructive actions',
      transcode.includes('STREAMLAB_E2E_TRANSCODING') &&
        policy.includes('smoke:transcoding:e2e') &&
        !runner.includes('migrate deploy') &&
        !runner.includes('down -v'),
    ],
    [
      'Documentation distinguishes local smoke, browser/media writes and unresolved evidence',
      [
        '8081',
        'S3',
        'backup/restore',
        'GitHub Actions',
        'not production',
        'disposable',
        'CORS',
        'signed',
      ].every((word) => docs.includes(word)),
    ],
  ];
}

export function auditDirectory(root) {
  const src = {};
  const missing = [];
  for (const file of files) {
    try {
      src[file] = readFileSync(join(root, file), 'utf8');
    } catch {
      src[file] = '';
      missing.push(file);
    }
  }
  return { checks: auditSources(src), missing };
}
