import { defineConfig, devices } from '@playwright/test';

/** Workers reload this file without the parent CLI arguments. Inherit the opt-in for this run only. */
if (process.argv.includes('--project=thumbnails') || process.argv.includes('thumbnails')) {
  process.env['UI_THUMBNAILS'] = '1';
}

/** Writing thumbnails into public/ reloads other workers on a watched server. Isolate capture. */
const THUMBNAILS = process.env['UI_THUMBNAILS'] === '1';
/** Keep normal checks on the harness port and snapshots on an unwatched instance. */
const HARNESS_PORT = THUMBNAILS ? 4239 : 4226;
/** Demo harness dev-server origin. */
const HARNESS_ORIGIN = process.env['UI_PREVIEW_URL'] ?? `http://localhost:${HARNESS_PORT}`;

/** Review project, only enabled when the `sigil:review` wrapper sets `SIGIL_REVIEW_SUBJECTS`, so a plain `playwright test` never runs it. */
const REVIEW_PROJECT = {
  name: 'review',
  testMatch: '**/review/*.spec.ts',
  use: { ...devices['Desktop Chrome'] },
};

/**
 * Playwright configuration for @daxur-studios/ui.
 * Runs cross-browser component rendering and interaction verification against the demo harness.
 * The `thumbnails` and `review` projects (spike previews, sigil review sheets) are kept out of the normal test run.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : 3,
  reporter: 'list',
  use: {
    baseURL: HARNESS_ORIGIN,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: process.env['UI_PREVIEW_URL'] ? undefined : {
    command: `node node_modules/@angular/cli/bin/ng.js serve demo --port ${HARNESS_PORT}${THUMBNAILS ? ' --no-watch --no-live-reload' : ''}`,
    url: HARNESS_ORIGIN,
    reuseExistingServer: !THUMBNAILS && !process.env['CI'],
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['**/thumbnails/**', '**/review/**'],
      use: { ...devices['Desktop Chrome'] },
    },
    ...(THUMBNAILS
      ? [
          {
            name: 'thumbnails',
            testMatch: '**/thumbnails/*.spec.ts',
            use: { ...devices['Desktop Chrome'] },
          },
        ]
      : []),
    ...(process.env['SIGIL_REVIEW_SUBJECTS'] ? [REVIEW_PROJECT] : []),
  ],
});
