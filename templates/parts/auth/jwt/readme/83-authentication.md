## Authentication

The backend includes JWT authentication: `POST /auth/login` returns a token, `GET /auth/me` requires it.

1. Set `JWT_SECRET` in `apps/backend/.env`, for example with `openssl rand -hex 32`. The backend does not start without it.
2. Set `AUTH_USER_EMAIL`, then create the password hash and put the printed value in `AUTH_USER_PASSWORD_HASH`:
   ```bash
   {{run backend auth:hash-password}} -- 'your-password'
   ```
3. Log in and call the protected route:
   ```bash
   curl -s -X POST http://localhost:3001/auth/login -H 'content-type: application/json' \
     -d '{"email":"you@example.com","password":"your-password"}'
   curl -s http://localhost:3001/auth/me -H "Authorization: Bearer <access_token>"
   ```

Every login attempt costs one scrypt hash, so `POST /auth/login` has a stricter rate limit than the rest of the API (see "Rate limiting" above), by default 5 attempts per 15 minutes per client IP. Over the limit the backend answers `429 Too Many Requests` with `Retry-After`. Change the limit with `AUTH_RATE_LIMIT_MAX` and `AUTH_RATE_LIMIT_WINDOW_MS` (milliseconds) in `apps/backend/.env`. The limit counts every attempt, successful or not, and the client IP is resolved as described in "Rate limiting" (set `TRUST_PROXY` behind a proxy). `verifyCredentials()` in `apps/backend/src/auth/credentials.ts` checks the single user from the environment; replace it with a lookup in your users table (store scrypt or bcrypt hashes, never plain passwords) when you add real accounts.