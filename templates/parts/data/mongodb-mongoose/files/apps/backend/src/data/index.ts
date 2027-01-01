import mongoose, { Schema, isValidObjectId } from 'mongoose';
import { ConflictError, NotFoundError, type User, type UserRepository } from '../users/user.repository';

interface UserDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true, minlength: 2 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  },
  { timestamps: true },
);
const UserModel = mongoose.models.User ? (mongoose.models.User as mongoose.Model<UserDoc>) : mongoose.model<UserDoc>('User', userSchema);

const toUser = (doc: UserDoc): User => ({ id: String(doc._id), name: doc.name, email: doc.email, createdAt: doc.createdAt, updatedAt: doc.updatedAt });

/** E11000 is MongoDB's duplicate key error. */
function mapError(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) throw new ConflictError();
  throw error;
}

export const userRepository: UserRepository = {
  async list() {
    return (await UserModel.find().sort({ createdAt: -1 }).lean<UserDoc[]>()).map(toUser);
  },
  async get(id) {
    // A malformed id can never match, so it is "not found", and the query never gets raw request input
    const doc = isValidObjectId(id) ? await UserModel.findById(id).lean<UserDoc>() : null;
    if (!doc) throw new NotFoundError();
    return toUser(doc);
  },
  async create(data) {
    const doc = await UserModel.create(data).catch(mapError);
    return toUser(doc.toObject() as UserDoc);
  },
  async update(id, changes) {
    if (!isValidObjectId(id)) throw new NotFoundError();
    // Explicit $set of known fields: the request body never becomes the update document
    const doc = await UserModel.findByIdAndUpdate(
      id,
      { $set: { name: changes.name, email: changes.email } },
      { returnDocument: 'after', runValidators: true },
    ).lean<UserDoc>().catch(mapError);
    if (!doc) throw new NotFoundError();
    return toUser(doc);
  },
  async remove(id) {
    const deleted = isValidObjectId(id) ? await UserModel.findByIdAndDelete(id) : null;
    if (!deleted) throw new NotFoundError();
  },
};

/** Connects in the background: the API starts even when MongoDB is down; requests wait for the connection. */
export async function prepareDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('\n❌  MONGODB_URI not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker compose up -d mongo\n    3. Restart: npm run dev\n');
    return;
  }
  mongoose.connect(uri).then(
    () => console.log('🍃  MongoDB connected'),
    (err: Error) => console.error('\n❌  MongoDB failed:', err.message, '\n    docker compose up -d mongo\n'),
  );
}
