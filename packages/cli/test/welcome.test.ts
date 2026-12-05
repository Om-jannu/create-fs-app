import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { customizeTemplate, describeCustomizations, plannedFileChanges } from '../src/core/template-clone.js';
import { FALLBACK_REGISTRY, createCustomTemplate, toTemplates, type RegisteredTemplate } from '../src/core/template-registry.js';
import { buildWelcomeStack, supportsWelcome, welcomeEntry } from '../src/core/welcome.js';
import { ProjectConfigSchema, type ProjectConfig } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const OFFICIAL = toTemplates(FALLBACK_REGISTRY).official;
const byKey = (key: string): RegisteredTemplate => OFFICIAL.find(t => t.key === key)!;
const NEST_PG = byKey('turborepo-nextjs-nestjs-postgresql-prisma');
const NEST_MONGO = byKey('turborepo-react-nestjs-mongodb-mongoose');
const VUE = byKey('turborepo-vue-express-postgresql-prisma');
const SQLITE = byKey('turborepo-nextjs-express-sqlite-drizzle');

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function config(template: RegisteredTemplate, overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  return ProjectConfigSchema.parse({ name: 'demo', stack: template.stack, git: false, ...overrides });
}

async function scaffold(template: RegisteredTemplate, overrides: Partial<ProjectConfig> = {}): Promise<string> {
  const root = makeTempDir('cfa-welcome-');
  dirs.push(root);
  const dir = path.join(root, 'demo');
  fs.cpSync(path.join(TEMPLATES_DIR, 'templates', template.key), dir, {
    recursive: true,
    filter: src => !src.includes(`${path.sep}node_modules`),
  });
  await customizeTemplate(dir, config(template, overrides), { kind: 'official', template });
  return dir;
}

const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8');
/** stack.ts is `export const stack = <JSON>;` */
const stackOf = (dir: string) => JSON.parse(read(dir, 'apps/frontend/src/cfa-welcome/stack.ts').replace(/^[\s\S]*?export const stack = /, '').replace(/;\s*$/, ''));

describe('welcome page', () => {
  it('every official template supports it', () => {
    expect(OFFICIAL.filter(t => !supportsWelcome(t)).map(t => t.key)).toEqual([]);
  });

  it('is not offered for custom templates', () => {
    expect(supportsWelcome(createCustomTemplate('https://github.com/a/b'))).toBe(false);
  });

  it.each(OFFICIAL.map(t => [t.key, t] as const))('%s: copies the element and replaces the start page and its test', async (_key, template) => {
    const dir = await scaffold(template);
    const folder = 'apps/frontend/src/cfa-welcome';
    for (const file of ['cfa-welcome.js', 'cfa-welcome-display.woff2', 'OFL-BarlowCondensed.txt', 'cfa-welcome.d.ts', 'stack.ts']) {
      expect(fs.existsSync(path.join(dir, folder, file)), file).toBe(true);
    }
    expect(read(dir, `${folder}/cfa-welcome.js`)).toMatch(/^\/\*[^\n]*\*\/\n\/\* eslint-disable \*\//);
    const entry = welcomeEntry(template)!;
    const page = read(dir, entry);
    expect(page).toContain('cfa-welcome/cfa-welcome.js');
    expect(page).toMatch(/<cfa-welcome|<CfaWelcome/);
    // No JSX augmentation: with yarn the build can see a second copy of @types/react
    expect(read(dir, 'apps/frontend/src/cfa-welcome/cfa-welcome.d.ts')).not.toContain('react');
    expect(page).not.toContain('/ dev');
    const stack = stackOf(dir);
    expect(stack).toMatchObject({ name: 'demo', entry, packageManager: 'npm', auth: null, docker: template.supports.docker });
    expect(stack.backend.routes.length).toBeGreaterThan(0);
    expect(stack.backend.port).toBe(template.layers!.backend.port);
  });

  it('writes the setup command for the chosen package manager', () => {
    const stack = buildWelcomeStack(config(NEST_PG, { packageManager: 'pnpm' }), NEST_PG);
    expect(stack).toMatchObject({
      packageManager: 'pnpm',
      node: '20.19+',
      backend: { name: 'NestJS', docs: '/api', health: '/health', probe: '/users' },
      orm: { schema: 'apps/backend/prisma/schema.prisma', setup: 'cd apps/backend && pnpm run prisma:migrate && cd ../..' },
      database: { kind: 'postgresql', service: 'postgres', env: 'DATABASE_URL', port: 5432 },
    });
    expect(JSON.stringify(stack)).not.toContain('"package"');
  });

  it('lists the JWT routes with --auth jwt', () => {
    const stack = buildWelcomeStack(config(NEST_PG, { auth: 'jwt' }), NEST_PG) as { auth: string; backend: { routes: string[][] } };
    expect(stack.auth).toBe('jwt');
    expect(stack.backend.routes).toContainEqual(['POST', '/auth/login', '5 per 15 min']);
    expect(stack.backend.routes).toContainEqual(['GET', '/auth/me', 'needs token']);
  });

  it('marks NestJS + MongoDB as waiting for the database, and SQLite as a file without Docker', () => {
    expect(buildWelcomeStack(config(NEST_MONGO), NEST_MONGO)).toMatchObject({
      database: { kind: 'mongodb', service: 'mongo', env: 'MONGODB_URI', blocksStart: true },
      orm: { setup: null },
    });
    expect(buildWelcomeStack(config(SQLITE), SQLITE)).toMatchObject({
      docker: false,
      database: { kind: 'sqlite', file: 'apps/backend/dev.db' },
      orm: { setup: null },
      backend: { docs: null },
    });
  });

  it('--no-docker turns the docker commands off', () => {
    expect(buildWelcomeStack(config(NEST_PG, { docker: false }), NEST_PG)).toMatchObject({ docker: false });
  });

  it('Vue: registers <cfa-welcome> as a custom element in vite.config.ts and vitest.config.ts', async () => {
    const dir = await scaffold(VUE);
    for (const file of ['vite.config.ts', 'vitest.config.ts']) {
      expect(read(dir, `apps/frontend/${file}`)).toContain("isCustomElement: (tag) => tag === 'cfa-welcome'");
    }
  });

  it('React: ESLint ignores the generated module', async () => {
    const dir = await scaffold(NEST_MONGO);
    expect(read(dir, 'apps/frontend/eslint.config.js')).toContain("ignores: ['dist', 'src/cfa-welcome/cfa-welcome.js']");
  });

  it('--no-welcome keeps the template start page with the project name', async () => {
    const dir = await scaffold(NEST_PG, { welcome: false });
    expect(fs.existsSync(path.join(dir, 'apps/frontend/src/cfa-welcome'))).toBe(false);
    const page = read(dir, 'apps/frontend/src/app/page.tsx');
    expect(page).not.toContain('cfa-welcome');
    expect(page).toContain('demo <span>/ dev</span>');
  });

  it('shows up in --dry-run', () => {
    const cfg = config(NEST_PG);
    expect(describeCustomizations(cfg, 'official', NEST_PG).join('\n')).toContain('welcome page');
    expect(plannedFileChanges(cfg, 'official', NEST_PG).added).toContain('apps/frontend/src/cfa-welcome/stack.ts');
    expect(plannedFileChanges({ ...cfg, welcome: false }, 'official', NEST_PG).added).toEqual([]);
  });
});
