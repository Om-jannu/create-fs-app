#!/usr/bin/env node
/**
 * Scaffold every stack with the built CLI (no install, no git) and check the README.md of each.
 *
 *   node templates/scripts/check-readmes.mjs [--templates <dir>] [--only <key-substring>] [--jobs <n>] [--keep]
 *
 * <dir> holds registry.json and parts/ (default: $CFA_E2E_TEMPLATES_DIR, else /tmp/dev-templates
 * when it exists, else this repo's templates/). Build the CLI first: `pnpm --filter create-fs-app build`.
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
    args.templates = fromEnv ? path.resolve(fromEnv) : fs.existsSync('/tmp/dev-templates/registry.json') ? '/tmp/dev-templates' : path.join(repoRoot, 'templates');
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

function checkProject({ dir, key, entry, pm, variant, flags }) {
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

  // package manager commands
  for (const m of readme.matchAll(/\b(npm|pnpm|yarn)\s+(run|install|--filter|workspace|i)\b/g)) {
    if (m[1] !== pm) fail(`uses ${m[1]} (${m[0]}) in a ${pm} project`);
  }
  const wsName = name => packages.get(name);
  const need = (pkgEntry, script, where) => {
    if (!pkgEntry) return fail(`${where}: no workspace package for it`);
    if (!pkgEntry.json.scripts?.[script]) fail(`${where}: "${script}" is not a script of ${pkgEntry.rel === '.' ? 'the root package.json' : pkgEntry.rel}`);
  };
  const byPath = rel => [...packages.values()].find(p => p.rel === rel);
  const lines = readme.split('\n');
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
  return errors;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(cliEntry)) throw new Error(`Build the CLI first (missing ${cliEntry})`);
  const registry = readJson(path.join(args.templates, 'registry.json'));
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
      const label = `${job.key} [${job.pm}, ${job.variant}]`;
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
  console.log(`${keys.length} stacks, ${jobs.length} READMEs (default ${counts('default')}, no-docker ${counts('no-docker')}, jwt ${counts('jwt')}, no-lint ${counts('no-lint')}) in ${seconds}s`);
  if (failures.length > 0) {
    for (const f of failures.sort((a, b) => a.label.localeCompare(b.label))) {
      console.log(`\nFAIL ${f.label}`);
      for (const e of f.errors) console.log(`  - ${e}`);
    }
    console.log(`\n${failures.length} of ${jobs.length} failed`);
    process.exit(1);
  }
  console.log(`All ${jobs.length} READMEs OK`);
}

main().catch(error => {
  console.error(`Error: ${error.message}`);
  process.exit(2);
});
