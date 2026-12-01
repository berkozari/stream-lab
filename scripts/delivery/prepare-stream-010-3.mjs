#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareBundle } from '../lib/stream-010-3-artifacts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv.length !== 2) {
  console.error('Usage: node scripts/delivery/prepare-stream-010-3.mjs');
  process.exit(2);
}
try {
  const manifest = await prepareBundle({
    root,
    outputRoot: resolve(root, 'test-results/streamlab-build-artifact'),
    sourceSha: process.env.GITHUB_SHA ?? null,
  });
  console.log(
    `[STREAM-010.3] PASS: Prepared ${manifest.files.length} allowlisted build files (no deploy/release).`,
  );
} catch (error) {
  console.error(`[STREAM-010.3] FAIL: ${error.message}`);
  process.exitCode = 1;
}
