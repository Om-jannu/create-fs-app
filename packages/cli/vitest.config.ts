import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    // e2e tests spawn the built CLI and copy whole templates
    testTimeout: 60_000,
  },
});
