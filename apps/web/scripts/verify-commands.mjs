#!/usr/bin/env node
/**
 * Dry-runs every command the site can generate against the built CLI.
 *
 *   node apps/web/scripts/verify-commands.mjs [--out <file>]
 *   pnpm --filter create-fs-app-web verify:commands
 *
 * Needs Node >= 22.18 (type stripping, to import the site's .ts modules) and
 * packages/cli/dist/index.js (pnpm --filter create-fs-app build).
 *
 * (a) Walks every chip path frontend -> backend -> database·orm through
 *     availableOptions: each reachable stack has exactly one template and
 *     every template is reachable.
 * (b) Per template builds the default command, --auth jwt (JWT backends),
 *     pnpm and yarn, all extras flipped, and --dry-run.
 * (c) Runs each as `node packages/cli/dist/index.js <args> [--dry-run]
 *     --local-templates templates` (stdin ignored, NO_COLOR=1): exit 0 and
 *     stdout contains `Dry run  <key>`.
 * (d) buildCommand never emits --auth jwt for other backends, nor
 *     --no-docker for templates without Docker files.
 *
 * Prints one PASS/FAIL line per check and a summary to stdout, also writes
 * them to <file> with --out (relative to the current directory), and exits 1
 * on any failure.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

import { STACK_FIELDS, availableOptions, findTemplate } from '../src/lib/stack.ts';
import { buildCommand, templateSupportsAuth, validateProjectName } from '../src/lib/command.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const cli = join(root, 'packages/cli/dist/index.js');
const { values: argv } = parseArgs({ options: { out: { type: 'string' } } });
const outFile = argv.out ? resolve(argv.out) : null;

if (!existsSync(cli)) {
  console.error(`Missing ${cli}. Build the CLI first: pnpm --filter create-fs-app build`);
  process.exit(1);
}

const registry = JSON.parse(readFileSync(join(root, 'templates/registry.v4.json'), 'utf8'));
const templates = Object.entries(registry.official).map(([key, entry]) => ({ key, ...entry }));

const lines = [];
let failures = 0;
function record(ok, label) {
  if (!ok) failures++;
  lines.push(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
}

// (a) chip-path reachability
const reached = new Map();
for (const monorepo of availableOptions(templates, 'monorepo', {})) {
  for (const frontend of availableOptions(templates, 'frontend', { monorepo })) {
    for (const backend of availableOptions(templates, 'backend', { monorepo, frontend })) {
      for (const database of availableOptions(templates, 'database', { monorepo, frontend, backend })) {
        for (const orm of availableOptions(templates, 'orm', { monorepo, frontend, backend, database })) {
          const stack = { monorepo, frontend, backend, database, orm };
          const matches = templates.filter(t => STACK_FIELDS.every(f => t.stack[f] === stack[f]));
          const label = `path ${frontend} / ${backend} / ${database}·${orm}`;
          record(matches.length === 1 && findTemplate(templates, stack) === matches[0], `${label} -> ${matches.map(m => m.key).join(', ') || 'no template'}`);
          for (const m of matches) reached.set(m.key, true);
        }
      }
    }
  }
}
for (const t of templates) record(reached.has(t.key), `reachable ${t.key}`);

// (b) commands per template
const name = 'my-app';
record(validateProjectName(name).valid, `project name "${name}" is valid`);

const commands = [];
for (const t of templates) {
  const base = { name, stack: t.stack, supportsDocker: t.supports.docker, supportsAuth: templateSupportsAuth(t) };
  commands.push({ key: t.key, variant: 'default', cmd: buildCommand(base) });
  if (templateSupportsAuth(t)) {
    commands.push({ key: t.key, variant: 'jwt', cmd: buildCommand({ ...base, auth: 'jwt' }) });
  }
  commands.push({ key: t.key, variant: 'pnpm', cmd: buildCommand({ ...base, packageManager: 'pnpm' }) });
  commands.push({ key: t.key, variant: 'yarn', cmd: buildCommand({ ...base, packageManager: 'yarn' }) });
  commands.push({
    key: t.key,
    variant: 'extras',
    cmd: buildCommand({ ...base, eslint: false, prettier: false, docker: false, ci: true, git: false, install: true }),
  });
  commands.push({ key: t.key, variant: 'dry-run', cmd: buildCommand({ ...base, dryRun: true }) });

  // (d) negative assertions
  if (!templateSupportsAuth(t)) {
    const jwt = buildCommand({ ...base, auth: 'jwt' });
    record(!jwt.args.includes('--auth'), `${t.key}: no --auth jwt for ${t.key}`);
  }
  if (!t.supports.docker) {
    const noDocker = buildCommand({ ...base, docker: false });
    record(!noDocker.args.includes('--no-docker'), `${t.key}: no --no-docker without Docker files`);
  }
}

// (c) dry-run each command against the CLI
for (const { key, variant, cmd } of commands) {
  const args = [...cmd.args];
  if (!args.includes('--dry-run')) args.push('--dry-run');
  args.push('--local-templates', 'templates');
  const run = spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    encoding: 'utf8',
    timeout: 60_000,
  });
  const ok = run.status === 0 && run.stdout.includes(`Dry run  ${key}`);
  record(ok, `${variant.padEnd(7)} ${cmd.text}${ok ? '' : `  (exit ${run.status}: ${(run.stderr || run.stdout).trim().split('\n').slice(0, 3).join(' | ')})`}`);
}

const summary = `${lines.length - failures}/${lines.length} checks passed, ${commands.length} commands dry-run across ${templates.length} templates`;
const report = `${lines.join('\n')}\n\n${summary}\n`;
process.stdout.write(report);
if (outFile) {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, report);
  console.log(`Results: ${outFile}`);
}
if (failures > 0) {
  console.error(`${failures} check${failures === 1 ? '' : 's'} failed:`);
  for (const line of lines) if (line.startsWith('FAIL')) console.error(line);
  process.exit(1);
}
