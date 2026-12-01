import assert from 'node:assert/strict';
import test from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  auditDirectory,
  auditSource,
  parsePorts,
  checkHealthResponse,
  checkReadinessResponse,
  runLocalSmoke,
} from '../lib/stream-010-2-checks.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('source inventory contains eight valid local Docker gates', () => {
  const { checks, missing } = auditDirectory(root);
  assert.deepEqual(missing, []);
  assert.equal(checks.length, 8);
  assert.ok(
    checks.every(([, pass]) => pass),
    JSON.stringify(checks),
  );
});

test('removing internal dependency settings fails the source gate', () => {
  const { checks: realChecks } = auditDirectory(root);
  assert.ok(realChecks[3][1]);
  const bad = auditSource({});
  assert.ok(bad.every(([, pass]) => !pass));
});

test('CLI accepts only fixed loopback-port numbers', () => {
  assert.deepEqual(parsePorts([]), { apiPort: 4000, webPort: 8080 });
  assert.deepEqual(parsePorts(['--web-port', '8081', '--api-port', '4100']), {
    apiPort: 4100,
    webPort: 8081,
  });
  assert.deepEqual(parsePorts(['--help']), { help: true });
});

test('CLI rejects external targets, duplicate flags, missing and unsafe port values', () => {
  for (const args of [
    ['--host', 'example.com'],
    ['--api-port', '0'],
    ['--api-port', '65536'],
    ['--api-port', '3000abc'],
    ['--api-port'],
    ['--api-port', '4000', '--api-port', '4001'],
    ['--api-port', '8080'],
    ['--api-port', '8080', '--web-port', '8080'],
    ['--web-port', '8080', '--extra', '9'],
  ])
    assert.throws(() => parsePorts(args));
});

test('health response requires exact healthy API shape', () => {
  assert.ok(checkHealthResponse(200, { status: 'ok', service: 'api' }));
  assert.ok(!checkHealthResponse(503, { status: 'ok', service: 'api' }));
  assert.ok(!checkHealthResponse(200, { status: 'ok', service: 'worker' }));
  assert.ok(!checkHealthResponse(200, {}));
});

test('readiness rejects degraded dependencies even with status 200', () => {
  const ready = { status: 'ready', checks: { database: 'up', redis: 'up' } };
  assert.ok(checkReadinessResponse(200, ready));
  assert.ok(!checkReadinessResponse(503, ready));
  assert.ok(!checkReadinessResponse(200, { ...ready, checks: { database: 'down', redis: 'up' } }));
  assert.ok(!checkReadinessResponse(200, { ...ready, checks: { database: 'up', redis: 'down' } }));
});

function fakeFetch({ failProxy = false, failReady = false, failWeb = false } = {}) {
  const urls = [];
  const fetchImpl = async (url, init) => {
    urls.push(url);
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    const path = new URL(url).pathname;
    const throughProxy = new URL(url).port === '8080';
    if (path === '/api/v1/health/ready') {
      return {
        status: failReady ? 503 : 200,
        json: async () => ({
          status: failReady ? 'not_ready' : 'ready',
          checks: { database: failReady ? 'down' : 'up', redis: 'up' },
        }),
      };
    }
    if (path === '/api/v1/health')
      return {
        status: failProxy && throughProxy ? 502 : 200,
        json: async () => ({ status: 'ok', service: 'api' }),
        headers: new Headers(
          failProxy && throughProxy ? {} : { 'x-request-id': 'server-generated' },
        ),
      };
    if (path === '/')
      return {
        status: failWeb ? 500 : 200,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<html><body>StreamLab</body></html>',
      };
    throw new Error('Unexpected URL');
  };
  return { fetchImpl, urls };
}

test('smoke sends precisely four read-only requests to loopback and passes healthy fixtures', async () => {
  const mock = fakeFetch();
  const results = await runLocalSmoke({}, mock.fetchImpl);
  assert.equal(results.length, 4);
  assert.ok(results.every(([, passed]) => passed));
  assert.deepEqual(mock.urls, [
    'http://127.0.0.1:4000/api/v1/health',
    'http://127.0.0.1:4000/api/v1/health/ready',
    'http://127.0.0.1:8080/api/v1/health',
    'http://127.0.0.1:8080/',
  ]);
});

test('smoke fails safely for degraded readiness, broken reverse proxy, and web errors', async () => {
  for (const [options, index] of [
    [{ failReady: true }, 1],
    [{ failProxy: true }, 2],
    [{ failWeb: true }, 3],
  ]) {
    const mock = fakeFetch(options);
    const result = await runLocalSmoke({}, mock.fetchImpl);
    assert.equal(result[index][1], false);
  }
});

test('network failures are reported as failed gates, without exception or credentials', async () => {
  const results = await runLocalSmoke({}, async () => {
    throw new Error('secret-should-not-print');
  });
  assert.equal(results.length, 4);
  assert.ok(results.every(([, pass]) => !pass));
});
