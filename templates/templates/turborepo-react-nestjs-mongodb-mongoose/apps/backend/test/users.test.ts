import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { User } from '../src/users/schemas/user.schema';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';

const id = '665f1c2e8b3e4a0012345678';
const users = [
  {
    _id: id,
    name: 'Alice Smith',
    email: 'alice@example.com',
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  },
];

// Stands in for the Mongoose User model, so no MongoDB is needed
const userModel = {
  find: vi.fn(() => ({ sort: () => ({ exec: () => Promise.resolve(users) }) })),
  findOne: vi.fn(() => ({ exec: () => Promise.resolve(null) })),
  findByIdAndUpdate: vi.fn(),
};

describe('users routes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [UsersService, { provide: getModelToken(User.name), useValue: userModel }],
    }).compile();
    app = moduleRef.createNestApplication();
    // Same options as src/main.ts
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /users returns the users', async () => {
    const res = await request(app.getHttpServer()).get('/users');
    expect(res.status).toBe(200);
    expect(res.body).toEqual(users);
  });

  it('PATCH /users/:id rejects an invalid email with 400', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/users/${id}`)
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('PATCH /users/:id rejects a malformed id with 400', async () => {
    const res = await request(app.getHttpServer())
      .patch('/users/not-an-id')
      .send({ name: 'Alice Smith' });
    expect(res.status).toBe(400);
    expect(userModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});
