# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

Versions prior to `2.0.0` predate this changelog — see the
[full commit history](https://github.com/Om-jannu/create-fs-app/commits/master) for that era.

## [3.0.0] - Unreleased

### Breaking
- Node.js 20.12 or newer is required (was 18). On older versions the CLI prints a clear error and exits 1.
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
- New wizard (`@clack/prompts`): every list only shows values that have a template with your earlier answers, single remaining values are picked automatically, and a final summary lets you change any answer (dependent answers are asked again) before anything is written. Flags and preset values are filled in and their questions skipped. A flag overrides the preset: preset stack values that no longer fit the flags are dropped and picked again.
- `--dry-run` prints the target directory, template and source, every customization, and whether git init and install would run, without writing files or caches.
- Stack aliases: `nextjs`, `nestjs`, `fastify-ts`, `postgres`, `mongo`.
- `info <template>` prints the exact flags that select an official template.
- After scaffolding, the CLI prints the next steps (cd, install, copy env files, `docker compose up -d`, `<pm> run dev`).
- `CFA_TEMPLATES_REF` environment variable to test the registry and templates of another branch (for contributors).
- Tests: vitest unit and fast end-to-end tests, and `packages/cli/scripts/e2e-templates.mjs`, which scaffolds, installs and builds every official template (plus JWT variants). CI runs lint, typecheck and tests on Node 20, 22 and 24, and the template e2e for all 12 templates on each of them plus one pnpm run. Publishing runs lint, typecheck and tests first.

### Changed
- Templates are downloaded as a GitHub tarball; git is no longer needed to scaffold (only for the optional `git init`).
- Cached templates expire after 24 hours, so template fixes reach you. When the download fails (offline), the CLI uses the old copy and warns.
- All warnings print as `Warning: ...` on stderr.
- The registry is only loaded by commands that need it (create, list, info, preset save), not on startup or for `--help`. A copy is bundled with the CLI for offline use and kept in sync at build time.
- `--auth jwt` is offered for NestJS and Express only and generates working, verified login: `POST /auth/login` checks `AUTH_USER_EMAIL` and an scrypt `AUTH_USER_PASSWORD_HASH` (`npm run auth:hash-password`), `GET /auth/me` requires the token, and the backend refuses to start without `JWT_SECRET`. Passwords are checked with async scrypt and tokens are signed and verified with HS256 only. NestJS uses `@nestjs/jwt` 11 (no Passport), Express uses `jsonwebtoken` and is wired into `src/app.ts`. The generated README gets an "Authentication" section. `--auth jwt` with Hono or Fastify exits 1.
- `--no-eslint` also removes the lint scripts and the turbo lint task; `--no-prettier` removes the format script and the `prettier` dependencies. The Docker question is only asked for templates that have Docker files.
- `--template-url` templates only get the generic changes (package name, `packageManager`, `{{PROJECT_NAME}}`, pnpm settings, CI); options that do not apply to them print a warning.
- `health` requires Node 20.12 and npm; git, Docker, pnpm and yarn are reported as optional.
- Templates: Next.js 16.2.12 in all Next.js 15 templates, Prisma 7 in descriptions and READMEs, root `engines.node` `>=20.12.0`. Template READMEs were rewritten to match each template's real stack.
- The generated GitHub Actions workflow sets up pnpm before Node when pnpm is used.
- Fewer dependencies: `commander`, `@clack/prompts`, `picocolors`, `tar`, `zod`. The package ships no source maps or type declarations.

### Fixed
- Express backends compiled to `packages/typescript-config/dist` (or failed with TS6059), so `npm start` could not work; all backends now build to `apps/backend/dist` and `start`/Dockerfile point at the real entry. NestJS + Prisma templates now start (`dist/src/main`).
- Next.js template lint failed because `@repo/eslint-config/next` was not exported; Express backend lint matched no files.
- Next.js 15.3.3 templates used a version with a known vulnerability (CVE-2025-66478).
- Express templates returned 500 for malformed JSON and other client errors; they now return the 4xx status.
- `{{PROJECT_NAME}}` stayed in the `<title>` of React and Vue `index.html` files.
- `DATABASE_URL` in `.env.example` was rewritten with wrong credentials; templates keep their correct values.
- `preset save` ignored the stack flags and saved defaults.
- A failed scaffold left a half-written folder, so retrying failed with "Directory already exists". The CLI now removes the folder it created. A failed install keeps the project and tells you to run the install yourself.
- `--local-templates` used the wrong path for contributed templates and custom subfolders.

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

[3.0.0]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.5...HEAD
[2.0.5]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.3...v2.0.5
[2.0.3]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.2...v2.0.3
[2.0.2]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/Om-jannu/create-fs-app/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/Om-jannu/create-fs-app/releases/tag/v2.0.0
