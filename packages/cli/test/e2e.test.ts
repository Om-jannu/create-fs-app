/**
 * Fast end-to-end tests: spawn the built CLI (dist/index.js) against the
 * local templates, without installing dependencies. Run `pnpm run build`
 * first (turbo's test task depends on build).
 *
 * spawnSync with piped stdio means stdin/stdout are not TTYs, so the CLI
 * never prompts. HOME points at a temp dir so the cache and presets of the
 * real home are never touched.
 */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const CLI = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const PLACEHOLDER = /\{\{[A-Z_]+\}\}/;
const BINARY = /\.(png|ico|jpg|jpeg|gif|webp|svg|woff2?|ttf|eot|db)$/i;

let home: string;
const dirs: string[] = [];

beforeAll(() => {
  expect(fs.existsSync(CLI), `${CLI} is missing: run "pnpm run build" first`).toBe(true);
  home = makeTempDir('cfa-e2e-home-');
});

afterAll(() => {
  for (const dir of [home, ...dirs]) fs.rmSync(dir, { recursive: true, force: true });
});

function workDir(): string {
  const dir = makeTempDir('cfa-e2e-');
  dirs.push(dir);
  return dir;
}

function cli(cwd: string, args: string[]) {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, NO_COLOR: '1' };
  delete env.CFA_TEMPLATES_REF;
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf-8', stdio: 'pipe' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
}

const LOCAL = ['--local-templates', TEMPLATES_DIR, '--no-git'];

function readJson(file: string) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function filesWithPlaceholders(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && !BINARY.test(e.name))
    .map(e => path.join(e.parentPath, e.name))
    .filter(file => PLACEHOLDER.test(fs.readFileSync(file, 'utf-8')));
}

describe('create (built CLI, --local-templates)', () => {
  const cases = [
    { backend: 'nest.js',  args: ['--frontend', 'next.js', '--backend', 'nest.js', '--database', 'postgresql'] },
    { backend: 'express',  args: ['--frontend', 'react', '--backend', 'express', '--database', 'mongodb'] },
    { backend: 'fastify',  args: ['--frontend', 'next.js', '--backend', 'fastify'] },
    { backend: 'hono',     args: ['--frontend', 'next.js', '--backend', 'hono'] },
  ];

  it.each(cases)('scaffolds an official $backend template', ({ args }) => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', ...args, ...LOCAL]);
    expect(res.code, res.output).toBe(0);

    const root = path.join(cwd, 'demo');
    expect(readJson(path.join(root, 'package.json')).name).toBe('demo');
    expect(readJson(path.join(root, 'apps/frontend/package.json')).name).toBe('demo-frontend');
    expect(readJson(path.join(root, 'apps/backend/package.json')).name).toBe('demo-backend');
    expect(filesWithPlaceholders(root)).toEqual([]);
    expect(fs.existsSync(path.join(root, '.git'))).toBe(false);
    expect(res.stdout).toContain('demo is ready');
  });

  it('--dry-run exits 0 and writes nothing', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'vue', '--backend', 'express', '--database', 'postgresql', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stdout).toContain('Dry run');
    expect(res.stdout).toContain('turborepo-vue-express-postgresql-prisma');
    expect(fs.readdirSync(cwd)).toEqual([]);
    expect(fs.existsSync(path.join(home, '.create-fs-app', 'cache'))).toBe(false);
  });

  it('exits 1 for an unavailable combination and names the available values', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'vue', '--backend', 'nest.js', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('--backend nest.js is not available with --frontend vue. Available: express');
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('exits 1 with the missing-options message when not in a terminal', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain(
      'Missing required options: --backend, --database, --orm. Pass them, add --yes for defaults, or run in an interactive terminal.',
    );
    expect(res.stderr).toMatch(/--backend\s+nest\.js, express, hono, fastify/);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('--yes fills in defaults', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--yes', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stdout).toContain('turborepo-nextjs-nestjs-postgresql-prisma');
  });

  it.each([
    { backend: 'nest.js', args: ['--frontend', 'next.js', '--backend', 'nest.js', '--database', 'postgresql'], files: ['src/auth/auth.module.ts', 'src/auth/jwt-auth.guard.ts'] },
    { backend: 'express', args: ['--frontend', 'next.js', '--backend', 'express', '--database', 'sqlite'], files: ['src/auth/jwt.ts', 'src/routes/auth.ts'] },
  ])('--auth jwt writes the $backend auth files', ({ args, files }) => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', ...args, '--auth', 'jwt', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    const backend = path.join(cwd, 'demo', 'apps', 'backend');
    for (const file of ['src/auth/credentials.ts', 'scripts/hash-password.mjs', ...files]) {
      expect(fs.existsSync(path.join(backend, file)), file).toBe(true);
    }
    expect(fs.readFileSync(path.join(backend, '.env.example'), 'utf-8')).toMatch(/^JWT_SECRET=$/m);
  });

  it('--auth jwt exits 1 for a backend without JWT support', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', '--auth', 'jwt', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('--auth jwt is available for: nest.js, express');
  });

  it('warns about a removed flag and continues', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', '--styling', 'css', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stderr).toContain('Warning: --styling is not available in v3 (all templates use Tailwind CSS); ignoring it.');
  });

  it('refuses an existing directory', () => {
    const cwd = workDir();
    fs.mkdirSync(path.join(cwd, 'demo'));
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('already exists');
  });
});
