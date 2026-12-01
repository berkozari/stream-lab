#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBundle } from '../lib/build-artifacts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv.length !== 2) {
  console.error('Usage: node scripts/delivery/verify-build-artifact.mjs');
  process.exit(2);
}
try {
  const result = await verifyBundle({
    outputRoot: resolve(root, 'test-results/streamlab-build-artifact'),
    expectedSha: process.env.GITHUB_SHA ?? null,
  });
  console.log(
    `[CI_ARTIFACTS] PASS: ${result.fileCount} files, ${result.totalBytes} bytes, SHA-256 verified (build-only).`,
  );
} catch (error) {
  console.error(`[CI_ARTIFACTS] FAIL: ${error.message}`);
  process.exitCode = 1;
}
