import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { customizeTemplate, describeCustomizations, type TemplateKind } from '../src/core/template-clone.js';
import { ProjectConfigSchema, type ProjectConfig } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const EXPRESS = 'turborepo-nextjs-express-postgresql-prisma';
const NEST = 'turborepo-nextjs-nestjs-postgresql-prisma';
const PLACEHOLDER = /\{\{[A-Z_]+\}\}/;

const STACKS: Record<string, ProjectConfig['stack']> = {
  [EXPRESS]: { monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma' },
  [NEST]:    { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' },
};

const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function copyTemplate(key: string): string {
  const root = makeTempDir('cfa-customize-');
  dirs.push(root);
  const target = path.join(root, 'demo');
  fs.cpSync(path.join(TEMPLATES_DIR, 'templates', key), target, {
    recursive: true,
    filter: src => !src.includes(`${path.sep}node_modules`),
  });
  return target;
}

function config(key: string, overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  return ProjectConfigSchema.parse({ name: 'demo', stack: STACKS[key], git: false, ...overrides });
}

async function scaffold(key: string, overrides: Partial<ProjectConfig> = {}, kind: TemplateKind = 'official') {
  const dir = copyTemplate(key);
  await customizeTemplate(dir, config(key, overrides), { kind });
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
  const env = fs.readFileSync(path.join(TEMPLATES_DIR, 'templates', key, 'apps/backend/.env.example'), 'utf-8');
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
    const dir = copyTemplate(EXPRESS);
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
    const dir = copyTemplate(EXPRESS);
    await customizeTemplate(dir, config(EXPRESS, { stack: undefined, auth: 'jwt' }), { kind: 'custom' });
    expect(fs.existsSync(path.join(dir, 'apps/backend/src/auth'))).toBe(false);
  });
});

function noChangeMe(dir: string): void {
  for (const file of allTextFiles(dir)) {
    expect(fs.readFileSync(file, 'utf-8'), file).not.toContain('change-me');
  }
}

describe('JWT auth', () => {
  it('Express: files, dependencies, wiring and env', async () => {
    const dir = await scaffold(EXPRESS, { auth: 'jwt' });
    for (const rel of ['src/auth/credentials.ts', 'src/auth/jwt.ts', 'src/routes/auth.ts', 'scripts/hash-password.mjs']) {
      expect(fs.existsSync(path.join(dir, 'apps/backend', rel)), rel).toBe(true);
    }
    const pkg = json(dir, 'apps/backend/package.json');
    expect(pkg.dependencies.jsonwebtoken).toBe('^9.0.2');
    expect(pkg.devDependencies['@types/jsonwebtoken']).toBe('^9.0.7');
    expect(pkg.scripts['auth:hash-password']).toBe('node scripts/hash-password.mjs');

    const app = read(dir, 'apps/backend/src/app.ts');
    expect(app).toContain("import { authRouter } from './routes/auth';");
    expect(app.indexOf("app.use('/auth', authRouter);")).toBeGreaterThan(-1);
    expect(app.indexOf("app.use('/auth', authRouter);")).toBeLessThan(app.indexOf('app.use(errorHandler);'));

    const env = read(dir, 'apps/backend/.env.example');
    expect(env).toMatch(/^JWT_SECRET=$/m);
    expect(env).toMatch(/^AUTH_USER_EMAIL=$/m);
    expect(env).toMatch(/^AUTH_USER_PASSWORD_HASH=$/m);
    expect(env).toContain('DATABASE_URL=');

    expect(env).toMatch(/^AUTH_RATE_LIMIT_MAX=5$/m);
    expect(env).toMatch(/^AUTH_RATE_LIMIT_WINDOW_MS=900000$/m);
    expect(pkg.dependencies['express-rate-limit']).toBe('^8.7.5');
    const routes = read(dir, 'apps/backend/src/routes/auth.ts');
    expect(routes).toContain("import { rateLimit } from 'express-rate-limit';");
    expect(routes).toContain("authRouter.post('/login', loginLimiter, async");
    expect(routes).toContain('Number(process.env.AUTH_RATE_LIMIT_MAX) || 5');
    const readme = read(dir, 'README.md');
    expect(readme).toContain('## Authentication');
    expect(readme).toContain('5 attempts per 15 minutes per client IP');
    expect(readme).toContain('`express-rate-limit`');
    expect(readme).not.toContain('has no rate limit');
    expect(read(dir, 'apps/backend/src/auth/jwt.ts')).not.toMatch(/\bany\b/);
    noChangeMe(dir);
  });

  it('NestJS: @nestjs/jwt 12 only, guard, wiring', async () => {
    const dir = await scaffold(NEST, { auth: 'jwt' });
    for (const rel of ['auth.module.ts', 'auth.service.ts', 'auth.controller.ts', 'jwt-auth.guard.ts', 'credentials.ts']) {
      expect(fs.existsSync(path.join(dir, 'apps/backend/src/auth', rel)), rel).toBe(true);
    }
    const pkg = json(dir, 'apps/backend/package.json');
    expect(pkg.dependencies['@nestjs/jwt']).toBe('^12.0.5');
    const allDeps = JSON.stringify({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(allDeps).not.toContain('passport');
    expect(allDeps).not.toContain('^10.');

    const appModule = read(dir, 'apps/backend/src/app.module.ts');
    expect(appModule).toContain("import { AuthModule } from './auth/auth.module';");
    expect(appModule).toMatch(/imports: \[AuthModule, /);
    expect(read(dir, 'apps/backend/src/auth/auth.module.ts')).toContain('secret: getJwtSecret()');
    expect(read(dir, 'apps/backend/.env.example')).toMatch(/^JWT_SECRET=$/m);
    expect(read(dir, 'apps/backend/.env.example')).toMatch(/^AUTH_RATE_LIMIT_MAX=5$/m);
    expect(pkg.dependencies['@nestjs/throttler']).toBe('^6.8.0');
    const controller = read(dir, 'apps/backend/src/auth/auth.controller.ts');
    expect(controller).toContain("import { Throttle } from '@nestjs/throttler';");
    expect(controller).toMatch(/@Post\('login'\)\n {2}@Throttle\(\{\n {4}default: \{\n {6}limit: Number\(process\.env\.AUTH_RATE_LIMIT_MAX\) \|\| 5,/);
    // The template's global ThrottlerGuard applies the login route's @Throttle
    expect(appModule).toContain('{ provide: APP_GUARD, useClass: ThrottlerGuard }');
    const readme = read(dir, 'README.md');
    expect(readme).toContain('5 attempts per 15 minutes per client IP');
    expect(readme).toContain('`@nestjs/throttler`');
    expect(readme).not.toContain('has no rate limit');
    noChangeMe(dir);
  });

  it('verifyCredentials accepts the hashed password and rejects anything else', async () => {
    const dir = await scaffold(EXPRESS, { auth: 'jwt' });
    const hash = execFileSync(process.execPath, [path.join(dir, 'apps/backend/scripts/hash-password.mjs'), '--', 's3cret pass'], { encoding: 'utf-8' }).trim();
    expect(hash).toMatch(/^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);

    // Import a standalone copy: inside the project, vite would look for the template's tsconfig packages
    const standalone = makeTempDir('cfa-credentials-');
    dirs.push(standalone);
    fs.copyFileSync(path.join(dir, 'apps/backend/src/auth/credentials.ts'), path.join(standalone, 'credentials.ts'));
    const mod = await import(path.join(standalone, 'credentials.ts')) as {
      verifyCredentials: (email: string, password: string) => Promise<{ id: string; email: string } | null>;
      getJwtSecret: () => string;
    };
    const saved = { ...process.env };
    try {
      process.env.AUTH_USER_EMAIL = 'Admin@Example.com';
      process.env.AUTH_USER_PASSWORD_HASH = hash;
      expect(await mod.verifyCredentials('admin@example.com', 's3cret pass')).toEqual({ id: 'admin@example.com', email: 'admin@example.com' });
      expect(await mod.verifyCredentials('admin@example.com', 'wrong')).toBeNull();
      expect(await mod.verifyCredentials('other@example.com', 's3cret pass')).toBeNull();
      delete process.env.AUTH_USER_PASSWORD_HASH;
      expect(await mod.verifyCredentials('admin@example.com', 's3cret pass')).toBeNull();

      delete process.env.JWT_SECRET;
      expect(() => mod.getJwtSecret()).toThrow('JWT_SECRET is not set. Add it to apps/backend/.env (e.g. openssl rand -hex 32).');
      process.env.JWT_SECRET = 'x';
      expect(mod.getJwtSecret()).toBe('x');
    } finally {
      process.env = saved;
    }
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
    expect(text).toContain('jsonwebtoken@^9.0.2');
  });

  it('omits template-specific actions for custom templates', () => {
    const text = describeCustomizations(config(EXPRESS, { stack: undefined, eslint: false, auth: 'jwt' }), 'custom').join('\n');
    expect(text).not.toContain('ESLint');
    expect(text).not.toContain('JWT');
    expect(text).not.toContain('-frontend');
  });
});
