import { pluginReact } from '@rsbuild/plugin-react';
import { defineConfig } from '@rstest/core';

// REPRO_ISOLATE=false: each headless worker reuses one page for its files (no setupFiles here,
// which today's rstest requires for that).
const isolate = process.env.REPRO_ISOLATE !== 'false';

export default defineConfig({
  plugins: [pluginReact()],
  include: ['tests/**/*.test.tsx'],
  isolate,
  browser: {
    enabled: true,
    provider: 'playwright',
    instances: [{ browserName: 'chromium' }],
    headless: true,
    viewport: { width: 1366, height: 768 },
  },
  pool: { maxWorkers: Number(process.env.REPRO_WORKERS ?? 3) },
  testTimeout: 60_000,
  // The summary scripts/measure.mjs reads.
  reporters: ['default'],
});
