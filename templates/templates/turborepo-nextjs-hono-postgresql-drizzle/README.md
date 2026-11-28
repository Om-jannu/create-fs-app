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

- Node.js 20.12+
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

## Scripts

| Command                                   | Description                                      |
|-------------------------------------------|--------------------------------------------------|
| `npm run dev`                             | Start all apps (watch)                           |
| `npm run build`                           | Build all apps                                   |
| `npm run check-types`                     | Type-check all apps                              |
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
