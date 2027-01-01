## Authentication (JWT)

- `POST /auth/login` takes `{ "email", "password" }` and returns `{ "access_token": "<token>" }`. `GET /auth/me` needs the header `Authorization: Bearer <token>`. `POST /auth/login` is rate limited separately (`AUTH_RATE_LIMIT_MAX` attempts per `AUTH_RATE_LIMIT_WINDOW_MS`, default 5 per 15 minutes per IP).
- Environment variables in `apps/backend/.env`: `JWT_SECRET` (required, the backend does not start without it), `AUTH_USER_EMAIL`, `AUTH_USER_PASSWORD_HASH`, `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`.
- Create the password hash, then put the printed value in `AUTH_USER_PASSWORD_HASH`:
  ```bash
  {{run backend auth:hash-password}} -- 'your-password'
  ```
- `verifyCredentials()` in `apps/backend/src/auth/credentials.ts` checks the single user from the environment. Replace it with a lookup in the users table when real accounts are needed, and store scrypt or bcrypt hashes, never plain passwords.
