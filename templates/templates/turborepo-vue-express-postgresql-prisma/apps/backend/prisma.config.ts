import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Falls back to a dummy URL so `prisma generate` works during `npm install`
// before .env has been created. Real migrations require DATABASE_URL to be set.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? 'postgresql://localhost:5432/placeholder',
  },
});
