import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { customizeTemplate, describeCustomizations, type TemplateKind } from '../src/core/template-clone.js';
import { ProjectConfigSchema, type ProjectConfig } from '../src/types/index.js';
import { composeProject } from '../src/core/compose.js';
import { RegistrySchema, partsOf, toTemplates } from '../src/core/template-registry.js';
import { makeTempDir, readRealRegistry, TEMPLATES_DIR } from './helpers.js';

const EXPRESS = 'turborepo-nextjs-express-postgresql-prisma';
const NEST = 'turborepo-nextjs-nestjs-postgresql-prisma';
const PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

const STACKS: Record<string, ProjectConfig['stack']> = {
  [EXPRESS]: { monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma' },
  [NEST]:    { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' },
};

// Official stacks are composed from the parts (templates/templates/ no longer exists).
const OFFICIAL = toTemplates(RegistrySchema.parse(readRealRegistry())).official;
const templateOf = (key: string) => OFFICIAL.find(t => t.key === key)!;

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

async function copyTemplate(key: string): Promise<string> {
  const root = makeTempDir('cfa-customize-');
  dirs.push(root);
  const target = path.join(root, 'demo');
  await composeProject(path.join(TEMPLATES_DIR, 'parts'), partsOf(STACKS[key]!), target);
  return target;
}

function config(key: string, overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  return ProjectConfigSchema.parse({ name: 'demo', stack: STACKS[key], git: false, ...overrides });
}

async function scaffold(key: string, overrides: Partial<ProjectConfig> = {}, kind: TemplateKind = 'official') {
  const dir = await copyTemplate(key);
  await customizeTemplate(dir, config(key, overrides), { kind, template: templateOf(key) });
  return dir;
}

function read(dir: string, rel: string): string {
  return fs.readFileSync(path.join(dir, rel), 'utf-8');
}

function json(dir: string, rel: string) {
  return JSON.parse(read(dir, rel));
}

function allTextFiles(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && !/\.(png|ico|jpg|svg|woff2?)$/.test(e.name))
    .map(e => path.join(e.parentPath, e.name));
}

function templateEnvLine(key: string): string {
  const data = partsOf(STACKS[key]!).data;
  const env = fs.readFileSync(path.join(TEMPLATES_DIR, 'parts', 'data', data, 'files/apps/backend/.env.example'), 'utf-8');
  return env.split('\n').find(l => l.startsWith('DATABASE_URL='))!;
}

describe('customizeTemplate (official)', () => {
  it('sets package names and replaces every placeholder', async () => {
    const dir = await scaffold(EXPRESS);
    expect(json(dir, 'package.json').name).toBe('demo');
    expect(json(dir, 'package.json').packageManager).toMatch(/^npm@/);
    expect(json(dir, 'apps/frontend/package.json').name).toBe('demo-frontend');
    expect(json(dir, 'apps/backend/package.json').name).toBe('demo-backend');
    for (const file of allTextFiles(dir)) {
      expect(fs.readFileSync(file, 'utf-8'), file).not.toMatch(PLACEHOLDER);
    }
    expect(read(dir, 'README.md').startsWith('# demo')).toBe(true);
  });

  it('keeps the template DATABASE_URL (only the project name is filled in)', async () => {
    const dir = await scaffold(EXPRESS);
    const line = read(dir, 'apps/backend/.env.example').split('\n').find(l => l.startsWith('DATABASE_URL='));
    expect(line).toBe(templateEnvLine(EXPRESS).replace('{{PROJECT_NAME}}', 'demo'));
    expect(line).toBe('DATABASE_URL="postgresql://postgres:postgres@localhost:5432/demo?schema=public"');
  });

  it('no longer adds a tech-stack table to the README', async () => {
    const dir = await scaffold(EXPRESS);
    expect(read(dir, 'README.md')).not.toMatch(/\| Styling|\| API style|\| Turbopack/);
  });

  it('--no-eslint removes configs, lint scripts and the turbo lint task', async () => {
    const dir = await scaffold(EXPRESS, { eslint: false });
    expect(fs.existsSync(path.join(dir, 'apps/frontend/eslint.config.mjs'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'apps/backend/eslint.config.mjs'))).toBe(false);
    for (const rel of ['package.json', 'apps/frontend/package.json', 'apps/backend/package.json']) {
      expect(json(dir, rel).scripts.lint, rel).toBeUndefined();
    }
    expect(json(dir, 'turbo.json').tasks.lint).toBeUndefined();
    expect(json(dir, 'turbo.json').tasks.build).toBeDefined();
  });

  it('--no-prettier removes the format script and prettier devDependencies', async () => {
    const dir = await scaffold(EXPRESS, { prettier: false });
    expect(json(dir, 'package.json').scripts.format).toBeUndefined();
    for (const rel of ['package.json', 'apps/frontend/package.json', 'apps/backend/package.json']) {
      expect(json(dir, rel).devDependencies?.prettier, rel).toBeUndefined();
    }
  });

  it('keeps ESLint and Prettier by default', async () => {
    const dir = await scaffold(EXPRESS);
    expect(json(dir, 'package.json').scripts.lint).toBe('turbo run lint');
    expect(json(dir, 'package.json').scripts.format).toBeDefined();
    expect(json(dir, 'turbo.json').tasks.lint).toBeDefined();
  });

  it('--no-docker removes Docker files', async () => {
    const dir = await scaffold(EXPRESS, { docker: false });
    expect(fs.existsSync(path.join(dir, 'docker-compose.yml'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'apps/backend/Dockerfile'))).toBe(false);
    expect(fs.existsSync(path.join(dir, 'apps/frontend/Dockerfile'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '.dockerignore'))).toBe(false);
  });

  it('keeps the Docker files by default', async () => {
    const dir = await scaffold(EXPRESS);
    for (const rel of ['docker-compose.yml', 'apps/backend/Dockerfile', 'apps/frontend/Dockerfile', '.dockerignore']) {
      expect(fs.existsSync(path.join(dir, rel)), rel).toBe(true);
    }
  });

  it('pnpm: workspace:* protocol, workspace file and build allow-list', async () => {
    const dir = await scaffold(EXPRESS, { packageManager: 'pnpm' });
    expect(json(dir, 'apps/frontend/package.json').devDependencies['@repo/eslint-config']).toBe('workspace:*');
    expect(json(dir, 'apps/backend/package.json').devDependencies['@repo/typescript-config']).toBe('workspace:*');
    expect(json(dir, 'package.json').pnpm.onlyBuiltDependencies).toContain('prisma');
    expect(read(dir, 'pnpm-workspace.yaml')).toContain('"apps/*"');
  });

  it('pnpm: NestJS projects approve the install script of @swc/core, which pnpm 10+ would block', async () => {
    const dir = await scaffold(NEST, { packageManager: 'pnpm' });
    expect(json(dir, 'package.json').pnpm.onlyBuiltDependencies).toContain('@swc/core');
    expect(read(dir, 'pnpm-workspace.yaml')).toContain('@swc/core');
  });
  it('CI for pnpm sets up pnpm before Node 22', async () => {
    const dir = await scaffold(EXPRESS, { packageManager: 'pnpm', ci: true });
    const ci = read(dir, '.github/workflows/ci.yml');
    expect(ci.indexOf('pnpm/action-setup@v4')).toBeGreaterThan(-1);
    expect(ci.indexOf('pnpm/action-setup@v4')).toBeLessThan(ci.indexOf('actions/setup-node'));
    expect(ci).toContain("node-version: '22'");
    expect(ci).toContain('pnpm install --frozen-lockfile');
    expect(ci).toContain('pnpm run lint');
  });

  it('CI for npm has no pnpm setup and skips lint with --no-eslint', async () => {
    const dir = await scaffold(EXPRESS, { ci: true, eslint: false });
    const ci = read(dir, '.github/workflows/ci.yml');
    expect(ci).not.toContain('pnpm/action-setup');
    expect(ci).not.toContain('run lint');
    expect(ci).toContain('npm ci');
  });
});

describe('customizeTemplate (custom)', () => {
  it('only sets the root name, packageManager and {{PROJECT_NAME}}', async () => {
    const dir = await copyTemplate(EXPRESS);
    fs.writeFileSync(path.join(dir, 'NOTES.md'), 'Stack: {{FRONTEND_FRAMEWORK}} for {{PROJECT_NAME}}\n');
    await customizeTemplate(dir, config(EXPRESS, { stack: undefined, eslint: false, docker: false }), { kind: 'custom' });

    expect(json(dir, 'package.json').name).toBe('demo');
    expect(json(dir, 'package.json').packageManager).toMatch(/^npm@/);
    expect(read(dir, 'NOTES.md')).toBe('Stack: {{FRONTEND_FRAMEWORK}} for demo\n');
    // app packages and toggles untouched
    expect(json(dir, 'apps/frontend/package.json').name).toBe('frontend');
    expect(json(dir, 'apps/backend/package.json').name).toBe('backend');
    expect(fs.existsSync(path.join(dir, 'docker-compose.yml'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'apps/backend/eslint.config.mjs'))).toBe(true);
    const line = read(dir, 'apps/backend/.env.example').split('\n').find(l => l.startsWith('DATABASE_URL='));
    expect(line).toBe(templateEnvLine(EXPRESS).replace('{{PROJECT_NAME}}', 'demo'));
  });

  it('does not add auth even if requested', async () => {
    const dir = await copyTemplate(EXPRESS);
    await customizeTemplate(dir, config(EXPRESS, { stack: undefined, auth: 'jwt' }), { kind: 'custom' });
    expect(fs.existsSync(path.join(dir, 'apps/backend/src/auth/credentials.ts'))).toBe(false);
  });
});


describe('describeCustomizations', () => {
  it('lists the actions for --dry-run', () => {
    const actions = describeCustomizations(config(EXPRESS, { packageManager: 'pnpm', eslint: false, docker: false, ci: true, auth: 'jwt' }), 'official');
    const text = actions.join('\n');
    expect(text).toContain('demo-frontend');
    expect(text).toContain('workspace:*');
    expect(text).toContain('Remove Docker files');
    expect(text).toContain('Remove ESLint');
    expect(text).toContain('.github/workflows/ci.yml');
    expect(text).toContain('Add JWT auth (auth part)');
    expect(text).toContain('JWT_SECRET, AUTH_USER_EMAIL, AUTH_USER_PASSWORD_HASH');
    expect(text).toContain('auth:hash-password');
  });

  it('omits template-specific actions for custom templates', () => {
    const text = describeCustomizations(config(EXPRESS, { stack: undefined, eslint: false, auth: 'jwt' }), 'custom').join('\n');
    expect(text).not.toContain('ESLint');
    expect(text).not.toContain('JWT');
    expect(text).not.toContain('-frontend');
  });
});
