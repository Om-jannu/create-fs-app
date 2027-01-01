#!/usr/bin/env node
/**
 * Scaffold every stack with the built CLI (no install, no git) and check the README.md and the AGENTS.md of each.
 *
 *   node templates/scripts/check-readmes.mjs [--templates <dir>] [--only <key-substring>] [--jobs <n>] [--keep]
 *   node templates/scripts/check-readmes.mjs --self-test     (unit cases of the path rules, no scaffold)
 *
 * <dir> holds registry.v4.json (or registry.json) and parts/ (default: $CFA_E2E_TEMPLATES_DIR,
 * else this repo's templates/). Build the CLI first: `pnpm --filter create-fs-app build`.
 *
 * Matrix: every stack x npm/pnpm/yarn x default and --no-docker, plus --auth jwt for every entry whose
 * registry `auth` lists jwt (all four backends), plus --no-eslint --no-prettier (pnpm only). Each README must:
 *   - exist, have the expected sections, and contain no {{PLACEHOLDER}} or <!-- marker -->
 *   - mention docker/compose if and only if the project has Docker files
 *   - use only commands of the chosen package manager, and every script it runs must exist in the
 *     package.json it targets (root, or the app named by `cd apps/<app> &&` or a workspace selector)
 *   - list only paths that exist in the project (Layout section, cp sources in Configure environment)
 *   - state the versions that are installed (registry layers vs package.json, compose image tags)
 *   - not mention lint/format when those were switched off, and mention the right "create tables" step
 *
 * AGENTS.md (same scaffolds) must: exist with the required sections, stay under 150 lines, have no
 * {{placeholder}} or marker, use only the chosen package manager's commands and lockfile, run only scripts
 * that exist, mention only paths that exist (the files the "Add a resource" section tells the reader to create, named after the `posts` example, and generated or git-ignored paths excepted),
 * repeat the README's Stack table, and contain Docker, lint, format, auth and welcome-page text only when
 * that is enabled. One extra scaffold per `--agents` value (claude, cursor, copilot, kiro, all, none) checks
 * the pointer files: they exist only when asked for, are short, and point to AGENTS.md.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cliEntry = path.join(repoRoot, 'packages/cli/dist/index.js');
const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn'];
const PROJECT = 'readme-app';
const STACK_FIELDS = ['monorepo', 'frontend', 'backend', 'database', 'orm'];

function parseArgs(argv) {
  const args = { templates: null, only: null, jobs: Math.max(2, Math.min(8, os.cpus().length)), keep: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--templates') args.templates = path.resolve(value());
    else if (a === '--only') args.only = value();
    else if (a === '--jobs') args.jobs = Number(value());
    else if (a === '--keep') args.keep = true;
    else throw new Error(`unknown argument ${a}`);
  }
  if (!args.templates) {
    const fromEnv = process.env.CFA_E2E_TEMPLATES_DIR;
    args.templates = fromEnv ? path.resolve(fromEnv) : path.join(repoRoot, 'templates');
  }
  return args;
}

function run(cmd, args, options) {
  return new Promise(resolve => {
    let output = '';
    const child = spawn(cmd, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', c => { output = (output + c).slice(-16 * 1024); });
    child.stderr.on('data', c => { output = (output + c).slice(-16 * 1024); });
    child.on('error', e => resolve({ code: 1, output: String(e) }));
    child.on('close', code => resolve({ code: code ?? 1, output }));
  });
}

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf-8'));
const exists = (dir, rel) => fs.existsSync(path.join(dir, rel));

/** Text of a section: from the heading line to the next heading of the same or a higher level. */
function section(readme, heading) {
  const level = heading.match(/^#+/)[0].length;
  const lines = readme.split('\n');
  const start = lines.findIndex(l => l.trim() === heading);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(#+)\s/);
    if (m && m[1].length <= level) { end = i; break; }
  }
  return lines.slice(start + 1, end).join('\n');
}

/** "^16.2.1" -> "16.2.1" */
const versionOf = spec => spec.replace(/^[^\d]*/, '');

function readPackages(dir) {
  const packages = new Map(); // name -> { dir, json }
  for (const rel of ['.', 'apps/frontend', 'apps/backend']) {
    const file = path.join(dir, rel, 'package.json');
    if (fs.existsSync(file)) {
      const json = readJson(file);
      packages.set(json.name, { rel, json });
    }
  }
  return packages;
}

function installedSpec(packages, name) {
  for (const { json } of packages.values()) {
    const spec = json.dependencies?.[name] ?? json.devDependencies?.[name];
    if (spec) return spec;
  }
  return null;
}

/** Every `<pm> run X` / workspace form in `text` must name a script that exists in the package it targets. */
function checkRunCommands(text, pm, packages, fail) {
  for (const m of text.matchAll(/\b(npm|pnpm|yarn)\s+(run|install|--filter|workspace|i)\b/g)) {
    if (m[1] !== pm) fail(`uses ${m[1]} (${m[0]}) in a ${pm} project`);
  }
  const wsName = name => packages.get(name);
  const need = (pkgEntry, script, where) => {
    if (!pkgEntry) return fail(`${where}: no workspace package for it`);
    if (!pkgEntry.json.scripts?.[script]) fail(`${where}: "${script}" is not a script of ${pkgEntry.rel === '.' ? 'the root package.json' : pkgEntry.rel}`);
  };
  const byPath = rel => [...packages.values()].find(p => p.rel === rel);
  const lines = text.split('\n');
  for (const line of lines) {
    for (const m of line.matchAll(/npm run ([\w:.-]+) --workspace ([\w.@/-]+)/g)) need(wsName(m[2]), m[1], m[0]);
    for (const m of line.matchAll(/pnpm --filter ([\w.@/-]+) run ([\w:.-]+)/g)) need(wsName(m[1]), m[2], m[0]);
    for (const m of line.matchAll(/yarn workspace ([\w.@/-]+) run ([\w:.-]+)/g)) need(wsName(m[1]), m[2], m[0]);
    for (const m of line.matchAll(/\b(?:npm|pnpm|yarn) run ([\w:.-]+)(?![\w:.-])(?! --workspace)/g)) {
      // a plain "<pm> run x" is a root script unless it follows cd apps/<app> &&
      const cd = line.slice(0, m.index).match(/cd apps\/(\w+)\s*&&\s*$/);
      need(cd ? byPath(`apps/${cd[1]}`) : byPath('.'), m[1], m[0]);
    }
  }

}
const LOCKFILES = { npm: 'package-lock.json', pnpm: 'pnpm-lock.yaml', yarn: 'yarn.lock' };
const AGENT_TOOLS = ['claude', 'cursor', 'copilot', 'kiro'];
const AGENT_FILES = { claude: 'CLAUDE.md', cursor: '.cursor/rules/project.mdc', copilot: '.github/copilot-instructions.md', kiro: '.kiro/steering/project.md' };
/** The tools an `--agents <value>` asks for. */
const toolsFor = value => (value ?? '').split(',').flatMap(v => (v === 'all' ? AGENT_TOOLS : AGENT_TOOLS.includes(v) ? [v] : []));
/** Backticked tokens that look like project paths: apps/..., packages/..., and the root files the text names. */
function pathTokens(text) {
  const out = [];
  for (const m of text.matchAll(/`([^`\s]+)`/g)) {
    const token = m[1].replace(/\/$/, '');
    if (/^(apps|packages)\/[\w./@-]+$/.test(token) || /^(README\.md|docker-compose\.yml)$/.test(token)) out.push(token);
  }
  return out;
}
/**
 * A path the "Add a resource" section tells the reader to create: it is named in that section and its
 * last segment is the example resource (post, posts, post.repository.ts, posts.test.ts, ...). Any other path
 * in that section must exist like everywhere else, so a typo like apps/backend/src/routes/postman.ts fails.
 */
function isPlannedPath(p, addResource) {
  return addResource.includes(p) && /(^|\/)posts?(\.[\w.]+)?$/.test(p);
}
function selfTest() {
  const section = 'create `apps/backend/src/posts/post.repository.ts`, `apps/backend/src/routes/posts.ts`, `apps/backend/src/posts/`, `apps/backend/test/posts.test.ts`, `apps/backend/src/routes/postman.ts`, `apps/backend/src/app.ts`';
  const cases = [
    ['apps/backend/src/posts/post.repository.ts', true],
    ['apps/backend/src/routes/posts.ts', true],
    ['apps/backend/src/posts', true],
    ['apps/backend/test/posts.test.ts', true],
    ['apps/backend/src/routes/postman.ts', false], // contains "post" but is not the example
    ['apps/backend/src/app.ts', false],
    ['apps/backend/src/routes/posts-extra.ts', false], // not in the section
  ];
  const wrong = cases.filter(([p, want]) => isPlannedPath(p, section) !== want);
  if (wrong.length > 0) {
    console.error(`self-test failed for: ${wrong.map(([p]) => p).join(', ')}`);
    process.exit(1);
  }
  console.log(`check-readmes self-test: ${cases.length} cases OK`);
}
/** AGENTS.md of a scaffolded project and the pointer files of --agents. Returns error messages. */
function checkAgents({ dir, pm, flags, entry, agentsValue }) {
  const errors = [];
  const fail = message => errors.push(`AGENTS.md: ${message}`);
  const file = path.join(dir, 'AGENTS.md');
  if (!fs.existsSync(file)) return ['AGENTS.md is missing'];
  const text = fs.readFileSync(file, 'utf-8');
  const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf-8');
  const packages = readPackages(dir);
  const hasDocker = exists(dir, 'docker-compose.yml');
  const hasWelcome = exists(dir, 'apps/frontend/src/cfa-welcome/cfa-welcome.js');
  const lines = text.split('\n');
  for (const m of text.matchAll(/\{\{[^}]*\}\}|<!--[^>]*-->/g)) fail(`unresolved ${m[0]}`);
  if (!text.startsWith(`# ${PROJECT}\n`)) fail('does not start with the project title');
  if (lines.length > 150) fail(`${lines.length} lines; an agent reads it every session, keep it under 150`);
  // sections
  const heading = prefix => lines.some(l => l.startsWith(prefix));
  for (const h of ['## Stack', '## Commands', '## Database (', '## Where things are', '## Add a resource (example: posts)', '## Testing', '## Do not edit by hand']) {
    if (!heading(h)) fail(`missing section "${h}"`);
  }
  if (heading('## Docker') !== hasDocker) fail(hasDocker ? 'missing section "## Docker"' : 'Docker section in a project without Docker');
  if (heading('## Authentication') !== flags.auth) fail(flags.auth ? 'missing section "## Authentication (JWT)"' : 'Authentication section without --auth jwt');
  if (section(text, '## Stack') !== section(readme, '## Stack')) fail('Stack table differs from the README');
  // toggles
  if (!hasDocker && /docker|compose/i.test(text)) fail(`mentions Docker/compose but the project has no Docker files (${lines.find(l => /docker|compose/i.test(l)).slice(0, 80)})`);
  if (hasDocker && !/docker compose up -d \w+/.test(text)) fail('Docker project without "docker compose up -d <service>"');
  if (!flags.eslint && /\blint\b|eslint/i.test(text)) fail('mentions lint/ESLint with --no-eslint');
  if (!flags.prettier && /prettier|\bformat\b/i.test(text)) fail('mentions Prettier/format with --no-prettier');
  if (flags.eslint && !new RegExp(`\`?${pm} run lint\\b`).test(text)) fail('no lint command');
  if (flags.prettier && !new RegExp(`${pm} run format\\b`).test(text)) fail('no format command');
  if (flags.auth) {
    for (const needle of ['JWT_SECRET', '/auth/login', '/auth/me', 'AUTH_USER_PASSWORD_HASH', 'auth:hash-password']) {
      if (!(section(text, '## Authentication (JWT)') ?? '').includes(needle)) fail(`Authentication section does not mention ${needle}`);
    }
  } else if (/\bjwt\b|JWT_SECRET|\/auth\//i.test(text)) {
    fail('mentions JWT/auth without --auth jwt');
  }
  if (hasWelcome !== text.includes('apps/frontend/src/cfa-welcome')) fail(hasWelcome ? 'does not list the generated welcome page as a file not to edit' : 'mentions the welcome page but the project has none');
  // package manager: commands, scripts and lockfile
  const others = Object.entries(LOCKFILES).filter(([name]) => name !== pm).map(([, lock]) => lock);
  for (const lock of others) if (text.includes(lock)) fail(`mentions ${lock} in a ${pm} project`);
  if (!text.includes(LOCKFILES[pm])) fail(`does not name ${LOCKFILES[pm]}`);
  checkRunCommands(text, pm, packages, fail);
  // paths: every apps/... or packages/... path must exist, except files the reader is told to create or that are generated
  const addResource = section(text, '## Add a resource (example: posts)') ?? '';
  const planned = p => isPlannedPath(p, addResource);
  const generated = p => ['apps/backend/generated', 'apps/backend/prisma/migrations', 'apps/backend/dev.db'].includes(p) || /\/\.env(\.local)?$/.test(p);
  for (const p of new Set(pathTokens(text))) {
    if (!exists(dir, p) && !planned(p) && !generated(p)) fail(`path "${p}" does not exist in the project`);
  }
  // database commands per data part
  const orm = `${entry.stack.database}-${entry.stack.orm}`;
  const db = section(text, lines.find(l => l.startsWith('## Database (')) ?? '') ?? '';
  if (orm === 'postgresql-prisma' && !db.includes('prisma:migrate')) fail('no prisma:migrate command');
  if (orm === 'postgresql-drizzle' && !db.includes('db:push')) fail('no db:push command');
  if (orm === 'sqlite-drizzle' && !db.includes('db:generate')) fail('no db:generate command');
  if (orm === 'mongodb-mongoose' && (/prisma:|db:/.test(db) || !db.includes('MONGODB_URI'))) fail('MongoDB section must name MONGODB_URI and no migration command');
  // pointer files of --agents
  const wanted = toolsFor(agentsValue);
  for (const tool of AGENT_TOOLS) {
    const rel = AGENT_FILES[tool];
    const present = exists(dir, rel);
    if (present !== wanted.includes(tool)) {
      errors.push(`${rel} ${present ? 'exists' : 'is missing'} with --agents ${agentsValue ?? '(not given)'}`);
      continue;
    }
    if (!present) continue;
    const body = fs.readFileSync(path.join(dir, rel), 'utf-8');
    if (!body.includes('AGENTS.md')) errors.push(`${rel} does not point to AGENTS.md`);
    if (body.split('\n').length > 12) errors.push(`${rel} is longer than a pointer (${body.split('\n').length} lines)`);
    if (tool === 'claude' && !body.startsWith('@AGENTS.md\n')) errors.push('CLAUDE.md does not start with the @AGENTS.md import');
    if (tool === 'cursor' && !/^---\n[\s\S]*\nalwaysApply: true\n---\n/.test(body)) errors.push('project.mdc has no frontmatter with alwaysApply: true');
    if (tool === 'kiro' && !/^---\ninclusion: always\n---\n/.test(body)) errors.push('kiro project.md has no frontmatter with inclusion: always');
    if (tool === 'copilot' && body.startsWith('---')) errors.push('copilot-instructions.md must be plain markdown');
  }
  return errors;
}
function checkProject({ dir, key, entry, pm, variant, flags, agents }) {
  const errors = [];
  const fail = message => errors.push(message);
  const readmeFile = path.join(dir, 'README.md');
  if (!fs.existsSync(readmeFile)) return ['README.md is missing'];
  const readme = fs.readFileSync(readmeFile, 'utf-8');
  const packages = readPackages(dir);
  const hasDocker = exists(dir, 'docker-compose.yml');
  const stack = entry.stack;

  // placeholders and unresolved markers
  for (const m of readme.matchAll(/\{\{[^}]*\}\}|<!--[^>]*-->/g)) fail(`unresolved ${m[0]}`);

  // required sections
  const headings = ['## Stack', '## Getting Started', '### Prerequisites', '### Install', '### Configure environment', '### Start dev', '## Testing', '## Rate limiting', '## Scripts', '## Layout'];
  if (hasDocker) headings.push('## Docker images');
  if (flags.auth) headings.push('## Authentication');
  for (const h of headings) if (!readme.split('\n').some(l => l.trim() === h)) fail(`missing section "${h}"`);
  if (!hasDocker && readme.includes('## Docker images')) fail('Docker images section in a project without Docker');
  if (!flags.auth && readme.includes('## Authentication')) fail('Authentication section without --auth jwt');
  if (flags.auth) {
    const auth = section(readme, '## Authentication') ?? '';
    const hashCmd = { npm: 'npm run auth:hash-password --workspace', pnpm: 'pnpm --filter', yarn: 'yarn workspace' }[pm];
    if (!auth.includes(hashCmd) || !auth.includes('auth:hash-password')) fail(`Authentication section does not show auth:hash-password in the ${pm} form`);
    for (const needle of ['JWT_SECRET', '/auth/login', '/auth/me']) {
      if (!auth.includes(needle)) fail(`Authentication section does not mention ${needle}`);
    }
    if (!exists(dir, 'apps/backend/src/auth/credentials.ts')) fail('--auth jwt project has no apps/backend/src/auth/credentials.ts');
    if (!packages.get(`${PROJECT}-backend`)?.json.scripts?.['auth:hash-password']) fail('backend package.json has no auth:hash-password script');
  }

  // docker / compose mentions
  if (!hasDocker) {
    const m = readme.match(/docker|compose/i);
    if (m) fail(`mentions "${m[0]}" but the project has no Docker files (${readme.split('\n').find(l => /docker|compose/i.test(l)).slice(0, 100)})`);
  } else {
    if (!/docker compose up -d \w+/.test(readme)) fail('Docker project without a "docker compose up -d <service>" step');
    if (!/Docker Compose\)/.test(readme)) fail('Stack table does not say the database runs in Docker Compose');
    if (!exists(dir, 'apps/backend/Dockerfile') || !exists(dir, 'apps/frontend/Dockerfile')) fail('Docker README but Dockerfiles are missing');
  }
  if (!hasDocker && /\(Docker Compose\)/.test(readme)) fail('Stack table mentions Docker Compose');

  // lint / format
  // packages/eslint-config stays in a --no-eslint project (the toggle removes configs and scripts only)
  const prose = readme.replace(/^- `packages\/eslint-config`.*$/m, '');
  if (!flags.eslint && /\brun lint\b|\beslint\b/i.test(prose)) fail('mentions lint/ESLint with --no-eslint');
  if (!flags.prettier && /prettier|\brun format\b/i.test(readme)) fail('mentions Prettier/format with --no-prettier');
  if (flags.eslint && !new RegExp(`\`${pm} run lint\``).test(readme)) fail('Scripts table has no lint row');
  if (flags.prettier && !new RegExp(`\`${pm} run format\``).test(readme)) fail('Scripts table has no format row');

  // package manager commands and the scripts they run
  checkRunCommands(readme, pm, packages, fail);
  // create-tables step
  const orm = `${stack.database}-${stack.orm}`;
  const hasTables = readme.includes('### Create the database tables');
  if (orm === 'postgresql-prisma' && !/run prisma:migrate|prisma:migrate\b/.test(section(readme, '### Create the database tables') ?? '')) fail('postgresql-prisma README has no prisma:migrate step');
  if (orm === 'postgresql-drizzle' && !/db:push/.test(section(readme, '### Create the database tables') ?? '')) fail('postgresql-drizzle README has no db:push step');
  if ((orm === 'sqlite-drizzle' || orm === 'mongodb-mongoose') && hasTables) fail(`${orm} README has a "Create the database tables" step`);
  if (orm === 'sqlite-drizzle' && !/applies the SQL migrations/.test(readme)) fail('sqlite README does not say the backend migrates on start');
  if (orm === 'mongodb-mongoose' && !/connects in the background/.test(readme)) fail('mongodb README does not say the backend connects in the background');

  // paths: Layout section and the cp sources of Configure environment
  const paths = new Set();
  for (const m of (section(readme, '## Layout') ?? '').matchAll(/^- `([^`]+)`/gm)) paths.add(m[1]);
  for (const m of (section(readme, '### Configure environment') ?? '').matchAll(/^cp (\S+) /gm)) paths.add(m[1]);
  for (const p of paths) if (!exists(dir, p)) fail(`path "${p}" does not exist in the project`);
  for (const p of ['apps/backend', 'apps/frontend', 'packages/eslint-config', 'packages/typescript-config']) {
    if (!paths.has(p)) fail(`Layout does not list ${p}`);
  }

  // versions: registry layers vs what package.json / compose say, and the Stack table
  const table = section(readme, '## Stack') ?? '';
  const cell = label => table.split('\n').find(l => l.startsWith(`| ${label} `))?.split('|')[2]?.trim();
  const turbo = installedSpec(packages, 'turbo');
  if (turbo && !new RegExp(`Turborepo ${versionOf(turbo).split('.')[0]}\\b`).test(cell('Monorepo') ?? '')) fail(`Stack table Monorepo "${cell('Monorepo')}" vs turbo ${turbo}`);
  for (const [layerKey, label] of [['frontend', 'Frontend'], ['backend', 'Backend'], ['orm', 'ORM'], ['database', 'Database']]) {
    const layer = entry.layers?.[layerKey];
    if (!layer?.name) { fail(`registry has no ${layerKey} layer`); continue; }
    const expected = [layer.name, layer.version].filter(Boolean).join(' ');
    const actual = cell(label);
    if (!actual?.startsWith(expected)) fail(`Stack table ${label} "${actual}" does not start with "${expected}"`);
    if (layer.package && layer.version) {
      const spec = installedSpec(packages, layer.package);
      if (!spec) fail(`${layer.package} (${label}) is not in any package.json`);
      else {
        const n = layer.version.split('.').length;
        const have = versionOf(spec).split('.').slice(0, n).join('.');
        if (have !== layer.version) fail(`${label}: README says ${layer.version}, package.json has ${layer.package}@${spec}`);
      }
    }
  }
  if (hasDocker) {
    const compose = fs.readFileSync(path.join(dir, 'docker-compose.yml'), 'utf-8');
    const tag = compose.match(/image:\s*[\w/-]+:(\d+)/)?.[1];
    if (tag !== entry.layers?.database?.version) fail(`compose image tag ${tag} vs database version ${entry.layers?.database?.version}`);
  }

  // Node range the README states
  const engines = packages.get(PROJECT)?.json.engines?.node;
  if (engines !== '^22.12.0 || >=24.0.0') fail(`root engines.node is "${engines}", the README says 22.12+ or 24+`);
  if (!readme.includes('Node.js 22.12+ or 24+')) fail('README does not state the Node.js range');

  // the README must be the composed one: title and no leftover template name
  if (!readme.startsWith(`# ${PROJECT}\n`)) fail('README does not start with the project title');
  return [...errors, ...checkAgents({ dir, pm, flags, entry, agentsValue: agents })];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(cliEntry)) throw new Error(`Build the CLI first (missing ${cliEntry})`);
  const registry = readJson(path.join(args.templates, (fs.existsSync(path.join(args.templates, 'registry.v4.json')) ? 'registry.v4.json' : 'registry.json')));
  const keys = Object.keys(registry.official).filter(k => !args.only || k.includes(args.only));
  const jobs = [];
  for (const key of keys) {
    const entry = registry.official[key];
    for (const pm of PACKAGE_MANAGERS) {
      jobs.push({ key, entry, pm, variant: 'default', extra: [], flags: { eslint: true, prettier: true, auth: false } });
      jobs.push({ key, entry, pm, variant: 'no-docker', extra: ['--no-docker'], flags: { eslint: true, prettier: true, auth: false } });
      if (entry.auth?.includes('jwt')) {
        jobs.push({ key, entry, pm, variant: 'jwt', extra: ['--auth', 'jwt'], flags: { eslint: true, prettier: true, auth: true } });
      }
    }
    jobs.push({ key, entry, pm: 'pnpm', variant: 'no-lint', extra: ['--no-eslint', '--no-prettier'], flags: { eslint: false, prettier: false, auth: false } });
  }
  // one scaffold per --agents value, and one without the welcome page, on the first stack
  if (keys.length > 0) {
    const key = keys[0];
    const entry = registry.official[key];
    const flags = { eslint: true, prettier: true, auth: false };
    for (const value of ['claude', 'cursor', 'copilot', 'kiro', 'all', 'none', 'claude,kiro']) {
      jobs.push({ key, entry, pm: 'pnpm', variant: 'agents', extra: ['--agents', value], flags, agents: value });
    }
    jobs.push({ key, entry, pm: 'pnpm', variant: 'no-welcome', extra: ['--no-welcome'], flags });
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cfa-readmes-'));
  const home = path.join(work, 'home');
  fs.mkdirSync(home);
  // Throwaway HOME so ~/.create-fs-app is untouched; corepack keeps its real cache so `pnpm --version` needs no download
  const env = {
    ...process.env, HOME: home, NO_COLOR: '1', COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
    COREPACK_HOME: process.env.COREPACK_HOME ?? path.join(os.homedir(), '.cache/node/corepack'),
  };
  delete env.CFA_TEMPLATES_REF;
  const failures = [];
  let done = 0;
  const started = Date.now();
  let next = 0;

  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const cwd = fs.mkdtempSync(path.join(work, 'p-'));
      const dir = path.join(cwd, PROJECT);
      const stackArgs = STACK_FIELDS.flatMap(f => [`--${f}`, job.entry.stack[f]]);
      const res = await run(process.execPath, [cliEntry, PROJECT, ...stackArgs, '--local-templates', args.templates, '--package-manager', job.pm, '--no-git', '--yes', ...job.extra], { cwd, env });
      const label = `${job.key} [${job.pm}, ${job.variant}${job.agents ? ` ${job.agents}` : ''}]`;
      if (res.code !== 0) {
        failures.push({ label, errors: [`scaffold failed (exit ${res.code}): ${res.output.trim().split('\n').slice(-6).join(' | ')}`] });
      } else {
        const errors = checkProject({ ...job, dir });
        if (errors.length > 0) failures.push({ label, errors });
      }
      if (!args.keep) fs.rmSync(cwd, { recursive: true, force: true });
      if (++done % 50 === 0) console.error(`  ${done}/${jobs.length} checked`);
    }
  };
  await Promise.all(Array.from({ length: args.jobs }, worker));
  if (!args.keep) fs.rmSync(work, { recursive: true, force: true });
  else console.error(`kept ${work}`);

  const seconds = ((Date.now() - started) / 1000).toFixed(0);
  const counts = v => jobs.filter(j => j.variant === v).length;
  console.log(`${keys.length} stacks, ${jobs.length} projects, each with README.md and AGENTS.md (default ${counts('default')}, no-docker ${counts('no-docker')}, jwt ${counts('jwt')}, no-lint ${counts('no-lint')}, agents ${counts('agents')}, no-welcome ${counts('no-welcome')}) in ${seconds}s`);
  if (failures.length > 0) {
    for (const f of failures.sort((a, b) => a.label.localeCompare(b.label))) {
      console.log(`\nFAIL ${f.label}`);
      for (const e of f.errors) console.log(`  - ${e}`);
    }
    console.log(`\n${failures.length} of ${jobs.length} failed`);
    process.exit(1);
  }
  console.log(`All ${jobs.length} projects OK`);
}

if (process.argv.includes('--self-test')) {
  selfTest();
} else {
  main().catch(error => {
    console.error(`Error: ${error.message}`);
    process.exit(2);
  });
}
