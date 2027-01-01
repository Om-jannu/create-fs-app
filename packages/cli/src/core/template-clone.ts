/**
 * Template download and customization
 */

import fs from 'fs/promises';
import path from 'path';
import { ProjectConfig } from '../types/index.js';
import { TemplateMetadata } from './template-registry.js';
import { Logger } from '../utils/logger.js';
import { run } from '../utils/exec.js';
import { downloadTemplate } from './download.js';
import { getTemplateFromCache } from './template-cache.js';
import { randomUUID } from 'crypto';
import { composeProject } from './compose.js';
import { renderAgents, renderReadme } from './readme.js';
import { agentPointerPaths, writeAgentPointers } from './agents.js';
import { applyWelcome, supportsWelcome, welcomeEntry, welcomeFiles } from './welcome.js';

/**
 * official    — from the official registry section
 * contributed — from the contributed section (same layout as official)
 * custom      — --template-url; only generic changes are applied
 */
export type TemplateKind = 'official' | 'contributed' | 'custom';

export interface CustomizeOptions {
  kind: TemplateKind;
  /** The template being customized; needed for the welcome page (registry data). */
  template?: TemplateMetadata;
}

export interface CloneOptions {
  /** --no-cache: download directly, neither read nor write the cache. */
  noCache?: boolean;
}

/** Where cloneTemplate got the files from. */
export type CloneSource = 'local' | 'cache' | 'download' | 'stale-cache';

/**
 * Copy a template into `targetDir` (which must not exist):
 * local path → copy; otherwise cache (24 h) → tarball download.
 * Returns the source actually used.
 */
export async function cloneTemplate(
  template: TemplateMetadata,
  targetDir: string,
  options: CloneOptions = {},
): Promise<CloneSource> {
  if (template.parts) {
    // The source is the shared parts folder; copy it aside, then compose the chosen parts into targetDir
    const partsCopy = `${targetDir}.parts-${randomUUID()}`;
    try {
      const source = await cloneTemplate({ ...template, parts: undefined }, partsCopy, options);
      await composeProject(partsCopy, template.parts, targetDir);
      return source;
    } finally {
      await fs.rm(partsCopy, { recursive: true, force: true });
    }
  }

  const { url, localPath } = template;

  if (localPath) {
    Logger.verbose(`Using local template from: ${localPath}`);
    try {
      await fs.access(localPath);
    } catch {
      throw new Error(`Local template not found at: ${localPath}`);
    }
    await fs.cp(localPath, targetDir, { recursive: true });
    return 'local';
  }

  if (!url) {
    throw new Error('Template has neither a local path nor a repository URL');
  }

  if (options.noCache) {
    Logger.verbose('Cache skipped, downloading a fresh copy...');
    await downloadTemplate({ repoUrl: url, ref: template.branch ?? 'HEAD', subfolder: template.subfolder }, targetDir);
    return 'download';
  }

  const cached = await getTemplateFromCache(template);
  await fs.cp(cached.path, targetDir, { recursive: true });
  return cached.from;
}

// ── Customization ─────────────────────────────────────────────────────────────

interface PackageJson {
  name?: string;
  description?: string;
  packageManager?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  pnpm?: Record<string, unknown>;
  [key: string]: unknown;
}

const APP_PACKAGES = ['frontend', 'backend'] as const;

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T;
  } catch {
    return null;
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n');
}

/** Root + apps/* package.json paths that exist. */
async function projectPackageFiles(targetDir: string): Promise<string[]> {
  const candidates = [
    path.join(targetDir, 'package.json'),
    ...APP_PACKAGES.map(app => path.join(targetDir, 'apps', app, 'package.json')),
  ];
  const found: string[] = [];
  for (const file of candidates) {
    try {
      await fs.access(file);
      found.push(file);
    } catch {
      // not part of this template
    }
  }
  return found;
}

/**
 * Customize the copied template with the user's configuration.
 */
export async function customizeTemplate(
  targetDir: string,
  config: ProjectConfig,
  options: CustomizeOptions,
): Promise<void> {
  const custom = options.kind === 'custom';

  // 1. package.json names + packageManager (+ pnpm build allow-list)
  await updatePackageJson(targetDir, config, custom);

  // 2. Placeholders
  await replacePlaceholders(targetDir, config, custom);

  // 3. ESLint / Prettier / Docker toggles (official and contributed only)
  if (!custom) {
    await applyToggles(targetDir, config);
    // The README of a composed project has markers that depend on the toggles and the package manager
    if (options.template?.parts) await renderReadme(targetDir, config, options.template);
  }

  // 4. GitHub Actions CI
  if (config.ci) {
    await generateCiWorkflow(targetDir, config);
  }

  // 5. Welcome page (official and contributed only; the auth part is already composed, so it lists the auth routes)
  if (!custom && config.welcome && options.template) {
    await applyWelcome(targetDir, config, options.template);
  }

  // 6. AGENTS.md (after the welcome page: it mentions the generated start page only when it is there) and the
  //    pointer files of --agents
  if (!custom && options.template?.parts) {
    await renderAgents(targetDir, config, options.template);
    await writeAgentPointers(targetDir, config.agents);
  }
  // 7. pnpm needs "workspace:*" for local packages (templates ship npm-style "*")
  if (config.packageManager === 'pnpm') {
    await fixWorkspaceProtocol(targetDir);
  }
}

/**
 * The changes customizeTemplate will make, for --dry-run.
 */
export function describeCustomizations(config: ProjectConfig, kind: TemplateKind, template?: TemplateMetadata): string[] {
  const custom = kind === 'custom';
  const actions: string[] = [];

  actions.push(custom
    ? `Set package.json name to "${config.name}"`
    : `Set package names: ${config.name}, ${config.name}-frontend, ${config.name}-backend`);
  actions.push(`Set packageManager to ${config.packageManager}`);
  actions.push(custom
    ? `Replace {{PROJECT_NAME}} with "${config.name}"`
    : `Replace {{PROJECT_NAME}} and stack placeholders (project name "${config.name}")`);

  if (config.packageManager === 'pnpm') {
    actions.push(`Write pnpm-workspace.yaml and the pnpm build allow-list (${buildAllowList(config).join(', ')})`);
    actions.push('Rewrite @repo/* dependencies to workspace:*');
  }

  if (!custom) {
    if (!config.docker) actions.push('Remove Docker files (docker-compose.yml, .dockerignore, Dockerfiles)');
    if (!config.eslint) actions.push('Remove ESLint configs, lint scripts and the turbo lint task');
    if (!config.prettier) actions.push('Remove Prettier configs, the format script and prettier devDependencies');
  }

  if (config.ci) actions.push('Generate .github/workflows/ci.yml');

  if (!custom && config.auth === 'jwt') {
    actions.push(
      'Add JWT auth (auth part): POST /auth/login and GET /auth/me, 5 login attempts per 15 min per IP',
      'Add auth env vars to .env.example: JWT_SECRET, AUTH_USER_EMAIL, AUTH_USER_PASSWORD_HASH, AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS',
      'Add the auth:hash-password script and an Authentication section to the README',
    );
  }

  if (!custom && template?.parts) {
    actions.push(config.agents.length > 0
      ? `Write AGENTS.md and one-line pointers to it for ${config.agents.join(', ')} (${agentPointerPaths(config.agents).join(', ')})`
      : 'Write AGENTS.md (agent instructions; --agents adds pointer files for Claude Code, Cursor, Copilot, Kiro)');
  }
  if (!custom && config.welcome && template && supportsWelcome(template)) {
    actions.push(`Use the welcome page as the start page (${welcomeEntry(template)}), which checks the frontend, backend and database`);
  }

  return actions;
}

/**
 * Files customizeTemplate adds and removes (project-relative POSIX paths), for
 * --dry-run. Removed paths are candidates: a template may not have them all.
 */
export function plannedFileChanges(config: ProjectConfig, kind: TemplateKind, template?: TemplateMetadata): { added: string[]; removed: string[] } {
  const custom = kind === 'custom';
  const added: string[] = [];
  const removed: string[] = [];

  if (config.packageManager === 'pnpm') added.push('pnpm-workspace.yaml');
  if (config.ci) added.push('.github/workflows/ci.yml');

  if (!custom) {
    if (!config.docker) removed.push(...DOCKER_FILES);
    if (!config.eslint) removed.push(...ESLINT_FILES);
    if (!config.prettier) removed.push(...PRETTIER_FILES);
    if (config.auth === 'jwt') added.push('apps/backend/src/auth/credentials.ts', 'apps/backend/scripts/hash-password.mjs');
    if (config.welcome && template && supportsWelcome(template)) added.push(...welcomeFiles(template));
    if (template?.parts) added.push('AGENTS.md', ...agentPointerPaths(config.agents));
  }
  return { added, removed };
}

/**
 * Detect the installed version of a package manager, e.g. "pnpm@9.15.0".
 */
async function detectPackageManagerVersion(pm: string): Promise<string> {
  try {
    const result = await run(pm, ['--version'], { timeout: 10_000 });
    return `${pm}@${result.stdout.trim()}`;
  } catch {
    const defaults: Record<string, string> = {
      pnpm: 'pnpm@9.0.0',
      yarn: 'yarn@1.22.22',
      npm:  'npm@10.0.0',
    };
    return defaults[pm] ?? `${pm}@latest`;
  }
}

/**
 * Update package.json files: root name + packageManager (all kinds); app
 * package names and descriptions (official and contributed only).
 */
async function updatePackageJson(
  targetDir: string,
  config: ProjectConfig,
  custom: boolean,
): Promise<void> {
  const pm = config.packageManager;
  const pmVersion = await detectPackageManagerVersion(pm);
  const allowed = buildAllowList(config);

  const rootFile = path.join(targetDir, 'package.json');
  const root = await readJson<PackageJson>(rootFile);
  if (root) {
    root.name = config.name;
    root.packageManager = pmVersion;
    if (!custom) root.description = `${config.name} - Full-stack application`;

    // Both formats so the project works across pnpm 9/10/11:
    // pnpm 9/10: onlyBuiltDependencies (array), pnpm 11: allowBuilds (map)
    if (pm === 'pnpm') {
      root.pnpm = {
        ...(root.pnpm ?? {}),
        onlyBuiltDependencies: allowed,
        allowBuilds: Object.fromEntries(allowed.map(n => [n, true])),
      };
    }
    await writeJson(rootFile, root);
  }

  if (!custom) {
    for (const app of APP_PACKAGES) {
      const file = path.join(targetDir, 'apps', app, 'package.json');
      const pkg = await readJson<PackageJson>(file);
      if (!pkg) continue;
      pkg.name = `${config.name}-${app}`;
      pkg.description = `${config.name} - Full-stack application`;
      await writeJson(file, pkg);
    }
  }

  // pnpm-workspace.yaml — workspace discovery + build-script allowlist.
  //   pnpm 9/10: onlyBuiltDependencies (array of names)
  //   pnpm 11:   allowBuilds           (map name → true)
  if (pm === 'pnpm') {
    const workspaceFile = path.join(targetDir, 'pnpm-workspace.yaml');
    // A custom template's own workspace file knows its layout better than we do
    if (custom) {
      try {
        await fs.access(workspaceFile);
        return;
      } catch {
        // none shipped: write ours
      }
    }

    const content = [
      'packages:',
      '  - "apps/*"',
      '  - "packages/*"',
      '',
      '# pnpm 11+: allowBuilds map (package name → true/false)',
      'allowBuilds:',
      allowed.map(p => `  "${p}": true`).join('\n'),
      '',
      '# pnpm 9/10: onlyBuiltDependencies list (kept for older pnpm compat)',
      'onlyBuiltDependencies:',
      allowed.map(p => `  - "${p}"`).join('\n'),
      '',
    ].join('\n');
    await fs.writeFile(workspaceFile, content);
  }
}

/**
 * Packages that need to run postinstall/build scripts under pnpm.
 *
 * Discovery process: scaffold each template combination with --no-install,
 * run `pnpm install`, and collect ERR_PNPM_IGNORED_BUILDS output.
 *
 *   All templates          → sharp, unrs-resolver, esbuild
 *   Prisma templates       → @prisma/engines, prisma
 *   NestJS templates       → @nestjs/core, @scarf/scarf (NestJS telemetry), @swc/core (decorator
 *                            metadata for the backend tests)
 */
export function buildAllowList(config: ProjectConfig): string[] {
  const list = ['sharp', 'unrs-resolver', 'esbuild'];

  if (config.stack?.orm === 'prisma') {
    list.push('@prisma/engines', 'prisma');
  }

  if (config.stack?.backend === 'nest.js') {
    list.push('@nestjs/core', '@scarf/scarf', '@swc/core');
  }

  return list;
}

// Only text files with these extensions are processed
const TEXT_EXTENSIONS = ['.md', '.json', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.env', '.example', '.yml', '.yaml', '.html', '.css'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist']);

async function walkFiles(dir: string, visit: (file: string) => Promise<void>): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkFiles(fullPath, visit);
    } else if (entry.isFile()) {
      await visit(fullPath);
    }
  }
}

/**
 * Replace placeholders in text files. Custom templates only get {{PROJECT_NAME}}.
 */
async function replacePlaceholders(
  targetDir: string,
  config: ProjectConfig,
  custom: boolean,
): Promise<void> {
  const placeholders: Record<string, string> = { '{{PROJECT_NAME}}': config.name };

  if (!custom) {
    const stack = config.stack;
    Object.assign(placeholders, {
      '{{PACKAGE_MANAGER}}': config.packageManager,
      // Scoped package names use 'my-app' as safe placeholder ({{}} is invalid in npm names)
      '@my-app/': `@${config.name}/`,
      '"name": "my-app"': `"name": "${config.name}"`,
    });
    if (stack) {
      Object.assign(placeholders, {
        '{{MONOREPO_FRAMEWORK}}': stack.monorepo,
        '{{FRONTEND_FRAMEWORK}}': stack.frontend,
        '{{BACKEND_FRAMEWORK}}':  stack.backend,
        '{{DATABASE}}':           stack.database,
        '{{ORM}}':                stack.orm,
      });
    }
  }

  await walkFiles(targetDir, async (filePath) => {
    const name = path.basename(filePath);
    if (!TEXT_EXTENSIONS.some(ext => name.endsWith(ext)) && !name.startsWith('.env')) return;

    let content: string;
    try {
      content = await fs.readFile(filePath, 'utf-8');
    } catch {
      return; // unreadable: leave as is
    }

    let modified = false;
    for (const [placeholder, value] of Object.entries(placeholders)) {
      if (content.includes(placeholder)) {
        content = content.split(placeholder).join(value);
        modified = true;
      }
    }
    if (modified) await fs.writeFile(filePath, content);
  });
}

async function removeFiles(targetDir: string, relativePaths: string[]): Promise<void> {
  for (const relative of relativePaths) {
    await fs.rm(path.join(targetDir, relative), { force: true });
  }
}

const DOCKER_FILES = [
  'Dockerfile',
  'docker-compose.yml',
  'docker-compose.yaml',
  'compose.yml',
  'compose.yaml',
  '.dockerignore',
  'apps/backend/Dockerfile',
  'apps/backend/.dockerignore',
  'apps/frontend/Dockerfile',
  'apps/frontend/.dockerignore',
];

const ESLINT_FILES = [
  'eslint.config.mjs',
  'eslint.config.js',
  '.eslintrc.json',
  '.eslintrc.js',
  'apps/frontend/eslint.config.mjs',
  'apps/frontend/eslint.config.js',
  'apps/frontend/.eslintrc.json',
  'apps/backend/eslint.config.mjs',
  'apps/backend/eslint.config.js',
  'apps/backend/.eslintrc.json',
];

const PRETTIER_FILES = [
  '.prettierrc',
  '.prettierrc.json',
  '.prettierignore',
  'apps/frontend/.prettierrc',
  'apps/backend/.prettierrc',
];

/**
 * --no-docker, --no-eslint, --no-prettier.
 */
async function applyToggles(targetDir: string, config: ProjectConfig): Promise<void> {
  if (!config.docker) {
    await removeFiles(targetDir, DOCKER_FILES);
  }

  if (!config.eslint) {
    await removeFiles(targetDir, ESLINT_FILES);
    for (const file of await projectPackageFiles(targetDir)) {
      const pkg = await readJson<PackageJson>(file);
      if (!pkg?.scripts) continue;
      delete pkg.scripts.lint;
      delete pkg.scripts['lint:fix'];
      await writeJson(file, pkg);
    }
    const turboFile = path.join(targetDir, 'turbo.json');
    const turbo = await readJson<{ tasks?: Record<string, unknown> }>(turboFile);
    if (turbo?.tasks && 'lint' in turbo.tasks) {
      delete turbo.tasks.lint;
      await writeJson(turboFile, turbo);
    }
  }

  if (!config.prettier) {
    await removeFiles(targetDir, PRETTIER_FILES);
    for (const file of await projectPackageFiles(targetDir)) {
      const pkg = await readJson<PackageJson>(file);
      if (!pkg) continue;
      let changed = false;
      if (pkg.scripts && 'format' in pkg.scripts) {
        delete pkg.scripts.format;
        changed = true;
      }
      if (pkg.devDependencies && 'prettier' in pkg.devDependencies) {
        delete pkg.devDependencies.prettier;
        changed = true;
      }
      if (changed) await writeJson(file, pkg);
    }
  }
}

// ─── CI workflow generator ────────────────────────────────────────────────────

async function generateCiWorkflow(targetDir: string, config: ProjectConfig): Promise<void> {
  const workflowDir = path.join(targetDir, '.github', 'workflows');
  await fs.mkdir(workflowDir, { recursive: true });

  const pm = config.packageManager;
  const installCmd = pm === 'npm' ? 'npm ci' : pm === 'yarn' ? 'yarn install --frozen-lockfile' : 'pnpm install --frozen-lockfile';

  // setup-node's pnpm cache needs pnpm on the PATH first; the version comes
  // from the packageManager field in package.json
  const pnpmSetup = pm === 'pnpm' ? `
      - name: Set up pnpm
        uses: pnpm/action-setup@v4
` : '';

  const lintStep = config.eslint ? `
      - name: Lint
        run: ${pm} run lint
` : '';

  const workflow = `name: CI

on:
  push:
    branches: [main, master]
  pull_request:
    branches: [main, master]

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4
${pnpmSetup}
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: '${pm}'

      - name: Install dependencies
        run: ${installCmd}
${lintStep}
      - name: Build
        run: ${pm} run build
`;

  await fs.writeFile(path.join(workflowDir, 'ci.yml'), workflow);
}

/**
 * Rewrite "@repo/*": "*" → "@repo/*": "workspace:*" in every package.json.
 *
 * pnpm requires the explicit "workspace:*" protocol — without it pnpm treats
 * the dependency as an npm package and fails with a 404.
 */
async function fixWorkspaceProtocol(targetDir: string): Promise<void> {
  await walkFiles(targetDir, async (file) => {
    if (path.basename(file) !== 'package.json') return;
    const pkg = await readJson<PackageJson>(file);
    if (!pkg) return;

    let changed = false;
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies'] as const) {
      const deps = pkg[field];
      if (!deps) continue;
      for (const [name, version] of Object.entries(deps)) {
        if (name.startsWith('@repo/') && version === '*') {
          deps[name] = 'workspace:*';
          changed = true;
        }
      }
    }
    if (changed) await writeJson(file, pkg);
  });
}

/**
 * Initialize git repository
 */
export async function initializeGit(targetDir: string, config: ProjectConfig): Promise<void> {
  try {
    await run('git', ['init'], { cwd: targetDir });
    await run('git', ['add', '.'], { cwd: targetDir });
    await run('git', ['commit', '-m', `Initial commit: ${config.name}`], { cwd: targetDir });
  } catch (error) {
    Logger.warn(`Git initialization failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Install dependencies
 */
export async function installDependencies(
  targetDir: string,
  packageManager: string
): Promise<void> {
  try {
    await run(packageManager, ['install'], { cwd: targetDir, stdio: 'inherit' });
  } catch (error) {
    throw new Error(`Failed to install dependencies: ${error instanceof Error ? error.message : 'Unknown error'}`, { cause: error });
  }
}
