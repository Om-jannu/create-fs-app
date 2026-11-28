# {{PROJECT_NAME}}

Full-stack monorepo: React (Vite) · NestJS · PostgreSQL · Prisma · Turborepo.

## Stack

| Layer    | Technology                            |
|----------|---------------------------------------|
| Monorepo | Turborepo 2                           |
| Frontend | React 19 · Vite 6 · Tailwind CSS v4   |
| Backend  | NestJS 11 · class-validator · Swagger |
| ORM      | Prisma 7                              |
| Database | PostgreSQL 16 (Docker Compose)        |
| Language | TypeScript (strict)                   |

## Getting Started

### Prerequisites

- Node.js 20.12+
- Docker with Docker Compose (for the database)

### 1. Install

```bash
npm install   # also runs prisma generate
```

### 2. Configure environment

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

### 3. Start PostgreSQL

```bash
docker compose up -d postgres
```

### 4. Create the database tables

```bash
cd apps/backend && npm run prisma:migrate && cd ../..
```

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

- `apps/frontend`: React (Vite) app
- `apps/backend`: NestJS REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
