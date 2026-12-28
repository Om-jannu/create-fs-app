# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- Primary: a developer who found create-fs-app on npm, GitHub or search and is deciding, within about a minute, whether to trust it with the start of a real project. They want to see what they will get and copy one command.
- Secondary: an existing user looking up a flag, a template, a preset or a command.

## Product Purpose

create-fs-app is an open-source CLI (`npx create-fs-app <name>`) that generates a full-stack TypeScript monorepo from a maintained template. The site exists to explain what you get, let visitors pick a stack and copy the command, and document the CLI. Success: a visitor runs the command, and a returning user finds the answer without reading the CLI source.

## Positioning

One command gives a separate frontend app and a real backend service in one Turborepo, already connected to a database that runs in Docker. Every template has `apps/frontend` and `apps/backend` and a Docker Compose file for the database.

- create-turbo gives an empty monorepo with no backend or database.
- create-t3-app builds a single Next.js app with tRPC.
- Nx generators are powerful but take a lot of setup.

Community-contributed templates (identified by UUID) and offline template caching are secondary points.

## Operating Context

- Visitors usually arrive from a terminal, an npm page or a GitHub README, and leave to paste a command back into a terminal.
- The site is a Next.js App Router app in `apps/web` of the create-fs-app monorepo, deployed on Vercel at https://create-fs-app.vercel.app/. Routes today: `/` (home), `/builder` (stack configurator that produces the command), `/templates` (template catalog), `/docs` (CLI reference).
- SEO matters: pages must be server-rendered with real text content, per-page metadata, a sitemap and robots rules.

## Capabilities and Constraints

- Template catalog comes from `templates/registry.json` in the monorepo. As of CLI v3 (in progress) there are 12 official templates, all Turborepo: 8 existing (Next.js or React with NestJS or Express, PostgreSQL + Prisma or MongoDB + Mongoose) plus Hono + Drizzle, Fastify + Prisma, Vue + Express + Prisma, and Express + SQLite + Drizzle. Contributed templates: none yet.
- CLI v3 changes the wizard to offer only combinations that exist, adds a final review step and `--dry-run`, and requires Node 20 or newer (Node 22.12 or newer from 3.3). Site copy must match the shipped CLI, not the older wide option list.
- The builder must only produce commands for combinations that exist in the registry.

## Brand Commitments

- Name: `create-fs-app` (lowercase, hyphenated).
- Triangle icon: `src/app/icon0.svg`, three facets in teal `#2ec4b6`, tan `#c2a173` and orange `#ff7a52` with a near-black `#0c0c0d` outline.
- Logo image: `assets/banner.png` (README banner, rendered at 2x from `assets/brand/banner.html`) and `assets/brand/mark.svg` (the triangle alone), both in the Drill Core Log world. The old rainbow wordmark `assets/logo-no-bg.png` is retired; it stays in the repo only until 3.1.0 is on npm, because the 3.0.0 README on npmjs.com still links to it.
- Tagline: "Stop configuring. Start building."
- The current dark terminal look of the site is not a commitment; it is being replaced.

## Evidence on Hand

- npm download counts from the public npm API (`api.npmjs.org/downloads/range/...`). Measured on 2026-11-28: about 2,670 downloads since first publish (2023-02-28), 1,180 between 2026-02-28 and 2026-11-26, 61 in the last 30 days. The current homepage's hardcoded "1,200+ downloads" is not labeled with a period; any shown figure must come from the API with its period stated.
- Real CLI output and real generated file trees (scaffold any template to capture them).
- No testimonials, customer logos, benchmarks or star counts are on hand. Do not invent them.

## Product Principles

1. Show the real output. The generated repo, the real command and the real terminal session are the proof.
2. Never offer what doesn't exist. The site, like the CLI, only presents stacks that have a template.
3. One command is the goal of every page; it is always one click from being copied.
4. Docs answer the returning user fast: scannable, linkable, searchable.
