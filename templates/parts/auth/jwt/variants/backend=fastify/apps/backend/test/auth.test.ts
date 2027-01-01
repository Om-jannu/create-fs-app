import { afterAll, describe, expect, it, vi } from 'vitest';

// Secret and password are generated per run, so no credential is written into the repository
const password = (): string => process.env.AUTH_TEST_PASSWORD!;

// Set before ../src/app is imported. The hash has the format of scripts/hash-password.mjs.
vi.hoisted(async () => {
  const { randomBytes, randomUUID, scryptSync } = await import('node:crypto');
  const salt = randomBytes(16);
  process.env.JWT_SECRET = randomUUID();
  process.env.AUTH_TEST_PASSWORD = randomUUID();
  process.env.AUTH_USER_EMAIL = 'admin@example.com';
  process.env.AUTH_USER_PASSWORD_HASH = `scrypt:${salt.toString('hex')}:${scryptSync(process.env.AUTH_TEST_PASSWORD!, salt, 64).toString('hex')}`;
  process.env.AUTH_RATE_LIMIT_MAX = '5';
});
vi.mock('../src/data', () => ({ userRepository: {}, prepareDatabase: async () => {} }));

import { buildApp } from '../src/app';

const app = buildApp();
const LIMIT = 5;
let attempts = 0;
// Every POST /auth/login counts towards the limit, whatever its result
const login = (payload: object) => {
  attempts += 1;
  return app.inject({ method: 'POST', url: '/auth/login', payload });
};

describe('auth routes', () => {
  afterAll(async () => {
    await app.close();
  });

  it('logs in and rejects bad credentials and bad input', async () => {
    const bad = await login({ email: 'admin@example.com', password: 'wrong' });
    expect(bad.statusCode).toBe(401);
    expect(bad.json()).toEqual({ message: 'Invalid email or password' });
    expect((await login({ email: 'not-an-email' })).statusCode).toBe(400);

    const ok = await login({ email: 'admin@example.com', password: password() });
    expect(ok.statusCode).toBe(200);
    expect(typeof ok.json().access_token).toBe('string');
  });

  it('returns the user on /auth/me for a valid token', async () => {
    const ok = await login({ email: 'admin@example.com', password: password() });
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${ok.json().access_token}` } });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toEqual({ user: { sub: 'admin@example.com', email: 'admin@example.com' } });
  });

  it('rejects /auth/me without a token or with an invalid one', async () => {
    const missing = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(missing.statusCode).toBe(401);
    expect(missing.json()).toEqual({ message: 'Missing Authorization header' });
    const invalid = await app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: 'Bearer not-a-token' } });
    expect(invalid.statusCode).toBe(401);
    expect(invalid.json()).toEqual({ message: 'Invalid or expired token' });
  });

  // Keep this test last: it uses up the login limit of the client IP
  it('answers 429 with rate-limit headers on the 6th login attempt', async () => {
    while (attempts < LIMIT) {
      expect((await login({ email: 'admin@example.com', password: 'wrong' })).statusCode).toBe(401);
    }
    const limited = await login({ email: 'admin@example.com', password: 'wrong' });
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.headers['ratelimit-limit']).toBe(String(LIMIT));
  });
});
