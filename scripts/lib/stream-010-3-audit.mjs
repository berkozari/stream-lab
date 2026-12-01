import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCES = Object.freeze([
  '.github/workflows/streamlab-ci.yml',
  'scripts/lib/stream-010-3-artifacts.mjs',
  'scripts/delivery/prepare-stream-010-3.mjs',
  'scripts/delivery/verify-stream-010-3.mjs',
  'scripts/tests/stream-010-3-artifacts.test.mjs',
  'docs/stream-010.3-ci-artifact-delivery.md',
]);

export function checkSources(files) {
  const ci = files['.github/workflows/streamlab-ci.yml'] ?? '';
  const library = files['scripts/lib/stream-010-3-artifacts.mjs'] ?? '';
  const prepare = files['scripts/delivery/prepare-stream-010-3.mjs'] ?? '';
  const verify = files['scripts/delivery/verify-stream-010-3.mjs'] ?? '';
  const tests = files['scripts/tests/stream-010-3-artifacts.test.mjs'] ?? '';
  const docs = files['docs/stream-010.3-ci-artifact-delivery.md'] ?? '';
  return [
    [
      'Existing three independent CI gates remain',
      ['  quality:', '  security-regression:', '  analytics-postgres:'].every((token) =>
        ci.includes(token),
      ),
    ],
    [
      'Artifact job depends on all three gates',
      ci.includes('needs: [quality, security-regression, analytics-postgres]'),
    ],
    [
      'Candidate and verified outputs have distinct names',
      ci.includes('streamlab-candidate-${{ github.sha }}') &&
        ci.includes('streamlab-validated-build-${{ github.sha }}'),
    ],
    [
      'Artifact delivery is read-only without deploy or publish commands',
      ci.includes('permissions:\n  contents: read') &&
        !/\b(?:docker push|gh release create|npm publish|kubectl apply)\b/u.test(ci),
    ],
    [
      'Both quality and delivery jobs verify artifact checksums',
      (ci.match(/node scripts\/delivery\/verify-stream-010-3\.mjs/gu) ?? []).length === 2 &&
        ci.includes('actions/download-artifact@v8'),
    ],
    [
      'Packaging limits sources and rejects hidden, secret, and symlink entries',
      ['COMPONENT_DIRS', 'REQUIRED', 'isDeniedName', 'isSymbolicLink', 'MAX_TOTAL_BYTES'].every(
        (token) => library.includes(token),
      ),
    ],
    [
      'Artifact metadata has SHA-256 and commit identity verification',
      library.includes("createHash('sha256')") &&
        library.includes('expectedSha') &&
        prepare.includes('GITHUB_SHA') &&
        verify.includes('GITHUB_SHA'),
    ],
    [
      'Documentation and behavior tests include release boundary',
      tests.includes('verifyBundle') &&
        docs.includes('not a release') &&
        docs.includes('UNVERIFIED') &&
        docs.includes('GitHub Actions'),
    ],
  ];
}

export function auditDirectory(root) {
  const files = {};
  const missing = [];
  for (const file of SOURCES) {
    try {
      files[file] = readFileSync(join(root, file), 'utf8');
    } catch {
      missing.push(file);
      files[file] = '';
    }
  }
  return { checks: checkSources(files), missing };
}
