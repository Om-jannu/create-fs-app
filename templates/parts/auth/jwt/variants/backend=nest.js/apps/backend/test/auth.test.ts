import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Secret and password are generated per run, so no credential is written into the repository
const password = (): string => process.env.AUTH_TEST_PASSWORD!;

// Set before the modules are imported. The hash has the format of scripts/hash-password.mjs.
vi.hoisted(async () => {
  const { randomBytes, randomUUID, scryptSync } = await import('node:crypto');
  const salt = randomBytes(16);
  process.env.JWT_SECRET = randomUUID();
  process.env.AUTH_TEST_PASSWORD = randomUUID();
  process.env.AUTH_USER_EMAIL = 'admin@example.com';
  process.env.AUTH_USER_PASSWORD_HASH = `scrypt:${salt.toString('hex')}:${scryptSync(process.env.AUTH_TEST_PASSWORD!, salt, 64).toString('hex')}`;
  process.env.AUTH_RATE_LIMIT_MAX = '5';
});

import { AuthModule } from '../src/auth/auth.module';
import { rateLimitOptions } from '../src/rate-limit';

const LIMIT = 5;

describe('auth routes', () => {
  let app: INestApplication;
  let attempts = 0;

  beforeAll(async () => {
    // AuthModule with the global throttler, as in src/app.module.ts
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(rateLimitOptions()), AuthModule],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();
    app = moduleRef.createNestApplication();
    // Same options as src/main.ts
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  // Every POST /auth/login counts towards the limit, whatever its result
  const login = (body: object) => {
    attempts += 1;
    return request(app.getHttpServer()).post('/auth/login').send(body);
  };

  it('logs in and rejects bad credentials and bad input', async () => {
    const bad = await login({ email: 'admin@example.com', password: 'wrong' });
    expect(bad.status).toBe(401);
    expect(bad.body).toMatchObject({ message: 'Invalid email or password' });
    expect((await login({ email: 'not-an-email' })).status).toBe(400);

    const ok = await login({ email: 'admin@example.com', password: password() });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.access_token).toBe('string');
  });

  it('returns the user on /auth/me for a valid token', async () => {
    const ok = await login({ email: 'admin@example.com', password: password() });
    const me = await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${ok.body.access_token}`);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ user: expect.objectContaining({ sub: 'admin@example.com', email: 'admin@example.com' }) });
  });

  it('rejects /auth/me without a token or with an invalid one', async () => {
    const server = app.getHttpServer();
    const missing = await request(server).get('/auth/me');
    expect(missing.status).toBe(401);
    expect(missing.body).toMatchObject({ message: 'Missing Authorization header' });
    const invalid = await request(server).get('/auth/me').set('Authorization', 'Bearer not-a-token');
    expect(invalid.status).toBe(401);
    expect(invalid.body).toMatchObject({ message: 'Invalid or expired token' });
  });

  // Keep this test last: it uses up the login limit of the client IP
  it('answers 429 with a Retry-After header on the 6th login attempt', async () => {
    while (attempts < LIMIT) {
      expect((await login({ email: 'admin@example.com', password: 'wrong' })).status).toBe(401);
    }
    const limited = await login({ email: 'admin@example.com', password: 'wrong' });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });
});
