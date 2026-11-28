# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · Express · SQLite · Drizzle · Turborepo.

## Stack

| Layer    | Technology                                     |
|----------|------------------------------------------------|
| Monorepo | Turborepo 2                                    |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4      |
| Backend  | Express 4 · Zod validation                     |
| ORM      | Drizzle ORM · drizzle-kit                      |
| Database | SQLite file via libSQL (`apps/backend/dev.db`) |
| Language | TypeScript (strict)                            |

## Getting Started

### Prerequisites

- Node.js 20.12+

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
| `npm run db:studio --workspace backend`   | Open Drizzle Studio                              |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: Express REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
