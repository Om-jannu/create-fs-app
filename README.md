<div align="center">
  <img src="https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/assets/banner.png" alt="create-fs-app: the triangle logo, the wordmark and the tagline &quot;Stop configuring. Start building.&quot;, beside a hatched column of the five project layers" width="1200"/>

  **Stop configuring. Start building.**

  A frontend, a backend and a database, wired together from one command.

  [![npm version](https://img.shields.io/npm/v/create-fs-app.svg)](https://www.npmjs.com/package/create-fs-app)
  [![npm downloads](https://img.shields.io/npm/dm/create-fs-app.svg)](https://www.npmjs.com/package/create-fs-app)
  [![License: ISC](https://img.shields.io/npm/l/create-fs-app.svg)](https://opensource.org/licenses/ISC)
  [![Node.js ^22.12 || >=24](https://img.shields.io/badge/node-%5E22.12%20%7C%7C%20%3E%3D24-brightgreen)](https://nodejs.org)

  <img src="https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/assets/command-run.png" alt="create-fs-app in a terminal: the success screen with the project ready, the layer log of apps and packages with versions and ports, and the next steps" width="800"/>

  <!-- Maintainer: to play the video inline on GitHub, edit README.md on github.com, drag assets/create-fs-app.mp4 into the editor and replace the link below with the user-attachments URL that GitHub inserts. -->
  ▶ [Watch the launch video (36 s)](https://github.com/Om-jannu/create-fs-app/blob/master/assets/create-fs-app.mp4)
</div>

---

## Table of Contents

- [Quick Start](#quick-start)
- [Interactive Wizard](#interactive-wizard)
- [Stack Flags](#stack-flags)
- [Official Templates](#official-templates)
- [JWT Authentication](#jwt-authentication)
- [AGENTS.md for AI coding tools](#agentsmd-for-ai-coding-tools)
- [Contributed and Custom Templates](#contributed-and-custom-templates)
- [All CLI Options](#all-cli-options)
- [Presets](#presets)
- [Commands Reference](#commands-reference)
- [Local Development](#local-development)
- [Requirements](#requirements)
- [Contributing](#contributing)

---

## Quick Start

```bash
# Interactive wizard: asks for everything you did not pass
npx create-fs-app@latest my-app

# Pick your stack and skip all prompts
npx create-fs-app@latest my-app \
  --frontend next.js \
  --backend  nest.js \
  --database postgresql \
  --orm      prisma

# Let the CLI choose defaults for anything missing
npx create-fs-app@latest my-app --frontend vue --yes

# See what would be created, without writing anything
npx create-fs-app@latest my-app --frontend next.js --backend hono --dry-run

# Use a preset
npx create-fs-app@latest my-app --preset saas-starter
```

Use `npx create-fs-app@latest` to always get the newest CLI; it does not check for updates itself.

> **Windows:** the commands in this README are written for a POSIX shell (bash, zsh, Git Bash, WSL). In PowerShell, put each command on one line (or end a line with a backtick instead of `\`) and use `curl.exe` instead of `curl`.

---

## Interactive Wizard

When you run the CLI in a terminal and a required value is missing (the project name or a stack field), a short wizard asks for it. Values you passed as flags or through `--preset` are filled in and their questions are skipped.

| Step | Choices |
|------|---------|
| Project name | validated as an npm package name and checked against existing folders |
| Monorepo | Turborepo |
| Frontend | Next.js, React (Vite), Vue (Vite) |
| Backend | NestJS, Express, Hono, Fastify |
| Database | PostgreSQL, MongoDB, SQLite |
| ORM / ODM | Prisma, Mongoose, Drizzle |
| Package manager | npm, pnpm, yarn (default: the one you ran the CLI with) |
| Extras | ESLint, Prettier, Docker (database compose file and app Dockerfiles, only if the template has Docker files), GitHub Actions CI, initialize git |
| Auth | None or JWT (all four backends) |
| Install dependencies | yes / no (default: no) |

Every list only shows values that have an official template with your earlier answers. For example, MongoDB only offers Mongoose and SQLite only offers Drizzle. When only one value is left, the wizard picks it for you and says so.

Each choice has a short hint next to it. Stack hints come from the template registry (for example `v16 · App Router` for Next.js, or `libSQL · no Docker` for SQLite); the package manager you ran the CLI with is marked `detected`.

The wizard ends with a **Review** step: the layer log of the project (each app and package, its framework version and port) plus your extras, auth and install choice. Then pick **Create project**, **Change an answer** (choose the answer to change; later stack answers that no longer fit are asked again) or **Cancel**. Ctrl+C prints `Cancelled` and exits without writing anything.

```text
  demo  Turborepo · npm · node ^22.12.0 || >=24.0.0
  ├─ apps/frontend        Next.js 16     :3000  App Router · Tailwind CSS 4
  ├─ packages/*           eslint-config · typescript-config
  ├─ apps/backend         NestJS 12      :3001  Swagger · rate limit
  ├─ apps/backend/prisma  Prisma 8              schema · migrations
  └─ database             PostgreSQL 19  :5432  docker compose
```

After you confirm, the CLI:
1. Copies the matching official template (from GitHub, the 24-hour cache, or `--local-templates`)
2. Sets the package names and replaces `{{PROJECT_NAME}}` with your project name
3. Applies your extras (removes ESLint, Prettier or Docker files you turned off, adds CI or JWT auth)
4. Initializes a git repository, unless you passed `--no-git`
5. Installs dependencies, only if you chose to (or passed `--install`)

Each step prints one line with its time when it finishes, for example `✓ Template copied from local templates  0.1s` or `✓ Dependencies installed (npm)  41.0s` (in a terminal, a spinner runs while the step works). At the end the CLI prints `✓ <name> is ready` with the total time, the layer log, and the next steps in order: `cd`, install (unless it already ran), copy the `.env.example` files, for `--auth jwt` how to set `JWT_SECRET` and create the password hash, `docker compose up -d` if the project has a `docker-compose.yml`, and `<pm> run dev`.

---

## Stack Flags

Pass the stack as flags to skip those questions.

```bash
npx create-fs-app@latest my-app \
  --monorepo   turborepo \
  --frontend   next.js \
  --backend    express \
  --database   postgresql \
  --orm        prisma \
  --auth       jwt \
  --ci \
  --package-manager pnpm
```

### Available values

| Flag | Values |
|------|--------|
| `--monorepo` | `turborepo` |
| `--frontend` | `next.js`, `react`, `vue` |
| `--backend` | `nest.js`, `express`, `hono`, `fastify` |
| `--database` | `postgresql`, `mongodb`, `sqlite` |
| `--orm` | `prisma`, `mongoose`, `drizzle` |
| `--package-manager` | `npm`, `pnpm`, `yarn` |
| `--auth` | `none`, `jwt` (`jwt` works with `nest.js`, `express`, `hono` and `fastify`) |
| `--agents` | a comma-separated list of `claude`, `cursor`, `copilot`, `kiro`, or `all`, or `none` (see [AGENTS.md](#agentsmd-for-ai-coding-tools)) |

Values are case-insensitive. Aliases: `nextjs` → `next.js`, `nestjs` → `nest.js`, `fastify-ts` → `fastify`, `postgres` → `postgresql`, `mongo` → `mongodb`.

You do not need to pass a field that has only one possible value: `--database mongodb` picks Mongoose, and `--monorepo` is always `turborepo`.

### Missing or invalid values

- **In a terminal:** the wizard asks for the missing values.
- **With `--yes`:** missing values get defaults (Next.js, NestJS, PostgreSQL, Prisma when available, otherwise the first value that fits).
- **Without a terminal (CI, scripts, piped input) and without `--yes`:** the CLI exits with code 1, lists the missing flags and their values, and suggests the `--yes` defaults:

  ```text
  ✗ Missing required options: --backend, --database, --orm
    No terminal to ask in.
      --backend   nest.js, express, hono, fastify
      --database  postgresql, mongodb, sqlite
      --orm       prisma, mongoose, drizzle
    Try: --backend nest.js --database postgresql --orm prisma
  ```

- **A value without a template** exits with code 1 and names the values that fit:

  ```text
  ✗ No template for Vue + Express + MongoDB + Prisma
    Vue + Express + MongoDB works with: mongoose
    Try: --orm mongoose
  ```

The CLI never prompts when stdin or stdout is not a terminal, or when the `CI` environment variable is set.

---

## Official Templates

There are **48 official stacks**: every combination of 3 frontends, 4 backends and 4 database and ORM pairs. Each is composed from the parts in [`templates/parts/`](https://github.com/Om-jannu/create-fs-app/tree/master/templates/parts) and listed in the registry. CI composes all 48 on Node 22 and 24, and runs a full install, build and test on the 12 original stacks. Every stack is a Turborepo with `apps/frontend`, `apps/backend` and shared `packages/{eslint-config,typescript-config}`, written in strict TypeScript with Tailwind CSS v4.

| Frontend | Backend | Database and ORM |
|----------|---------|------------------|
| Next.js 16 (App Router) | NestJS 12 | PostgreSQL 19 + Prisma 8 |
| React 19 (Vite) | Express 5 | PostgreSQL 19 + Drizzle |
| Vue 3 (Vite) | Hono 5 | MongoDB 9 + Mongoose 9 |
| | Fastify 5 | SQLite (libSQL) + Drizzle |

3 × 4 × 4 = 48. The key of a stack is `turborepo-<frontend>-<backend>-<database>-<orm>`, for example `turborepo-vue-hono-sqlite-drizzle` or `turborepo-nextjs-nestjs-postgresql-prisma` (`nextjs` for Next.js, `nestjs` for NestJS). JWT auth (`--auth jwt`) is available on all four backends.

PostgreSQL and MongoDB stacks include a `docker-compose.yml` for the database and a Dockerfile for each app (`apps/frontend`, `apps/backend`) that builds from the project root after you install dependencies (the image installs from your npm, pnpm or yarn lockfile). The SQLite stacks store data in `apps/backend/dev.db` and apply its migrations on startup, so `npm run dev` works right away.

Every generated project includes Vitest tests for the frontend and the backend that need no running database; run them with `npm run test` (Turborepo runs `test` in each app).

```bash
npx create-fs-app@latest list          # all 48 official stacks, grouped by frontend
npx create-fs-app@latest list prisma   # keyword search (frontend, backend, database or ORM)
npx create-fs-app@latest info nextjs-hono-postgresql-drizzle   # details and the exact flags
```

---

## JWT Authentication

`--auth jwt` (or "JWT" in the wizard) adds login to the backend (NestJS, Express, Hono or Fastify). Auth is a part that is composed into the project like the backend and the data layer, so the behavior is the same for all four.
The generated code adds `POST /auth/login` and `GET /auth/me`. NestJS uses `@nestjs/jwt` with a guard; Express and Fastify use `jsonwebtoken` with a `requireAuth` middleware or hook; Hono uses `hono/jwt`. There is no default secret and no "accept any password" shortcut:

1. Set `JWT_SECRET` in `apps/backend/.env`, for example with `openssl rand -hex 32`. The backend refuses to start without it.
2. Set `AUTH_USER_EMAIL`, then create the password hash and put it in `AUTH_USER_PASSWORD_HASH`:
   ```bash
   npm run auth:hash-password --workspace <name>-backend -- 'your-password'
   ```
3. Log in and call the protected route:
   ```bash
   curl -s -X POST http://localhost:3001/auth/login -H 'content-type: application/json' \
     -d '{"email":"you@example.com","password":"your-password"}'
   curl -s http://localhost:3001/auth/me -H "Authorization: Bearer <access_token>"
   ```

Wrong credentials get a 401, and `POST /auth/login` is rate limited to 5 attempts per 15 minutes per client IP (`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`). The password is checked with async scrypt from `node:crypto`, and tokens are signed and verified with HS256 only. When you add real user accounts, replace `verifyCredentials()` in `apps/backend/src/auth/credentials.ts` with a database lookup. The generated project's README has the same instructions.

---

## AGENTS.md for AI coding tools

Every project made from the official stacks has an `AGENTS.md` in its root. It follows the [AGENTS.md](https://agents.md) convention (plain markdown that coding agents read at the start of a session) and is short: about 100 lines, with no marketing. It is composed from the parts of your stack like the README, so it only describes what the project has:

- the stack, and the commands in your package manager's form (`install`, `dev`, `build`, `test`, `check-types`, and `lint` and `format` only when you kept ESLint and Prettier), also per app
- the database commands of the data part (Prisma migrate, Drizzle push or generate, or a note that SQLite and MongoDB need none), and how to start the database when the project has Docker
- where things are: the routes, the `UserRepository` contract in `apps/backend/src/users/user.repository.ts`, the implementation in `apps/backend/src/data/`, the schema, the env files and the frontend entry
- how to add a resource end to end (contract, data implementation, route, test with the in-memory repository in `apps/backend/test/support/`)
- the testing rules (tests need no database; run the test script before finishing)
- the files not to edit by hand (the lockfile, the generated Prisma client in `apps/backend/generated`, the welcome page in `apps/frontend/src/cfa-welcome/`)
- with `--auth jwt`: the routes, the environment variables and how to create the password hash; with Docker: the Docker notes

Several tools look for their own file name. `--agents` adds a small file for each tool you name, and each one only points to `AGENTS.md`, so the instructions live in one place:

```bash
npx create-fs-app@latest my-app --agents claude,cursor,copilot,kiro   # or: --agents all
```

| Value | File written | Format |
|-------|--------------|--------|
| `claude` | `CLAUDE.md` | `@AGENTS.md` (an import) and one sentence |
| `cursor` | `.cursor/rules/project.mdc` | frontmatter with `alwaysApply: true`, and a pointer |
| `copilot` | `.github/copilot-instructions.md` | a pointer, plain markdown |
| `kiro` | `.kiro/steering/project.md` | frontmatter with `inclusion: always`, and a pointer |

`--agents none`, or leaving the flag out, writes `AGENTS.md` only. Claude Code, Cursor, GitHub Copilot and Kiro also read `AGENTS.md` themselves (Claude Code only when the project has no `CLAUDE.md`), so the pointer files are optional. `--agents` is saved in presets, shown by `--dry-run`, and not applied to custom templates (`--template-url`). Contributed templates that are not composed from parts have no `AGENTS.md`, so they get no pointer files.

---

## Contributed and Custom Templates

### Contributed templates

Community templates are listed in the registry with a permanent **UUID v4**.

```bash
npx create-fs-app@latest list --contributed               # shows UUID and contributor
npx create-fs-app@latest my-app --template <uuid>         # scaffold one
```

To add a template, see [templates/CONTRIBUTING.md](https://github.com/Om-jannu/create-fs-app/blob/master/templates/CONTRIBUTING.md).

### Any GitHub repository

```bash
npx create-fs-app@latest my-app --template-url https://github.com/owner/repo
npx create-fs-app@latest my-app --template-url https://github.com/owner/repo/tree/main/path/to/template
```

The CLI downloads the repository as a tarball (no git needed). A URL without `/tree/<branch>` uses the repository's default branch. For custom templates the CLI only sets the root package name and `packageManager`, replaces `{{PROJECT_NAME}}`, applies the pnpm workspace settings for `--package-manager pnpm`, and adds CI with `--ci`. `--auth jwt`, `--agents`, `--no-eslint`, `--no-prettier` and `--no-docker` are not applied to custom templates (the CLI warns).

> create-fs-app 2.x reads its templates from the old `create-fs-app-templates` repository. 3.x reads them from [`templates/`](https://github.com/Om-jannu/create-fs-app/tree/master/templates) of this repository.

---

## All CLI Options

```text
npx create-fs-app@latest [name] [options]

Template source
  -t, --template <uuid>       Use a contributed template by UUID
  --template-url <url>        Use a custom template from a GitHub URL
  --preset <name>             Use a configuration preset
  --local-templates <dir>     Use templates from a local directory that contains registry.v4.json

Stack
  --monorepo <tool>           turborepo
  --frontend <framework>      next.js | react | vue
  --backend <framework>       nest.js | express | hono | fastify
  --database <db>             postgresql | mongodb | sqlite
  --orm <orm>                 prisma | mongoose | drizzle

Project options
  --package-manager <pm>      npm | pnpm | yarn
  --eslint / --no-eslint      Keep (default) or remove ESLint configs and lint scripts
  --prettier / --no-prettier  Keep (default) or remove Prettier and the format script
  --docker / --no-docker      Keep (default) or remove Docker files
  --welcome / --no-welcome    Welcome start page with live checks (default) or the template's plain page
  --ci / --no-ci              Add a GitHub Actions CI workflow (default: no)
  --auth <strategy>           none | jwt (jwt: nest.js, express, hono, fastify)
  --agents <list>             Pointer files to AGENTS.md: claude, cursor, copilot, kiro, all, none (AGENTS.md is always written)

Behavior
  --no-git                    Skip git initialization
  --install                   Install dependencies after scaffolding (default: false)
  --no-cache                  Skip the template cache
  --dry-run                   Show what would be created without writing anything
  -y, --yes                   Use defaults for missing options (no prompts)
  -V, --version               Print the version
  -h, --help                  Show help
```

`--dry-run` resolves the template exactly like a real run and prints the template, the layer log, a "Would create" list (the root files and each `apps/*` and `packages/*` folder with its file count, after the files your options remove or add; for a template that would be downloaded, the layer folders and the download URL), every customization, and whether git init and install would run. The last line is `Nothing was written.` It creates no files and does not touch the cache.

`--styling`, `--api-style` and `--turbopack` from 2.x are still accepted but ignored with a warning: all templates use Tailwind CSS and REST, and Next.js 16 already uses Turbopack.

When one of its checks fails (an unavailable option, an invalid name, a missing template, a failed download), the CLI prints what failed, why, and what to try, and exits with code 1 (set `DEBUG=1` for the stack trace):

```text
✗ --auth jwt is not available for <key>
  it is not composed from parts (source: parts)
  Try: --auth none
```

Option parse errors, such as an unknown option or a missing option value, print commander's one-line `error: ...` message and also exit 1.

If scaffolding fails, the CLI removes the folder it created, so you can simply retry.

### Output and colours

Colours and symbols are only for terminals. `NO_COLOR`, output that is not a terminal (pipes, files) and `CI` give plain text with no ANSI codes; `TERM=dumb` does too. Terminals that report 24-bit colour (`COLORTERM=truecolor`, Windows Terminal) get the full palette, others 16 colours. Legacy Windows consoles get ASCII symbols (`|-`, `+`, `x`) instead of `├─`, `✓`, `✗`.

---

## Presets

A preset stores a stack and project options under a name.

```bash
# Save a preset (stack fields you leave out get the --yes defaults)
npx create-fs-app@latest preset save my-stack \
  --frontend react --backend express --database mongodb \
  --description "React + Express + MongoDB"

# List presets (built-ins and yours)
npx create-fs-app@latest preset list

# Use a preset; flags you pass on top override it (preset stack values that no
# longer fit those flags are dropped and picked again as if not given)
npx create-fs-app@latest new-project --preset my-stack

# Overwrite or delete a preset
npx create-fs-app@latest preset save my-stack --frontend next.js --force
npx create-fs-app@latest preset delete my-stack
```

Presets are stored in `~/.create-fs-app/presets/presets.json`. Presets saved with 2.x are converted when they are read.

### Built-in presets (read-only)

| Name | Stack |
|------|-------|
| `saas-starter` | Next.js + NestJS + PostgreSQL + Prisma, pnpm |
| `ecommerce` | React (Vite) + Express + MongoDB + Mongoose, npm |
| `minimal` | React (Vite) + Express + PostgreSQL + Prisma, npm, without ESLint, Prettier and Docker |

---

## Commands Reference

### `list [search]` (alias `ls`)

Lists official templates grouped by frontend, one line each with the backend, the database and ORM, and notes (`no Docker`, `JWT available`). Contributed templates follow with their author and `--template <uuid>`. The footer shows an `info` command and example create commands.

```bash
npx create-fs-app@latest list                  # official templates
npx create-fs-app@latest list --contributed    # community templates
npx create-fs-app@latest list --all            # both
npx create-fs-app@latest list drizzle          # keyword search
```

### `info <template>`

Shows the details of a template (by key, part of a key, or UUID): its description, the layer log, its features and, for official templates, the exact flags that select it.

```bash
npx create-fs-app@latest info turborepo-nextjs-nestjs-postgresql-prisma
```

### `preset <subcommand>`

```bash
npx create-fs-app@latest preset list
npx create-fs-app@latest preset save <name> [stack flags] [--description "..."] [--force]
npx create-fs-app@latest preset delete <name>
```

### `health`

```bash
npx create-fs-app@latest health
```

Required: **Node.js 22.12+ or 24+** and **npm**. Optional: **git** (only needed for `git init`), **Docker** (binary and daemon), **pnpm**, **yarn**. Exits with code 1 only when a required tool is missing.

### `cache <subcommand>`

```bash
npx create-fs-app@latest cache stats   # cache size and template count
npx create-fs-app@latest cache clear   # remove cached templates and the cached registry
```

Downloaded templates are cached in `~/.create-fs-app/cache` for 24 hours. After that the CLI downloads them again; when you are offline it uses the old copy and warns. The template registry is cached for 1 hour, and a copy is bundled with the CLI for offline use.

---

## Local Development

```bash
# 1. Clone
git clone https://github.com/Om-jannu/create-fs-app.git
cd create-fs-app

# 2. Install (pnpm workspace: packages/cli, apps/web)
pnpm install

# 3. Build (CLI → packages/cli/dist/, website → apps/web/.next/)
pnpm build

# 4. Link the CLI globally
cd packages/cli && npm link

# 5. Try it
create-fs-app my-test-app

# 6. Unlink when done
npm unlink -g create-fs-app
```

### Use the local templates

```bash
create-fs-app my-app \
  --frontend next.js --backend nest.js --database postgresql \
  --local-templates /path/to/create-fs-app/templates
```

`--local-templates` takes the folder that contains `registry.v4.json` (`templates/` in this repo). The CLI then reads that registry and composes the stack from the parts in your checkout, without network access.

---

## Requirements

| Tool | Version |
|------|---------|
| Node.js | **22.12+** or **24+** (Node.js 20, 21 and 23 are not supported) |
| npm, pnpm or yarn | npm comes with Node.js |
| git | optional, only for `git init` in the new project |
| Docker | optional, runs the database of the generated project and builds its app images |

---

## Contributing

See **[CONTRIBUTING.md](https://github.com/Om-jannu/create-fs-app/blob/master/CONTRIBUTING.md)** for:

- Reporting bugs and requesting features
- Development environment setup, tests and the template e2e script
- Pull request process and code standards
- How to add a template

Please also read our **[Code of Conduct](https://github.com/Om-jannu/create-fs-app/blob/master/CODE_OF_CONDUCT.md)**.

Found a security issue? See **[SECURITY.md](https://github.com/Om-jannu/create-fs-app/blob/master/SECURITY.md)** and please don't open a public issue for vulnerabilities.

See **[CHANGELOG.md](https://github.com/Om-jannu/create-fs-app/blob/master/CHANGELOG.md)** for release history.

---

## License

ISC © [Om-jannu](https://github.com/Om-jannu) — see **[LICENSE](https://github.com/Om-jannu/create-fs-app/blob/master/LICENSE)**.
