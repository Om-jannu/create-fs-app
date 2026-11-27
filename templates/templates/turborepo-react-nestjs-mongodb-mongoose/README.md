# {{PROJECT_NAME}}

Full-stack monorepo — React (Vite) · Express · MongoDB · Mongoose · Turborepo.

## Stack

| Layer    | Technology                            |
|----------|---------------------------------------|
| Monorepo | Turborepo 2 (TUI, remote cache ready) |
| Frontend | React 19 · Vite · Tailwind CSS v4     |
| Backend  | Express 4 · Zod validation            |
| ODM      | Mongoose 8                            |
| Database | MongoDB 7                             |
| Language | TypeScript (strict)                   |

## Getting Started

### Prerequisites
- Node.js 20+ · Docker & Docker Compose

### 1. Install
```bash
npm install
```

### 2. Configure environment ⚠️
```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

### 3. Start MongoDB
```bash
docker-compose up -d mongo
```

### 4. Start dev
```bash
npm run dev
```

| Service  | URL                          |
|----------|------------------------------|
| Frontend | http://localhost:3000        |
| Backend  | http://localhost:3001        |
| Health   | http://localhost:3001/health |

## Scripts

| Command               | Description          |
|-----------------------|----------------------|
| `npm run dev`         | Start all (watch)    |
| `npm run build`       | Build all            |
| `npm run check-types` | Type-check all       |
| `npm run lint`        | Lint all             |
| `npm run format`      | Prettier             |
