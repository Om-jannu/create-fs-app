import 'dotenv/config';
import { buildApp } from './app';

const PORT = Number(process.env.PORT) || 3001;
const app = buildApp();

app
  .listen({ port: PORT, host: '0.0.0.0' })
  .then(() => {
    console.log(`🚀  Server listening on http://localhost:${PORT}`);
    if (!process.env.DATABASE_URL) {
      console.error('\n❌  DATABASE_URL not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker compose up -d postgres\n    3. cd apps/backend && npm run prisma:migrate\n');
    }
  })
  .catch((err: unknown) => {
    app.log.error(err);
    process.exit(1);
  });
