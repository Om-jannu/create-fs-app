import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
// UsersModule imports ../src/data (the database part); stub it so no database code is loaded
vi.mock('../src/data', () => ({ userRepository: {}, prepareDatabase: async () => {} }));
import { UsersModule } from '../src/users/users.module';
import { USER_REPOSITORY } from '../src/users/users.tokens';
import { InMemoryUserRepository } from './support/in-memory-user-repository';
describe('users routes', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [UsersModule] })
      .overrideProvider(USER_REPOSITORY)
      .useValue(new InMemoryUserRepository())
      .compile();
    app = moduleRef.createNestApplication();
    // Same options as src/main.ts
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('creates, lists, reads, updates and deletes a user', async () => {
    const server = app.getHttpServer();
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
    const gone = await request(server).get(`/users/${id}`);
    expect(gone.status).toBe(404);
    expect(gone.body).toHaveProperty('message');
  });
  it('rejects an invalid body with 400 and a duplicate email with 409', async () => {
    const server = app.getHttpServer();
    expect((await request(server).post('/users').send({ name: 'A', email: 'nope' })).status).toBe(400);
    await request(server).post('/users').send({ name: 'Bob Brown', email: 'bob@example.com' });
    const dup = await request(server).post('/users').send({ name: 'Other One', email: 'bob@example.com' });
    expect(dup.status).toBe(409);
    expect(dup.body).toHaveProperty('message');
  });
});
