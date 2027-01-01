import 'dotenv/config';
import { app } from './app';
import { prepareDatabase } from './data';
import { assertAuthConfig } from './auth';

const PORT = Number(process.env.PORT) || 3001;

prepareDatabase()
  .then(() => {
    assertAuthConfig();
    app.listen(PORT, (error) => {
      if (error) throw error;
      console.log(`🚀  Server listening on http://localhost:${PORT}`);
    });
  })
  .catch((err: unknown) => {
    console.error('❌  Could not prepare the database:', err);
    process.exit(1);
  });
