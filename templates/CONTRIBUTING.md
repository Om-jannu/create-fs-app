# Contributing to create-fs-app-templates

This repo holds all templates used by [create-fs-app](https://github.com/Om-jannu/create-fs-app).

There are two types of templates:

| Type | Who maintains | How to add |
|------|--------------|------------|
| **Official** | create-fs-app team only | Maintainer PR |
| **Contributed** | Community | `scripts/add-template.mjs` + PR |

This guide covers **contributed templates** — the community path.

---

## Table of Contents

- [What Makes a Good Contributed Template](#what-makes-a-good-contributed-template)
- [Template Key Convention](#template-key-convention)
- [Build the Template](#build-the-template)
- [Template Structure Requirements](#template-structure-requirements)
- [Register Your Template](#register-your-template)
- [Validate the Registry](#validate-the-registry)
- [Submit a Pull Request](#submit-a-pull-request)
- [Review Criteria](#review-criteria)
- [Questions](#questions)

---

## What Makes a Good Contributed Template

A contributed template should:

- **Extend** an existing official stack with something meaningfully different — e.g. GraphQL instead of REST, tRPC, Redis caching, multi-tenancy, Sentry, etc.
- **Be production-ready** — real project structure, not a toy example
- **Use the `my-app` placeholder** consistently so the CLI can rename it
- **Include Docker Compose** (or explain clearly how to run the database locally)
- **Be hosted on GitHub** — the CLI clones it from a public repo

---

## Template Key Convention

A contributed key must follow the base pattern plus a **variant suffix**:

```
{monorepo}-{frontend}-{backend}-{database}-{orm}-{variant}
```

Examples:

| Official key | Your contributed key |
|---|---|
| `turborepo-nextjs-nestjs-postgresql-prisma` | `turborepo-nextjs-nestjs-postgresql-prisma-graphql` |
| `turborepo-nextjs-nestjs-postgresql-prisma` | `turborepo-nextjs-nestjs-postgresql-prisma-trpc` |
| `turborepo-react-express-mongodb-mongoose` | `turborepo-react-express-mongodb-mongoose-redis` |

**Rules:**
- Your key must **not** exactly match any official key — add a variant suffix
- Use only lowercase letters, numbers, and hyphens
- The variant suffix should be descriptive (not `v2` or `alt`)

---

## Build the Template

1. Build a working full-stack application with your chosen stack variant
2. Replace your project name everywhere with the string `my-app` — the CLI will substitute the real name on scaffold
3. Replace any hardcoded secrets or localhost URLs with `.env.example` variables
4. Make sure `docker-compose up -d && npm install && npm run dev` works from the root

### Placeholder usage

The CLI replaces `my-app` in **file contents** and **file names**. Use it in:

- `package.json` → `"name": "my-app"`, `"name": "@my-app/web"`, etc.
- Docker service names
- README title
- Any import paths that include the project name

---

## Template Structure Requirements

```
your-template-key/
├── apps/
│   ├── web/
│   └── api/
├── packages/
│   ├── shared/
│   ├── eslint-config/
│   └── typescript-config/
├── docker-compose.yml
├── turbo.json
├── package.json          # Root — "name": "my-app"
└── .env.example
```

- Keep the directory flat inside `templates/` — no nesting beyond the template key
- The template key directory name must exactly match the registry key

---

## Register Your Template

Use the provided script to register your template in `registry.json`:

### Interactive (recommended for first-timers)

```bash
node scripts/add-template.mjs
```

The script will ask you for everything it needs.

### Non-interactive (CI / scripted)

```bash
node scripts/add-template.mjs \
  --key        turborepo-nextjs-nestjs-postgresql-prisma-graphql \
  --description "NestJS + GraphQL (Apollo Server) variant" \
  --feature    "Turborepo monorepo" \
  --feature    "GraphQL API with Apollo Server" \
  --feature    "Code-first schema with decorators" \
  --github     your-github-username \
  --github-url https://github.com/your-github-username \
  --repo-url   https://github.com/your-github-username/your-template-repo \
  --eslint --prettier --docker
```

### Preview without writing (`--dry-run`)

```bash
node scripts/add-template.mjs --key ... --dry-run
```

### What the script does

1. Generates a UUID v4 for your template
2. Validates the key (no conflict with official keys, correct segment count)
3. Appends your entry to the `contributed` section of `registry.json`
4. Prints the entry that was written

### Required fields

| Flag | Description |
|------|-------------|
| `--key` | Unique key with variant suffix |
| `--description` | One-line summary shown in `create-fs-app list --contributed` |
| `--github` | Your GitHub username |
| `--github-url` | Your GitHub profile URL |
| `--repo-url` | URL of the repo containing the template |

### Optional fields

| Flag | Description |
|------|-------------|
| `--feature <text>` | Repeatable — feature bullet points |
| `--subfolder <path>` | If the template lives in a subfolder of your repo |
| `--eslint` | Template ships an ESLint config |
| `--prettier` | Template ships a Prettier config |
| `--docker` | Template ships docker-compose.yml |
| `--turbopack` | Template supports `--turbopack` (Next.js projects only) |

---

## Validate the Registry

After running `add-template.mjs`, validate the registry before opening a PR:

```bash
node scripts/validate-registry.mjs
```

This checks:
- Required fields on all entries
- UUID v4 format
- No duplicate UUIDs across official and contributed sections
- Official entries have no `contributor` field
- Contributed entries have all `contributor` fields
- Contributed keys do not exactly match official keys

The PR CI also runs this validator — it must pass before a merge.

---

## Submit a Pull Request

1. **Fork** this repo
2. Create a branch: `git checkout -b add-template/your-variant-name`
3. Add your template files to `templates/your-template-key/`
4. Run `node scripts/add-template.mjs` to register it
5. Run `node scripts/validate-registry.mjs` — must pass
6. Commit and push: `git commit -m "feat: add turborepo-nextjs-nestjs-postgresql-prisma-graphql"`
7. Open a Pull Request — describe what your template adds and why it's useful

---

## Review Criteria

A contributed template PR is merged when it:

- [ ] Passes `validate-registry.mjs`
- [ ] Key follows the naming convention (base + variant suffix)
- [ ] Template directory matches the registry key exactly
- [ ] `my-app` placeholder used consistently
- [ ] `docker-compose.yml` present and functional
- [ ] All required contributor fields filled in
- [ ] Description clearly states what makes this template different from the official version

---

## Questions

- **Issues:** https://github.com/Om-jannu/create-fs-app-templates/issues
- **Discussions:** https://github.com/Om-jannu/create-fs-app/discussions

---

By contributing you agree your template will be available under the **MIT License**.
