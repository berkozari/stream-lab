import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sources = Object.freeze([
  'compose.yaml',
  'deploy/compose.local-apps.yml',
  'deploy/compose.production.yml',
  'deploy/Dockerfile',
  'deploy/nginx-local.conf',
  'scripts/smoke-stream-010-2.mjs',
  'scripts/lib/stream-010-2-checks.mjs',
  'docs/stream-010.2-local-docker-validation.md',
]);

export function parsePorts(args) {
  let apiPort = 4000;
  let webPort = 8080;
  if (args.length === 1 && args[0] === '--help') return { help: true };
  const seen = new Set();
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (!['--api-port', '--web-port'].includes(key) || seen.has(key)) {
      throw new Error('Usage: [--api-port NUMBER] [--web-port NUMBER]');
    }
    if (!/^[0-9]+$/u.test(value ?? '') || Number(value) < 1 || Number(value) > 65535) {
      throw new Error('Port must be an integer between 1 and 65535');
    }
    seen.add(key);
    if (key === '--api-port') apiPort = Number(value);
    else webPort = Number(value);
  }
  if (apiPort === webPort) throw new Error('API and web ports must be different');
  return { apiPort, webPort };
}

export function auditSource(bundle) {
  const local = bundle['compose.yaml'] ?? '';
  const overlay = bundle['deploy/compose.local-apps.yml'] ?? '';
  const prod = bundle['deploy/compose.production.yml'] ?? '';
  const docker = bundle['deploy/Dockerfile'] ?? '';
  const nginx = bundle['deploy/nginx-local.conf'] ?? '';
  const smoke = bundle['scripts/smoke-stream-010-2.mjs'] ?? '';
  const smokeLib = bundle['scripts/lib/stream-010-2-checks.mjs'] ?? '';
  const docs = bundle['docs/stream-010.2-local-docker-validation.md'] ?? '';
  return [
    [
      'Existing stateful services are reused, not redefined by the local overlay',
      ['postgres:', 'redis:', 'storage:'].every((x) => local.includes(x)) &&
        !/^ {2}(?:postgres|redis|storage|migrate):/mu.test(overlay),
    ],
    [
      'API and web bind exclusively to loopback',
      overlay.includes('127.0.0.1:${STREAMLAB_LOCAL_API_PORT:-4000}:4000') &&
        overlay.includes('127.0.0.1:${STREAMLAB_LOCAL_WEB_PORT:-8080}:8080'),
    ],
    [
      'Existing four Docker targets and production fail-closed configuration are preserved',
      ['AS api', 'AS worker', 'AS migrate', 'AS web'].every((x) => docker.includes(x)) &&
        prod.includes('profiles: [migration]') &&
        prod.includes('RATE_LIMIT_STORE: redis'),
    ],
    [
      'Local override is development-only, with Redis rate limiting and fixed internal dependencies',
      overlay.includes('NODE_ENV: development') &&
        overlay.includes('RATE_LIMIT_STORE: redis') &&
        overlay.includes('redis://redis:6379') &&
        overlay.includes('http://storage:9000') &&
        overlay.includes('postgres:5432'),
    ],
    [
      'Readiness gates API startup and worker/web dependencies',
      overlay.includes('scripts/production/healthcheck.mjs') &&
        (overlay.match(/condition: service_healthy/gu) ?? []).length >= 5,
    ],
    [
      'Web proxy serves same-origin API and strips untrusted forwarded client IP',
      nginx.includes('location /api/') &&
        nginx.includes('proxy_pass http://api:4000;') &&
        nginx.includes('proxy_set_header X-Forwarded-For "";'),
    ],
    [
      'Read-only smoke only calls loopback health and web endpoints',
      smoke.includes('runLocalSmoke') &&
        smokeLib.includes('127.0.0.1') &&
        smokeLib.includes('/api/v1/health/ready') &&
        !smoke.includes('child_process'),
    ],
    [
      'Documentation forbids automatic migrations and explains limitations',
      ['--quiet', 'docker compose', 'no migration', 'presigned', 'UNVERIFIED', 'without -v'].every(
        (x) => docs.includes(x),
      ),
    ],
  ];
}

export function auditDirectory(root) {
  const bundle = {};
  const missing = [];
  for (const file of sources) {
    try {
      bundle[file] = readFileSync(join(root, file), 'utf8');
    } catch {
      missing.push(file);
      bundle[file] = '';
    }
  }
  return { checks: auditSource(bundle), missing };
}

export function checkHealthResponse(status, body) {
  return status === 200 && body?.status === 'ok' && body?.service === 'api';
}

export function checkReadinessResponse(status, body) {
  return (
    status === 200 &&
    body?.status === 'ready' &&
    body?.checks?.database === 'up' &&
    body?.checks?.redis === 'up'
  );
}

export async function runLocalSmoke({ apiPort = 4000, webPort = 8080 } = {}, fetchImpl = fetch) {
  const target = (port, path) => `http://127.0.0.1:${port}${path}`;
  async function probe(port, path) {
    return fetchImpl(target(port, path), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
  }
  const checks = [];
  try {
    const response = await probe(apiPort, '/api/v1/health');
    checks.push([
      'Direct API liveness',
      checkHealthResponse(response.status, await response.json()),
    ]);
  } catch {
    checks.push(['Direct API liveness', false]);
  }
  try {
    const response = await probe(apiPort, '/api/v1/health/ready');
    checks.push([
      'Direct API PostgreSQL and Redis readiness',
      checkReadinessResponse(response.status, await response.json()),
    ]);
  } catch {
    checks.push(['Direct API PostgreSQL and Redis readiness', false]);
  }
  try {
    const response = await probe(webPort, '/api/v1/health');
    const body = await response.json();
    const requestId = response.headers.get('x-request-id');
    checks.push([
      'Nginx same-origin API proxy and correlation ID',
      checkHealthResponse(response.status, body) &&
        typeof requestId === 'string' &&
        requestId.length > 0,
    ]);
  } catch {
    checks.push(['Nginx same-origin API proxy and correlation ID', false]);
  }
  try {
    const response = await probe(webPort, '/');
    const contentType = response.headers.get('content-type') ?? '';
    const html = await response.text();
    checks.push([
      'Web static entrypoint',
      response.status === 200 && contentType.includes('text/html') && /<html\b/iu.test(html),
    ]);
  } catch {
    checks.push(['Web static entrypoint', false]);
  }
  return checks;
}
