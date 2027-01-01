import { Router } from 'express';
import { z } from 'zod';
import { userRepository } from '../data';

export const userRouter = Router();

const CreateUserSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateUserSchema = CreateUserSchema.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'Provide at least one field to update',
});

userRouter.get('/', async (_req, res) => {
  res.json(await userRepository.list());
});

userRouter.get('/:id', async (req, res) => {
  res.json(await userRepository.get(req.params.id));
});

userRouter.post('/', async (req, res) => {
  res.status(201).json(await userRepository.create(CreateUserSchema.parse(req.body)));
});

userRouter.patch('/:id', async (req, res) => {
  res.json(await userRepository.update(req.params.id, UpdateUserSchema.parse(req.body)));
});

userRouter.delete('/:id', async (req, res) => {
  await userRepository.remove(req.params.id);
  res.status(204).send();
});
