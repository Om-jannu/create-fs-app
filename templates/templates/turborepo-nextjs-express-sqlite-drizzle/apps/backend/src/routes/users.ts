import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';

export const userRouter = Router();

const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one field to update',
});

const NOT_FOUND = { message: 'Record not found' };

userRouter.get('/', async (_req, res) => {
  res.json(await db.select().from(users).orderBy(desc(users.createdAt)));
});

userRouter.get('/:id', async (req, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, req.params.id));
  if (!user) { res.status(404).json(NOT_FOUND); return; }
  res.json(user);
});

userRouter.post('/', async (req, res) => {
  const [user] = await db.insert(users).values(CreateUserSchema.parse(req.body)).returning();
  res.status(201).json(user);
});

userRouter.patch('/:id', async (req, res) => {
  const data = UpdateUserSchema.parse(req.body);
  const [user] = await db.update(users).set(data).where(eq(users.id, req.params.id)).returning();
  if (!user) { res.status(404).json(NOT_FOUND); return; }
  res.json(user);
});

userRouter.delete('/:id', async (req, res) => {
  const [deleted] = await db.delete(users).where(eq(users.id, req.params.id)).returning({ id: users.id });
  if (!deleted) { res.status(404).json(NOT_FOUND); return; }
  res.status(204).send();
});
