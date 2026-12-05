import { Router } from 'express';
import { Types, isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User';
export const userRouter = Router();
const CreateSchema = z.object({ name: z.string().min(2), email: z.string().email() });
const UpdateSchema = CreateSchema.partial();
// Same check as ParseObjectIdPipe in the NestJS templates: a malformed id is a 400 (ZodError) instead of a
// Mongoose CastError (500), and queries get an ObjectId, never the raw request value
const IdSchema = z.string().refine((id) => isValidObjectId(id), 'Invalid id').transform((id) => new Types.ObjectId(id));
userRouter.get('/', async (_req, res) => { res.json(await User.find().sort({ createdAt: -1 })); });
userRouter.get('/:id', async (req, res) => { const u = await User.findById(IdSchema.parse(req.params.id)); if (!u) { res.status(404).json({ message: 'Not found' }); return; } res.json(u); });
userRouter.post('/', async (req, res) => { res.status(201).json(await User.create(CreateSchema.parse(req.body))); });
userRouter.patch('/:id', async (req, res) => {
  const id = IdSchema.parse(req.params.id);
  const { name, email } = UpdateSchema.parse(req.body);
  // Explicit $set of known fields: the request body never becomes the update document
  const u = await User.findByIdAndUpdate(id, { $set: { name, email } }, { returnDocument: 'after', runValidators: true });
  if (!u) { res.status(404).json({ message: 'Not found' }); return; }
  res.json(u);
});
userRouter.delete('/:id', async (req, res) => { await User.findByIdAndDelete(IdSchema.parse(req.params.id)); res.status(204).send(); });
