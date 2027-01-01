import 'dotenv/config';
import { buildApp } from './app';
import { prepareDatabase } from './data';
import { assertAuthConfig } from './auth';
const PORT = Number(process.env.PORT) || 3001;
const app = buildApp();
prepareDatabase()
  .then(() => assertAuthConfig())
  .then(() => app.listen({ port: PORT, host: '0.0.0.0' }))
  .then(() => {
    console.log(`🚀  Server listening on http://localhost:${PORT}`);
  })
  .catch((err: unknown) => {
    app.log.error(err);
    process.exit(1);
  });
