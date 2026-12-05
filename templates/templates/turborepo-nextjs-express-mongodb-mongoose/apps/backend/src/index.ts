import 'dotenv/config';
import { app } from './app';
import { connectDB } from './lib/db';
const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, (error) => {
  if (error) throw error;
  console.log(`🚀  Server listening on http://localhost:${PORT}`);
});
connectDB().catch((err: Error) => {
  if (!process.env.MONGODB_URI) {
    console.error('\n❌  MONGODB_URI not set.\n    1. cp apps/backend/.env.example apps/backend/.env\n    2. docker-compose up -d mongo\n    3. Restart: npm run dev\n');
  } else {
    console.error('\n❌  MongoDB failed:', err.message, '\n    docker-compose up -d mongo\n');
  }
});
