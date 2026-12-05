# create-fs-app templates

Official and community templates for [create-fs-app](https://github.com/Om-jannu/create-fs-app).

> You don't need to clone this folder to use create-fs-app.
> Run `npx create-fs-app@latest my-app` and the CLI downloads the template it needs from GitHub.

---

## Table of Contents

- [Official Templates](#official-templates)
- [Contributed Templates](#contributed-templates)
- [Template Structure](#template-structure)
- [Registry Format (v3)](#registry-format-v3)
- [Local Development with the CLI](#local-development-with-the-cli)
- [Contributing a Template](#contributing-a-template)

---

## Official Templates

Official templates are maintained by the create-fs-app team. The wizard and the stack flags (`--frontend`, `--backend`, `--database`, `--orm`) choose from this set.

| Key | Stack |
|-----|-------|
| `turborepo-nextjs-nestjs-postgresql-prisma` | Next.js 16 · NestJS 12 · PostgreSQL 16 · Prisma 7 |
| `turborepo-nextjs-nestjs-mongodb-mongoose` | Next.js 16 · NestJS 12 · MongoDB 7 · Mongoose 9 |
| `turborepo-nextjs-express-postgresql-prisma` | Next.js 16 · Express 5 · PostgreSQL 16 · Prisma 7 |
| `turborepo-nextjs-express-mongodb-mongoose` | Next.js 16 · Express 5 · MongoDB 7 · Mongoose 9 |
| `turborepo-nextjs-express-sqlite-drizzle` | Next.js 16 · Express 5 · SQLite (libSQL) · Drizzle |
| `turborepo-nextjs-hono-postgresql-drizzle` | Next.js 16 · Hono 4 · PostgreSQL 16 · Drizzle |
| `turborepo-nextjs-fastify-postgresql-prisma` | Next.js 16 · Fastify 5 · PostgreSQL 16 · Prisma 7 |
| `turborepo-react-nestjs-postgresql-prisma` | React 19 (Vite) · NestJS 12 · PostgreSQL 16 · Prisma 7 |
| `turborepo-react-nestjs-mongodb-mongoose` | React 19 (Vite) · NestJS 12 · MongoDB 7 · Mongoose 9 |
| `turborepo-react-express-postgresql-prisma` | React 19 (Vite) · Express 5 · PostgreSQL 16 · Prisma 7 |
| `turborepo-react-express-mongodb-mongoose` | React 19 (Vite) · Express 5 · MongoDB 7 · Mongoose 9 |
| `turborepo-vue-express-postgresql-prisma` | Vue 3 (Vite) · Express 5 · PostgreSQL 16 · Prisma 7 |

### Common to all official templates

- Turborepo with npm workspaces (`apps/frontend`, `apps/backend`, `packages/*`)
- Strict TypeScript, ESLint and Prettier
- Tailwind CSS v4
- A status page in the frontend that calls the backend's `/health` endpoint
- A `users` CRUD API with request validation
- Docker Compose for the database (PostgreSQL and MongoDB templates; the SQLite template needs no database server)
- Vitest tests for the frontend and the backend (`npm run test`, no running database needed)
- Root `engines.node` `^20.19.0 || ^22.12.0 || >=24.0.0`

CI scaffolds every official template with the CLI, installs it, builds it and runs its tests on Node 20, 22 and 24, also with `--auth jwt` for NestJS and Express backends (`packages/cli/scripts/e2e-templates.mjs`).

---

## Contributed Templates

Contributed templates are community variants with extra tooling (GraphQL, tRPC, Redis, and so on). Each has a permanent **UUID v4** that stays the same if the key is renamed.

```bash
# Browse contributed templates and copy a UUID
npx create-fs-app@latest list --contributed

# Scaffold from a contributed template
npx create-fs-app@latest my-app --template <uuid>
```

To submit one, see [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## Template Structure

Every template lives in `templates/templates/<key>/` (the folder name equals the registry key):

```
templates/templates/turborepo-nextjs-express-postgresql-prisma/
├── apps/
│   ├── frontend/              # Next.js / React / Vue app ("name": "{{PROJECT_NAME}}-frontend")
│   │   ├── src/
│   │   ├── .env.local.example
│   │   └── package.json
│   └── backend/               # NestJS / Express / Hono / Fastify API ("name": "{{PROJECT_NAME}}-backend")
│       ├── src/
│       ├── .env.example
│       └── package.json
├── packages/
│   ├── eslint-config/         # @repo/eslint-config (exports ./base, ./next, ./react-internal)
│   └── typescript-config/     # @repo/typescript-config (base, node, nestjs, nextjs, react-library)
├── docker-compose.yml         # database only; absent in the SQLite template
├── turbo.json
├── package.json               # root, "name": "my-app"
└── README.md                  # "# {{PROJECT_NAME}}"
```

### Placeholders

When it scaffolds an official template, the CLI:

- sets the `name` of the root, `apps/frontend` and `apps/backend` `package.json` files (`<name>`, `<name>-frontend`, `<name>-backend`)
- replaces `{{PROJECT_NAME}}` in text files (`.md`, `.json`, `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.vue`, `.html`, `.css`, `.yml`, `.yaml`, `.env*`)
- replaces `@my-app/` scoped package names and `"name": "my-app"` (npm names cannot contain `{{ }}`)

Use `{{PROJECT_NAME}}` everywhere else, for example in `docker-compose.yml`, `.env.example` and the README title.

### Build check

A template must pass, from a fresh copy: `npm install`, `npm run build`, `npm run lint`, and the backend `start` script must point at a file that exists after the build. The e2e script checks the first two and the entry file, and also runs `npm run test` (official templates have tests; a template without a `test` script fails this step):

```bash
pnpm --filter create-fs-app run build
node packages/cli/scripts/e2e-templates.mjs --template <key> [--auth] [--pm pnpm]
```

---

## Registry Format (v3)

The CLI reads `templates/registry.json` from `https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/templates/registry.json`. A copy is bundled with the CLI for offline use.

```json
{
  "version": 3,
  "repoUrl": "https://github.com/Om-jannu/create-fs-app",
  "branch": "master",
  "path": "templates",
  "official": {
    "turborepo-nextjs-hono-postgresql-drizzle": {
      "id": "<uuid-v4>",
      "description": "Next.js 16 App Router + Hono 4 REST API + PostgreSQL 16 + Drizzle ORM",
      "features": ["Turborepo monorepo", "Hono 4 on Node.js", "Rate limiting per client IP (hono-rate-limiter)"],
      "stack": {
        "monorepo": "turborepo",
        "frontend": "next.js",
        "backend": "hono",
        "database": "postgresql",
        "orm": "drizzle"
      },
      "supports": { "eslint": true, "prettier": true, "docker": true, "turbopack": true },
      "node": "^20.19.0 || ^22.12.0 || >=24.0.0",
      "layers": {
        "frontend": { "path": "apps/frontend", "name": "Next.js", "package": "next", "version": "16", "port": 3000, "notes": ["App Router", "Tailwind CSS 4"] },
        "packages": { "path": "packages/*", "notes": ["eslint-config", "typescript-config"] },
        "backend":  { "path": "apps/backend", "name": "Hono", "package": "hono", "version": "4", "port": 3001, "notes": ["Zod", "rate limit"] },
        "orm":      { "path": "apps/backend/src/db", "name": "Drizzle", "package": "drizzle-orm", "version": "0.45", "notes": ["schema", "migrations"] },
        "database": { "name": "PostgreSQL", "version": "16", "port": 5432 }
      }
    }
  },
  "contributed": {
    "<template-key-with-variant>": {
      "id": "<uuid-v4>",
      "contributor": {
        "github": "username",
        "url": "https://github.com/username",
        "repoUrl": "https://github.com/username/template-repo"
      },
      "description": "One-line description",
      "features": ["Feature 1"],
      "stack": { "monorepo": "turborepo", "frontend": "next.js", "backend": "nest.js", "database": "postgresql", "orm": "prisma" },
      "supports": { "eslint": true, "prettier": true, "docker": true, "turbopack": true }
    }
  }
}
```

| Field | Meaning |
|-------|---------|
| `repoUrl`, `branch` | Repository and branch the CLI downloads templates from (as a GitHub tarball) |
| `path` | Folder of `registry.json` inside the repository |
| `subfolder` (optional, per entry) | Template folder relative to `path`; default `templates/<key>` |
| `stack` | The five values the CLI matches against `--monorepo`, `--frontend`, `--backend`, `--database`, `--orm`. The CLI never parses keys. |
| `supports.docker` | `false` hides the Docker question and the `docker compose up -d` step |
| `supports.eslint`, `supports.prettier`, `supports.turbopack` | Informational |
| `node` | The template's root `package.json` `engines.node`, e.g. `^20.19.0 \|\| ^22.12.0 \|\| >=24.0.0`. Required for official entries, optional for contributed ones |
| `layers` | What the CLI shows for each part of the project (the layer log in create, dry-run and `info`). Keys: `frontend`, `backend`, `orm`, `database` (required inside `layers`) and `packages` (optional). Each layer may have `path` (folder in the template; `packages/*` style globs allowed), `name`, `package` (npm package that sets the version), `version` (major, `0.x` as `0.45`), `port` (integer) and `notes` (short facts). Required for official entries, optional for contributed ones; without it the CLI falls back to the stack labels |

Do not put `docker compose` in `notes`: the CLI adds it to the database layer when the template supports Docker and Docker is on. Read every `layers` value from the template's files; the validator checks them.

Stack values in use: `turborepo`; `next.js`, `react`, `vue`; `nest.js`, `express`, `hono`, `fastify`; `postgresql`, `mongodb`, `sqlite`; `prisma`, `mongoose`, `drizzle`. A new value becomes available in the CLI as soon as an official entry uses it.

**Rules** (checked by the validator):
- `version` is 3; `repoUrl`, `branch`, `path` are set
- Every entry has `description`, `features`, `stack` (5 lowercase values) and `supports` (4 booleans)
- UUIDs are v4 and unique across both sections
- Official entries have no `contributor`, their folder exists, and no two official entries share a `stack`
- Official entries have `node` and `layers`, and they match the template: `node` equals the root `engines.node`; every layer `path` exists (for a glob, the part before `*`); each layer's `version` equals the major of its `package` in `apps/frontend/package.json` (frontend) or `apps/backend/package.json` (backend, orm), dependencies or devDependencies; `frontend.port` equals `--port N` in the frontend `dev` script; `backend.port` equals `PORT=` in `apps/backend/.env.example`; when `docker-compose.yml` exists, its first image tag major equals `database.version` and its first host port equals `database.port`; with `supports.docker: false` there is no `docker-compose.yml`
- `node` and `layers`, when present on any entry, have the shape above (only the five layer keys, string fields non-empty, `port` a positive integer)
- Contributed entries have all three `contributor` fields and a key with a variant suffix that does not equal an official key

```bash
node templates/scripts/validate-registry.mjs                     # from the repo root
node templates/scripts/validate-registry.mjs --file other.json   # validate another file
```

create-fs-app 2.x reads the older v2 registry in the `create-fs-app-templates` repository; that file is not updated anymore.

---

## Local Development with the CLI

Test template changes without pushing to GitHub:

```bash
# 1. Clone the monorepo (CLI in packages/cli, templates in templates/)
git clone https://github.com/Om-jannu/create-fs-app.git
cd create-fs-app

# 2. Build the CLI
pnpm install && pnpm --filter create-fs-app run build

# 3. Scaffold from your local templates (the folder that contains registry.json)
node packages/cli/dist/index.js my-test-app \
  --frontend next.js --backend hono \
  --local-templates "$PWD/templates" --no-git
```

To test a pushed branch through GitHub instead, set `CFA_TEMPLATES_REF=<branch>` (see the root [CONTRIBUTING.md](../CONTRIBUTING.md)).

---

## Contributing a Template

See **[CONTRIBUTING.md](./CONTRIBUTING.md)**.

---

## License

MIT
