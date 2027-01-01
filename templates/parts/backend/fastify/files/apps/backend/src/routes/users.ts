import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { userRepository } from '../data';

const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one field to update',
});

type IdParams = { Params: { id: string } };

export const userRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => userRepository.list());

  app.get<IdParams>('/:id', async (request) => userRepository.get(request.params.id));

  app.post('/', async (request, reply) => {
    const user = await userRepository.create(CreateUserSchema.parse(request.body));
    return reply.status(201).send(user);
  });

  app.patch<IdParams>('/:id', async (request) =>
    userRepository.update(request.params.id, UpdateUserSchema.parse(request.body)),
  );

  app.delete<IdParams>('/:id', async (request, reply) => {
    await userRepository.remove(request.params.id);
    return reply.status(204).send();
  });
};
