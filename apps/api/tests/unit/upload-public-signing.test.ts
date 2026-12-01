import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { HeadObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { readStorageConfig } from '../../src/config/storage-env.js';
import { createMultipartStorage } from '../../src/services/upload-multipart-storage.service.js';
import { createUploadStorageService } from '../../src/services/storage.service.js';

const videoId = randomUUID();
const uploadId = randomUUID();
const config = readStorageConfig({
  NODE_ENV: 'development',
  S3_ENDPOINT: 'http://storage:9000',
  S3_UPLOAD_PUBLIC_ENDPOINT: 'http://127.0.0.1:9000',
  S3_UPLOAD_BUCKET: 'streamlab-uploads',
  S3_MEDIA_BUCKET: 'streamlab-media',
  S3_ROOT_USER: 'fixture-access',
  S3_ROOT_PASSWORD: 'fixture-secret',
});

test('presigned single PUT uses browser host without contacting storage', async () => {
  const storage = createUploadStorageService({ config });
  const signed = await storage.signStagingPut({ videoId, uploadId, contentType: 'video/mp4' });
  const url = new URL(signed.url);
  assert.equal(url.origin, 'http://127.0.0.1:9000');
  assert.equal(url.pathname, `/streamlab-uploads/staging/${videoId}/${uploadId}/source`);
  assert.ok(url.searchParams.has('X-Amz-Signature'));
  assert.equal(signed.headers['Content-Type'], 'video/mp4');
});

test('presigned multipart parts use browser host without contacting storage', async () => {
  const storage = createMultipartStorage({ config });
  const signed = await storage.signPart(
    { videoId, uploadId, storageUploadId: 'fixture-upload-id' },
    1,
    60,
  );
  const url = new URL(signed.uploadUrl);
  assert.equal(url.origin, 'http://127.0.0.1:9000');
  assert.ok(url.searchParams.has('X-Amz-Signature'));
  assert.equal(url.searchParams.get('partNumber'), '1');
});

test('server-side storage reads continue using the internal client', async () => {
  let privateReads = 0;
  const fakePrivateClient = {
    async send(command: unknown) {
      assert.ok(command instanceof HeadObjectCommand);
      privateReads += 1;
      return { ContentLength: 128, ContentType: 'video/mp4', ETag: '"fixture"' };
    },
  } as unknown as S3Client;
  const storage = createUploadStorageService({ config, client: fakePrivateClient });
  const object = await storage.headStaging({ videoId, uploadId });
  assert.equal(privateReads, 1);
  assert.equal(object.sizeBytes, 128);
});

test('public signing origin is validated and production requires HTTPS if configured', () => {
  const source = {
    NODE_ENV: 'development',
    S3_ENDPOINT: 'http://storage:9000',
    S3_ROOT_USER: 'fixture-access',
    S3_ROOT_PASSWORD: 'fixture-secret',
  };
  for (const unsafe of [
    'http://127.0.0.1:9000/path',
    'http://username:password@127.0.0.1:9000',
    'http://127.0.0.1:9000?leak=true',
    'file:///tmp/storage',
    '',
  ]) {
    assert.throws(() => readStorageConfig({ ...source, S3_UPLOAD_PUBLIC_ENDPOINT: unsafe }));
  }
  assert.throws(() =>
    readStorageConfig({
      NODE_ENV: 'production',
      S3_ENDPOINT: 'https://storage.example.test',
      S3_UPLOAD_PUBLIC_ENDPOINT: 'http://storage.example.test',
    }),
  );
});
