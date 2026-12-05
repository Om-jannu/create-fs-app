import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests live outside src, so nest build and tsc never compile them
    include: ['test/**/*.test.ts'],
    // Creating the Nest testing module can take over 10 s on a cold or busy machine
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
