import 'dotenv/config';
import { app } from './app';
import { runMigrations } from './db';

const PORT = Number(process.env.PORT) || 3001;

runMigrations()
  .then(() => {
    app.listen(PORT, (error) => {
      if (error) throw error;
      console.log(`🚀  Server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err: unknown) => {
    console.error('❌  Could not apply database migrations:', err);
    process.exit(1);
  });
