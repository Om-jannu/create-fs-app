import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import { ConflictError, NotFoundError, type UserRepository } from '../users/user.repository';
import type { Contract } from '../../generated/prisma/contract.d.js';
import contractJson from '../../generated/prisma/contract.json';

// The client connects on the first query. `prisma contract emit` writes generated/prisma/ (see prisma.config.ts).
const db = postgres({ contract: contractFromJson<Contract>(contractJson), url: process.env.DATABASE_URL as string });
const users = db.orm.public.User;

/** PostgreSQL reports a unique violation with SQLSTATE 23505; turn it into the repository error. */
function mapError(error: unknown): never {
  const sqlState = typeof error === 'object' && error !== null && 'sqlState' in error ? String(error.sqlState) : '';
  if (sqlState === '23505') throw new ConflictError();
  throw error;
}

export const userRepository: UserRepository = {
  async list() {
    return users.orderBy((u) => u.createdAt.desc()).all();
  },
  async get(id) {
    const user = await users.first({ id });
    if (!user) throw new NotFoundError();
    return user;
  },
  async create(data) {
    return users.create(data).catch(mapError);
  },
  async update(id, changes) {
    const user = await users.where({ id }).updateFirst(changes).catch(mapError);
    if (!user) throw new NotFoundError();
    return user;
  },
  async remove(id) {
    const user = await users.where({ id }).deleteFirst();
    if (!user) throw new NotFoundError();
  },
};

/** The client connects on the first query, so there is nothing to wait for; only check the setup. */
export async function prepareDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error('\n❌  DATABASE_URL not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker compose up -d postgres\n    3. cd apps/backend && npm run prisma:migrate\n');
  }
}
