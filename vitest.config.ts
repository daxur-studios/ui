import { defineConfig } from 'vitest/config';

/** Keep normal test output alongside optional local case timings. */
const TIMING_REPORTER = process.env['VITEST_TIMING_REPORTER'];

export default defineConfig({
  test: {
    ...(TIMING_REPORTER ? { reporters: ['default', TIMING_REPORTER] } : {}),
    include: ['projects/ui/src/**/*.spec.ts', 'projects/demo/src/**/*.spec.ts'],
    // DOM specs (*.dom.spec.ts) run under `ng test demo` with jsdom.
    exclude: ['**/node_modules/**', 'projects/demo/src/**/*.dom.spec.ts'],
    environment: 'node',
  },
});
