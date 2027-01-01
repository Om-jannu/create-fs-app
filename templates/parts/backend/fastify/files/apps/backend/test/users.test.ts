import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The routes talk to ./data; swap it for an in-memory repository, so no database is needed
const state = vi.hoisted(() => ({ repo: undefined as unknown as import('./support/in-memory-user-repository').InMemoryUserRepository }));
vi.mock('../src/data', async () => {
  const { InMemoryUserRepository } = await import('./support/in-memory-user-repository');
  state.repo = new InMemoryUserRepository();
  return { userRepository: state.repo, prepareDatabase: async () => {} };
});

import { buildApp } from '../src/app';

describe('users routes', () => {
  const app = buildApp();

  beforeEach(async () => {
    for (const user of await state.repo.list()) await state.repo.remove(user.id);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates, lists, reads, updates and deletes a user', async () => {
    const created = await app.inject({ method: 'POST', url: '/users', payload: { name: 'Alice Smith', email: 'alice@example.com' } });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ name: 'Alice Smith', email: 'alice@example.com' });
    const id = created.json().id as string;

    expect((await app.inject({ method: 'GET', url: '/users' })).json()).toHaveLength(1);
    expect((await app.inject({ method: 'GET', url: `/users/${id}` })).json().email).toBe('alice@example.com');

    const updated = await app.inject({ method: 'PATCH', url: `/users/${id}`, payload: { name: 'Alice Jones' } });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().name).toBe('Alice Jones');

    expect((await app.inject({ method: 'DELETE', url: `/users/${id}` })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `/users/${id}` })).statusCode).toBe(404);
  });

  it('rejects an invalid body with 400 and a duplicate email with 409', async () => {
    const bad = await app.inject({ method: 'POST', url: '/users', payload: { name: 'A', email: 'nope' } });
    expect(bad.statusCode).toBe(400);
    await app.inject({ method: 'POST', url: '/users', payload: { name: 'Alice Smith', email: 'alice@example.com' } });
    const dup = await app.inject({ method: 'POST', url: '/users', payload: { name: 'Other One', email: 'alice@example.com' } });
    expect(dup.statusCode).toBe(409);
  });
});
