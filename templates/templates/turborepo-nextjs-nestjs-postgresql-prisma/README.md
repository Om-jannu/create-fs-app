# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · NestJS · PostgreSQL · Prisma · Turborepo.

## Stack

| Layer    | Technology                                |
|----------|-------------------------------------------|
| Monorepo | Turborepo 2                               |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4 |
| Backend  | NestJS 11 · class-validator · Swagger     |
| ORM      | Prisma 7                                  |
| Database | PostgreSQL 16 (Docker Compose)            |
| Language | TypeScript (strict)                       |

## Getting Started

### Prerequisites

- Node.js 20.19+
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
```

```bash
docker run -p 3001:3001 --env-file apps/backend/.env -e DATABASE_URL="postgresql://postgres:postgres@host.docker.internal:5432/{{PROJECT_NAME}}?schema=public" {{PROJECT_NAME}}-backend
docker run -p 3000:3000 {{PROJECT_NAME}}-frontend
```

Inside a container `localhost` is the container itself, so the backend reaches the PostgreSQL started by `docker compose up` on your machine through `host.docker.internal` (on Linux, add `--add-host=host.docker.internal:host-gateway` to `docker run`). `.dockerignore` keeps `.env` files out of the images. The backend reads its settings at run time from `apps/backend/.env` (copy it from `.env.example` first; with `--auth jwt` it holds `JWT_SECRET`, without which the backend exits), and `-e` replaces the database URL from that file because `-e` takes precedence over `--env-file`. Docker reads `--env-file` values literally, so leave other values in it unquoted. `NEXT_PUBLIC_API_URL` is read when the frontend image is built, so the frontend calls the default `http://localhost:3001`.

## Scripts

| Command                                      | Description                  |
|----------------------------------------------|------------------------------|
| `npm run dev`                                | Start all apps (watch)       |
| `npm run build`                              | Build all apps               |
| `npm run check-types`                        | Type-check all apps          |
| `npm run lint`                               | Lint all apps                |
| `npm run format`                             | Format with Prettier         |
| `npm run prisma:migrate --workspace backend` | Create and apply a migration |
| `npm run prisma:studio --workspace backend`  | Open Prisma Studio           |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: NestJS REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
