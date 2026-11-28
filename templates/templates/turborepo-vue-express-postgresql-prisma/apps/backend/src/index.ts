import 'express-async-errors';
import 'dotenv/config';
import { app } from './app';
const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`🚀  Server listening on http://localhost:${PORT}`);
  if (!process.env.DATABASE_URL) {
    console.error('\n❌  DATABASE_URL not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker-compose up -d postgres\n    3. cd apps/backend && npm run prisma:migrate\n');
  }
});
