# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · NestJS · PostgreSQL · Prisma · Turborepo.

## Stack

| Layer    | Technology                                |
|----------|-------------------------------------------|
| Monorepo | Turborepo 2                               |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4 |
| Backend  | NestJS 12 · class-validator · Swagger     |
| ORM      | Prisma 7                                  |
| Database | PostgreSQL 16 (Docker Compose)            |
| Language | TypeScript (strict)                       |

## Getting Started

### Prerequisites

- Node.js 20.19+, 22.12+ or 24+
- Docker with Docker Compose (for the database)

### 1. Install

```bash
npm install   # also runs prisma generate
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
cd apps/backend && npm run prisma:migrate && cd ../..
```

`prisma:migrate` writes SQL migrations to `apps/backend/prisma/migrations/`. Commit that folder; `prisma:migrate:prod` (`prisma migrate deploy`) applies it in production.

### 5. Start dev

```bash
npm run dev
```

| Service  | URL                          |
|----------|------------------------------|
| Frontend | http://localhost:3000        |
| Backend  | http://localhost:3001        |
| Swagger  | http://localhost:3001/api    |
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
docker run -p 3001:3001 --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}?schema=public" {{PROJECT_NAME}}-backend
docker run -p 3000:3000 {{PROJECT_NAME}}-frontend
```

Inside a container `localhost` is the container itself, so the backend reaches the PostgreSQL started by `docker compose up` on your machine through `host.docker.internal` (on Linux, add `--add-host=host.docker.internal:host-gateway` to `docker run`). `.dockerignore` keeps `.env` files out of the images. The backend reads its settings at run time from `apps/backend/.env` (copy it from `.env.example` first; with `--auth jwt` it holds `JWT_SECRET`, without which the backend exits), and `-e` replaces the database URL from that file because `-e` takes precedence over `--env-file`. Docker reads `--env-file` values literally, so leave other values in it unquoted. The browser calls the backend at `NEXT_PUBLIC_API_URL`, which is built into the frontend bundle when the image is built: pass `--build-arg NEXT_PUBLIC_API_URL=<url>` to change it (the default is `http://localhost:3001`, the backend container above). The runtime images hold production dependencies only: the backend image has the backend's `dependencies` and its compiled `dist/` (with yarn 1, the production dependencies of every workspace), and the Next.js frontend image runs Next's standalone `server.js` with only the files it traces.

The backend image includes the Prisma CLI and `apps/backend/prisma/migrations`, so it can apply the migrations you created with `npm run prisma:migrate` (create them before building the image):

```bash
docker run --rm --add-host=host.docker.internal:host-gateway --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}?schema=public" {{PROJECT_NAME}}-backend npx prisma migrate deploy
```

## Testing

`npm run test` runs the [Vitest](https://vitest.dev) tests of both apps through Turborepo. They need no database and no running backend.

- `apps/backend/test/health.test.ts`: `GET /health` answers `200` with `status: "ok"` (a test module with `AppController` only).
- `apps/backend/test/users.test.ts`: `GET /users` returns the users, and `PATCH /users/:id` with an invalid email gets `400` from the `ValidationPipe` (same options as `src/main.ts`). The test module holds only `UsersController` and `UsersService`, with `PrismaService` replaced by a mock, so it never connects to PostgreSQL.
- `apps/frontend/__tests__/page.test.tsx`: renders the home page (`src/app/page.tsx`) with React Testing Library in jsdom, with `fetch` stubbed, and checks the brand and the backend status line.

Backend requests go through [supertest](https://github.com/forwardemail/supertest) against the Nest application. Run the tests of one app with `npm run test --workspace backend` (or `frontend`).

## Rate limiting

Every route except `GET /health` is rate limited per client IP with [`@nestjs/throttler`](https://github.com/nestjs/throttler), 100 requests per minute by default. The throttler counts each route separately. Responses within the limit carry `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` headers; over the limit the backend answers `429 Too Many Requests` with `Retry-After`. `ThrottlerGuard` is registered globally in `apps/backend/src/app.module.ts` with the options from `apps/backend/src/rate-limit.ts`. Opt a route out with `@SkipThrottle()` or give it its own limit with `@Throttle()`. Change the limits in `apps/backend/.env`:

| Variable               | Default | Description                                                                                           |
|------------------------|---------|-------------------------------------------------------------------------------------------------------|
| `RATE_LIMIT_MAX`       | `100`   | Requests per client IP per window                                                                     |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Window length in milliseconds                                                                         |
| `TRUST_PROXY`          | empty   | Proxies allowed to set `X-Forwarded-For` (see below)                                                  |

Set `TRUST_PROXY` only when the backend runs behind a reverse proxy or load balancer (nginx, a cloud load balancer, a hosting platform's proxy); without it every request seems to come from the proxy, so all clients share one limit. List the proxy addresses or subnets, comma-separated: `uniquelocal` covers the private ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `fc00::/7`), `loopback` a proxy on the same host. If the proxy addresses are not known, a number trusts that many hops (e.g. `1`) whatever their address, so use a number only when the backend cannot be reached except through the proxy. When clients connect directly, leave it empty: a trusted `X-Forwarded-For` header would let any client choose its own IP. For the same reason the backend refuses to start with `TRUST_PROXY=true`. Counts are kept in memory per backend process and reset on restart. With several instances, give the throttler a shared storage such as Redis (see the `@nestjs/throttler` docs).

## Scripts

| Command                                      | Description                  |
|----------------------------------------------|------------------------------|
| `npm run dev`                                | Start all apps (watch)       |
| `npm run build`                              | Build all apps               |
| `npm run check-types`                        | Type-check all apps          |
| `npm run test`                               | Run the tests (Vitest)       |
| `npm run lint`                               | Lint all apps                |
| `npm run format`                             | Format with Prettier         |
| `npm run prisma:migrate --workspace backend` | Create and apply a migration |
| `npm run prisma:studio --workspace backend`  | Open Prisma Studio           |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: NestJS REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
