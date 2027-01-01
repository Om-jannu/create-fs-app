#!/usr/bin/env node
/**
 * add-template.mjs — Register a new CONTRIBUTED template in registry.v4.json
 *
 * This script is for community contributors only. It always writes to the
 * `contributed` section of registry.v4.json. Official templates are managed
 * directly by the repo maintainer.
 *
 * Usage (interactive):
 *   node scripts/add-template.mjs
 *
 * Usage (non-interactive / CI):
 *   node scripts/add-template.mjs \
 *     --key turborepo-nextjs-nestjs-postgresql-prisma-graphql \
 *     --description "NestJS + GraphQL with Apollo Server" \
 *     --feature "Turborepo monorepo" --feature "GraphQL API" \
 *     --github johndoe \
 *     --github-url https://github.com/johndoe \
 *     --repo-url https://github.com/johndoe/cfs-graphql-template \
 *     --eslint --prettier --docker
 *
 * Key rules:
 *   - Must NOT exactly match any official key (you can't shadow an official template)
 *   - Must follow the pattern: {monorepo}-{frontend}-{backend}-{db}-{orm}-{variant}
 *   - variant suffix describes what makes your template different
 *
 * Requirements: Node ≥ 22.12
 */

import { randomUUID }      from 'crypto';
import { createInterface } from 'readline';
import fs                  from 'fs/promises';
import path                from 'path';
import { fileURLToPath }   from 'url';

const __dirname     = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT     = path.resolve(__dirname, '..');
const REGISTRY_FILE = path.join(REPO_ROOT, 'registry.v4.json');
const TEMPLATES_DIR = path.join(REPO_ROOT, 'templates');

// Stack values are the CLI values; key segments use these spellings instead.
const STACK_FIELDS  = ['monorepo', 'frontend', 'backend', 'database', 'orm'];
const STACK_ALIASES = { nextjs: 'next.js', nestjs: 'nest.js' };

/** Derives the registry `stack` object from the first 5 key segments. */
function stackFromKey(key) {
  const segs = key.split('-');
  return Object.fromEntries(STACK_FIELDS.map((f, i) => [f, STACK_ALIASES[segs[i]] ?? segs[i]]));
}

// ── ANSI helpers ──────────────────────────────────────────────────────────────
const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  cyan: '\x1b[36m', gray: '\x1b[90m',
};
const col = (color, text) => `${color}${text}${c.reset}`;

// ── Arg parsing ───────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = {
    features: [],
    supports: { eslint: false, prettier: false, docker: false, turbopack: false },
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if      (a === '--key')          args.key = argv[++i];
    else if (a === '--description')  args.description = argv[++i];
    else if (a === '--feature')      args.features.push(argv[++i]);
    else if (a === '--subfolder')    args.subfolder = argv[++i];
    else if (a === '--github')       args.github = argv[++i];
    else if (a === '--github-url')   args.githubUrl = argv[++i];
    else if (a === '--repo-url')     args.repoUrl = argv[++i];
    else if (a === '--eslint')       args.supports.eslint = true;
    else if (a === '--prettier')     args.supports.prettier = true;
    else if (a === '--docker')       args.supports.docker = true;
    else if (a === '--turbopack')    args.supports.turbopack = true;
    else if (a === '--dry-run')      args.dryRun = true;
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0); }
  }
  return args;
}

function printHelp() {
  console.log(`
${col(c.bold + c.cyan, 'add-template.mjs')} — Add a contributed template to registry.v4.json

${col(c.bold, 'Usage')}
  ${col(c.cyan, 'node scripts/add-template.mjs')}           # interactive
  ${col(c.cyan, 'node scripts/add-template.mjs [options]')} # non-interactive / CI

${col(c.bold, 'Options')}
  --key          <key>   Template key with variant suffix (required)
  --description  <text>  One-line description
  --feature      <text>  Feature bullet (repeatable)
  --github       <name>  Your GitHub username
  --github-url   <url>   Your GitHub profile URL
  --repo-url     <url>   URL of the repo containing this template
  --subfolder    <path>  Repo subfolder (default: templates/<key>)
  --eslint               Template ships ESLint config
  --prettier             Template ships Prettier config
  --docker               Template ships docker-compose.yml
  --turbopack            Template supports Next.js --turbopack
  --dry-run              Preview without writing anything
  --help, -h             Show this help

${col(c.bold, 'Key convention')}
  Base pattern:   {monorepo}-{frontend}-{backend}-{database}-{orm}
  Your template:  {base}-{variant-suffix}

${col(c.bold, 'Examples')}
  turborepo-nextjs-nestjs-postgresql-prisma-graphql
  turborepo-nextjs-nestjs-postgresql-prisma-by-johndoe
  turborepo-react-express-mongodb-mongoose-auth-jwt
`);
}

// ── Readline helpers ──────────────────────────────────────────────────────────
function makeRl() {
  return createInterface({ input: process.stdin, output: process.stdout });
}
async function prompt(rl, question, def = '') {
  const suffix = def ? col(c.gray, ` [${def}]`) : '';
  return new Promise(r => rl.question(`${question}${suffix}: `, a => r(a.trim() || def)));
}
async function promptYN(rl, question, defYes = false) {
  const hint = defYes ? 'Y/n' : 'y/N';
  const a = await prompt(rl, `${question} ${col(c.gray, `(${hint})`)}`);
  return a ? a.toLowerCase().startsWith('y') : defYes;
}

// ── Interactive collection ────────────────────────────────────────────────────
async function collectInteractive(args, officialKeys) {
  const rl = makeRl();
  console.log();
  console.log(col(c.bold + c.cyan, '  ◆ Add Contributed Template'));
  console.log(col(c.gray, '  Fill in each field. Press Enter to use the default.\n'));

  // Key
  while (!args.key) {
    const key = await prompt(rl, col(c.bold, '  Template key') +
      col(c.gray, ' (base-key-variant, e.g. turborepo-nextjs-nestjs-postgresql-prisma-graphql)'));
    if (!key)                           { console.log(col(c.red, '  Key is required.')); continue; }
    if (!/^[a-z0-9-]+$/.test(key))     { console.log(col(c.red, '  Lowercase letters, numbers, hyphens only.')); continue; }
    if (key.split('-').length < 6)      { console.log(col(c.red, '  Key must have at least 6 segments (base + variant).')); continue; }
    if (officialKeys.has(key))          {
      console.log(col(c.red, `\n  ✗ "${key}" is an official template key — you cannot use it for a contributed template.`));
      console.log(col(c.gray, '  Add a variant suffix, e.g.: ' + key + '-graphql\n'));
      continue;
    }
    args.key = key;
  }

  // Description
  while (!args.description) {
    const d = await prompt(rl, col(c.bold, '  Description'));
    if (!d) { console.log(col(c.red, '  Description is required.')); continue; }
    args.description = d;
  }

  // Features
  if (args.features.length === 0) {
    console.log(col(c.bold, '\n  Features') + col(c.gray, ' (one per line, blank to finish):'));
    while (true) {
      const f = await prompt(rl, '  +');
      if (!f) break;
      args.features.push(f);
    }
  }

  // Supports
  console.log(col(c.bold, '\n  Which optional features does the template ship?'));
  args.supports.eslint    = await promptYN(rl, '  ESLint config?',     true);
  args.supports.prettier  = await promptYN(rl, '  Prettier config?',   true);
  args.supports.docker    = await promptYN(rl, '  Docker Compose?',    true);
  args.supports.turbopack = await promptYN(rl, '  Turbopack support?', false);

  // Contributor info
  console.log(col(c.bold, '\n  Contributor info'));
  args.github    = args.github    || await prompt(rl, '  GitHub username', process.env.USER || '');
  args.githubUrl = args.githubUrl || await prompt(rl, '  GitHub profile URL', args.github ? `https://github.com/${args.github}` : '');
  args.repoUrl   = args.repoUrl   || await prompt(rl, '  Template repo URL');

  // Subfolder
  const defSub = `templates/${args.key}`;
  const sfIn   = await prompt(rl, col(c.bold, '\n  Subfolder in repo'), defSub);
  if (sfIn !== defSub) args.subfolder = sfIn;

  rl.close();
  return args;
}

// ── Validation ────────────────────────────────────────────────────────────────
function validateKey(key, officialKeys) {
  if (!key)                         return 'Key is required.';
  if (!/^[a-z0-9-]+$/.test(key))   return 'Key must be lowercase letters, numbers, hyphens only.';
  if (key.split('-').length < 6)    return 'Key must have at least 6 segments (base + variant suffix).';
  if (officialKeys.has(key))        return `"${key}" is an official template key. Add a variant suffix.`;
  return null;
}

function findDuplicate(registry, key, uuid) {
  if (registry.contributed?.[key]) return { type: 'key', value: key };
  for (const section of ['official', 'contributed']) {
    for (const [k, e] of Object.entries(registry[section] ?? {})) {
      if (e.id === uuid) return { type: 'uuid', value: uuid, conflictKey: k };
    }
  }
  return null;
}

// ── Template directory scaffold ───────────────────────────────────────────────
const README = (key, description, github, repoUrl) => `# ${key}

> ${description}

**Community template** contributed by [@${github}](https://github.com/${github})
Source: ${repoUrl}

## Getting Started

\`\`\`bash
npx create-fs-app my-app --template ${key}
\`\`\`

## What makes this different

<!-- explain what sets this apart from the official template -->

## Stack

<!-- describe the stack -->

## Requirements

- Node.js 22.12+
- pnpm 9+
- Docker (for database)
`;

const PLACEHOLDER = `# Template files go here

Remove this file once you've added your real template source.

Typical structure:
  apps/
    frontend/
    backend/
  packages/
    typescript-config/
  package.json
  pnpm-workspace.yaml
  turbo.json
  .gitignore
`;

async function scaffoldDir(key, description, github, repoUrl, dryRun) {
  const dir = path.join(TEMPLATES_DIR, key);
  if (dryRun) {
    console.log(col(c.dim, `  [dry-run] Would create: ${dir}/README.md`));
    return;
  }
  try { await fs.access(dir); console.log(col(c.yellow, `  ⚠  templates/${key}/ exists — skipping scaffold`)); return; }
  catch { /* create it */ }
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'README.md'),      README(key, description, github, repoUrl));
  await fs.writeFile(path.join(dir, 'PLACEHOLDER.md'), PLACEHOLDER);
  console.log(col(c.green, `  ✓ Created templates/${key}/`));
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const cliArgs = parseArgs(process.argv.slice(2));

  let registry;
  try {
    registry = JSON.parse(await fs.readFile(REGISTRY_FILE, 'utf-8'));
  } catch (e) {
    console.error(col(c.red, `\n  ✗ Cannot read registry.v4.json: ${e.message}`));
    process.exit(1);
  }

  if (registry.version !== 4) {
    console.error(col(c.red, `\n  ✗ registry.v4.json must be version 4, got: ${registry.version}\n`));
    process.exit(1);
  }

  const officialKeys = new Set(Object.keys(registry.official ?? {}));

  const isInteractive = !cliArgs.key || !cliArgs.description || cliArgs.features.length === 0
    || !cliArgs.github || !cliArgs.repoUrl;
  const args = isInteractive ? await collectInteractive(cliArgs, officialKeys) : cliArgs;

  // Validate
  const keyErr = validateKey(args.key, officialKeys);
  if (keyErr) { console.error(col(c.red, `\n  ✗ ${keyErr}`)); process.exit(1); }
  if (!args.github)  { console.error(col(c.red, '\n  ✗ --github is required')); process.exit(1); }
  if (!args.repoUrl) { console.error(col(c.red, '\n  ✗ --repo-url is required')); process.exit(1); }

  const uuid = randomUUID();
  const dupe = findDuplicate(registry, args.key, uuid);
  if (dupe) {
    console.error(dupe.type === 'key'
      ? col(c.red, `\n  ✗ Key "${dupe.value}" already exists in contributed.\n`)
      : col(c.red, `\n  ✗ UUID collision with "${dupe.conflictKey}". Run the script again.\n`));
    process.exit(1);
  }

  const subfolder = args.subfolder ?? `templates/${args.key}`;
  const githubUrl = args.githubUrl ?? `https://github.com/${args.github}`;
  const stack     = stackFromKey(args.key);

  const newEntry = {
    id:          uuid,
    contributor: { github: args.github, url: githubUrl, repoUrl: args.repoUrl },
    description: args.description,
    features:    args.features.length > 0 ? args.features : ['Turborepo monorepo'],
    stack,
    supports:    args.supports,
    ...(subfolder !== `templates/${args.key}` ? { subfolder } : {}),
  };

  // Summary
  console.log();
  console.log(col(c.bold, '  ── New contributed template ') + col(c.gray, '─'.repeat(35)));
  console.log(col(c.cyan, '  Key:         ') + args.key);
  console.log(col(c.cyan, '  UUID:        ') + col(c.dim, uuid));
  console.log(col(c.cyan, '  By:          ') + `@${args.github}  ${githubUrl}`);
  console.log(col(c.cyan, '  Repo:        ') + args.repoUrl);
  console.log(col(c.cyan, '  Stack:       ') + STACK_FIELDS.map((f) => `${f}=${stack[f]}`).join(', '));
  console.log(col(c.gray, '               (derived from the key; edit registry.v4.json if a value is wrong)'));
  console.log(col(c.cyan, '  Description: ') + args.description);
  console.log(col(c.cyan, '  Features:    ') + args.features.join(', '));
  const flags = Object.entries(args.supports).filter(([,v]) => v).map(([k]) => k);
  console.log(col(c.cyan, '  Supports:    ') + (flags.length ? flags.join(', ') : 'none'));
  console.log(col(c.gray, '  ' + '─'.repeat(50)));

  if (args.dryRun) {
    console.log(col(c.yellow, '\n  [dry-run] No files written.\n'));
    return;
  }

  if (process.stdin.isTTY) {
    const rl = makeRl();
    const ok = await promptYN(rl, '\n  Add this template?', true);
    rl.close();
    if (!ok) { console.log(col(c.gray, '\n  Aborted.\n')); process.exit(0); }
  }

  registry.contributed = registry.contributed ?? {};
  registry.contributed[args.key] = newEntry;
  await fs.writeFile(REGISTRY_FILE, JSON.stringify(registry, null, 2) + '\n');
  console.log(col(c.green, '\n  ✓ registry.v4.json updated'));

  await scaffoldDir(args.key, args.description, args.github, args.repoUrl, false);

  console.log(`
${col(c.bold + c.cyan, '  Next steps')}

  1. ${col(c.yellow, 'Add your template files to:')}
     ${col(c.gray, `templates/${args.key}/`)}

  2. ${col(c.yellow, 'Validate before opening a PR:')}
     ${col(c.cyan, 'node scripts/validate-registry.mjs')}

  3. ${col(c.yellow, 'Open a Pull Request!')}

  Users will install your template with:
    ${col(c.cyan, `npx create-fs-app my-app --template ${args.key}`)}

  UUID ${col(c.dim, uuid)} is permanently assigned — never change it after merging.
`);
}

main().catch(err => {
  console.error(col(c.red, `\n  ✗ Unexpected error: ${err.message}\n`));
  process.exit(1);
});
