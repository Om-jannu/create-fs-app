# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · Hono · PostgreSQL · Drizzle · Turborepo.

## Stack

| Layer    | Technology                                |
|----------|-------------------------------------------|
| Monorepo | Turborepo 2                               |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4 |
| Backend  | Hono 4 on Node.js · Zod validation        |
| ORM      | Drizzle ORM · drizzle-kit                 |
| Database | PostgreSQL 16 (Docker Compose)            |
| Language | TypeScript (strict)                       |

## Getting Started

### Prerequisites

- Node.js 20.19+, 22.12+ or 24+
- Docker with Docker Compose (for the database)

### 1. Install

```bash
npm install
```

### 2. Configure environment

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.local.example apps/frontend/.env.local
```

### 3. Start PostgreSQL

```bash
docker compose up -d postgres
```

### 4. Create the database tables

```bash
cd apps/backend && npm run db:push && cd ../..
```

### 5. Start dev

```bash
npm run dev
```

| Service  | URL                          |
|----------|------------------------------|
| Frontend | http://localhost:3000        |
| Backend  | http://localhost:3001        |
| Health   | http://localhost:3001/health |

The backend exposes `GET /health` and a `/users` CRUD resource (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `DELETE /:id`).

## Docker images

`docker-compose.yml` runs only the database. The frontend and backend each have a Dockerfile that builds from the project root. Run your package manager's install first (`npm install`, `pnpm install` or `yarn install`): the images install from the lockfile it writes.

```bash
docker build -f apps/backend/Dockerfile -t {{PROJECT_NAME}}-backend .
docker build -f apps/frontend/Dockerfile -t {{PROJECT_NAME}}-frontend .
# Frontend for a backend at another URL (the URL is built into the bundle):
docker build -f apps/frontend/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t {{PROJECT_NAME}}-frontend .
```

```bash
docker run -p 3001:3001 --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}" {{PROJECT_NAME}}-backend
docker run -p 3000:3000 {{PROJECT_NAME}}-frontend
```

Inside a container `localhost` is the container itself, so the backend reaches the PostgreSQL started by `docker compose up` on your machine through `host.docker.internal` (on Linux, add `--add-host=host.docker.internal:host-gateway` to `docker run`). `.dockerignore` keeps `.env` files out of the images. The backend reads its settings at run time from `apps/backend/.env` (copy it from `.env.example` first), and `-e` replaces the database URL from that file because `-e` takes precedence over `--env-file`. Docker reads `--env-file` values literally, so leave other values in it unquoted. The browser calls the backend at `NEXT_PUBLIC_API_URL`, which is built into the frontend bundle when the image is built: pass `--build-arg NEXT_PUBLIC_API_URL=<url>` to change it (the default is `http://localhost:3001`, the backend container above). The runtime images hold production dependencies only: the backend image has the backend's `dependencies` and its compiled `dist/` (with yarn 1, the production dependencies of every workspace), and the Next.js frontend image runs Next's standalone `server.js` with only the files it traces.

## Testing

`npm run test` runs the [Vitest](https://vitest.dev) tests of both apps through Turborepo. They need no database and no running backend.

- `apps/backend/test/health.test.ts`: `GET /health` answers `200` with `status: "ok"`.
- `apps/backend/test/users.test.ts`: `GET /users` returns the users, and `GET /users/:id` with a malformed id gets `400`. `vi.mock` replaces the Drizzle client (`src/db`) with a small query-builder stub, so no PostgreSQL is needed.
- `apps/frontend/__tests__/page.test.tsx`: renders the home page (`src/app/page.tsx`) with React Testing Library in jsdom, with `fetch` stubbed, and checks the brand and the backend status line.

Backend requests go through [supertest](https://github.com/forwardemail/supertest) to a Node server from `@hono/node-server`, as in production, so the rate limiter sees a real client address. Run the tests of one app with `npm run test --workspace backend` (or `frontend`).

## Rate limiting

Every route except `GET /health` is rate limited per client IP with [`hono-rate-limiter`](https://github.com/rhinobase/hono-rate-limiter), 100 requests per minute by default. IPv6 clients are counted per /64 network. Responses carry `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` headers; over the limit the backend answers `429 Too Many Requests` with `Retry-After`. The limiter is in `apps/backend/src/lib/rate-limit.ts` and is registered in `apps/backend/src/app.ts`; give a route its own, stricter limit by adding another `rateLimiter()` in front of it. Change the limits in `apps/backend/.env`:

| Variable               | Default | Description                                                                                           |
|------------------------|---------|-------------------------------------------------------------------------------------------------------|
| `RATE_LIMIT_MAX`       | `100`   | Requests per client IP per window                                                                     |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Window length in milliseconds                                                                         |
| `TRUST_PROXY`          | empty   | Proxies allowed to set `X-Forwarded-For` (see below)                                                  |

Set `TRUST_PROXY` only when the backend runs behind a reverse proxy or load balancer (nginx, a cloud load balancer, a hosting platform's proxy); without it every request seems to come from the proxy, so all clients share one limit. List the proxy addresses or subnets, comma-separated: `uniquelocal` covers the private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), `loopback` a proxy on the same host. If the proxy addresses are not known, a number trusts that many hops (e.g. `1`) whatever their address, so use a number only when the backend cannot be reached except through the proxy. When clients connect directly, leave it empty: a trusted `X-Forwarded-For` header would let any client choose its own IP. For the same reason the backend refuses to start with `TRUST_PROXY=true`. Counts are kept in memory per backend process and reset on restart. With several instances, give the limiter a shared store such as Redis (see the hono-rate-limiter docs).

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
| `npm run db:push --workspace backend`     | Push the schema directly (prototyping)           |
| `npm run db:studio --workspace backend`   | Open Drizzle Studio                              |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: Hono REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
