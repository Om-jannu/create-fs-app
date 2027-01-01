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

describe('users routes', () => {
  beforeEach(async () => {
    for (const user of await state.repo.list()) await state.repo.remove(user.id);
  });

  it('creates, lists, reads, updates and deletes a user', async () => {
    const created = await request(app).post('/users').send({ name: 'Alice Smith', email: 'alice@example.com' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Alice Smith', email: 'alice@example.com' });
    const id = created.body.id as string;

    expect((await request(app).get('/users')).body).toHaveLength(1);
    expect((await request(app).get(`/users/${id}`)).body.email).toBe('alice@example.com');

    const updated = await request(app).patch(`/users/${id}`).send({ name: 'Alice Jones' });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe('Alice Jones');

    expect((await request(app).delete(`/users/${id}`)).status).toBe(204);
    expect((await request(app).get(`/users/${id}`)).status).toBe(404);
  });

  it('rejects an invalid body with 400 and a duplicate email with 409', async () => {
    expect((await request(app).post('/users').send({ name: 'A', email: 'nope' })).status).toBe(400);
    await request(app).post('/users').send({ name: 'Alice Smith', email: 'alice@example.com' });
    expect((await request(app).post('/users').send({ name: 'Other One', email: 'alice@example.com' })).status).toBe(409);
  });
});
