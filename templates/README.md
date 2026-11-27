# create-fs-app-templates

Official and community templates for [create-fs-app](https://github.com/Om-jannu/create-fs-app).

> This repo is the template source for the CLI — you don't need to clone it to use create-fs-app.  
> Just run `npx create-fs-app my-app` and the CLI fetches templates automatically.

---

## Table of Contents

- [Official Templates](#official-templates)
- [Contributed Templates](#contributed-templates)
- [Template Structure](#template-structure)
- [Registry Format](#registry-format)
- [Local Development with the CLI](#local-development-with-the-cli)
- [Contributing a Template](#contributing-a-template)

---

## Official Templates

Official templates are built and maintained by the create-fs-app team.  
They are the primary targets of the interactive wizard and stack flags.

| Key | Stack |
|-----|-------|
| `turborepo-nextjs-nestjs-postgresql-prisma` | Next.js 16 · NestJS 11 · PostgreSQL 16 · Prisma 5 |
| `turborepo-nextjs-express-postgresql-prisma` | Next.js 15 · Express 4 · PostgreSQL 16 · Prisma 5 |
| `turborepo-nextjs-nestjs-mongodb-mongoose` | Next.js 16 · NestJS 11 · MongoDB 7 · Mongoose 8 |
| `turborepo-nextjs-express-mongodb-mongoose` | Next.js 15 · Express 4 · MongoDB 7 · Mongoose 8 |
| `turborepo-react-nestjs-postgresql-prisma` | React 19 (Vite) · NestJS 11 · PostgreSQL 16 · Prisma 5 |
| `turborepo-react-express-postgresql-prisma` | React 19 (Vite) · Express 4 · PostgreSQL 16 · Prisma 5 |
| `turborepo-react-nestjs-mongodb-mongoose` | React 19 (Vite) · NestJS 11 · MongoDB 7 · Mongoose 8 |
| `turborepo-react-express-mongodb-mongoose` | React 19 (Vite) · Express 4 · MongoDB 7 · Mongoose 8 |

### Common features across all official templates

- ✅ Turborepo monorepo — optimised task pipeline
- ✅ TypeScript strict mode throughout
- ✅ Tailwind CSS v4
- ✅ Shared packages (`packages/shared`, `packages/eslint-config`, `packages/typescript-config`)
- ✅ Docker Compose for local database
- ✅ ESLint + Prettier
- ✅ Example CRUD API + matching frontend page

---

## Contributed Templates

Contributed templates are community-built variants with additional tooling (GraphQL, tRPC, Redis, custom auth, etc.).

Each contributed template has a permanent **UUID v4** that never changes even if the key is renamed.

```bash
# Browse contributed templates and copy a UUID
npx create-fs-app list --contributed

# Scaffold from a contributed template
npx create-fs-app my-app --template <uuid>
```

To submit your own contributed template, see [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## Template Structure

Every template (official and contributed) lives under `templates/<key>/` and follows this layout:

```
templates/turborepo-nextjs-nestjs-postgresql-prisma/
├── apps/
│   ├── web/               # Frontend (Next.js / React / Vue)
│   │   ├── src/
│   │   ├── package.json   # contains "my-app" placeholder
│   │   └── ...
│   └── api/               # Backend (NestJS / Express / Fastify / Koa)
│       ├── src/
│       ├── package.json   # contains "my-app" placeholder
│       └── ...
├── packages/
│   ├── shared/            # Shared TypeScript types & utilities
│   ├── eslint-config/     # Shared ESLint config
│   └── typescript-config/ # Shared tsconfig bases
├── docker-compose.yml
├── turbo.json
├── package.json           # Root — contains "my-app" placeholder
└── .env.example
```

### Placeholder convention

The CLI automatically replaces the string `my-app` everywhere in file contents and file names with the user's chosen project name.  
Use `my-app` as the canonical placeholder in all template files.

---

## Registry Format

The CLI reads `registry.json` at the repo root. The current schema is **version 2**:

```json
{
  "version": 2,
  "repoUrl": "https://github.com/Om-jannu/create-fs-app-templates",
  "branch": "master",
  "official": {
    "<template-key>": {
      "id": "<uuid-v4>",
      "description": "One-line description",
      "features": ["Feature 1", "Feature 2"],
      "supports": {
        "eslint": true,
        "prettier": true,
        "docker": true,
        "turbopack": false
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
      "features": ["Feature 1", "Feature 2"],
      "supports": {
        "eslint": true,
        "prettier": true,
        "docker": true,
        "turbopack": false
      }
    }
  }
}
```

**Rules:**
- Official entries must not have a `contributor` field
- Contributed entries must have all three `contributor` fields: `github`, `url`, `repoUrl`
- UUIDs must be v4 and unique across both sections
- A contributed key cannot exactly match an official key

Validate the registry:

```bash
node scripts/validate-registry.mjs
```

---

## Local Development with the CLI

Test template changes locally without pushing to GitHub:

```bash
# 1. Clone the monorepo (CLI in packages/cli, templates in templates/)
git clone https://github.com/Om-jannu/create-fs-app.git

# 2. Build and link the CLI
cd create-fs-app
pnpm install && pnpm build && (cd packages/cli && npm link)

# 3. Scaffold using your local templates
create-fs-app my-test-app \
  --frontend next.js --backend nest.js --database postgresql --orm prisma \
  --local-templates /path/to/create-fs-app/templates \
  --yes
```

---

## Contributing a Template

See **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the full guide on how to add a contributed template using `scripts/add-template.mjs`.

---

## License

MIT
