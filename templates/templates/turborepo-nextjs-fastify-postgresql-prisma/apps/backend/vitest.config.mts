import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests live outside src, so tsc never compiles them
    include: ['test/**/*.test.ts'],
  },
});
