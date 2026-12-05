import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  // The app builds with Vite 8 and vitest 3 runs its own Vite 7, so the plugin's types differ
  // between the two; the plugin itself works with both.
  plugins: [vue() as never],
  test: { environment: 'jsdom' },
});
