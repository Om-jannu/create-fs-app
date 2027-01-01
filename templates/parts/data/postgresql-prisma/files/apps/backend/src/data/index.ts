import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { ConflictError, NotFoundError, type UserRepository } from '../users/user.repository';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

/** Prisma reports unique and missing-record failures by code; turn them into the repository errors. */
function mapError(error: unknown): never {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  if (code === 'P2002') throw new ConflictError();
  if (code === 'P2025') throw new NotFoundError();
  throw error;
}

export const userRepository: UserRepository = {
  list: () => prisma.user.findMany({ orderBy: { createdAt: 'desc' } }),
  async get(id) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError();
    return user;
  },
  create: (data) => prisma.user.create({ data }).catch(mapError),
  update: (id, changes) => prisma.user.update({ where: { id }, data: changes }).catch(mapError),
  async remove(id) {
    await prisma.user.delete({ where: { id } }).catch(mapError);
  },
};

/** Prisma connects on the first query, so there is nothing to wait for; only check the setup. */
export async function prepareDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error('\n❌  DATABASE_URL not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker compose up -d postgres\n    3. cd apps/backend && npm run prisma:migrate\n');
  }
}
