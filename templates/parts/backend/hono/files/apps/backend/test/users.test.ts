import { createAdaptorServer } from '@hono/node-server';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// The routes talk to ./data; swap it for an in-memory repository, so no database is needed
const state = vi.hoisted(() => ({ repo: undefined as unknown as import('./support/in-memory-user-repository').InMemoryUserRepository }));
vi.mock('../src/data', async () => {
  const { InMemoryUserRepository } = await import('./support/in-memory-user-repository');
  state.repo = new InMemoryUserRepository();
  return { userRepository: state.repo, prepareDatabase: async () => {} };
});
import { app } from '../src/app';
// A real Node server, so c.env.incoming (used by the rate limiter) is set as in production
const server = createAdaptorServer({ fetch: app.fetch });
describe('users routes', () => {
  beforeEach(async () => {
    for (const user of await state.repo.list()) await state.repo.remove(user.id);
  });
  it('creates, lists, reads, updates and deletes a user', async () => {
    const created = await request(server).post('/users').send({ name: 'Alice Smith', email: 'alice@example.com' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Alice Smith', email: 'alice@example.com' });
    const id = created.body.id as string;
    expect((await request(server).get('/users')).body).toHaveLength(1);
    expect((await request(server).get(`/users/${id}`)).body.email).toBe('alice@example.com');
    const updated = await request(server).patch(`/users/${id}`).send({ name: 'Alice Jones' });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe('Alice Jones');
    expect((await request(server).delete(`/users/${id}`)).status).toBe(204);
    expect((await request(server).get(`/users/${id}`)).status).toBe(404);
  });
  it('rejects an invalid body with 400 and a duplicate email with 409', async () => {
    const bad = await request(server).post('/users').send({ name: 'A', email: 'nope' });
    expect(bad.status).toBe(400);
    await request(server).post('/users').send({ name: 'Alice Smith', email: 'alice@example.com' });
    const dup = await request(server).post('/users').send({ name: 'Other One', email: 'alice@example.com' });
    expect(dup.status).toBe(409);
  });
});
