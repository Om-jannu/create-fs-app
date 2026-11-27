# {{PROJECT_NAME}}

Full-stack monorepo — Next.js · Express · PostgreSQL · Prisma · Turborepo.

## Stack

| Layer    | Technology                             |
|----------|----------------------------------------|
| Monorepo | Turborepo 2 (TUI, remote cache ready)  |
| Frontend | Next.js 16 · App Router · Tailwind CSS |
| Backend  | Express 4 · Zod validation             |
| ORM      | Prisma 5                               |
| Database | PostgreSQL 16                          |
| Language | TypeScript (strict)                    |

## Getting Started

### Prerequisites
- Node.js 20+ · Docker & Docker Compose

### 1. Install
```bash
npm install   # also runs prisma generate automatically
```

### 2. Configure environment ⚠️
```bash
cp apps/backend/.env.example  apps/backend/.env
cp apps/frontend/.env.local.example  apps/frontend/.env.local
```

### 3. Start PostgreSQL
```bash
docker-compose up -d postgres
```

### 4. Run migrations
```bash
cd apps/backend && npm run prisma:migrate && cd ../..
```

### 5. Start dev
```bash
npm run dev
```

| Service  | URL                       |
|----------|---------------------------|
| Frontend | http://localhost:3000     |
| Backend  | http://localhost:3001     |
| Health   | http://localhost:3001/health |

## Scripts

| Command               | Description            |
|-----------------------|------------------------|
| `npm run dev`         | Start all (watch)      |
| `npm run build`       | Build all              |
| `npm run check-types` | Type-check all         |
| `npm run lint`        | Lint all               |
| `npm run format`      | Prettier               |
