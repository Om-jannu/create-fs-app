import { defineConfig } from "vitest/config";

export default defineConfig({
  // JSX is compiled by esbuild, so the tests do not depend on the app's Vite plugin
  esbuild: { jsx: "automatic" },
  test: { environment: "jsdom" },
});
