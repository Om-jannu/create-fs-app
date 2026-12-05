import { createAdaptorServer } from '@hono/node-server';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { app } from '../src/app';

const { db, users, where } = vi.hoisted(() => {
  const users = [
    {
      id: 'b3f1c2e4-1a2b-4c3d-8e9f-0a1b2c3d4e5f',
      name: 'Alice Smith',
      email: 'alice@example.com',
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    },
  ];
  // Just enough of the Drizzle query builder for db.select().from(users).orderBy(...) and .where(...)
  const orderBy = vi.fn().mockResolvedValue(users);
  const where = vi.fn().mockResolvedValue([]);
  return { users, where, db: { select: vi.fn(() => ({ from: () => ({ orderBy, where }) })) } };
});

// Replaces the Drizzle client, so no PostgreSQL is needed
vi.mock('../src/db', () => ({ db }));

// A real Node server, so c.env.incoming (used by the rate limiter) is set as in production
const server = createAdaptorServer({ fetch: app.fetch });

describe('users routes', () => {
  it('GET /users returns the users', async () => {
    const res = await request(server).get('/users');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(users);
  });

  it('GET /users/:id rejects a malformed id with 400', async () => {
    const res = await request(server).get('/users/not-a-uuid');
    expect(res.status).toBe(400);
    expect(where).not.toHaveBeenCalled();
  });
});
