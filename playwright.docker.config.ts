import { defineConfig, devices } from '@playwright/test';

/** FULLSTACK_E2E: point Playwright at an already running localhost Docker stack.
 * No webServer: never start the Vite or API development servers as a side effect.
 */
const rawPort = process.env.STREAMLAB_E2E_DOCKER_WEB_PORT ?? '8080';
const webPort = Number(rawPort);
if (!/^[0-9]+$/u.test(rawPort) || webPort < 1 || webPort > 65535) {
  throw new Error('STREAMLAB_E2E_DOCKER_WEB_PORT must be a local TCP port (1..65535)');
}

export default defineConfig({
  testDir: './apps/web/tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 45_000,
  expect: { timeout: 12_000 },
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
