#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBundle } from '../lib/stream-010-3-artifacts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv.length !== 2) {
  console.error('Usage: node scripts/delivery/verify-stream-010-3.mjs');
  process.exit(2);
}
try {
  const result = await verifyBundle({
    outputRoot: resolve(root, 'test-results/streamlab-build-artifact'),
    expectedSha: process.env.GITHUB_SHA ?? null,
  });
  console.log(
    `[STREAM-010.3] PASS: ${result.fileCount} files, ${result.totalBytes} bytes, SHA-256 verified (build-only).`,
  );
} catch (error) {
  console.error(`[STREAM-010.3] FAIL: ${error.message}`);
  process.exitCode = 1;
}
