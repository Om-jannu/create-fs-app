import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';

const IdSchema = z.string().uuid();
const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one field to update',
});

const notFound = () => new HTTPException(404, { message: 'Record not found' });

export const userRoutes = new Hono();

userRoutes.get('/', async (c) => {
  return c.json(await db.select().from(users).orderBy(desc(users.createdAt)));
});

userRoutes.get('/:id', async (c) => {
  const id = IdSchema.parse(c.req.param('id'));
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user) throw notFound();
  return c.json(user);
});

userRoutes.post('/', async (c) => {
  const data = CreateUserSchema.parse(await c.req.json());
  const [user] = await db.insert(users).values(data).returning();
  return c.json(user, 201);
});

userRoutes.patch('/:id', async (c) => {
  const id = IdSchema.parse(c.req.param('id'));
  const data = UpdateUserSchema.parse(await c.req.json());
  const [user] = await db.update(users).set(data).where(eq(users.id, id)).returning();
  if (!user) throw notFound();
  return c.json(user);
});

userRoutes.delete('/:id', async (c) => {
  const id = IdSchema.parse(c.req.param('id'));
  const [deleted] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  if (!deleted) throw notFound();
  return c.body(null, 204);
});
