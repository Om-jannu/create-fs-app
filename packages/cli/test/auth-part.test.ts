import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { composeProject } from '../src/core/compose.js';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const PARTS = path.join(TEMPLATES_DIR, 'parts');
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

async function compose(backend: string, auth?: 'jwt') {
  const target = makeTempDir('cfa-auth-part-');
  dirs.push(target);
  await composeProject(PARTS, {
    base: 'turborepo', frontend: 'next.js', backend, data: 'sqlite-drizzle', ...(auth ? { auth } : {}),
  }, target);
  const read = (rel: string) => fs.readFileSync(path.join(target, rel), 'utf-8');
  return { read, json: (rel: string) => JSON.parse(read(rel)), has: (rel: string) => fs.existsSync(path.join(target, rel)) };
}

const BACKENDS = [
  { backend: 'express', file: 'apps/backend/src/auth/index.ts', marker: 'authRouter', deps: ['jsonwebtoken', '@types/jsonwebtoken'] },
  { backend: 'fastify', file: 'apps/backend/src/auth/index.ts', marker: '/auth/login', deps: ['jsonwebtoken', '@types/jsonwebtoken'] },
  { backend: 'hono', file: 'apps/backend/src/auth/index.ts', marker: '/login', deps: [] },
  { backend: 'nest.js', file: 'apps/backend/src/auth/auth.module.ts', marker: 'JwtModule', deps: ['@nestjs/jwt'] },
];

describe('auth/jwt part (real templates/parts)', () => {
  it('requires.backend lists exactly the backends with a variant', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(PARTS, 'auth/jwt/part.json'), 'utf-8'));
    expect(manifest.requires.backend).toEqual(BACKENDS.map(b => b.backend));
    for (const { backend } of BACKENDS) {
      expect(fs.existsSync(path.join(PARTS, 'auth/jwt/variants', `backend=${backend}`)), backend).toBe(true);
    }
  });

  it.each(BACKENDS)('composes for $backend: override, script, dependencies, env and README', async ({ backend, file, marker, deps }) => {
    const plain = await compose(backend);
    const jwt = await compose(backend, 'jwt');

    expect(plain.read(file)).not.toContain(marker);
    expect(jwt.read(file)).toContain(marker);
    expect(jwt.has('apps/backend/src/auth/credentials.ts')).toBe(true);
    expect(jwt.has('apps/backend/scripts/hash-password.mjs')).toBe(true);
    expect(jwt.has('apps/backend/test/auth.test.ts')).toBe(true);
    expect(plain.has('apps/backend/src/auth/credentials.ts')).toBe(false);

    const pkg = jwt.json('apps/backend/package.json');
    expect(pkg.scripts['auth:hash-password']).toBe('node scripts/hash-password.mjs');
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const dep of deps) expect(all[dep], dep).toBeTruthy();
    expect(plain.json('apps/backend/package.json').scripts['auth:hash-password']).toBeUndefined();

    const env = jwt.read('apps/backend/.env.example');
    for (const name of ['JWT_SECRET', 'AUTH_USER_EMAIL', 'AUTH_USER_PASSWORD_HASH', 'AUTH_RATE_LIMIT_MAX', 'AUTH_RATE_LIMIT_WINDOW_MS']) {
      expect(env.match(new RegExp(`^${name}=`, 'gm')), name).toHaveLength(1);
    }
    expect(env).toContain('DATABASE_URL=');

    expect(jwt.read('README.md')).toContain('## Authentication');
    expect(plain.read('README.md')).not.toContain('## Authentication');
  });
});
