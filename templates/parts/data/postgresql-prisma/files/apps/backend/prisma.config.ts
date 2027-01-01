import 'dotenv/config';
import { definePrismaConfig } from 'prisma/config';
import { defineConfig, postgres18, postgresDriver, prisma7Schema } from '@prisma/orm-postgres/config';
// prisma/schema.prisma is the contract. `prisma contract emit` (run on install and by
// prisma:migrate) writes generated/prisma/contract.json and contract.d.ts, which src/data imports.
// Emitting does not connect to the database, so DATABASE_URL may be unset during `npm install`.
export default definePrismaConfig({
  orm: defineConfig({
    contract: prisma7Schema('prisma/schema.prisma', {
      requiredCapabilities: [...postgres18, ...postgresDriver],
    }),
    output: 'generated/prisma',
    db: {
      connection: process.env['DATABASE_URL'],
    },
  }),
});
