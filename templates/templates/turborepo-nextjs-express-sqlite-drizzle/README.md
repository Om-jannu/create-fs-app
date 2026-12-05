# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · Express · SQLite · Drizzle · Turborepo.

## Stack

| Layer    | Technology                                     |
|----------|------------------------------------------------|
| Monorepo | Turborepo 2                                    |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4      |
| Backend  | Express 5 · Zod validation                     |
| ORM      | Drizzle ORM · drizzle-kit                      |
| Database | SQLite file via libSQL (`apps/backend/dev.db`) |
| Language | TypeScript (strict)                            |

## Getting Started

### Prerequisites

- Node.js 20.19+, 22.12+ or 24+

### 1. Install

```bash
npm install
```

### 2. Configure environment

```bash
cp apps/frontend/.env.local.example apps/frontend/.env.local
cp apps/backend/.env.example apps/backend/.env   # optional: DATABASE_URL defaults to file:./dev.db
```

### 3. Start dev

```bash
npm run dev
```

The backend applies the SQL migrations in `apps/backend/drizzle/` when it starts, so the database file is created and up to date without a setup step. After changing `src/db/schema.ts`, run `npm run db:generate --workspace backend` and restart the backend.

| Service  | URL                          |
|----------|------------------------------|
| Frontend | http://localhost:3000        |
| Backend  | http://localhost:3001        |
| Health   | http://localhost:3001/health |

The backend exposes `GET /health` and a `/users` CRUD resource (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `DELETE /:id`).

## Testing

`npm run test` runs the [Vitest](https://vitest.dev) tests of both apps through Turborepo. They need no database and no running backend.

- `apps/backend/test/health.test.ts`: `GET /health` answers `200` with `status: "ok"`.
- `apps/backend/test/users.test.ts`: `POST /users` creates a user, `GET /users` lists it, and an invalid email gets `400`. `apps/backend/vitest.config.mts` sets `DATABASE_URL=:memory:`, so the real Drizzle queries run against an in-memory libSQL database (created with `runMigrations()`), and `dev.db` is never touched.
- `apps/frontend/__tests__/page.test.tsx`: renders the home page (`src/app/page.tsx`) with React Testing Library in jsdom, with `fetch` stubbed, and checks the brand and the backend status line.

Backend requests go through [supertest](https://github.com/forwardemail/supertest) against the Express `app` from `src/app.ts`. Run the tests of one app with `npm run test --workspace backend` (or `frontend`).

## Rate limiting

Every route except `GET /health` is rate limited per client IP with [`express-rate-limit`](https://github.com/express-rate-limit/express-rate-limit), 100 requests per minute by default. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` headers; over the limit the backend answers `429 Too Many Requests` with `Retry-After`. The limiter is in `apps/backend/src/middleware/rate-limit.ts` and is registered in `apps/backend/src/app.ts`; give a route its own, stricter limit by adding another `rateLimit()` in front of it. Change the limits in `apps/backend/.env`:

| Variable               | Default | Description                                                                                           |
|------------------------|---------|-------------------------------------------------------------------------------------------------------|
| `RATE_LIMIT_MAX`       | `100`   | Requests per client IP per window                                                                     |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Window length in milliseconds                                                                         |
| `TRUST_PROXY`          | empty   | Proxies allowed to set `X-Forwarded-For` (see below)                                                  |

Set `TRUST_PROXY` only when the backend runs behind a reverse proxy or load balancer (nginx, a cloud load balancer, a hosting platform's proxy); without it every request seems to come from the proxy, so all clients share one limit. List the proxy addresses or subnets, comma-separated: `uniquelocal` covers the private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), `loopback` a proxy on the same host. If the proxy addresses are not known, a number trusts that many hops (e.g. `1`) whatever their address, so use a number only when the backend cannot be reached except through the proxy. When clients connect directly, leave it empty: a trusted `X-Forwarded-For` header would let any client choose its own IP. For the same reason the backend refuses to start with `TRUST_PROXY=true`. If the backend logs `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR`, requests arrive through a proxy that `TRUST_PROXY` does not trust yet. Counts are kept in memory per backend process and reset on restart. With several instances, give the limiter a shared store such as Redis (see the express-rate-limit docs).

## Scripts

| Command                                   | Description                                      |
|-------------------------------------------|--------------------------------------------------|
| `npm run dev`                             | Start all apps (watch)                           |
| `npm run build`                           | Build all apps                                   |
| `npm run check-types`                     | Type-check all apps                              |
| `npm run test`                            | Run the tests (Vitest)                           |
| `npm run lint`                            | Lint all apps                                    |
| `npm run format`                          | Format with Prettier                             |
| `npm run db:generate --workspace backend` | Generate a SQL migration from `src/db/schema.ts` |
| `npm run db:migrate --workspace backend`  | Apply pending migrations                         |
| `npm run db:studio --workspace backend`   | Open Drizzle Studio                              |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: Express REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
