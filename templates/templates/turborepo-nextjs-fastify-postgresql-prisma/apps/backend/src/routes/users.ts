import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma';

const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial();

type IdParams = { Params: { id: string } };

export const userRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => prisma.user.findMany({ orderBy: { createdAt: 'desc' } }));

  app.get<IdParams>('/:id', async (request) =>
    prisma.user.findUniqueOrThrow({ where: { id: request.params.id } }),
  );

  app.post('/', async (request, reply) => {
    const user = await prisma.user.create({ data: CreateUserSchema.parse(request.body) });
    return reply.status(201).send(user);
  });

  app.patch<IdParams>('/:id', async (request) =>
    prisma.user.update({ where: { id: request.params.id }, data: UpdateUserSchema.parse(request.body) }),
  );

  app.delete<IdParams>('/:id', async (request, reply) => {
    await prisma.user.delete({ where: { id: request.params.id } });
    return reply.status(204).send();
  });
};
