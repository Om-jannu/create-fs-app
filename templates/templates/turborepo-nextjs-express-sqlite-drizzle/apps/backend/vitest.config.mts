import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests live outside src, so tsc never compiles them
    include: ['test/**/*.test.ts'],
    env: {
      // In-memory libSQL database: every test file starts empty, dev.db is never touched
      DATABASE_URL: ':memory:',
      // --auth jwt adds src/auth/jwt.ts, which reads JWT_SECRET when src/app.ts is imported
      JWT_SECRET: 'vitest-only-secret',
    },
  },
});
