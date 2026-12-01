/** FULLSTACK_E2E local Docker browser runner policy; deliberately no I/O on import. */
export const MODES = Object.freeze([
  '--plan',
  '--public',
  '--read',
  '--upload',
  '--playback',
  '--analytics-write',
  '--transcoding',
]);

export function parseCli(args, env = process.env) {
  if (args.length === 1 && args[0] === '--help') return { help: true };
  const [mode, option, rawPort] = args;
  if (!MODES.includes(mode) || args.length > 3) {
    throw new Error(
      'Usage: --plan | --public | --read | --upload | --playback | --analytics-write | --transcoding [--web-port PORT]',
    );
  }
  if (args.length !== 1 && (args.length !== 3 || option !== '--web-port')) {
    throw new Error('Only an optional --web-port PORT is supported');
  }
  const port = args.length === 3 ? rawPort : (env.STREAMLAB_LOCAL_WEB_PORT ?? '8080');
  if (!/^[0-9]+$/u.test(port ?? '') || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('Web port must be 1..65535');
  }
  return { mode, webPort: Number(port) };
}

export function missingRequirements(mode, env = process.env) {
  const required = [];
  if (mode === '--read' || mode === '--analytics-write') {
    required.push('STREAMLAB_E2E_PLAYBACK_EMAIL', 'STREAMLAB_E2E_PLAYBACK_PASSWORD');
  }
  if (mode === '--playback') required.push('STREAMLAB_E2E_PLAYBACK_VIDEO_ID');
  if (mode === '--analytics-write') required.push('STREAMLAB_E2E_ANALYTICS_VIDEO_ID');
  const consent = {
    '--upload': 'STREAMLAB_E2E_UPLOAD_WRITE',
    '--playback': 'STREAMLAB_E2E_PLAYBACK_WRITE',
    '--analytics-write': 'STREAMLAB_E2E_ANALYTICS_WRITE',
    '--transcoding': 'STREAMLAB_E2E_TRANSCODING',
  }[mode];
  const missing = required.filter((name) => !env[name]?.trim());
  if (consent && env[consent] !== '1') missing.push(`${consent}=1`);
  if (mode === '--transcoding' && env.STREAMLAB_E2E_DISPOSABLE_DB !== '1') {
    missing.push('STREAMLAB_E2E_DISPOSABLE_DB=1');
  }
  if (mode === '--read' || mode === '--analytics-write') {
    if (env.STREAMLAB_E2E_PLAYBACK_EMAIL && !env.STREAMLAB_E2E_PLAYBACK_EMAIL.includes('@')) {
      missing.push('valid STREAMLAB_E2E_PLAYBACK_EMAIL');
    }
  }
  return missing;
}

export function commandForMode(mode) {
  const common = ['exec', 'playwright', 'test'];
  const config = '--config=playwright.docker.config.ts';
  switch (mode) {
    case '--public':
      return [
        'pnpm',
        [
          ...common,
          'apps/web/tests/e2e/creator-analytics.spec.ts',
          'apps/web/tests/e2e/discovery-watch-history.spec.ts',
          config,
          '--workers=1',
          '--grep',
          '\\[public\\]',
        ],
      ];
    case '--read':
      return [
        'pnpm',
        [
          ...common,
          'apps/web/tests/e2e/creator-analytics.spec.ts',
          'apps/web/tests/e2e/discovery-watch-history.spec.ts',
          config,
          '--workers=1',
          '--grep',
          '\\[(?:public|auth)\\]',
          '--grep-invert',
          '\\[auth\\] seek persists',
        ],
      ];
    case '--upload':
      return [
        'pnpm',
        [
          ...common,
          'apps/web/tests/e2e/upload-security.spec.ts',
          config,
          '--workers=1',
          '--grep',
          '(?:single PUT: real browser|anonymous and second user|invalid file stays|single PUT: an interrupted)',
        ],
      ];
    case '--playback':
      return [
        'pnpm',
        [
          ...common,
          'apps/web/tests/e2e/playback-flow.spec.ts',
          config,
          '--workers=1',
          '--grep',
          'READY video plays HLS and fetches a segment',
        ],
      ];
    case '--analytics-write':
      return [
        'pnpm',
        [
          ...common,
          'apps/web/tests/e2e/creator-analytics.spec.ts',
          config,
          '--workers=1',
          '--grep',
          '\\[write\\]',
        ],
      ];
    case '--transcoding':
      return ['pnpm', ['--filter', '@streamlab/api', 'smoke:transcoding:e2e']];
    default:
      throw new Error('Unsupported mode');
  }
}

export function planLines() {
  return [
    '--public: 3 anonymous browser scenarios, no upload / playback',
    '--read: 6 public + authenticated creator/history scenarios (no progress writes); needs test creator and video',
    '--upload: 4 small-upload/browser security scenarios; creates and cleans test users/media',
    '--playback: 1 READY video playback / direct S3 segment scenario; can write progress/analytics',
    '--analytics-write: 1 creator-owned READY video analytics-write scenario; persistent aggregates',
    '--transcoding: existing FFmpeg -> API outbox -> worker -> HLS smoke; disposable DB only',
    'No mode performs database migration, retention purge, or release/deploy',
  ];
}
