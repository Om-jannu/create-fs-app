import { Hono } from 'hono';
import { z } from 'zod';
import { userRepository } from '../data';
const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one field to update',
});
export const userRoutes = new Hono();
userRoutes.get('/', async (c) => c.json(await userRepository.list()));
userRoutes.get('/:id', async (c) => c.json(await userRepository.get(c.req.param('id'))));
userRoutes.post('/', async (c) => {
  const user = await userRepository.create(CreateUserSchema.parse(await c.req.json()));
  return c.json(user, 201);
});
userRoutes.patch('/:id', async (c) => {
  const changes = UpdateUserSchema.parse(await c.req.json());
  return c.json(await userRepository.update(c.req.param('id'), changes));
});
userRoutes.delete('/:id', async (c) => {
  await userRepository.remove(c.req.param('id'));
  return c.body(null, 204);
});
