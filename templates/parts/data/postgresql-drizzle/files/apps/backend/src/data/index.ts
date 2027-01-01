import { desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { ConflictError, NotFoundError, type UserRepository } from '../users/user.repository';
import * as schema from './schema';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });
const { users } = schema;

/** Postgres error code, also when the driver error is wrapped (Drizzle sets `cause`). */
function pgErrorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    if ('code' in current && typeof current.code === 'string') return current.code;
    current = 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}

function mapError(error: unknown): never {
  const code = pgErrorCode(error);
  if (code === '23505') throw new ConflictError(); // unique_violation
  if (code === '22P02') throw new NotFoundError(); // invalid_text_representation: not a uuid
  throw error;
}

export const userRepository: UserRepository = {
  list: () => db.select().from(users).orderBy(desc(users.createdAt)).catch(mapError),
  async get(id) {
    const [user] = await db.select().from(users).where(eq(users.id, id)).catch(mapError);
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
    const [deleted] = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id }).catch(mapError);
    if (!deleted) throw new NotFoundError();
  },
};

/** The pool connects on the first query; only check the setup. */
export async function prepareDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error('\n❌  DATABASE_URL not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker compose up -d postgres\n    3. cd apps/backend && npm run db:push\n');
  }
}
