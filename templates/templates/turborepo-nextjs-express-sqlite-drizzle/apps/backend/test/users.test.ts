import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { runMigrations } from '../src/db';

describe('users routes', () => {
  beforeAll(async () => {
    // DATABASE_URL is :memory: (vitest.config.mts), so this creates the tables in memory
    await runMigrations();
  });

  it('POST /users creates a user', async () => {
    const res = await request(app).post('/users').send({ name: 'Alice Smith', email: 'alice@example.com' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Alice Smith', email: 'alice@example.com' });
    expect(typeof res.body.id).toBe('string');
  });

  it('GET /users lists the created user', async () => {
    const res = await request(app).get('/users');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([expect.objectContaining({ email: 'alice@example.com' })]);
  });

  it('POST /users rejects an invalid email with 400', async () => {
    const res = await request(app).post('/users').send({ name: 'Bob', email: 'not-an-email' });
    expect(res.status).toBe(400);
  });
});
