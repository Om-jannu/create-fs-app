import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError, type NewUser, type User, type UserChanges, type UserRepository } from '../../src/users/user.repository';

/** A UserRepository in memory, so the backend tests need no database. */
export class InMemoryUserRepository implements UserRepository {
  private users: User[] = [];

  async list(): Promise<User[]> {
    return [...this.users].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async get(id: string): Promise<User> {
    const user = this.users.find((u) => u.id === id);
    if (!user) throw new NotFoundError();
    return user;
  }

  async create(data: NewUser): Promise<User> {
    if (this.users.some((u) => u.email === data.email)) throw new ConflictError();
    const now = new Date();
    const user: User = { id: randomUUID(), ...data, createdAt: now, updatedAt: now };
    this.users.push(user);
    return user;
  }

  async update(id: string, changes: UserChanges): Promise<User> {
    const user = await this.get(id);
    if (changes.email && this.users.some((u) => u.email === changes.email && u.id !== id)) throw new ConflictError();
    Object.assign(user, changes, { updatedAt: new Date() });
    return user;
  }

  async remove(id: string): Promise<void> {
    await this.get(id);
    this.users = this.users.filter((u) => u.id !== id);
  }
}
