#!/usr/bin/env node
/**
 * Docker check of the official templates: scaffold each template that ships
 * Docker files with the built CLI (--local-templates), install its
 * dependencies (this writes the lockfile the images install from), and build
 * apps/frontend/Dockerfile and apps/backend/Dockerfile from the project root.
 *
 * Usage:
 *   node scripts/e2e-docker.mjs (--template <key> | --all) [--pm npm|pnpm|yarn] [--auth] [--start] [--out <file.json>]
 *
 *   --pm     package manager for the generated project (default: npm). For yarn,
 *            `yarn` is used when `yarn --version` works in the project, else `corepack yarn`
 *   --auth   scaffold with --auth jwt (backends that support it; others run without)
 *   --start  also run the images: the frontend must answer HTTP 200 on /, and the
 *            backend, with the database from `docker compose up -d --wait`, on /health.
 *            The backend runs like the template README says: `--env-file
 *            apps/backend/.env` (copied from .env.example) plus `-e` for the
 *            database URL. With --auth the .env gets JWT_SECRET, AUTH_USER_EMAIL and
 *            AUTH_USER_PASSWORD_HASH, and POST /auth/login must return a token
 *   --out    write the results as JSON to this file
 *
 * Templates with supports.docker false are listed as "no Docker". Run
 * `pnpm --filter create-fs-app run build` first; Docker must be running.
 * Projects are created in temp dirs under os.tmpdir() (set TMPDIR to change it)
 * and deleted afterwards, together with the containers, the compose database
 * and its volume, and the cfa-e2e-* images the script tagged. It never prunes.
 * Prints a markdown table (also appended to $GITHUB_STEP_SUMMARY in GitHub
 * Actions) and exits 1 if any run failed.
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(cliRoot, '../..');
const templatesDir = path.join(repoRoot, 'templates');
const cliEntry = path.join(cliRoot, 'dist/index.js');

const APPS = ['frontend', 'backend'];
const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn'];
const STACK_FIELDS = ['monorepo', 'frontend', 'backend', 'database', 'orm'];
// Keep in sync with AUTH_SUPPORT in src/core/auth/jwt.ts.
const AUTH_SUPPORT = ['nest.js', 'express'];
const AUTH_EMAIL = 'e2e@example.com';
const AUTH_PASSWORD = 'e2e-password';
const STEP_TIMEOUT = 20 * 60 * 1000;
const START_TIMEOUT = 60 * 1000;
const PROJECT_NAME = 'cfa-e2e-app';
// next/font/google build error when fonts.googleapis.com is unreachable
const FONT_FETCH_ERROR = /Failed to fetch .* from Google Fonts|internal\/font\/google/i;

function usage(message) {
  if (message) console.error(`Error: ${message}`);
  console.error('Usage: node scripts/e2e-docker.mjs (--template <key> | --all) [--pm npm|pnpm|yarn] [--auth] [--start] [--out <file.json>]');
  process.exit(2);
}

function parseArgs(argv) {
  const args = { templates: [], all: false, pm: 'npm', auth: false, start: false, out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (!next || next.startsWith('--')) usage(`${arg} needs a value`);
      return next;
    };
    if (arg === '--all') args.all = true;
    else if (arg === '--start') args.start = true;
    else if (arg === '--auth') args.auth = true;
    else if (arg === '--template') args.templates.push(value());
    else if (arg === '--pm') args.pm = value();
    else if (arg === '--out') args.out = path.resolve(value());
    else if (arg === '-h' || arg === '--help') usage();
    else usage(`unknown argument ${arg}`);
  }
  if (!args.all && args.templates.length === 0) usage('pass --template <key> or --all');
  if (!PACKAGE_MANAGERS.includes(args.pm)) usage(`--pm must be one of: ${PACKAGE_MANAGERS.join(', ')}`);
  return args;
}

/** Run a command; resolves with { code, output } (never rejects). Output is the last 64 KB. */
function exec(cmd, args, { cwd, env }) {
  return new Promise(resolve => {
    let output = '';
    const keep = chunk => {
      output = (output + chunk).slice(-64 * 1024);
    };
    const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      keep(`\n[e2e] timed out after ${STEP_TIMEOUT / 60000} min\n`);
      child.kill('SIGKILL');
    }, STEP_TIMEOUT);
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', error => {
      clearTimeout(timer);
      resolve({ code: -1, output: `${output}\n${error.message}` });
    });
    child.on('close', code => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, output });
    });
  });
}

/**
 * Command prefix for the package manager in the scaffolded project. yarn is
 * probed with cwd = the project (never the repo: corepack refuses yarn there
 * because the root packageManager is pnpm); when it fails, use `corepack yarn`.
 */
async function pmCommand(pm, projectDir, env) {
  if (pm !== 'yarn') return [pm];
  const probe = await exec('yarn', ['--version'], { cwd: projectDir, env });
  return probe.code === 0 ? ['yarn'] : ['corepack', 'yarn'];
}

function tail(text, lines = 40) {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Next.js frontends run `next start` on port 3000; Vite frontends are served by nginx on 80. */
function frontendPort(projectDir) {
  const files = fs.readdirSync(path.join(projectDir, 'apps/frontend'));
  return files.some(file => file.startsWith('next.config.')) ? 3000 : 80;
}

/** [name, value] of the database variable in apps/backend/.env.example, pointed at the host. */
function databaseEnv(projectDir) {
  const example = fs.readFileSync(path.join(projectDir, 'apps/backend/.env.example'), 'utf-8');
  const line = example.split('\n').find(l => /^(DATABASE_URL|MONGODB_URI)=/.test(l.trim()));
  if (!line) return null;
  const [name, ...rest] = line.trim().split('=');
  const value = rest.join('=').replace(/^["']|["']$/g, '').replace(/localhost|127\.0\.0\.1/, 'host.docker.internal');
  return [name, value];
}

/**
 * Write apps/backend/.env from .env.example (the `cp` step of the CLI's next
 * steps). With auth, fill in JWT_SECRET, AUTH_USER_EMAIL and the password hash
 * printed by the project's own scripts/hash-password.mjs.
 */
async function writeBackendEnv(projectDir, auth, env) {
  const backendDir = path.join(projectDir, 'apps/backend');
  let content = fs.readFileSync(path.join(backendDir, '.env.example'), 'utf-8');
  if (auth) {
    const hashed = await exec(process.execPath, ['scripts/hash-password.mjs', AUTH_PASSWORD], { cwd: backendDir, env });
    if (hashed.code !== 0) return hashed;
    const values = {
      JWT_SECRET: crypto.randomBytes(32).toString('hex'),
      AUTH_USER_EMAIL: AUTH_EMAIL,
      AUTH_USER_PASSWORD_HASH: hashed.output.trim().split('\n').pop(),
    };
    for (const [name, value] of Object.entries(values)) {
      content = content.replace(new RegExp(`^${name}=.*$`, 'm'), `${name}=${value}`);
    }
  }
  fs.writeFileSync(path.join(backendDir, '.env'), content);
  return null;
}

/** POST /auth/login with the e2e user; true when it answers 200 with an access_token, else the status/error. */
async function checkLogin(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: AUTH_EMAIL, password: AUTH_PASSWORD }),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.json().catch(() => ({}));
    return res.status === 200 && typeof body.access_token === 'string' ? true : `HTTP ${res.status}`;
  } catch (error) {
    return error.cause?.code ?? error.message;
  }
}

/** Poll url until it answers HTTP 200; resolves true or the last status/error. */
async function waitForOk(url) {
  const deadline = Date.now() + START_TIMEOUT;
  let last = 'no response';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.status === 200) return true;
      last = `HTTP ${res.status}`;
    } catch (error) {
      last = error.cause?.code ?? error.message;
    }
    await sleep(1000);
  }
  return last;
}

async function runOne(key, entry, pm, auth, start, realHome) {
  const started = Date.now();
  const result = {
    key, pm, auth: auth && AUTH_SUPPORT.includes(entry.stack.backend) ? 'jwt' : 'none',
    node: process.version, docker: true, install: null,
    frontend: { build: null, seconds: null, size: null, start: null },
    backend: { build: null, seconds: null, size: null, start: null, login: null },
    seconds: 0, error: null,
  };
  if (!entry.supports?.docker) {
    result.docker = false;
    return result;
  }
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfa-e2e-docker-'));
  const cliHome = path.join(workDir, 'home');
  fs.mkdirSync(cliHome);
  const projectDir = path.join(workDir, PROJECT_NAME);
  const baseEnv = {
    ...process.env,
    NO_COLOR: '1',
    TURBO_TELEMETRY_DISABLED: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
  };
  delete baseEnv.CFA_TEMPLATES_REF;
  // The CLI gets a throwaway HOME so ~/.create-fs-app is never touched; corepack
  // keeps using the real cache so `pnpm --version` does not download pnpm again.
  const cliEnv = {
    ...baseEnv,
    HOME: cliHome,
    COREPACK_HOME: process.env.COREPACK_HOME ?? path.join(realHome, '.cache/node/corepack'),
  };
  const docker = (args, cwd = projectDir) => exec('docker', args, { cwd, env: baseEnv });
  const composeProject = `cfa-e2e-${key}`;
  const images = [];
  const containers = [];
  let composeUp = false;
  const fail = (step, res) => {
    result.error = `${step} failed${res ? ` (exit ${res.code})` : ''}`;
    console.error(`\n[e2e] ${key} (${pm}): ${result.error}${res ? `\n${tail(res.output)}` : ''}\n`);
  };
  /** Start a container from image, wait for HTTP 200 on urlPath; the base URL or false. */
  const startAndCheck = async (app, image, containerPort, urlPath, extraArgs = []) => {
    const run = await docker(['run', '-d', ...extraArgs, '-p', `127.0.0.1::${containerPort}`, image]);
    if (run.code !== 0) {
      fail(`docker run ${app}`, run);
      return false;
    }
    const id = run.output.trim().split('\n').pop();
    containers.push(id);
    const port = await docker(['port', id, `${containerPort}/tcp`]);
    const hostPort = port.output.trim().split('\n')[0]?.split(':').pop();
    if (port.code !== 0 || !hostPort) {
      fail(`docker port ${app}`, port);
      return false;
    }
    const ok = await waitForOk(`http://127.0.0.1:${hostPort}${urlPath}`);
    if (ok === true) return `http://127.0.0.1:${hostPort}`;
    const logs = await docker(['logs', '--tail', '40', id]);
    result.error = `${app} did not answer 200 on ${urlPath} within ${START_TIMEOUT / 1000}s (${ok})`;
    console.error(`\n[e2e] ${key} (${pm}): ${result.error}\n${tail(logs.output)}\n`);
    return false;
  };
  try {
    const stackArgs = STACK_FIELDS.flatMap(field => [`--${field}`, entry.stack[field]]);
    const createArgs = [
      cliEntry, PROJECT_NAME, ...stackArgs,
      '--local-templates', templatesDir,
      '--package-manager', pm,
      ...(result.auth === 'jwt' ? ['--auth', 'jwt'] : []),
      '--no-git', '--yes',
    ];
    const created = await exec(process.execPath, createArgs, { cwd: workDir, env: cliEnv });
    if (created.code !== 0) {
      fail('scaffold', created);
      return result;
    }

    const [pmBin, ...pmPrefix] = await pmCommand(pm, projectDir, baseEnv);
    const installArgs = pm === 'npm' ? ['install', '--no-audit', '--no-fund'] : ['install'];
    const installed = await exec(pmBin, [...pmPrefix, ...installArgs], { cwd: projectDir, env: baseEnv });
    result.install = installed.code === 0;
    if (!result.install) {
      fail(`${pm} install`, installed);
      return result;
    }

    for (const app of APPS) {
      const image = `cfa-e2e-${key}-${app}`;
      images.push(image);
      const buildStarted = Date.now();
      const buildArgs = ['build', '-f', `apps/${app}/Dockerfile`, '-t', image, '.'];
      let built = await docker(buildArgs);
      if (built.code !== 0 && FONT_FETCH_ERROR.test(built.output)) {
        // next/font/google downloads fonts at build time; retry once on a network flake
        console.error(`[e2e] ${key} (${pm}): Google Fonts fetch failed, retrying the ${app} build once`);
        built = await docker(buildArgs);
      }
      result[app].seconds = Math.round((Date.now() - buildStarted) / 1000);
      result[app].build = built.code === 0;
      if (!result[app].build) {
        fail(`docker build ${app}`, built);
        return result;
      }
      const inspect = await docker(['image', 'inspect', '--format', '{{.Size}}', image]);
      result[app].size = inspect.code === 0 ? Number(inspect.output.trim()) : null;
    }

    if (!start) return result;

    const feImage = `cfa-e2e-${key}-frontend`;
    result.frontend.start = Boolean(await startAndCheck('frontend', feImage, frontendPort(projectDir), '/'));
    if (!result.frontend.start) return result;

    const dbEnv = databaseEnv(projectDir);
    if (!dbEnv) {
      result.backend.start = false;
      fail('reading DATABASE_URL/MONGODB_URI from apps/backend/.env.example');
      return result;
    }
    composeUp = true;
    const up = await docker(['compose', '-p', composeProject, 'up', '-d', '--wait']);
    if (up.code !== 0) {
      result.backend.start = false;
      fail('docker compose up -d --wait', up);
      return result;
    }
    const envError = await writeBackendEnv(projectDir, result.auth === 'jwt', baseEnv);
    if (envError) {
      result.backend.start = false;
      fail('scripts/hash-password.mjs', envError);
      return result;
    }
    // Same flags as the template README: -e overrides the database host from --env-file
    const backendUrl = await startAndCheck('backend', `cfa-e2e-${key}-backend`, 3001, '/health', [
      '--add-host=host.docker.internal:host-gateway',
      '--env-file', 'apps/backend/.env',
      '-e', `${dbEnv[0]}=${dbEnv[1]}`,
    ]);
    result.backend.start = Boolean(backendUrl);
    if (backendUrl && result.auth === 'jwt') {
      const login = await checkLogin(backendUrl);
      result.backend.login = login === true;
      if (login !== true) fail(`POST /auth/login (${login})`);
    }
    return result;
  } finally {
    if (containers.length > 0) await docker(['rm', '-f', ...containers], workDir);
    if (composeUp) await docker(['compose', '-p', composeProject, 'down', '-v']);
    if (images.length > 0) await docker(['rmi', '-f', ...images], workDir);
    result.seconds = Math.round((Date.now() - started) / 1000);
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

function passed(r, start) {
  if (!r.docker) return true;
  const app = a => r[a].build === true && (!start || r[a].start === true);
  const login = !start || r.auth !== 'jwt' || r.backend.login === true;
  return r.install === true && app('frontend') && app('backend') && login && !r.error;
}

function table(results, start) {
  const mark = v => (v === true ? 'ok' : v === false ? 'FAIL' : '-');
  const build = a => (a.build === true ? `${a.seconds}s, ${Math.round(a.size / 1e6)} MB` : mark(a.build));
  const health = r => (r.auth === 'jwt' && r.backend.start === true ? `ok, login ${mark(r.backend.login)}` : mark(r.backend.start));
  const rows = results.map(r => (r.docker
    ? `| ${r.key} | ${r.pm}${r.auth === 'jwt' ? ', jwt' : ''} | ${mark(r.install)} | ${build(r.frontend)} | ${build(r.backend)} | ${start ? mark(r.frontend.start) : 'not run'} | ${start ? health(r) : 'not run'} | ${r.seconds} | ${passed(r, start) ? 'pass' : `FAIL: ${r.error}`} |`
    : `| ${r.key} | ${r.pm} | - | - | - | - | - | 0 | no Docker |`));
  return [
    '| Template | PM | Install | Frontend image | Backend image | Frontend / | Backend /health | Seconds | Result |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
  ].join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(cliEntry)) {
    console.error(`Error: ${cliEntry} is missing. Run "pnpm --filter create-fs-app run build" first.`);
    process.exit(1);
  }
  const info = await exec('docker', ['info', '--format', '{{.ServerVersion}}'], { cwd: repoRoot, env: process.env });
  if (info.code !== 0) {
    console.error(`Error: Docker is not available (docker info failed).\n${tail(info.output, 10)}`);
    process.exit(1);
  }
  const registry = JSON.parse(fs.readFileSync(path.join(templatesDir, 'registry.json'), 'utf-8'));
  const official = registry.official ?? {};
  const keys = args.all ? Object.keys(official) : args.templates;
  for (const key of keys) {
    if (!official[key]) usage(`unknown template ${key}. Official templates: ${Object.keys(official).join(', ')}`);
  }

  const realHome = os.homedir();
  const results = [];
  for (const [i, key] of keys.entries()) {
    console.log(`[e2e] ${i + 1}/${keys.length} ${key} (${args.pm}${args.auth ? ', --auth' : ''}, Docker ${info.output.trim()})`);
    const result = await runOne(key, official[key], args.pm, args.auth, args.start, realHome);
    console.log(`[e2e]   ${!result.docker ? 'no Docker' : passed(result, args.start) ? 'pass' : 'FAIL'} in ${result.seconds}s`);
    results.push(result);
    if (args.out) {
      fs.mkdirSync(path.dirname(args.out), { recursive: true });
      fs.writeFileSync(args.out, `${JSON.stringify(results, null, 2)}\n`);
    }
  }

  const tested = results.filter(r => r.docker);
  const failed = tested.filter(r => !passed(r, args.start));
  const skipped = results.length - tested.length;
  const summary = `${table(results, args.start)}\n\n${tested.length - failed.length}/${tested.length} passed${skipped ? ` (${skipped} without Docker)` : ''}\n`;
  console.log(`\n${summary}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  if (failed.length > 0) process.exit(1);
}

await main();
