# Contributing a template

This folder holds all templates used by [create-fs-app](https://github.com/Om-jannu/create-fs-app): the parts the official stacks are composed from (`parts/`), the registry (`registry.v4.json`, generated; `registry.json` is the frozen v3 file for old CLIs), contributed template projects (`templates/<key>/`) and the scripts that maintain the registry.

There are two types of templates:

| Type | Who maintains | How to add |
|------|--------------|------------|
| **Official** | create-fs-app team | Maintainer PR: a part in `parts/`, then `build-registry.mjs` |
| **Contributed** | Community | Folder + `scripts/add-template.mjs` + PR (the entry goes into `registry.v4.json`) |

This guide covers **contributed templates**. The last section lists what an official template needs in addition.

---

## Table of Contents

- [What Makes a Good Contributed Template](#what-makes-a-good-contributed-template)
- [Template Key Convention](#template-key-convention)
- [Build the Template](#build-the-template)
- [Template Structure Requirements](#template-structure-requirements)
- [Register Your Template](#register-your-template)
- [Validate and Test](#validate-and-test)
- [Submit a Pull Request](#submit-a-pull-request)
- [Review Criteria](#review-criteria)
- [Official Templates](#official-templates)
- [Questions](#questions)

---

## What Makes a Good Contributed Template

A contributed template should:

- **Extend** an existing stack with something meaningfully different, e.g. GraphQL instead of REST, tRPC, Redis caching, multi-tenancy, Sentry
- **Be production-ready**: real project structure, not a toy example
- **Use the placeholders** (`{{PROJECT_NAME}}`, `my-app` in package names) so the CLI can rename the project
- **Include Docker Compose** for its database, or explain in the README how to run it locally
- **Install and build cleanly** with `npm install && npm run build` from a fresh copy

---

## Template Key Convention

A contributed key is the base pattern plus a **variant suffix**:

```
{monorepo}-{frontend}-{backend}-{database}-{orm}-{variant}
```

| Official key | Your contributed key |
|---|---|
| `turborepo-nextjs-nestjs-postgresql-prisma` | `turborepo-nextjs-nestjs-postgresql-prisma-graphql` |
| `turborepo-nextjs-nestjs-postgresql-prisma` | `turborepo-nextjs-nestjs-postgresql-prisma-trpc` |
| `turborepo-react-express-mongodb-mongoose` | `turborepo-react-express-mongodb-mongoose-redis` |

**Rules:**
- The key must **not** equal an official key: add a variant suffix
- Lowercase letters, numbers and hyphens only
- The suffix should be descriptive (not `v2` or `alt`)
- Key segments use `nextjs` and `nestjs`; the registry `stack` uses the CLI values `next.js` and `nest.js` (the script converts them)

---

## Build the Template

1. Build a working full-stack application with your stack variant.
2. Use `my-app` as the root `package.json` name and in scoped package names (`@my-app/...`), and `{{PROJECT_NAME}}` everywhere else (README title, `docker-compose.yml`, `.env.example`). The CLI replaces both with the real name.
3. Put secrets and URLs in `.env.example` files, never in code.
4. Make sure `npm install && npm run build` works from the template root, and that `docker compose up -d && npm run dev` starts the app.

---

## Template Structure Requirements

```
templates/<your-template-key>/
├── apps/
│   ├── frontend/          # package.json "name": "{{PROJECT_NAME}}-frontend" (the CLI sets it)
│   └── backend/           # package.json "name": "{{PROJECT_NAME}}-backend", with a "start" script
├── packages/
│   ├── eslint-config/
│   └── typescript-config/
├── docker-compose.yml
├── turbo.json
├── package.json           # root, "name": "my-app", npm workspaces
└── README.md              # "# {{PROJECT_NAME}}"
```

- The folder name must equal the registry key.
- Keep `apps/frontend` and `apps/backend`: the CLI renames those two packages and the JWT option edits `apps/backend`.
- The backend `start` script must run the built entry file (for example `node dist/index.js`); the e2e check fails when that file does not exist after `npm run build`.

---

## Register Your Template

`scripts/add-template.mjs` adds your entry to the `contributed` section of `registry.v4.json`.

### Interactive

```bash
node templates/scripts/add-template.mjs
```

### Non-interactive

```bash
node templates/scripts/add-template.mjs \
  --key        turborepo-nextjs-nestjs-postgresql-prisma-graphql \
  --description "NestJS + GraphQL (Apollo Server) variant" \
  --feature    "Turborepo monorepo" \
  --feature    "GraphQL API with Apollo Server" \
  --github     your-github-username \
  --github-url https://github.com/your-github-username \
  --repo-url   https://github.com/your-github-username/your-template-repo \
  --eslint --prettier --docker
```

Add `--dry-run` to preview the entry without writing it.

### What the script does

1. Generates a UUID v4
2. Validates the key (no conflict with official keys, at least 6 segments)
3. Derives `stack` from the first 5 key segments and prints it for you to confirm
4. Appends the entry to `contributed` in `registry.v4.json` and prints it

### Fields

| Flag | Required | Description |
|------|----------|-------------|
| `--key` | yes | Unique key with variant suffix |
| `--description` | yes | One-line summary shown in `create-fs-app list --contributed` |
| `--github` | yes | Your GitHub username |
| `--github-url` | yes | Your GitHub profile URL |
| `--repo-url` | yes | Repository where you develop the template (shown as its source) |
| `--feature <text>` | no | Repeatable feature bullet |
| `--subfolder <path>` | no | Template folder relative to `templates/` (default `templates/<key>`) |
| `--eslint`, `--prettier`, `--docker` | no | The template ships ESLint config, Prettier config, `docker-compose.yml` |
| `--turbopack` | no | Next.js template (informational) |

Contributed entries may also carry `node` (your root `engines.node`) and `layers` (the frontend, backend, ORM and database the CLI shows in its layer log); both are optional for contributed templates and required for official ones. Add them by hand after running the script; see [Registry Format](./README.md#registry-format) for the fields. When present, `validate-registry.mjs` checks their shape.

The CLI downloads contributed templates from this repository (`repoUrl`, `branch` and `path` at the top of `registry.v4.json`), so the template files must be part of your PR.

---

## Validate and Test

From the repository root:

```bash
# Registry structure, UUIDs, stack values, folders (both registry files)
node templates/scripts/validate-registry.mjs

# Scaffold your template with the local CLI, without network access
pnpm install && pnpm --filter create-fs-app run build
node packages/cli/dist/index.js my-test-app --template <your-uuid> \
  --local-templates "$PWD/templates" --no-git
cd my-test-app && npm install && npm run build
```

The validator checks:
- `version` 3 (`registry.json`) or 4 (`registry.v4.json`) and the top-level `repoUrl`, `branch`, `path`, `official`
- Required fields on every entry: `description`, `features`, `stack` (5 lowercase values), `supports` (4 booleans)
- UUID v4 format, no duplicate UUIDs across both sections
- Official entries: no `contributor`, no two entries with the same `stack`; in `registry.v4.json` every entry matches its parts (versions, ports, `node`, Docker support) and the set is frontends × backends × data parts
- Contributed entries: all `contributor` fields, key with a variant suffix that does not equal an official key; a missing folder is a warning

CI runs the validator on every pull request.

---

## Submit a Pull Request

1. **Fork** the repository
2. Create a branch: `git checkout -b add-template/your-variant-name`
3. Add your template to `templates/templates/<your-template-key>/` (or the `subfolder` you register)
4. Run `node templates/scripts/add-template.mjs` to register it
5. Run `node templates/scripts/validate-registry.mjs` (must pass) and the scaffold test above
6. Commit, push and open a pull request that describes what your template adds

---

## Review Criteria

A contributed template PR is merged when it:

- [ ] Passes `validate-registry.mjs`
- [ ] Follows the key convention (base + variant suffix)
- [ ] Has a folder that matches the registry key
- [ ] Uses `{{PROJECT_NAME}}` / `my-app` consistently
- [ ] Installs and builds from a fresh scaffold
- [ ] Has a working `docker-compose.yml` (or documents the database setup)
- [ ] Has all contributor fields filled in
- [ ] Explains in the description what makes it different from the official template

---

## Official Templates
Official stacks are composed from parts, so there is no folder per stack. To change an official stack, edit the part (`templates/parts/<slot>/<name>/`): a change to one part changes every stack that uses it. To add a frontend, backend or data part, follow [Adding a Part](./README.md#adding-a-part) and check:
- The new part works with every part of the other slots (each pair becomes an official stack), with the glue in `variants/`.
- `node templates/scripts/build-registry.mjs` regenerates `registry.v4.json` (CI runs it with `--check`), and `node templates/scripts/validate-registry.mjs` passes.
- Generated projects keep `apps/frontend`, `apps/backend`, `apps/backend/.env.example`, `apps/frontend/.env.local.example` (Next.js) or `.env.example` (Vite), root `engines.node` `^22.12.0 || >=24.0.0` and the shared `packages/{eslint-config,typescript-config}`.
- `npm run lint` passes with `--max-warnings 0`, and the frontend and backend have a Vitest `test` script that passes without a running database.
- `node packages/cli/scripts/e2e-templates.mjs --template <key> --auth` passes for a stack that uses the new part. The CI `e2e` matrix is generated by `.github/scripts/ci-plan.mjs` from `registry.v4.json`, so a new stack is tested automatically: on a pull request when it includes a changed part, and always on `master`. If you add a part, check that `node --test '.github/scripts/*.test.mjs'` still passes (it expects 48 stacks and the pairwise sizes).
- `pnpm --filter create-fs-app run build` afterwards, which copies the registry into the CLI's bundled fallback (`packages/cli/src/core/registry.fallback.json`); commit that file too.
Never edit `registry.json`: it is the frozen v3 file that CLIs 3.0 to 3.3 read (`registry-frozen.test.ts` fails on any change).
---
## Questions

- **Issues:** https://github.com/Om-jannu/create-fs-app/issues
- **Questions and template requests:** https://github.com/Om-jannu/create-fs-app/issues/new/choose

---

By contributing you agree your template will be available under the **MIT License**.
