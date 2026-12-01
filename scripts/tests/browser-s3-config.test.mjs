import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = process.cwd();
const source = (file) => readFileSync(join(root, file), 'utf8');

test('Docker API signs browser upload URLs for localhost, not container-only storage', () => {
  const compose = source('deploy/compose.local-apps.yml');
  assert.match(compose, /S3_ENDPOINT:\s*http:\/\/storage:9000/u);
  assert.match(compose, /S3_UPLOAD_PUBLIC_ENDPOINT:\s*http:\/\/127\.0\.0\.1:\$\{S3_PORT:-9000\}/u);
});

test('signing uses separate client, while server-side S3 I/O remains private', () => {
  for (const file of [
    'apps/api/src/services/storage.service.ts',
    'apps/api/src/services/upload-multipart-storage.service.ts',
  ]) {
    const content = source(file);
    assert.match(content, /signer\(signingClient,/u);
    assert.match(
      content,
      /createStorageClient\(\{\s*\.\.\.config,\s*endpoint:\s*config\.uploadPublicEndpoint\s*\}\)/u,
    );
    assert.match(content, /client\.send\(/u);
  }
});

test('S3 upload and media bucket CORS allow only explicit local Docker origins', () => {
  for (const name of ['uploads', 'media']) {
    const content = source(`infra/storage/cors/${name}.xml`);
    assert.match(content, /<AllowedOrigin>http:\/\/127\.0\.0\.1:8081<\/AllowedOrigin>/u);
    assert.match(content, /<AllowedOrigin>http:\/\/localhost:8081<\/AllowedOrigin>/u);
    assert.doesNotMatch(content, /<AllowedOrigin>\*<\/AllowedOrigin>/u);
  }
  assert.match(source('infra/storage/cors/uploads.xml'), /<AllowedMethod>PUT<\/AllowedMethod>/u);
  assert.match(source('infra/storage/cors/uploads.xml'), /<ExposeHeader>ETag<\/ExposeHeader>/u);
});
