/**
 * The welcome page: <cfa-welcome> as the generated project's start page.
 *
 * The element (welcome/src/cfa-welcome.ts, built into welcome/dist/ by
 * scripts/build-welcome.mjs) ships inside the CLI package, so a project gets
 * the page that matches the CLI version that made it. applyWelcome() copies it
 * into apps/frontend/src/cfa-welcome/, writes stack.ts (what the page shows,
 * from the registry's layers and welcome data plus the chosen options) and
 * replaces the start page and its test. --no-welcome skips all of it and the
 * template's own start page stays.
 */
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { ProjectConfig } from '../types/index.js';
import type { TemplateLayer, TemplateMetadata } from './template-registry.js';
import { Logger } from '../utils/logger.js';

/** welcome/dist/ of the CLI package (the same path from src/core/ and dist/core/). */
export const WELCOME_DIST = fileURLToPath(new URL('../../welcome/dist/', import.meta.url));
const WELCOME_FILES = ['cfa-welcome.js', 'cfa-welcome-display.woff2', 'OFL-BarlowCondensed.txt'];
/** Folder inside the frontend that holds the element, its types and stack.ts. */
const WELCOME_FOLDER = 'src/cfa-welcome';

interface FrontendKind {
  /** Start page, relative to the frontend. */
  entry: string;
  /** The start page's test, relative to the frontend (replaced along with the page). */
  test: string;
  page: (s: PageInput) => string;
  testFile: (s: PageInput) => string;
  /** React and Next.js need the tag in JSX.IntrinsicElements. */
  jsx: boolean;
}

interface PageInput {
  name: string;
  api: string;
}

const NEXT_PAGE = ({ api }: PageInput) => `"use client";

// The start page create-fs-app made for this project: it checks that the
// frontend, the backend and the database are connected. To use your own page,
// replace this file; src/cfa-welcome/ can then be deleted.
import "../cfa-welcome/cfa-welcome.js";
import { stack } from "../cfa-welcome/stack";

const API = process.env.NEXT_PUBLIC_API_URL ?? "${api}";

export default function Home() {
  return <cfa-welcome api={API} stack={JSON.stringify(stack)} />;
}
`;

const REACT_PAGE = ({ api }: PageInput) => `// The start page create-fs-app made for this project: it checks that the
// frontend, the backend and the database are connected. To use your own page,
// replace this component; src/cfa-welcome/ can then be deleted.
import './cfa-welcome/cfa-welcome.js';
import { stack } from './cfa-welcome/stack';

const API = import.meta.env.VITE_API_URL ?? '${api}';

function App() {
  return <cfa-welcome api={API} stack={JSON.stringify(stack)} />;
}

export default App;
`;

const VUE_PAGE = ({ api }: PageInput) => `<script setup lang="ts">
// The start page create-fs-app made for this project: it checks that the
// frontend, the backend and the database are connected. To use your own page,
// replace this component; src/cfa-welcome/ and the isCustomElement option in
// vite.config.ts and vitest.config.ts can then be deleted.
import './cfa-welcome/cfa-welcome.js';
import { stack } from './cfa-welcome/stack';

const api = import.meta.env.VITE_API_URL ?? '${api}';
const stackJson = JSON.stringify(stack);
</script>

<template>
  <cfa-welcome
    :api="api"
    :stack="stackJson"
  />
</template>
`;

/** Shared body of the start page tests: the element renders the project's stack. */
const testBody = (q: string, name: string, render: string) => `
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test(${q}renders the welcome page for this project${q}, async () => {
  // The page checks the backend; answer without one running
  vi.stubGlobal(${q}fetch${q}, vi.fn().mockResolvedValue(new Response(${q}{}${q})));
  const { container } = ${render};
  const page = container.querySelector(${q}cfa-welcome${q});
  expect(page).not.toBeNull();
  await vi.waitFor(() => expect(page!.shadowRoot?.textContent).toContain(${q}${name} is running.${q}));
});
`;

const FRONTENDS: Record<string, FrontendKind> = {
  'next.js': {
    entry: 'src/app/page.tsx',
    test: '__tests__/page.test.tsx',
    page: NEXT_PAGE,
    testFile: ({ name }) => `import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Home from "../src/app/page";
${testBody('"', name, 'render(<Home />)')}`,
    jsx: true,
  },
  react: {
    entry: 'src/App.tsx',
    test: 'src/App.test.tsx',
    page: REACT_PAGE,
    testFile: ({ name }) => `import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
${testBody("'", name, 'render(<App />)')}`,
    jsx: true,
  },
  vue: {
    entry: 'src/App.vue',
    test: 'src/App.test.ts',
    page: VUE_PAGE,
    testFile: ({ name }) => `import { cleanup, render } from '@testing-library/vue';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App.vue';
${testBody("'", name, 'render(App)')}`,
    jsx: false,
  },
};

const JSX_TYPES = `// Types for cfa-welcome.js (generated by create-fs-app), and the <cfa-welcome> tag for JSX.
import type { DetailedHTMLProps, HTMLAttributes } from 'react';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'cfa-welcome': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        api?: string;
        stack?: string;
        theme?: 'light' | 'dark';
      };
    }
  }
}
`;

const PLAIN_TYPES = `// Types for cfa-welcome.js (generated by create-fs-app). The module only registers <cfa-welcome>.
export {};
`;

/** The JWT routes the auth scaffolding adds (core/auth/jwt.ts). */
const JWT_ROUTES: [string, string, string][] = [
  ['POST', '/auth/login', '5 per 15 min'],
  ['GET', '/auth/me', 'needs token'],
];

/** Whether the welcome page can be added: an official or contributed template with welcome data and a known frontend. */
export function supportsWelcome(template: TemplateMetadata): boolean {
  const frontend = template.stack?.frontend;
  return Boolean(template.welcome && template.layers && frontend && frontend in FRONTENDS);
}

/** The welcome page's start page file, relative to the project (for --dry-run and messages). */
export function welcomeEntry(template: TemplateMetadata): string | undefined {
  const kind = FRONTENDS[template.stack?.frontend ?? ''];
  if (!kind || !template.layers) return undefined;
  return path.posix.join(template.layers.frontend.path ?? 'apps/frontend', kind.entry);
}

/** Files applyWelcome adds or replaces (project-relative POSIX paths), for --dry-run. */
export function welcomeFiles(template: TemplateMetadata): string[] {
  const kind = FRONTENDS[template.stack?.frontend ?? ''];
  if (!kind || !template.layers) return [];
  const fe = template.layers.frontend.path ?? 'apps/frontend';
  const folder = path.posix.join(fe, WELCOME_FOLDER);
  return [
    ...WELCOME_FILES.map(f => path.posix.join(folder, f)),
    path.posix.join(folder, 'cfa-welcome.d.ts'),
    path.posix.join(folder, 'stack.ts'),
  ];
}

/** "^20.19.0 || ^22.12.0 || >=24.0.0" → "20.19+" (the lowest supported version). */
function nodeLabel(range: string | undefined): string | undefined {
  const match = range?.match(/(\d+)\.(\d+)/);
  return match ? `${match[1]}.${match[2]}+` : undefined;
}

function layer(l: TemplateLayer | undefined): Record<string, unknown> {
  if (!l) return {};
  const { name, version, path: p, port, notes } = l;
  return { name, version, path: p, port, notes };
}

/** What the page shows: the shape of `Stack` in welcome/src/cfa-welcome.ts. */
export function buildWelcomeStack(config: ProjectConfig, template: TemplateMetadata): Record<string, unknown> {
  const { layers, welcome, stack } = template;
  if (!layers || !welcome || !stack) throw new Error('This template has no welcome page data');
  const pm = config.packageManager;
  const backendPath = layers.backend.path ?? 'apps/backend';
  const jwt = config.auth === 'jwt';
  const docker = config.docker && template.supports.docker;
  return {
    name: config.name,
    packageManager: pm,
    monorepo: stack.monorepo,
    node: nodeLabel(template.node),
    entry: welcomeEntry(template),
    docker,
    auth: jwt ? 'jwt' : null,
    frontend: layer(layers.frontend),
    backend: {
      ...layer(layers.backend),
      health: welcome.health,
      probe: welcome.probe,
      docs: welcome.docs,
      routesFile: welcome.routesFile,
      routes: [...welcome.routes, ...(jwt ? JWT_ROUTES : [])],
    },
    orm: {
      ...layer(layers.orm),
      schema: welcome.schema,
      // From the project root; "cd ../.." brings the shell back for the next command
      setup: welcome.setup ? `cd ${backendPath} && ${pm} run ${welcome.setup} && cd ../..` : null,
    },
    database: {
      ...layer(layers.database),
      kind: stack.database,
      ...welcome.database,
    },
  };
}

/** Let Vue treat <cfa-welcome> as a custom element: vue() → vue({ template: { compilerOptions: ... } }). */
async function patchVueConfig(file: string): Promise<void> {
  if (!existsSync(file)) return;
  const content = await fs.readFile(file, 'utf-8');
  const next = content.replace(
    /\bvue\(\)/,
    "vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'cfa-welcome' } } })",
  );
  if (next === content) {
    Logger.warn(`Could not find vue() in ${path.basename(file)}; add isCustomElement for cfa-welcome to the Vue plugin yourself.`);
    return;
  }
  await fs.writeFile(file, next);
}

/**
 * React (Vite) lints only .ts/.tsx, so the built file's eslint-disable banner is
 * reported as unused; ignore the file instead. Next.js and Vue lint .js files
 * and need the banner.
 */
async function ignoreInReactEslint(frontendDir: string): Promise<void> {
  const file = path.join(frontendDir, 'eslint.config.js');
  if (!existsSync(file)) return; // --no-eslint
  const content = await fs.readFile(file, 'utf-8');
  const next = content.replace(/ignores: \['dist'\]/, "ignores: ['dist', 'src/cfa-welcome/cfa-welcome.js']");
  if (next !== content) await fs.writeFile(file, next);
}

/** Add the welcome page to a scaffolded project. Skips templates supportsWelcome() rejects. */
export async function applyWelcome(targetDir: string, config: ProjectConfig, template: TemplateMetadata): Promise<void> {
  if (!supportsWelcome(template)) return;
  const kind = FRONTENDS[template.stack!.frontend]!;
  const frontendDir = path.join(targetDir, template.layers!.frontend.path ?? 'apps/frontend');
  const folder = path.join(frontendDir, WELCOME_FOLDER);
  const missing = WELCOME_FILES.filter(f => !existsSync(path.join(WELCOME_DIST, f)));
  if (missing.length > 0) {
    throw new Error(`The welcome page files are missing from ${WELCOME_DIST} (${missing.join(', ')}); run the CLI build (scripts/build-welcome.mjs).`);
  }

  await fs.mkdir(folder, { recursive: true });
  for (const file of WELCOME_FILES) {
    await fs.copyFile(path.join(WELCOME_DIST, file), path.join(folder, file));
  }
  await fs.writeFile(path.join(folder, 'cfa-welcome.d.ts'), kind.jsx ? JSX_TYPES : PLAIN_TYPES);
  const stack = buildWelcomeStack(config, template);
  await fs.writeFile(
    path.join(folder, 'stack.ts'),
    `// What the start page shows about this project (written by create-fs-app).\nexport const stack = ${JSON.stringify(stack, null, 2)};\n`,
  );

  const port = template.layers!.backend.port ?? 3001;
  const input: PageInput = { name: config.name, api: `http://localhost:${port}` };
  await fs.writeFile(path.join(frontendDir, kind.entry), kind.page(input));
  await fs.mkdir(path.dirname(path.join(frontendDir, kind.test)), { recursive: true });
  await fs.writeFile(path.join(frontendDir, kind.test), kind.testFile(input));
  if (template.stack!.frontend === 'react') await ignoreInReactEslint(frontendDir);
  if (template.stack!.frontend === 'vue') {
    await patchVueConfig(path.join(frontendDir, 'vite.config.ts'));
    await patchVueConfig(path.join(frontendDir, 'vitest.config.ts'));
  }
}
