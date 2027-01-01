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
  // TERM pins Unicode symbols: on Windows (CI windows job) the theme falls back to ASCII without it.
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, USERPROFILE: home, NO_COLOR: '1', TERM: 'xterm-256color' };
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
    { backend: 'nest.js',  args: ['--frontend', 'next.js', '--backend', 'nest.js', '--database', 'postgresql', '--orm', 'prisma'], files: ['src/main.ts', 'src/users/users.tokens.ts', 'nest-cli.json', 'prisma/schema.prisma'] },
    { backend: 'express',  args: ['--frontend', 'react', '--backend', 'express', '--database', 'mongodb'], files: ['src/index.ts', 'src/routes/users.ts'] },
    { backend: 'fastify',  args: ['--frontend', 'next.js', '--backend', 'fastify', '--database', 'postgresql', '--orm', 'prisma'], files: ['src/index.ts', 'src/routes/users.ts', 'test/users.test.ts'] },
    { backend: 'hono',     args: ['--frontend', 'next.js', '--backend', 'hono', '--database', 'postgresql', '--orm', 'drizzle'], files: ['src/index.ts', 'src/routes/users.ts', 'test/users.test.ts'] },
  ];

  it.each(cases)('scaffolds an official $backend template', ({ args, files }) => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', ...args, ...LOCAL]);
    expect(res.code, res.output).toBe(0);

    const root = path.join(cwd, 'demo');
    expect(readJson(path.join(root, 'package.json')).name).toBe('demo');
    expect(readJson(path.join(root, 'apps/frontend/package.json')).name).toBe('demo-frontend');
    expect(readJson(path.join(root, 'apps/backend/package.json')).name).toBe('demo-backend');
    for (const file of ['src/data/index.ts', 'src/users/user.repository.ts', 'test/support/in-memory-user-repository.ts', ...files]) {
      expect(fs.existsSync(path.join(root, 'apps/backend', file)), file).toBe(true);
    }
    expect(fs.existsSync(path.join(root, 'apps/backend/src/db'))).toBe(false);
    expect(filesWithPlaceholders(root)).toEqual([]);
    expect(fs.existsSync(path.join(root, '.git'))).toBe(false);
    expect(res.stdout).toContain('✓ Template copied from local templates');
    expect(res.stdout).toContain('demo is ready');
    expect(res.stdout).toContain('Next steps');
  });

  it('--dry-run exits 0 and writes nothing', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'vue', '--backend', 'express', '--database', 'postgresql', '--orm', 'prisma', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stdout).toContain('Dry run');
    expect(res.stdout).toContain('turborepo-vue-express-postgresql-prisma');
    expect(res.stdout).toContain('Would create  demo/');
    expect(res.stdout.trimEnd().split('\n').at(-1)).toBe('Nothing was written.');
    expect(fs.readdirSync(cwd)).toEqual([]);
    expect(fs.existsSync(path.join(home, '.create-fs-app', 'cache'))).toBe(false);
  });

  it('exits 1 for an unavailable combination and names the available values', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'vue', '--backend', 'nest.js', '--database', 'mongodb', '--orm', 'prisma', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('✗ No template for Vue + NestJS + MongoDB + Prisma\n  Vue + NestJS + MongoDB works with: mongoose\n  Try: --orm mongoose');
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('exits 1 with the missing-options message when not in a terminal', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('✗ Missing required options: --backend, --database, --orm\n  No terminal to ask in.');
    expect(res.stderr).toMatch(/--backend\s+nest\.js, express, hono, fastify/);
    expect(res.stderr).toContain('Try: --backend nest.js --database postgresql --orm prisma');
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('--yes fills in defaults', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--yes', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stdout).toContain('turborepo-nextjs-nestjs-postgresql-prisma');
  });

  it.each([
    { backend: 'nest.js', args: ['--database', 'postgresql', '--orm', 'prisma'], file: 'src/auth/auth.module.ts' },
    { backend: 'express', args: ['--database', 'sqlite'], file: 'src/auth/index.ts' },
    { backend: 'fastify', args: ['--database', 'postgresql', '--orm', 'prisma'], file: 'src/auth/index.ts' },
    { backend: 'hono', args: ['--database', 'postgresql', '--orm', 'drizzle'], file: 'src/auth/index.ts' },
  ])('--auth jwt composes the auth part for $backend', ({ backend: name, args, file }) => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', name, ...args, '--auth', 'jwt', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    const backend = path.join(cwd, 'demo', 'apps', 'backend');
    for (const f of ['src/auth/credentials.ts', 'scripts/hash-password.mjs', file, 'test/auth.test.ts']) {
      expect(fs.existsSync(path.join(backend, f)), f).toBe(true);
    }
    expect(fs.readFileSync(path.join(backend, file), 'utf-8')).toContain('JWT');
    expect(fs.readFileSync(path.join(backend, '.env.example'), 'utf-8')).toMatch(/^JWT_SECRET=$/m);
    expect(readJson(path.join(backend, 'package.json')).scripts['auth:hash-password']).toBe('node scripts/hash-password.mjs');
    expect(fs.readFileSync(path.join(cwd, 'demo', 'README.md'), 'utf-8')).toContain('## Authentication');
    expect(filesWithPlaceholders(path.join(cwd, 'demo'))).toEqual([]);
  });
  it('--auth jwt --dry-run lists the auth part and its files', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', '--database', 'postgresql', '--orm', 'drizzle', '--auth', 'jwt', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stdout).toContain('Add JWT auth (auth part)');
    expect(res.stdout).toMatch(/apps\/backend\/\s+2 files/);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });
  it('warns about a removed flag and continues', () => {
    const cwd = workDir();
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', '--database', 'sqlite', '--styling', 'css', '--dry-run', ...LOCAL]);
    expect(res.code, res.output).toBe(0);
    expect(res.stderr).toContain('Warning: --styling is not available in v3 (all templates use Tailwind CSS); ignoring it.');
  });

  it('refuses an existing directory', () => {
    const cwd = workDir();
    fs.mkdirSync(path.join(cwd, 'demo'));
    const res = cli(cwd, ['demo', '--frontend', 'next.js', '--backend', 'hono', ...LOCAL]);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain('✗ Directory "demo" already exists');
    expect(res.stderr).toContain('Try: create-fs-app demo-2');
  });
});

describe('--help (built CLI)', () => {
  it('prints the grouped sections and three examples, exit 0, nothing on stderr', () => {
    const res = cli(workDir(), ['--help']);
    expect(res.code).toBe(0);
    expect(res.stderr).toBe('');
    for (const heading of ['Stack', 'Output', 'Templates', 'Commands', 'Examples']) {
      expect(res.stdout.split('\n')).toContain(heading);
    }
    const examples = res.stdout.split('\n').filter(line => line.startsWith('  npx create-fs-app '));
    expect(examples).toHaveLength(3);
    for (const line of res.stdout.split('\n')) expect(line.length, line).toBeLessThanOrEqual(80);
  });

  it('examples 2 and 3 run with --local-templates --no-git --dry-run', () => {
    const res = cli(workDir(), ['--help']);
    const examples = res.stdout.split('\n')
      .filter(line => line.startsWith('  npx create-fs-app '))
      .map(line => line.trim().split(/\s+/).slice(2));
    expect(examples).toHaveLength(3);
    for (const args of examples.slice(1)) {
      const cwd = workDir();
      const run = cli(cwd, [...args, ...LOCAL, '--dry-run']);
      expect(run.code, [...args, run.output].join('\n')).toBe(0);
      expect(run.stdout).toContain('Nothing was written.');
      expect(fs.existsSync(path.join(cwd, args[0]!))).toBe(false);
    }
  });
});
