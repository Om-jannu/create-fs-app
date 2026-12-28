# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

Versions prior to `2.0.0` predate this changelog — see the
[full commit history](https://github.com/Om-jannu/create-fs-app/commits/master) for that era.

## [3.3.0] - 2026-12-28
A security and dependency release. **Node.js 22.12 or newer is now required** (Node 20 reached end of life in April 2026). The flags, prompts and template keys are unchanged.
### Changed
- **Node.js 20 is no longer supported**, by the CLI and by generated projects. `engines.node` is `^22.12.0 || >=24.0.0` everywhere. `npm`, `pnpm` and `yarn` all stay supported.
- Dependencies updated to the latest versions that work together, in the CLI, the website and all 12 templates. This closes the open Dependabot alerts: `next` (website, including five critical), `tar` (CLI), `zod` and `vitest` (templates).
  - CLI: node-tar 8 (needs Node 22), commander 15, zod 4.6, TypeScript 6, ESLint 10, Vitest 5.
  - Templates: TypeScript 6, Vitest 5, zod 4 (Express and Hono validation), Hono 5, Next.js 16.5, React 19.3, NestJS 12.7, Prisma 7.10, dotenv 18, class-validator 0.15, `unplugin-swc` 2.
  - Website: Next.js 16.5.3, React 19.3.
- Template TypeScript configs follow TypeScript 6: `baseUrl` is removed (the `@/*` path alias is relative to the app) and the backends use `moduleResolution: "bundler"`. The frontends' Vitest configs compile JSX with Oxc (`oxc.jsx`), because Vitest 5 runs on Vite 8.
### Not updated yet
- **Prisma 8** (templates keep Prisma 7.10): it removes `prisma generate` for a new contract workflow, so the five Prisma templates need a rewrite. Planned separately.
- **ESLint 10 in the templates** (they stay on ESLint 9.39): `eslint-plugin-react` does not support ESLint 10 yet, and `npm install` fails on the peer range.
- **TypeScript 7**: `typescript-eslint` does not support it yet.
## [3.2.0] - 2026-12-6
### Added
- A welcome page as the start page of every generated project (`<cfa-welcome>`, in `apps/frontend/src/cfa-welcome/`). It shows the frontend, the backend and the database as three connected panels, checks them live against the project's own backend, and shows the exact command that fixes a broken part (database not started, missing `JWT_SECRET`, CORS, first-run migrations). Light and dark follow the system setting. It makes no outside requests and stores nothing. The element ships inside the CLI package (9 KB gzipped), so older CLIs are not affected.
- `--welcome` / `--no-welcome` (default: on), also an entry in the wizard's Extras and saved in presets. `--no-welcome` keeps the template's plain start page.
- `templates/registry.json` entries carry a `welcome` block (health and probe routes, routes, schema, first-run setup script, database service and env variable); `validate-registry` checks it against each template's files.
### Fixed
- The templates' plain start pages showed made-up versions ("v1.4.2", "node v22.11", "pnpm 9.12"), a clock, `pnpm` setup commands whatever package manager was chosen, and placeholder footer links. They now show the project name, the file to edit, the backend status and real links.
## [3.1.0] - 2026-12-5

A minor release: the CLI's flags and prompts are unchanged. Its output changes only in the Node version messages, the `info` header and the registry-driven layer log. The templates get dependency upgrades, tests and smaller Docker images.

### Added
- Vitest 3.2 tests in all 12 official templates (vitest 4.1 and newer make `npm install` crash with `Cannot read properties of null (reading 'edgesOut')` on Node 22's bundled npm 10.9, so the templates stay on `~3.2.4`; the NestJS backends add `unplugin-swc` and `@swc/core` because esbuild does not emit decorator metadata). Each backend tests `GET /health` and the users routes without a running database (Prisma and Mongoose are mocked, Hono's Drizzle client is stubbed, and the SQLite template uses an in-memory libSQL database). Each frontend renders its page in jsdom with a stubbed `fetch` and checks the call against the API URL the app uses (`NEXT_PUBLIC_API_URL` or `VITE_API_URL`, default `http://localhost:3001`), so a URL set in `apps/frontend/.env` does not fail the test. The NestJS backend tests allow 30 s for hooks and tests, because creating the Nest testing module can take over 10 s on a busy machine. Run them with `npm run test` (Turborepo runs `test` in each app). The template READMEs have a "Testing" section.
- `packages/cli/scripts/e2e-templates.mjs` runs each template's tests after the build (a `Test` column), so CI scaffolds, installs, builds and tests every template on Node 20, 22 and 24.

### Changed
- Template upgrades: Express 5 (`express ^5.3.0`; `express-async-errors` removed, because Express 5 passes rejected promises to the error handler), NestJS 12 (`@nestjs/common`, `core`, `platform-express`, `testing` `^12.6.3`, `@nestjs/swagger ^12.1.3`, `@nestjs/cli ^12.0.15`, `@nestjs/mongoose ^12.0.2`; `@nestjs/schematics` stays `^11.1.0` because 12.x needs TypeScript 6), Mongoose 9 (`^9.13.1`; updates use `returnDocument: 'after'`), Vite 8 (`vite ^8.4.0`, `@vitejs/plugin-react ^6.3.0`, `@vitejs/plugin-vue ^6.0.11`, `@tailwindcss/vite ^4.3.5`) and Next.js 16.4.6 (with `@next/eslint-plugin-next ^16.4.6`). Prisma stays on 7 and TypeScript on 5.9. The stack card on each template's start page shows the new versions.
- Docker images hold production dependencies only. Next.js frontends use standalone output inside Docker (`NEXT_OUTPUT=standalone`, set only by the Dockerfile, so local `next start` keeps working), and backends install production dependencies in a separate stage. The 22 images of the 11 Docker templates went from 19.25 GB to 8.34 GB (-56.7%, npm): Next.js frontends 0.93-1.51 GB to 302 MB, Mongoose and Drizzle backends 544 MB-1.11 GB to 262-378 MB, Prisma backends 0.95-1.51 GB to 713-800 MB. Vite frontends (nginx) stay at about 102 MB.
- The frontend API URL is a build argument: `docker build --build-arg NEXT_PUBLIC_API_URL=...` (Next.js) or `--build-arg VITE_API_URL=...` (Vite), default `http://localhost:3001`. Both variables are declared in the template `turbo.json`.
- In the 6 Prisma templates, `prisma` moved from devDependencies to dependencies, so `npx prisma migrate deploy` works in the backend image. The template READMEs show the command.
- Node.js `^20.19.0 || ^22.12.0 || >=24.0.0` for the CLI and the templates (was `>=20.19.0`). Node 21 and 23 are no longer accepted: the CLI's startup check and `health` say `20.19+, 22.12+ or 24+`.
- The Vite templates (React and Vue) bundle JetBrains Mono (v2.304, weights 400/500/600, SIL OFL 1.1) in `apps/frontend/src/assets/fonts/` instead of loading it from Google Fonts, like the Next.js templates.
- Rate limiting shows in the registry: every official template has a "Rate limiting per client IP" feature and a `rate limit` backend note, so `info`, `--dry-run`, the success screen and the website list it. The registry format is unchanged. The backend notes are shorter so the note fits the 80-column layer log, also in create-fs-app 3.0.0: `Zod · rate limit` (Express, Fastify, Hono; was `REST · Zod validation`) and `Swagger · rate limit` (NestJS; was `REST · Swagger /api`). With `--auth jwt`, `JWT /auth` now fits as well, except in the 2 NestJS + Mongoose templates, whose long ORM path leaves too little room (as in 3.0.0).
- `info` puts the header facts (`Turborepo · node ...`) on a second line when they do not fit beside the template key, instead of dropping them.
- `--auth jwt` adds `@nestjs/jwt` 12 (`^12.0.5`) to NestJS backends.
- The 4 NestJS templates override `@nestjs/jwt` to `^12.0.5` in their root `package.json`. create-fs-app 3.0.0 adds `@nestjs/jwt ^11.0.2` for `--auth jwt`, which does not accept NestJS 12, so `npm install` would fail with ERESOLVE; with the override, 3.0.0 `--auth jwt` projects still install with npm. The same override is in `resolutions` for yarn and in a root `.pnpmfile.cjs` hook for pnpm (pnpm 11 and later ignore the `pnpm` field of `package.json`, and the CLI writes its own `pnpm-workspace.yaml`), so pnpm and yarn projects get `@nestjs/jwt` 12 too.

### Fixed
- NestJS templates now have `PATCH /users/:id`, as their READMEs say (`UpdateUserDto`, 404 for an unknown user, 409 for an email that another user has).
- With pnpm, the Express + Mongoose backends build again: `tsc` no longer emits declaration files there (it failed with TS2742 on the exported Express app and routers, including the `--auth jwt` router), and the error handler takes `MongoServerError` from Mongoose's own driver (`mongoose.mongo`) instead of importing `mongodb`, which is not a direct dependency (TS2307).
- The README banner (`assets/banner.png`, from `assets/brand/banner.html`; mark in `assets/brand/mark.svg`) replaces the v2 rainbow wordmark and matches the website. It uses an absolute image URL, so it renders on npmjs.com.
### Known limitations
- The GitHub Actions workflow that `--ci` generates installs, lints and builds, but does not run the template tests yet.

## [3.0.0] - 2026-11-29

### Breaking
- Node.js 20.19 or newer is required (was 18), because the Prisma 7 templates need Node `^20.19`. On older versions the CLI prints a clear error and exits 1.
- Templates now come from [`templates/`](https://github.com/Om-jannu/create-fs-app/tree/master/templates) of this repository, using registry format v3 (`stack` object on every entry, top-level `path`). The registry cache moved to `~/.create-fs-app/registry-v3.json`; 2.x keeps using the old `create-fs-app-templates` repository.
- Stack values are checked against the registry, and only exact matches are scaffolded. 2.x silently picked a "close" template (e.g. `--database mysql` gave you PostgreSQL); 3.0 exits 1 and names the values that are available with your other choices, plus up to 3 suggestions.
- Without a terminal (CI, scripts, piped input) the CLI no longer prompts: missing stack values exit 1 with `Missing required options: ...` and the valid values. Pass the flags or `--yes`.
- `--styling`, `--api-style` and `--turbopack`/`--no-turbopack` are no longer options. They are still accepted but print a warning and are ignored (all templates use Tailwind CSS and REST; Next.js 16 already uses Turbopack). Saved presets that contain them still load.
- Values that had no template were removed from flags and the wizard: Nx, Angular, Nuxt, Koa, MySQL, TypeORM.
- Errors exit with code 1 (2.x exited 0 on errors and when no template matched).
- `--template-url https://github.com/owner/repo` (no `/tree/<branch>`) uses the repository's default branch instead of `main`.
- Built-in presets are `saas-starter`, `ecommerce` and `minimal`, in the new format (`minimal` now includes `orm: prisma`). Presets saved by 2.x are converted when read.

### Added
- New official templates: `turborepo-nextjs-hono-postgresql-drizzle`, `turborepo-nextjs-fastify-postgresql-prisma`, `turborepo-vue-express-postgresql-prisma` and `turborepo-nextjs-express-sqlite-drizzle` (SQLite via libSQL, migrations applied on startup, no Docker or database setup). 12 official templates in total.
- New wizard (`@clack/prompts`): every list only shows values that have a template with your earlier answers, single remaining values are picked automatically, and a final review lets you change any answer (dependent answers are asked again) before anything is written. Flags and preset values are filled in and their questions skipped. A flag overrides the preset: preset stack values that no longer fit the flags are dropped and picked again.
- `--dry-run` prints the template, the files and folders it would create, every customization, and whether git init and install would run, without writing files or caches.
- Stack aliases: `nextjs`, `nestjs`, `fastify-ts`, `postgres`, `mongo`.
- `info <template>` prints the exact flags that select an official template.
- After scaffolding, the CLI prints the next steps (cd, install, copy env files, `docker compose up -d`, `<pm> run dev`).
- Registry entries can carry `node` and `layers` (path, name, version, port and notes of the frontend, packages, backend, ORM and database). All official entries have them, and `validate-registry.mjs` checks them against each template's files. Contributed entries may omit them. The registry format stays v3.
- `CFA_TEMPLATES_REF` environment variable to test the registry and templates of another branch (for contributors).
- Tests: vitest unit and fast end-to-end tests, and `packages/cli/scripts/e2e-templates.mjs`, which scaffolds, installs and builds every official template (plus JWT variants). CI runs lint, typecheck and tests on Node 20, 22 and 24, and the template e2e for all 12 templates on each of them plus one pnpm run. Publishing runs lint, typecheck and tests first.
- Every template backend is rate limited per client IP: `express-rate-limit` 8 (Express), `@nestjs/throttler` 6 with a global `ThrottlerGuard` (NestJS), `@fastify/rate-limit` 11 (Fastify) and `hono-rate-limiter` 0.5 (Hono). The default is 100 requests per minute (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS` in `apps/backend/.env`); over the limit the backend answers 429 with `Retry-After` and rate-limit headers. `GET /health` is never limited, so container health checks keep working. `TRUST_PROXY` (empty by default: the client IP is the connecting address) sets how many proxies, or which proxy addresses, may set `X-Forwarded-For`; `TRUST_PROXY=true` is refused because it would let clients choose their own IP. Each template README has a "Rate limiting" section.
- `packages/cli/scripts/e2e-docker.mjs` builds (and with `--start` runs) the frontend and backend images of every Docker template with npm, pnpm or yarn. CI jobs for a yarn e2e run, Windows (unit tests and a real npm scaffold with git) and Docker (every Docker template, plus pnpm and yarn, and an `--auth jwt` run for one Express and one NestJS template).

### Changed
- New terminal output (presentation only: exit codes, flags and scaffolding are unchanged). A layer log shows each app and package of the project with its framework version, port and notes, taken from the registry; it appears in the wizard's review step, `info`, `--dry-run` and the success screen. Wizard options have hints, and the review step offers Create project / Change an answer / Cancel. Each scaffold step prints a line with its time (a spinner in terminals), and the success screen ends with copyable next steps (including the JWT secret and password hash steps for `--auth jwt`). `--dry-run` lists what it would create and ends with `Nothing was written.` `list` groups templates by frontend in columns. Errors from the CLI's own checks (unavailable options, invalid names, missing templates, download failures) print what failed, why, and a `Try:` line; option parse errors such as an unknown option keep commander's one-line `error: ...` message. `--help` groups the options into Stack, Output and Templates and ends with three examples. Colour and Unicode are detected per terminal: `NO_COLOR`, pipes, `CI` and `TERM=dumb` give plain text, and legacy Windows consoles get ASCII symbols.
- Templates are downloaded as a GitHub tarball; git is no longer needed to scaffold (only for the optional `git init`).
- Cached templates expire after 24 hours, so template fixes reach you. When the download fails (offline), the CLI uses the old copy and warns.
- All warnings print as `Warning: ...` on stderr.
- The registry is only loaded by commands that need it (create, list, info, preset save), not on startup or for `--help`. A copy is bundled with the CLI for offline use and kept in sync at build time.
- `--auth jwt` is offered for NestJS and Express only and generates working, verified login: `POST /auth/login` checks `AUTH_USER_EMAIL` and an scrypt `AUTH_USER_PASSWORD_HASH` (`npm run auth:hash-password`), `GET /auth/me` requires the token, and the backend refuses to start without `JWT_SECRET`. Passwords are checked with async scrypt and tokens are signed and verified with HS256 only. NestJS uses `@nestjs/jwt` 11 (no Passport), Express uses `jsonwebtoken` and is wired into `src/app.ts`. The generated README gets an "Authentication" section. `--auth jwt` with Hono or Fastify exits 1. `POST /auth/login` has a stricter rate limit than the rest of the API, 5 attempts per 15 minutes per client IP (`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`), described in the README's "Authentication" section.
- Preset auth is soft, like preset stack values: when a preset has `auth: jwt` but the chosen backend has no JWT support, the CLI warns and continues without auth. An explicit `--auth jwt` with such a backend still exits 1.
- Generated Prisma projects commit `apps/backend/prisma/migrations/` (it is no longer in `.gitignore`); `prisma:migrate:prod` applies it in production.
- `--no-eslint` also removes the lint scripts and the turbo lint task; `--no-prettier` removes the format script and the `prettier` dependencies. The Docker question is only asked for templates that have Docker files.
- `--template-url` templates only get the generic changes (package name, `packageManager`, `{{PROJECT_NAME}}`, pnpm settings, CI); options that do not apply to them print a warning.
- `health` requires Node 20.19 and npm; git, Docker, pnpm and yarn are reported as optional.
- Templates: Next.js 16.2.12 in all Next.js 15 templates, Prisma 7 in descriptions and READMEs, root `engines.node` `>=20.19.0` (Prisma 7 requires Node `^20.19`). Template READMEs were rewritten to match each template's real stack.
- The generated GitHub Actions workflow sets up pnpm before Node when pnpm is used.
- Fewer dependencies: `commander`, `@clack/prompts`, `picocolors`, `tar`, `zod`. The package ships no source maps or type declarations.

### Fixed
- Docker images of the 11 Docker templates build. The old `apps/backend/Dockerfile` ran `npm ci` inside the app folder without the workspace lockfile and could not resolve `@repo/*`. Each template now has `apps/frontend/Dockerfile` and `apps/backend/Dockerfile` that build from the project root for npm, pnpm and yarn projects (run the install first: the image installs from the lockfile), and a root `.dockerignore`. Next.js frontends run `next start` on port 3000, React and Vue frontends are served by nginx on port 80. The template READMEs have a "Docker images" section (the backend runs with `--env-file apps/backend/.env`, so `--auth jwt` projects get `JWT_SECRET` and the login user), and the wizard's Docker extra has the hint "database compose file + app Dockerfiles".
- Express backends compiled to `packages/typescript-config/dist` (or failed with TS6059), so `npm start` could not work; all backends now build to `apps/backend/dist` and `start`/Dockerfile point at the real entry. NestJS + Prisma templates now start (`dist/src/main`).
- Next.js template lint failed because `@repo/eslint-config/next` was not exported; Express backend lint matched no files.
- Next.js 15.3.3 templates used a version with a known vulnerability (CVE-2025-66478).
- Express templates returned 500 for malformed JSON and other client errors; they now return the 4xx status.
- MongoDB templates: a malformed id in `GET`/`PATCH`/`DELETE /users/:id` returned 500 (Mongoose `CastError`); it now returns 400 (Zod in Express, `ParseObjectIdPipe` in NestJS) and queries get an `ObjectId`. User-supplied values are no longer used as query or update documents: the NestJS email lookup uses `$eq`, and the Express `PATCH` sets only `name` and `email` with `$set` (CodeQL `js/sql-injection`).
- `{{PROJECT_NAME}}` stayed in the `<title>` of React and Vue `index.html` files.
- `DATABASE_URL` in `.env.example` was rewritten with wrong credentials; templates keep their correct values.
- `preset save` ignored the stack flags and saved defaults.
- A failed scaffold left a half-written folder, so retrying failed with "Directory already exists". The CLI now removes the folder it created. A failed install keeps the project and tells you to run the install yourself.
- `--local-templates` used the wrong path for contributed templates and custom subfolders.
- `next build` in the Next.js templates no longer downloads JetBrains Mono from Google Fonts, so it works offline, behind firewalls and in Docker/CI. The fonts (JetBrains Mono v2.304, weights 400/500/600, SIL OFL 1.1) are bundled in `apps/frontend/src/app/fonts/` and loaded with `next/font/local`.

### Removed
- `prompts`, `figlet`, `gradient-string`, `boxen`, `cli-table3`, `chalk`, `ora`, `execa` and `update-notifier` (and the update check on every run; use `npx create-fs-app@latest`).
- The ASCII-art banner.
- The README "tech stack" table that listed options the template did not have.
- The broken `analyze` script.

## [2.0.5] - 2026-07-30

### Changed
- Publishing to npm now happens only when a version tag (`v*`) is pushed, instead of on every push to `master`.
- Switched npm publishing from a long-lived `NPM_TOKEN` secret to [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC) — no stored token, no OTP prompts in CI.
- `create-fs-app` no longer installs dependencies by default after scaffolding; pass `--install` to opt in (previously `--no-install` was needed to opt out).
- CI workflows updated to current major versions of `actions/checkout` and `actions/setup-node`, and the archived `actions/create-release` action was replaced with the `gh` CLI.

> **Note:** `v2.0.4` was tagged but never published to npm due to a CI authentication issue; its changes are included in this release.

## [2.0.3] - 2026-05-29

### Fixed
- Corrected the `homepage` URL in `package.json` to point to the live site.

## [2.0.2] - 2026-05-29

### Changed
- Internal release housekeeping; no user-facing changes.

## [2.0.1] - 2026-05-29

### Added
- Contributor metadata and stable UUIDs for templates in the registry.
- Remote registry fetching with local caching, so new templates are picked up without a CLI release.
- Expanded project configuration options for improved scaffolding.

### Changed
- Health check now verifies environment tools and reports clearer output.
- Template customization improved for pnpm support.
- `--version` now reads from `package.json` instead of a hardcoded value.
- Scoped `@my-app/` package names are rewritten to the project name at scaffold time.
- README reorganized with a cleaner layout and updated assets; docs consolidated.

### Fixed
- Template registry URL corrected to point at the `create-fs-app-templates` repo.

### Removed
- Dropped the standalone package-size analysis script.

## [2.0.0] - 2026-02-14

### Added
- Initial `2.x` release: rebuilt template registry, scaffolding pipeline, and website scaffolding.

[3.1.0]: https://github.com/Om-jannu/create-fs-app/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.5...v3.0.0
[2.0.5]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.3...v2.0.5
[2.0.3]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/Om-jannu/create-fs-app/releases/tag/v2.0.0
