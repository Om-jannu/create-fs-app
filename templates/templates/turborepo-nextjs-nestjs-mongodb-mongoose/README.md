# {{PROJECT_NAME}}

Full-stack monorepo: Next.js · NestJS · MongoDB · Mongoose · Turborepo.

## Stack

| Layer    | Technology                                |
|----------|-------------------------------------------|
| Monorepo | Turborepo 2                               |
| Frontend | Next.js 16 · App Router · Tailwind CSS v4 |
| Backend  | NestJS 11 · class-validator · Swagger     |
| ODM      | Mongoose 8                                |
| Database | MongoDB 7 (Docker Compose)                |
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

### 3. Start MongoDB

```bash
docker compose up -d mongo
```

### 4. Start dev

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

| Command               | Description            |
|-----------------------|------------------------|
| `npm run dev`         | Start all apps (watch) |
| `npm run build`       | Build all apps         |
| `npm run check-types` | Type-check all apps    |
| `npm run lint`        | Lint all apps          |
| `npm run format`      | Format with Prettier   |

## Layout

- `apps/frontend`: Next.js app
- `apps/backend`: NestJS REST API
- `packages/eslint-config`: shared ESLint configs
- `packages/typescript-config`: shared TypeScript configs
