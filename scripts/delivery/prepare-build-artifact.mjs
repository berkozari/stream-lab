#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareBundle } from '../lib/build-artifacts.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
if (process.argv.length !== 2) {
  console.error('Usage: node scripts/delivery/prepare-build-artifact.mjs');
  process.exit(2);
}
try {
  const manifest = await prepareBundle({
    root,
    outputRoot: resolve(root, 'test-results/streamlab-build-artifact'),
    sourceSha: process.env.GITHUB_SHA ?? null,
  });
  console.log(
    `[CI_ARTIFACTS] PASS: Prepared ${manifest.files.length} allowlisted build files (no deploy/release).`,
  );
} catch (error) {
  console.error(`[CI_ARTIFACTS] FAIL: ${error.message}`);
  process.exitCode = 1;
}
