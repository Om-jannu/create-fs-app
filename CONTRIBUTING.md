# Contributing to create-fs-app

Thank you for helping improve create-fs-app! 🎉

---

## Table of Contents

- [Ways to Contribute](#ways-to-contribute)
- [Development Setup](#development-setup)
- [Project Structure](#project-structure)
- [Making Changes](#making-changes)
- [Pull Request Process](#pull-request-process)
- [Code Standards](#code-standards)
- [Adding Features](#adding-features)
- [Questions](#questions)

---

## Ways to Contribute

### 🐛 Bug Reports

Open a [GitHub Issue](https://github.com/Om-jannu/create-fs-app/issues) with:

- Node.js version (`node --version`)
- OS and version
- The exact command you ran
- What you expected vs what happened
- Full terminal output (without sensitive info)

### 💡 Feature Requests

Open an issue labelled **enhancement** describing:

- The problem you want solved
- Your proposed solution
- Alternatives you considered

### 🔧 Code Contributions

Fix bugs, add features, improve error messages, add tests, or improve documentation.  
For significant changes, open an issue first so we can discuss the approach.

### 📝 Documentation

Fix typos, add examples, or clarify confusing sections — PRs for docs are always welcome.

### 🧩 Community Templates

Templates live in [`templates/`](./templates) of this repository. To contribute one (e.g. a Next.js + NestJS + GraphQL variant), see [templates/CONTRIBUTING.md](./templates/CONTRIBUTING.md).

---

## Development Setup

```bash
# 1. Fork the repo on GitHub, then clone your fork
git clone https://github.com/<your-username>/create-fs-app.git
cd create-fs-app

# 2. Install dependencies (pnpm workspace: packages/cli, apps/web)
pnpm install

# 3. Build (CLI TypeScript → packages/cli/dist/, website → apps/web/.next/)
pnpm build

# 4. Link the CLI globally so you can run it anywhere
cd packages/cli && npm link

# 5. Verify
create-fs-app --version
create-fs-app health
```

### Watch mode (auto-rebuild on save)

```bash
pnpm --filter create-fs-app dev
```

### Point at the local templates

The templates live in `templates/` of this repo. `--local-templates` takes the folder that contains `registry.v4.json`:

```bash
create-fs-app my-test-app \
  --frontend next.js --backend nest.js --database postgresql \
  --local-templates /path/to/create-fs-app/templates \
  --no-git
```

### Test against a pushed branch

The CLI downloads the registry and templates from `master` of this repository. To try changes you pushed to another branch through the real download path, set `CFA_TEMPLATES_REF` (applies to both the registry URL and the template tarball):

```bash
CFA_TEMPLATES_REF=my-branch create-fs-app my-test-app --frontend vue --yes --no-cache
```

`CFA_TEMPLATES_REF` is for testing only; released CLIs always use `master`.

### Tests

```bash
pnpm --filter create-fs-app run build       # tests run the built CLI
pnpm --filter create-fs-app run typecheck
pnpm --filter create-fs-app run lint        # --max-warnings 0
pnpm --filter create-fs-app test            # vitest: unit tests + fast e2e (no installs)
node templates/scripts/validate-registry.mjs
```

The vitest suite (`packages/cli/test/`) covers stack filtering, registry parsing, downloads, URL parsing and customization, and spawns `dist/index.js` against the local templates with a temporary `HOME`, so your `~/.create-fs-app` is never touched.

`test/ui.test.ts` snapshots the terminal screens (layer log, `list`, `info`, errors, `--help`) in a 24-bit colour theme and a plain one, into `test/__snapshots__/ui.test.ts.snap`. When you change a renderer the test fails with a diff. Review the diff, then accept it and commit the updated `.snap` file (CI never writes snapshots):

```bash
cd packages/cli && pnpm exec vitest run -u
```

The full template check installs, builds and tests real projects (slow, needs network for npm):

```bash
node packages/cli/scripts/e2e-templates.mjs --template turborepo-nextjs-hono-postgresql-drizzle
node packages/cli/scripts/e2e-templates.mjs --all --auth --out e2e-results.json   # every template, plus JWT variants
node packages/cli/scripts/e2e-templates.mjs --template <key> --pm pnpm
node packages/cli/scripts/e2e-templates.mjs --template <key> --pm yarn
```

For each template it scaffolds with `--local-templates`, runs `install`, `build` and then `test` (the template's Vitest tests, through `turbo run test`), and checks that the file the backend `start` script runs exists. It prints a markdown table and exits 1 if any run failed. With `--pm yarn` it runs `yarn` when `yarn --version` works in the generated project and falls back to `corepack yarn` otherwise.

The Docker check builds the frontend and backend images of every template that ships Docker files (Docker must be running):

```bash
node packages/cli/scripts/e2e-docker.mjs --template turborepo-nextjs-nestjs-postgresql-prisma --start
node packages/cli/scripts/e2e-docker.mjs --all --start --out docker-results.json
node packages/cli/scripts/e2e-docker.mjs --template <key> --pm pnpm   # or --pm yarn
node packages/cli/scripts/e2e-docker.mjs --template turborepo-react-express-postgresql-prisma --auth --start   # --auth jwt variant
```

It scaffolds the project, installs it (this writes the lockfile the images install from) and runs `docker build -f apps/<app>/Dockerfile .` from the project root for both apps, recording build time and image size. With `--start` it runs the frontend image and waits for HTTP 200 on `/`, starts the database with `docker compose up -d --wait`, runs the backend image against it the way the template README does (`--env-file apps/backend/.env`, copied from `.env.example`, plus `-e` for the database URL on `host.docker.internal`) and waits for 200 on `/health`. With `--auth` it scaffolds with `--auth jwt` (all four backends), puts `JWT_SECRET`, `AUTH_USER_EMAIL` and a password hash into that `.env`, and also requires `POST /auth/login` to return a token. Templates without Docker are listed as "no Docker". It always removes its containers, the compose database and volume, and the `cfa-e2e-*` images it tagged.

CI plans its jobs with `.github/scripts/ci-plan.mjs` (tests: `node --test '.github/scripts/*.test.mjs'`), from the 48 stacks of `templates/registry.v4.json`:
- **Pull requests** run a bounded set. A change in `templates/parts/<slot>/<name>/` runs the stacks that include that part (12 to 16). A change in the engine, `templates/parts/base` or `auth`, or the registry runs a pairwise set of 16 stacks (every pair of frontend, backend and data parts appears at least once; 12 of them with Docker). Docs-only changes run no e2e. Preview it: `EVENT_NAME=pull_request CI_PLAN_FILES=$'templates/parts/backend/hono/part.json' node .github/scripts/ci-plan.mjs`.
- **Push to `master`, the weekly run and manual runs** test all 48 stacks on Node 22 and 24 (scaffold, install, build, test, plain and `--auth jwt`), the Docker check (`--start`) for the 36 stacks with Docker, one pnpm and one yarn run (Node 22), the unit tests and a real npm scaffold on Windows, the Docker check with pnpm and yarn, and the Docker check with `--auth jwt` for one stack per backend.

---

## Project Structure

```
create-fs-app/                    # pnpm + Turborepo monorepo
├── apps/web/                     # Website (Next.js)
├── templates/                    # parts/, registry.v4.json, registry.json (frozen), scripts/ (not workspace packages)
└── packages/cli/                 # The create-fs-app npm package
    ├── src/
    │   ├── index.ts              # Entry: Node ^22.12 || >=24 check, then main() from cli/program.js
    │   ├── cli/
    │   │   ├── program.ts        # Commander wiring for every command and flag; buildProgram(), main()
    │   │   ├── resolve-config.ts # Flags / preset / --yes → config; validation; TTY rule
    │   │   ├── wizard.ts         # Interactive wizard (@clack/prompts) with hints and the review step
    │   │   ├── output.ts         # fail(), progress lines, --dry-run plan, success screen, next steps
    │   │   └── ui/               # Pure renderers: (data, theme, width = 80) => string
    │   │       ├── layer-log.ts  # The layer log from the registry's layers data
    │   │       ├── list.ts       # list and info screens
    │   │       ├── errors.ts     # The what / why / Try error format
    │   │       ├── help.ts       # Grouped root --help
    │   │       └── hints.ts      # Wizard option hints
    │   ├── core/
    │   │   ├── stack.ts          # Pure stack filtering: available values, aliases, exact match, suggestions
    │   │   ├── template-registry.ts  # Registry v3 schema (zod), bundled fallback, runtime template list
    │   │   ├── registry-fetch.ts # loadRegistry(): local dir, cache, GitHub, stale cache, fallback
    │   │   ├── registry.fallback.json  # Copy of templates/registry.v4.json (generated, committed)
    │   │   ├── download.ts       # GitHub tarball download + extraction (node-tar), no git
    │   │   ├── template-cache.ts # ~/.create-fs-app/cache, 24 h TTL
    │   │   ├── template-clone.ts # Copy and customize a template, git init, install
    │   │   ├── auth/jwt.ts       # JWT auth generator for NestJS and Express
    │   │   ├── scaffold.ts       # planScaffold() (also --dry-run) and scaffoldProject()
    │   │   ├── template-list.ts  # list search, name and UUID lookup
    │   │   ├── presets.ts        # Built-in and saved presets
    │   │   └── health-check.ts   # health command
    │   ├── types/index.ts        # zod schemas and types for the project config
    │   └── utils/                # exec.ts (spawn wrapper), validation.ts, logger.ts, cli-error.ts,
    │                             # theme.ts (colour / Unicode detection: NO_COLOR, TTY, CI; styles, glyphs)
    ├── scripts/
    │   ├── sync-registry.mjs     # prebuild: templates/registry.json → src/core/registry.fallback.json
    │   ├── e2e-templates.mjs     # install + build + test e2e for the official templates
    │   └── e2e-docker.mjs        # Docker image build + start e2e for the official templates
    ├── test/                     # vitest tests
    ├── dist/                     # Compiled output (git-ignored)
    ├── package.json
    └── tsconfig.json
```

### Registry

`templates/registry.v4.json` (format v4, generated from `templates/parts/` by `templates/scripts/build-registry.mjs`) is the single list of templates. `templates/registry.json` is the frozen v3 file for CLI 3.0 to 3.3; never edit it. Every entry has a `stack` object (`monorepo`, `frontend`, `backend`, `database`, `orm`); the CLI matches flags and wizard answers against it and never parses template keys. Official entries also carry `node` and `layers` (path, name, version, port and notes per layer), which the CLI shows in its layer log; `validate-registry.mjs` checks them against the template's files, so update them when you change a template's versions or ports. See [templates/README.md](./templates/README.md#registry-format-v3) for the format.

| Registry section | Used by |
|---|---|
| **Official** | Wizard, stack flags (`--frontend`, etc.), `--yes`, `list` (default), `info` |
| **Contributed** | `--template <uuid>`, `list --contributed` |

Where the CLI gets the registry (only in commands that need it: create, list, info, preset save):

1. `--local-templates <dir>`: `<dir>/registry.v4.json` (or the frozen `registry.json`), no network
2. `~/.create-fs-app/registry-v4.json` if younger than 1 hour
3. `https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/templates/registry.v4.json` (5 s timeout)
4. The stale cache, then the copy bundled with the CLI

The bundled copy, `packages/cli/src/core/registry.fallback.json`, is written by `scripts/sync-registry.mjs`, which runs before every build. `test/registry.test.ts` fails when it differs from `templates/registry.v4.json`, so run `pnpm --filter create-fs-app run build` after editing the registry and commit both files.

Templates are downloaded as `https://codeload.github.com/<owner>/<repo>/tar.gz/<branch>` and only `<path>/<subfolder>` is extracted. create-fs-app 2.x reads the old `create-fs-app-templates` repository instead; that repository is frozen.

---

## Making Changes

```bash
# Create a feature branch
git checkout -b feature/my-feature

# Make your changes in packages/cli/src/ or templates/
# ...

# Build, then run the checks from "Tests" above
pnpm --filter create-fs-app run build
pnpm --filter create-fs-app run lint && pnpm --filter create-fs-app run typecheck && pnpm --filter create-fs-app test

# Try it
node packages/cli/dist/index.js my-test-app [flags]

# Commit
git add .
git commit -m "feat: add support for XYZ"
```

---

## Pull Request Process

1. **Fork** the repo and create a branch from `master`
2. **Make** your changes with tests if applicable
3. **Ensure** build, lint, typecheck and tests pass (and the e2e script for template changes)
4. **Describe** what the PR does and why in the PR description
5. **Reference** any related issue numbers (`Closes #123`)
6. **Open** the PR — a maintainer will review it

---

## Code Standards

- **TypeScript** — all source files in `src/` must be `.ts`
- **No `any`** — avoid `any` types; use proper interfaces or `unknown`
- **Error messages** — throw `CliError` (`src/utils/cli-error.ts`) with a `reason` and a `fix` for anything the user can correct; `fail()` prints it as what / why / Try, never a stack trace (only with `DEBUG=1`)
- **Terminal output goes through the theme** — renderers live in `src/cli/ui/` and take a `Theme` from `detectTheme()` (`src/utils/theme.ts`, so core and utils can use it too), so `NO_COLOR`, pipes and CI get plain text; never use raw ANSI codes or picocolors' own detection; layer facts (versions, ports) come from the registry, not from code; prompts use `@clack/prompts`
- **`run()` from `src/utils/exec.ts` for subprocesses** — always pass `{ cwd }` explicitly; never call `process.chdir()`
- **No prompts without a TTY** — anything interactive must go through `isInteractive()` in `src/cli/resolve-config.ts`
- **Few dependencies** — the CLI depends on `commander`, `@clack/prompts`, `picocolors`, `tar` and `zod`; discuss new runtime dependencies in an issue first
- **`os.tmpdir()` for temp files** — never use `process.cwd()` for temporary scratch space
- **Existing style** — follow the patterns in nearby files; lint must pass with zero warnings

### Commit message format

```
type: short description

Types: feat | fix | docs | refactor | chore | test
```

Examples:
```
feat: add --ci flag for GitHub Actions workflow
fix: preset list no longer shows built-in presets in "Your Presets" section
docs: update README with UUID-based --template flag
refactor: replace process.chdir with the run() cwd option
```

---

## Adding Features

### New CLI flag

1. Add `.option(...)` in `src/cli/program.ts` (`addStackOptions()` if `preset save` should accept it too)
2. Turn it into config in `src/cli/resolve-config.ts` (and `src/types/index.ts` if the config gains a field); ask for it in `src/cli/wizard.ts` if it is interactive
3. Apply it in `src/core/template-clone.ts` (or wherever relevant), and describe it in `describeCustomizations()` so `--dry-run` shows it
4. Add a test, and update `README.md` and `packages/cli/README.md` (they must stay identical)

### New command

1. Add a `.command('name')` block in `src/cli/program.ts`
2. Implement the logic in `src/core/`
3. Update both READMEs ("Commands Reference")

### New official template

Maintainers add official stacks as parts in `templates/parts/` and run `node templates/scripts/build-registry.mjs`, which writes the entry in `templates/registry.v4.json`. See the "Official Templates" section of [templates/CONTRIBUTING.md](./templates/CONTRIBUTING.md#official-templates) for the checklist (unique `stack`, e2e run, CI matrix, fallback sync). Open an issue to request one.

### New contributed template

Contributed templates are added with `templates/scripts/add-template.mjs`. See [templates/CONTRIBUTING.md](./templates/CONTRIBUTING.md).

---

## Questions

- **Issues:** https://github.com/Om-jannu/create-fs-app/issues
- **Discussions:** https://github.com/Om-jannu/create-fs-app/discussions

---

## Code of Conduct

- Be respectful and constructive
- Provide actionable feedback
- Help others learn
- Follow [GitHub's Community Guidelines](https://docs.github.com/en/site-policy/github-terms/github-community-guidelines)

---

By contributing you agree your code will be released under the **ISC License**.
