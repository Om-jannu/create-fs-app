import { createAdaptorServer } from '@hono/node-server';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../src/app';

// A real Node server, so c.env.incoming (used by the rate limiter) is set as in production
const server = createAdaptorServer({ fetch: app.fetch });

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(server).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
