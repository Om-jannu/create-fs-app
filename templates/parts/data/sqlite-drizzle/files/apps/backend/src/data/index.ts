import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { ConflictError, NotFoundError, type UserRepository } from '../users/user.repository';
import * as schema from './schema';

// A local SQLite file by default; set DATABASE_URL to use another file or a libSQL/Turso server.
const client = createClient({
  url: process.env.DATABASE_URL || 'file:./dev.db',
  authToken: process.env.DATABASE_AUTH_TOKEN,
});
const db = drizzle({ client, schema });
const { users } = schema;

/** The drizzle/ folder of apps/backend: found from here, so it works from src/ (dev) and dist/src/ (built). */
function migrationsFolder(): string {
  let dir = __dirname;
  for (let depth = 0; depth < 6; depth++) {
    if (fs.existsSync(path.join(dir, 'drizzle', 'meta', '_journal.json'))) return path.join(dir, 'drizzle');
    dir = path.dirname(dir);
  }
  throw new Error('Cannot find the drizzle/ migrations folder');
}

/** libSQL reports a unique violation as SQLITE_CONSTRAINT_UNIQUE, also when the error is wrapped. */
function isUniqueViolation(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && typeof current.code === 'string' && current.code.startsWith('SQLITE_CONSTRAINT')) return true;
    current = 'cause' in current ? current.cause : undefined;
  }
  return false;
}

function mapError(error: unknown): never {
  if (isUniqueViolation(error)) throw new ConflictError();
  throw error;
}

export const userRepository: UserRepository = {
  list: () => db.select().from(users).orderBy(desc(users.createdAt)),
  async get(id) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) throw new NotFoundError();
    return user;
  },
  async create(data) {
    const [user] = await db.insert(users).values(data).returning().catch(mapError);
    return user!;
  },
  async update(id, changes) {
    const [user] = await db.update(users).set(changes).where(eq(users.id, id)).returning().catch(mapError);
    if (!user) throw new NotFoundError();
    return user;
  },
  async remove(id) {
    const [deleted] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    if (!deleted) throw new NotFoundError();
  },
};

/** Applies the SQL migrations in apps/backend/drizzle. Already applied ones are skipped. */
export async function prepareDatabase(): Promise<void> {
  await migrate(db, { migrationsFolder: migrationsFolder() });
}
