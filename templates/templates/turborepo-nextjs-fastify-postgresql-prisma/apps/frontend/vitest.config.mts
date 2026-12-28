import { defineConfig } from "vitest/config";

export default defineConfig({
  // JSX is compiled by Vite's own compiler (Oxc), so the tests do not depend on the app's Vite plugin
  oxc: { jsx: { runtime: "automatic" } },
  test: { environment: "jsdom" },
});
