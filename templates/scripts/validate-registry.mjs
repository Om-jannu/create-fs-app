#!/usr/bin/env node
/**
 * validate-registry.mjs
 *
 * Validates registry.json (v3) for structural correctness and uniqueness
 * constraints across both the `official` and `contributed` sections.
 * Exits 0 on success, 1 on any validation error.
 *
 * Usage:
 *   node scripts/validate-registry.mjs                 # validates templates/registry.json
 *   node scripts/validate-registry.mjs --file <path>   # validates another registry file
 *
 * Template directories are always resolved against this repo's templates/ folder
 * (the parent of scripts/), also when --file is used.
 *
 * Checks — common (both sections):
 *   ✓ Valid JSON
 *   ✓ Required top-level fields: version (must be 3), repoUrl, branch, path, official
 *   ✓ All keys: lowercase letters, numbers, hyphens only
 *   ✓ All entries: description (non-empty string), features (non-empty array), supports (4 booleans)
 *   ✓ All entries: stack with monorepo, frontend, backend, database, orm as non-empty lowercase strings
 *   ✓ All UUIDs: valid v4 format
 *   ✓ No duplicate UUIDs across BOTH sections
 *
 * Checks — official section only:
 *   ✓ No `contributor` field on any official entry
 *   ✓ Template directory exists (error)
 *   ✓ At most one official entry per 5-segment base key
 *   ✓ At most one official entry per stack
 *
 * Checks — contributed section only:
 *   ✓ contributor.github, contributor.url, contributor.repoUrl all present and non-empty
 *   ✓ Key must NOT exactly match any official key (variant suffix required)
 *   ✓ Key must have at least 6 segments (base 5 + at least 1 variant segment)
 *   ✓ Template directory exists (warning only; contributed templates may live in another repo)
 */

import fs   from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname     = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_ROOT = path.resolve(__dirname, '..');

const UUID_RE    = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KEY_RE     = /^[a-z0-9-]+$/;
const STACK_VALUE_RE = /^[a-z0-9.-]+$/;
const BASE_SEGS  = 5; // monorepo-frontend-backend-db-orm
const STACK_FIELDS = ['monorepo', 'frontend', 'backend', 'database', 'orm'];

/** Returns the 5-segment base key (strips variant suffix). */
function baseKey(key) { return key.split('-').slice(0, BASE_SEGS).join('-'); }

const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m',
};
const col = (color, text) => `${color}${text}${c.reset}`;

const SUPPORTS_FIELDS = ['eslint', 'prettier', 'docker', 'turbopack'];

function parseArgs(argv) {
  const args = { file: path.join(TEMPLATES_ROOT, 'registry.json') };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file') {
      const value = argv[++i];
      if (!value) {
        console.error(col(c.red, '  ✗ --file needs a path'));
        process.exit(1);
      }
      args.file = path.resolve(value);
    } else if (a === '--help' || a === '-h') {
      console.log('Usage: node scripts/validate-registry.mjs [--file <registry.json>]');
      process.exit(0);
    } else {
      console.error(col(c.red, `  ✗ Unknown argument: ${a}`));
      process.exit(1);
    }
  }
  return args;
}

async function main() {

  const args = parseArgs(process.argv.slice(2));
  let errors   = 0;
  let warnings = 0;

  function fail(msg)  { console.error(col(c.red,    `  ✗ ${msg}`)); errors++; }
  function warn(msg)  { console.warn( col(c.yellow,  `  ⚠  ${msg}`)); warnings++; }
  function ok(msg)    { console.log(  col(c.green,   `  ✓ ${msg}`)); }

  console.log(col(c.bold + c.cyan, `\n  Validating ${path.relative(process.cwd(), args.file) || args.file} (v3)\n`));

  // ── Read & parse ──────────────────────────────────────────────────────────
  let raw;
  try {
    raw = await fs.readFile(args.file, 'utf-8');
  } catch (e) {
    console.error(col(c.red, `  ✗ Cannot read ${args.file}: ${e.message}`));
    process.exit(1);
  }

  let registry;
  try {
    registry = JSON.parse(raw);
  } catch (e) {
    console.error(col(c.red, `  ✗ Invalid JSON: ${e.message}`));
    process.exit(1);
  }
  ok('Parses as valid JSON');

  // ── Top-level structure ───────────────────────────────────────────────────
  if (registry.version !== 3) {
    console.error(col(c.red, `  ✗ registry.json must be version 3, got: ${registry.version}`));
    process.exit(1);
  }
  ok('Version is 3');

  for (const field of ['repoUrl', 'branch', 'path']) {
    if (typeof registry[field] !== 'string' || !registry[field].trim()) {
      fail(`Top-level field "${field}" must be a non-empty string`);
    }
  }

  if (!registry.official || typeof registry.official !== 'object' || Array.isArray(registry.official)) {
    fail('"official" must be a plain object');
    process.exit(1); // can't continue without this
  }

  const contributed = registry.contributed ?? {};
  if (typeof contributed !== 'object' || Array.isArray(contributed)) {
    fail('"contributed" must be a plain object if present');
    process.exit(1);
  }

  if (errors === 0) ok('Top-level structure is correct');

  // ── Shared UUID tracker (cross-section duplicate check) ───────────────────
  const seenUUIDs = new Map(); // uuid → "official/<key>" or "contributed/<key>"

  // ── Helper: validate a single entry ──────────────────────────────────────
  async function validateEntry(key, entry, section) {
    const ctx = `[${section}] "${key}"`;

    // Key format
    if (!KEY_RE.test(key)) {
      fail(`${ctx}: key contains invalid characters (lowercase, numbers, hyphens only)`);
    }

    // Required fields
    for (const field of ['description', 'features', 'stack', 'supports']) {
      if (!(field in entry)) fail(`${ctx}: missing required field "${field}"`);
    }

    // UUID
    if (entry.id !== undefined) {
      if (!UUID_RE.test(entry.id)) {
        fail(`${ctx}: id "${entry.id}" is not a valid UUID v4`);
      } else {
        const location = `${section}/${key}`;
        if (seenUUIDs.has(entry.id)) {
          fail(`${ctx}: duplicate UUID "${entry.id}" — already used by "${seenUUIDs.get(entry.id)}"`);
        } else {
          seenUUIDs.set(entry.id, location);
        }
      }
    } else {
      warn(`${ctx}: missing id — assign a UUID v4`);
    }

    // Description
    if (typeof entry.description !== 'string' || !entry.description.trim()) {
      fail(`${ctx}: description must be a non-empty string`);
    }

    // Features
    if (!Array.isArray(entry.features) || entry.features.length === 0) {
      fail(`${ctx}: features must be a non-empty array`);
    } else {
      entry.features.forEach((f, i) => {
        if (typeof f !== 'string' || !f.trim()) {
          fail(`${ctx}: features[${i}] must be a non-empty string`);
        }
      });
    }

    // Stack
    if (entry.stack && typeof entry.stack === 'object' && !Array.isArray(entry.stack)) {
      for (const field of STACK_FIELDS) {
        const value = entry.stack[field];
        if (typeof value !== 'string' || !value.trim()) {
          fail(`${ctx}: stack.${field} must be a non-empty string`);
        } else if (!STACK_VALUE_RE.test(value)) {
          fail(`${ctx}: stack.${field} "${value}" must be lowercase (letters, numbers, ".", "-")`);
        }
      }
    } else if ('stack' in entry) {
      fail(`${ctx}: stack must be a plain object`);
    }

    // Supports
    if (entry.supports && typeof entry.supports === 'object' && !Array.isArray(entry.supports)) {
      for (const flag of SUPPORTS_FIELDS) {
        if (typeof entry.supports[flag] !== 'boolean') {
          fail(`${ctx}: supports.${flag} must be a boolean`);
        }
      }
    } else {
      fail(`${ctx}: supports must be a plain object`);
    }

    // Template directory existence (error for official, warning for contributed)
    const sub = entry.subfolder ?? `templates/${key}`;
    const templateDir = path.resolve(TEMPLATES_ROOT, sub);
    try {
      await fs.access(templateDir);
    } catch {
      if (section === 'official') fail(`${ctx}: template directory not found at "${sub}"`);
      else warn(`${ctx}: template directory not found at "${sub}"`);
    }
  }

  // ── Official section ──────────────────────────────────────────────────────
  const officialKeys  = new Set(Object.keys(registry.official));
  const officialCount = officialKeys.size;
  if (officialCount === 0) {
    warn('No official templates registered yet');
  } else {
    console.log();
    console.log(col(c.bold, `  ── Official templates (${officialCount}) ─────────────────────`));
  }
  const officialByBase  = new Map(); // base key → full key
  const officialByStack = new Map(); // "a/b/c/d/e" → full key
  for (const [key, entry] of Object.entries(registry.official)) {
    const errorsBefore = errors;
    await validateEntry(key, entry, 'official');

    // Official MUST NOT have a contributor field
    if ('contributor' in entry) {
      fail(`[official] "${key}": official entries must not have a "contributor" field — move it to the "contributed" section`);
    }

    // At most one official entry per 5-segment base key
    const base = baseKey(key);
    if (officialByBase.has(base)) {
      fail(`[official] Multiple official entries for base key "${base}": "${officialByBase.get(base)}" and "${key}"`);
    } else {
      officialByBase.set(base, key);
    }

    // At most one official entry per stack
    if (entry.stack && typeof entry.stack === 'object') {
      const stackId = STACK_FIELDS.map((f) => entry.stack[f]).join('/');
      if (officialByStack.has(stackId)) {
        fail(`[official] Multiple official entries for stack "${stackId}": "${officialByStack.get(stackId)}" and "${key}"`);
      } else {
        officialByStack.set(stackId, key);
      }
    }
    if (errors === errorsBefore) {
      ok(`${key}  ${col(c.dim, STACK_FIELDS.map((f) => entry.stack[f]).join(' · '))}`);
    }
  }
  if (officialCount > 0 && errors === 0) {
    ok(`Official section: ${officialCount} entr${officialCount === 1 ? 'y' : 'ies'} valid`);
  }

  // ── Contributed section ───────────────────────────────────────────────────
  const contributedEntries = Object.entries(contributed);
  const contributedCount   = contributedEntries.length;
  console.log();
  if (contributedCount === 0) {
    console.log(col(c.dim, '  (no contributed templates yet)'));
  } else {
    console.log(col(c.bold, `  ── Contributed templates (${contributedCount}) ───────────────────`));
  }
  for (const [key, entry] of contributedEntries) {
    await validateEntry(key, entry, 'contributed');

    // Must NOT exactly match an official key
    if (officialKeys.has(key)) {
      fail(`[contributed] "${key}": key exactly matches an official key — add a variant suffix (e.g. "${key}-graphql")`);
    }

    // Must have at least 6 segments (5 base + 1 variant)
    if (key.split('-').length < 6) {
      fail(`[contributed] "${key}": key must have at least 6 segments (5 base + variant suffix)`);
    }

    // Contributor object is mandatory
    const contrib = entry.contributor;
    if (!contrib || typeof contrib !== 'object') {
      fail(`[contributed] "${key}": missing "contributor" object (required: github, url, repoUrl)`);
    } else {
      for (const field of ['github', 'url', 'repoUrl']) {
        if (typeof contrib[field] !== 'string' || !contrib[field].trim()) {
          fail(`[contributed] "${key}": contributor.${field} must be a non-empty string`);
        }
      }
    }
  }
  if (contributedCount > 0 && errors === 0) {
    ok(`Contributed section: ${contributedCount} entr${contributedCount === 1 ? 'y' : 'ies'} valid`);
  }

  // ── Cross-section summary ─────────────────────────────────────────────────
  console.log();
  ok(`UUID uniqueness: ${seenUUIDs.size} unique UUID${seenUUIDs.size === 1 ? '' : 's'} across both sections`);
  ok(`Official base key uniqueness: ${officialByBase.size} unique base key${officialByBase.size === 1 ? '' : 's'}`);
  ok(`Official stack uniqueness: ${officialByStack.size} unique stack${officialByStack.size === 1 ? '' : 's'}`);

  // ── Final summary ─────────────────────────────────────────────────────────
  console.log();
  if (errors === 0 && warnings === 0) {
    console.log(col(c.bold + c.green, '  ✅ Registry is valid — no issues found.\n'));
    process.exit(0);
  }
  if (errors === 0) {
    console.log(col(c.yellow, `  ⚠  ${warnings} warning${warnings === 1 ? '' : 's'}, 0 errors. Registry is technically valid.\n`));
    process.exit(0);
  }
  console.log(col(c.red, `  ✗ ${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}. Fix errors before opening a PR.\n`));
  process.exit(1);
}

main().catch(err => {
  console.error(`\n  ✗ Unexpected error: ${err.message}\n`);
  process.exit(1);
});
