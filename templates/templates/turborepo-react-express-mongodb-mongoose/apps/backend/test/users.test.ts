import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { app } from '../src/app';

const { User } = vi.hoisted(() => ({
  User: {
    find: vi.fn(() => ({ sort: vi.fn().mockResolvedValue([]) })),
    findById: vi.fn(),
  },
}));

// Replaces the Mongoose model, so no MongoDB is needed
vi.mock('../src/models/User', () => ({ User }));

describe('users routes', () => {
  it('GET /users returns the users', async () => {
    const res = await request(app).get('/users');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('GET /users/:id rejects a malformed id with 400', async () => {
    const res = await request(app).get('/users/not-an-id');
    expect(res.status).toBe(400);
    expect(User.findById).not.toHaveBeenCalled();
  });
});
