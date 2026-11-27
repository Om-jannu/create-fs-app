import { Schema, model, Document } from 'mongoose';
export interface IUser extends Document { name: string; email: string; createdAt: Date; updatedAt: Date; }
const UserSchema = new Schema<IUser>({ name: { type: String, required: true, trim: true, minlength: 2 }, email: { type: String, required: true, unique: true, trim: true, lowercase: true } }, { timestamps: true });
export const User = model<IUser>('User', UserSchema);
