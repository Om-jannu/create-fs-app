# create-fs-app templates

Official and community templates for [create-fs-app](https://github.com/Om-jannu/create-fs-app).

> You don't need to clone this folder to use create-fs-app.
> Run `npx create-fs-app@latest my-app` and the CLI downloads the parts it needs from GitHub.

---

## Table of Contents

- [Official Templates](#official-templates)
- [Contributed Templates](#contributed-templates)
- [Parts Layout](#parts-layout)
- [Adding a Part](#adding-a-part)
- [Registry Format](#registry-format)
- [Contributed Template Structure](#contributed-template-structure)
- [Local Development with the CLI](#local-development-with-the-cli)
- [Contributing a Template](#contributing-a-template)

---

## Official Templates
Official stacks are maintained by the create-fs-app team. The wizard and the stack flags (`--frontend`, `--backend`, `--database`, `--orm`) choose from this set.
There are **48 official stacks**: 3 frontends × 4 backends × 4 database and ORM pairs. Each is composed from [parts](#parts-layout) and listed in `registry.v4.json`.
| Frontend | Backend | Database and ORM |
|----------|---------|------------------|
| Next.js 16 (App Router) | NestJS 12 | PostgreSQL 19 + Prisma 8 |
| React 19 (Vite) | Express 5 | PostgreSQL 19 + Drizzle |
| Vue 3 (Vite) | Hono 5 | MongoDB 9 + Mongoose 9 |
| | Fastify 5 | SQLite (libSQL) + Drizzle |
The key is `turborepo-<frontend>-<backend>-<database>-<orm>`, for example `turborepo-vue-hono-sqlite-drizzle` (`nextjs` and `nestjs` in keys, `next.js` and `nest.js` in the registry `stack`). `create-fs-app list` shows all of them.
### Common to all official templates

- Turborepo with npm workspaces (`apps/frontend`, `apps/backend`, `packages/*`)
- Strict TypeScript, ESLint and Prettier
- Tailwind CSS v4
- A status page in the frontend that calls the backend's `/health` endpoint
- A `users` CRUD API with request validation
- Docker Compose for the database (PostgreSQL and MongoDB stacks; the SQLite stacks need no database server)
- Vitest tests for the frontend and the backend (`npm run test`, no running database needed)
- Root `engines.node` `^22.12.0 || >=24.0.0`

The CLI unit tests compose all 48 stacks (with and without `--auth jwt`). CI also scaffolds the stacks with the CLI, installs them, builds them and runs their tests on Node 22 and 24, with `--auth jwt` (`packages/cli/scripts/e2e-templates.mjs`): all 48 on `master` and weekly, a bounded set on pull requests (`.github/scripts/ci-plan.mjs`).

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

## Parts Layout
Official stacks are not stored as 48 project folders. The CLI composes a project from one part per slot, and the registry lists which combinations exist.
```
templates/parts/
├── base/turborepo/              # root package.json, turbo.json, packages/{eslint-config,typescript-config}
├── frontend/{next.js,react,vue}/
├── backend/{nest.js,express,hono,fastify}/
├── data/{postgresql-prisma,postgresql-drizzle,mongodb-mongoose,sqlite-drizzle}/
├── auth/jwt/                    # added with --auth jwt
└── catalog.json                 # optional: versions for "catalog:" dependencies
```
Inside a part:
| Path | Meaning |
|------|---------|
| `part.json` | Manifest: `name`, `slot`, `capabilities`, `requires`, `overrides`, and a `registry` block with the facts the registry needs (names, notes, feature lines, ports, routes) |
| `files/` | Copied into the project |
| `variants/<slot>=<name>/` | Copied only when the part chosen for that slot is `<name>` (glue between two parts, for example `data/postgresql-prisma/variants/backend=nest.js/`) |
| `variants/capability=<c>/` | Copied only when a chosen part lists `<c>` in `capabilities` (every Dockerfile needs `docker`) |
| `compose.service.yml`, `compose.volumes.yml` | Docker Compose fragments of a database part |
| `readme/NN-*.md` | Sections of the generated README, ordered by file name across parts; `*.cont.md` continues the previous section |
| `agents/NN-*.md` | Sections of the generated `AGENTS.md`, joined like the README sections (same `variants/<...>/agents/` folders, same markers plus `{{LOCKFILE}}` and `<!-- if welcome -->`). Keep it short and factual: an agent reads it every session |
Two parts that provide the same file are an error, except `package.json` and `turbo.json` (deep merged) and `.gitignore`, `.dockerignore` and `.env.example` (lines appended). To replace a file from an earlier part, list its path in `overrides`. The full rules are in the header of `packages/cli/src/core/compose.ts`.
---
## Adding a Part
Adding one value to a slot (for example a fifth backend) creates stacks with every value of the other slots, so the new part has to work with all of them.
1. Create `templates/parts/<slot>/<name>/` with `part.json`, `files/` and, where needed, `readme/`, `agents/`, `variants/` and compose fragments. Set `"slot"` and a `registry` block (copy one from a part in the same slot). Use `{{PROJECT_NAME}}` and `my-app` as in [Placeholders](#placeholders).
2. Add the glue for each existing part it meets, as `variants/<slot>=<name>/` in the data or frontend part, or the reverse.
3. If the part only works with some others, say so in `requires` (the JWT part lists the backends it supports).
4. Regenerate the registry and validate it:
   ```bash
   node templates/scripts/build-registry.mjs    # writes templates/registry.v4.json (--check only compares)
   node templates/scripts/validate-registry.mjs
   ```
   New stacks get a UUID v4 that stays the same afterwards. Do not edit `registry.v4.json` by hand, and never change `registry.json` (it is frozen for old CLIs).
5. Build the CLI and test a composed project:
   ```bash
   pnpm --filter create-fs-app run build
   node packages/cli/dist/index.js my-test-app <stack flags> --local-templates "$PWD/templates" --no-git
   node packages/cli/scripts/e2e-templates.mjs --template <key> [--auth]
   ```
   Run `pnpm --filter create-fs-app test` too: it composes every stack.
6. `pnpm --filter create-fs-app run build` copies the registry into the CLI's bundled fallback (`packages/cli/src/core/registry.fallback.json`); commit that file.
---
## Contributed Template Structure
Contributed templates are still complete project folders (`templates/templates/<key>/`, a folder you create in your pull request, or the `subfolder` of their entry):
```
my-template/
├── apps/
│   ├── frontend/
│   └── backend/
├── packages/
├── docker-compose.yml
├── turbo.json
├── package.json               # root, "name": "my-app"
└── README.md                  # "# {{PROJECT_NAME}}"
```
### Placeholders

When it scaffolds a template, the CLI:

- sets the `name` of the root, `apps/frontend` and `apps/backend` `package.json` files (`<name>`, `<name>-frontend`, `<name>-backend`)
- replaces `{{PROJECT_NAME}}` in text files (`.md`, `.json`, `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.vue`, `.html`, `.css`, `.yml`, `.yaml`, `.env*`)
- replaces `@my-app/` scoped package names and `"name": "my-app"` (npm names cannot contain `{{ }}`)

Use `{{PROJECT_NAME}}` everywhere else, for example in `docker-compose.yml`, `.env.example` and the README title.

### Build check

A template (or a composed stack) must pass, from a fresh copy: `npm install`, `npm run build`, `npm run lint`, and the backend `start` script must point at a file that exists after the build. The e2e script checks the first two and the entry file, and also runs `npm run test` (official templates have tests; a template without a `test` script fails this step):

```bash
pnpm --filter create-fs-app run build
node packages/cli/scripts/e2e-templates.mjs --template <key> [--auth] [--pm pnpm]
```

---

## Registry Format

The current CLI reads `templates/registry.v4.json` from `https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/templates/registry.v4.json`. A copy is bundled with the CLI for offline use. `registry.v4.json` is generated from the parts by `scripts/build-registry.mjs`; the 48 official entries have `"source": "parts"`.
`templates/registry.json` (version 3, 12 stacks) is frozen for CLIs 3.0 to 3.3 and is never edited. It is the v3.3.0 file with `"branch": "v3.3.0"`: those CLIs read it from `master` and download `templates/templates/<key>/` from that tag, where the folders still exist (they are not on `master` any more). It has `version` 3 and no `source` field. `packages/cli/test/registry-frozen.test.ts` fails when the file changes (sha256), parses it with the v3.3.0 schema and lists the folders at the tag with `git ls-tree`.

```json
{
  "version": 4,
  "repoUrl": "https://github.com/Om-jannu/create-fs-app",
  "branch": "master",
  "path": "templates",
  "official": {
    "turborepo-nextjs-hono-postgresql-drizzle": {
      "id": "<uuid-v4>",
      "source": "parts",
      "auth": ["jwt"],
      "description": "Next.js 16 App Router + Hono 5 REST API + PostgreSQL 19 + Drizzle ORM",
      "features": ["Turborepo monorepo", "Hono 5 on Node.js", "Rate limiting per client IP (hono-rate-limiter)"],
      "stack": {
        "monorepo": "turborepo",
        "frontend": "next.js",
        "backend": "hono",
        "database": "postgresql",
        "orm": "drizzle"
      },
      "supports": { "eslint": true, "prettier": true, "docker": true, "turbopack": true },
      "node": "^22.12.0 || >=24.0.0",
      "layers": {
        "frontend": { "path": "apps/frontend", "name": "Next.js", "package": "next", "version": "16", "port": 3000, "notes": ["App Router", "Tailwind CSS 4"] },
        "packages": { "path": "packages/*", "notes": ["eslint-config", "typescript-config"] },
        "backend":  { "path": "apps/backend", "name": "Hono", "package": "hono", "version": "5", "port": 3001, "notes": ["Zod", "rate limit"] },
        "orm":      { "path": "apps/backend/src/data", "name": "Drizzle", "package": "drizzle-orm", "version": "0.45", "notes": ["schema", "migrations"] },
        "database": { "name": "PostgreSQL", "version": "19", "port": 5432 }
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
| `path` | Folder of the registry files inside the repository |
| `source` | `parts` for official entries (composed from `templates/parts/`); absent for contributed entries, which are copied from their folder |
| `subfolder` (optional, per entry) | Template folder relative to `path`; default `templates/<key>` |
| `stack` | The five values the CLI matches against `--monorepo`, `--frontend`, `--backend`, `--database`, `--orm`. The CLI never parses keys. |
| `supports.docker` | `false` hides the Docker question and the `docker compose up -d` step |
| `supports.eslint`, `supports.prettier`, `supports.turbopack` | Informational |
| `node` | The template's root `package.json` `engines.node`, e.g. `^22.12.0 \|\| >=24.0.0`. Required for official entries, optional for contributed ones |
| `layers` | What the CLI shows for each part of the project (the layer log in create, dry-run and `info`). Keys: `frontend`, `backend`, `orm`, `database` (required inside `layers`) and `packages` (optional). Each layer may have `path` (folder in the template; `packages/*` style globs allowed), `name`, `package` (npm package that sets the version), `version` (major, `0.x` as `0.45`), `port` (integer) and `notes` (short facts). Required for official entries, optional for contributed ones; without it the CLI falls back to the stack labels |

Do not put `docker compose` in `notes`: the CLI adds it to the database layer when the template supports Docker and Docker is on. Read every `layers` value from the template's files; the validator checks them.

Stack values in use: `turborepo`; `next.js`, `react`, `vue`; `nest.js`, `express`, `hono`, `fastify`; `postgresql`, `mongodb`, `sqlite`; `prisma`, `mongoose`, `drizzle`. A new value becomes available in the CLI as soon as an official entry uses it.

**Rules** (checked by the validator):
- `version` is 4 (3 for the frozen `registry.json`); `repoUrl`, `branch`, `path` are set
- Every entry has `description`, `features`, `stack` (5 lowercase values) and `supports` (4 booleans)
- UUIDs are v4 and unique across both sections
- Official entries have no `contributor`, and no two share a `stack`; `registry.v4.json` has exactly the stacks of frontends × backends × data parts, each with `source: "parts"`
- Official entries have `node` and `layers`, and they match the template: `node` equals the root `engines.node`; every layer `path` exists (for a glob, the part before `*`); each layer's `version` equals the major of its `package` in `apps/frontend/package.json` (frontend) or `apps/backend/package.json` (backend, orm), dependencies or devDependencies; `frontend.port` equals `--port N` in the frontend `dev` script; `backend.port` equals `PORT=` in `apps/backend/.env.example`; when `docker-compose.yml` exists, its first image tag major equals `database.version` and its first host port equals `database.port`; with `supports.docker: false` there is no `docker-compose.yml`
- `node` and `layers`, when present on any entry, have the shape above (only the five layer keys, string fields non-empty, `port` a positive integer)
- Contributed entries have all three `contributor` fields and a key with a variant suffix that does not equal an official key

```bash
node templates/scripts/validate-registry.mjs                     # both registry files, from the repo root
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

# 3. Scaffold from your local templates (the folder that contains registry.v4.json)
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
