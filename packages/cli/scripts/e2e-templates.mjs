#!/usr/bin/env node
/**
 * Full end-to-end check of the official templates: scaffold each one with the
 * built CLI (--local-templates), install its dependencies, build it, run its
 * tests (`<pm> run test`), and check that the file the backend `start` script
 * runs exists (catches wrong outDir/rootDir settings).
 *
 * Usage:
 *   node scripts/e2e-templates.mjs (--template <key> | --all) [--auth] [--pm npm|pnpm|yarn] [--out <file.json>]
 *
 *   --auth   also run the JWT variant (--auth jwt) for backends that support it. It also
 *            passes --no-welcome, so the templates' own start page is built and tested too
 *   --pm     package manager for the generated project (default: npm). For yarn,
 *            `yarn` is used when `yarn --version` works in the project, else `corepack yarn`
 *   --out    write the results as JSON to this file
 *
 * Keys come from templates/registry.v4.json (the 48 stacks), or from registry.json when the
 * templates folder has no v4 file (CFA_E2E_TEMPLATES_DIR); CI uses v4 (.github/scripts/ci-plan.mjs).
 *
 * Run `pnpm --filter create-fs-app run build` first. Projects are created in
 * temp dirs under os.tmpdir() (set TMPDIR to change it) and deleted afterwards.
 * Prints a markdown table (also appended to $GITHUB_STEP_SUMMARY in GitHub
 * Actions) and exits 1 if any run failed.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(cliRoot, '../..');
// CFA_E2E_TEMPLATES_DIR: a folder with registry.v4.json (or registry.json) and parts/ (used to test stacks that are not in the registry yet)
const templatesDir = process.env.CFA_E2E_TEMPLATES_DIR ? path.resolve(process.env.CFA_E2E_TEMPLATES_DIR) : path.join(repoRoot, 'templates');
const cliEntry = path.join(cliRoot, 'dist/index.js');

const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn'];
const STACK_FIELDS = ['monorepo', 'frontend', 'backend', 'database', 'orm'];
const STEP_TIMEOUT = 20 * 60 * 1000;
const PROJECT_NAME = 'e2e-app';

function usage(message) {
  if (message) console.error(`Error: ${message}`);
  console.error('Usage: node scripts/e2e-templates.mjs (--template <key> | --all) [--auth] [--pm npm|pnpm|yarn] [--out <file.json>]');
  process.exit(2);
}

function parseArgs(argv) {
  const args = { templates: [], all: false, auth: false, pm: 'npm', out: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const next = argv[++i];
      if (!next || next.startsWith('--')) usage(`${arg} needs a value`);
      return next;
    };
    if (arg === '--all') args.all = true;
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

/** Path of the file `node <file>` in the backend start script runs, relative to the project. */
function startEntry(projectDir) {
  const pkg = JSON.parse(fs.readFileSync(path.join(projectDir, 'apps/backend/package.json'), 'utf-8'));
  const start = pkg.scripts?.start;
  if (!start) return null;
  const file = start.trim().split(/\s+/).pop();
  return path.join('apps/backend', /\.[cm]?js$/.test(file) ? file : `${file}.js`);
}

async function runOne(key, entry, variant, pm, realHome) {
  const started = Date.now();
  const result = {
    key, variant, pm, node: process.version,
    install: null, build: null, test: null, entry: null, seconds: 0, error: null,
  };
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cfa-e2e-'));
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

  const fail = (step, res) => {
    result.error = `${step} failed (exit ${res.code})`;
    console.error(`\n[e2e] ${key} (${variant}, ${pm}): ${result.error}\n${tail(res.output)}\n`);
  };

  try {
    const stackArgs = STACK_FIELDS.flatMap(field => [`--${field}`, entry.stack[field]]);
    const createArgs = [
      cliEntry, PROJECT_NAME, ...stackArgs,
      '--local-templates', templatesDir,
      '--package-manager', pm,
      '--no-git', '--yes',
      ...(variant === 'jwt' ? ['--auth', 'jwt', '--no-welcome'] : []),
    ];
    const created = await exec(process.execPath, createArgs, { cwd: workDir, env: cliEnv });
    if (created.code !== 0) {
      fail('scaffold', created);
      return result;
    }

    const [pmBin, ...pmPrefix] = await pmCommand(pm, projectDir, baseEnv);
    const pmExec = args => exec(pmBin, [...pmPrefix, ...args], { cwd: projectDir, env: baseEnv });
    const installArgs = pm === 'npm' ? ['install', '--no-audit', '--no-fund'] : ['install'];
    const installed = await pmExec(installArgs);
    result.install = installed.code === 0;
    if (!result.install) {
      fail(`${pm} install`, installed);
      return result;
    }

    const built = await pmExec(['run', 'build']);
    result.build = built.code === 0;
    if (!result.build) {
      fail(`${pm} run build`, built);
      return result;
    }
    if (/no output files found/i.test(built.output)) {
      result.build = false;
      result.error = 'build wrote no output files (turbo warning "no output files found")';
      console.error(`\n[e2e] ${key} (${variant}, ${pm}): ${result.error}\n`);
      return result;
    }

    const tested = await pmExec(['run', 'test']);
    result.test = tested.code === 0;
    if (!result.test) {
      fail(`${pm} run test`, tested);
      return result;
    }

    const entryFile = startEntry(projectDir);
    if (entryFile && fs.existsSync(path.join(projectDir, entryFile))) {
      result.entry = entryFile;
    } else {
      result.entry = false;
      result.error = entryFile
        ? `backend start entry ${entryFile} does not exist after build`
        : 'apps/backend/package.json has no start script';
      console.error(`\n[e2e] ${key} (${variant}, ${pm}): ${result.error}\n`);
    }
    return result;
  } finally {
    result.seconds = Math.round((Date.now() - started) / 1000);
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

function passed(r) {
  return r.install === true && r.build === true && r.test === true && typeof r.entry === 'string' && !r.error;
}

function table(results) {
  const mark = v => (v === true ? 'ok' : v === false ? 'FAIL' : '-');
  const rows = results.map(r =>
    `| ${r.key} | ${r.variant} | ${r.pm} | ${r.node} | ${mark(r.install)} | ${mark(r.build)} | ${mark(r.test)} | ${typeof r.entry === 'string' ? r.entry : mark(r.entry)} | ${r.seconds} | ${passed(r) ? 'pass' : `FAIL: ${r.error}`} |`);
  return [
    '| Template | Variant | PM | Node | Install | Build | Test | Start entry | Seconds | Result |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows,
  ].join('\n');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(cliEntry)) {
    console.error(`Error: ${cliEntry} is missing. Run "pnpm --filter create-fs-app run build" first.`);
    process.exit(1);
  }
  const registry = JSON.parse(fs.readFileSync(path.join(templatesDir, (fs.existsSync(path.join(templatesDir, 'registry.v4.json')) ? 'registry.v4.json' : 'registry.json')), 'utf-8'));
  const official = registry.official ?? {};
  const keys = args.all ? Object.keys(official) : args.templates;
  for (const key of keys) {
    if (!official[key]) usage(`unknown template ${key}. Official templates: ${Object.keys(official).join(', ')}`);
  }

  const realHome = os.homedir();
  const runs = keys.flatMap(key => {
    const variants = ['plain'];
    if (args.auth && official[key].auth?.includes('jwt')) variants.push('jwt');
    return variants.map(variant => ({ key, variant }));
  });

  const results = [];
  for (const [i, { key, variant }] of runs.entries()) {
    console.log(`[e2e] ${i + 1}/${runs.length} ${key} (${variant}, ${args.pm}, Node ${process.version})`);
    const result = await runOne(key, official[key], variant, args.pm, realHome);
    console.log(`[e2e]   ${passed(result) ? 'pass' : 'FAIL'} in ${result.seconds}s`);
    results.push(result);
    if (args.out) {
      fs.mkdirSync(path.dirname(args.out), { recursive: true });
      fs.writeFileSync(args.out, `${JSON.stringify(results, null, 2)}\n`);
    }
  }

  const failed = results.filter(r => !passed(r));
  const summary = `${table(results)}\n\n${results.length - failed.length}/${results.length} passed\n`;
  console.log(`\n${summary}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  if (failed.length > 0) process.exit(1);
}

await main();
