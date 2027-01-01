import 'dotenv/config';
import { serve } from '@hono/node-server';
import { app } from './app';
import { prepareDatabase } from './data';
const PORT = Number(process.env.PORT) || 3001;
prepareDatabase()
  .then(() => {
    serve({ fetch: app.fetch, port: PORT }, (info) => {
      console.log(`🚀  Server listening on http://localhost:${info.port}`);
    });
  })
  .catch((err: unknown) => {
    console.error('❌  Could not prepare the database:', err);
    process.exit(1);
  });
