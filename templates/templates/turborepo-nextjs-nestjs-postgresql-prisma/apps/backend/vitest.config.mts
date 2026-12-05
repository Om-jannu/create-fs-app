import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Nest needs decorator metadata (emitDecoratorMetadata), which esbuild does not emit; SWC does
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    // Tests live outside src, so nest build and tsc never compile them
    include: ['test/**/*.test.ts'],
    // Creating the Nest testing module can take over 10 s on a cold or busy machine
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
});
