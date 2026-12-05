import { afterAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';

const { prisma, users } = vi.hoisted(() => {
  const users = [
    {
      id: 'b3f1c2e4-1a2b-4c3d-8e9f-0a1b2c3d4e5f',
      name: 'Alice Smith',
      email: 'alice@example.com',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    },
  ];
  return {
    users,
    prisma: { user: { findMany: vi.fn().mockResolvedValue(users), create: vi.fn() } },
  };
});

// Replaces the Prisma client, so no database is needed
vi.mock('../src/lib/prisma', () => ({ prisma }));

describe('users routes', () => {
  const app = buildApp();

  afterAll(async () => {
    await app.close();
  });

  it('GET /users returns the users', async () => {
    const res = await app.inject({ method: 'GET', url: '/users' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(users);
  });

  it('POST /users rejects an invalid email with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/users',
      payload: { name: 'Alice Smith', email: 'not-an-email' },
    });
    expect(res.statusCode).toBe(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
