import { defineConfig, devices } from '@playwright/test'

const port = 8201
/** Set E2E_BUILT=1 to use the last build again, when only the tests have changed. */
const build = process.env.E2E_BUILT ? '' : 'npm run build -- --mode test --outDir ../.tmp/e2e-dist --emptyOutDir && '
/** The main ways through the app, for the other two browser engines. */
const MAIN = /web worker finds|from the sample|works without a connection|a scan is read|lists are saved|refuses to send/
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true, workers: 3,
  timeout: 60_000,
  expect: { timeout: 25_000 },
  use: { baseURL: `http://127.0.0.1:${port}`, trace: 'retain-on-failure' },
  webServer: { // The real build and the real server, with an empty database.
    command: `${build}uv run --project ../backend python ../scripts/serve_test.py ${port} ../.tmp/e2e-dist`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 820 } } },
    { name: 'firefox', grep: MAIN, use: { ...devices['Desktop Firefox'] } },
    { name: 'safari', grep: MAIN, use: { ...devices['Desktop Safari'] } },
    { name: 'phone', testMatch: ['website.spec.ts', 'account.spec.ts'], use: { ...devices['Pixel 7'] } },
  ],
})
