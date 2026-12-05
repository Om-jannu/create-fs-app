import 'reflect-metadata';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service';
import { UsersController } from '../src/users/users.controller';
import { UsersService } from '../src/users/users.service';

const users = [
  {
    id: 1,
    name: 'Alice Smith',
    email: 'alice@example.com',
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  },
];

// Stands in for PrismaService, so no database is needed
const prisma = {
  user: {
    findMany: vi.fn().mockResolvedValue(users),
    findUnique: vi.fn().mockResolvedValue(users[0]),
    findFirst: vi.fn().mockResolvedValue(null),
    update: vi.fn(),
  },
};

describe('users routes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [UsersService, { provide: PrismaService, useValue: prisma }],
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
    expect(res.body).toEqual(JSON.parse(JSON.stringify(users)));
  });

  it('PATCH /users/:id rejects an invalid email with 400', async () => {
    const res = await request(app.getHttpServer())
      .patch('/users/1')
      .send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
