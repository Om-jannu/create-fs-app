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
 *   ✓ node (when present): non-empty string
 *   ✓ layers (when present): plain object with keys frontend, packages, backend, orm, database only;
 *     frontend, backend, orm, database required; each layer only path/name/package/version
 *     (non-empty strings), port (positive integer), notes (array of non-empty strings)
 *   ✓ No duplicate UUIDs across BOTH sections
 *
 * Checks — official section only:
 *   ✓ No `contributor` field on any official entry
 *   ✓ Template directory exists (error)
 *   ✓ auth (when present): only "jwt"; needs source "parts"; agrees with templates/parts/auth/jwt/part.json
 *     requires.backend (listed exactly for the backends it requires) and the variants/backend=<name> folder exists
 *   ✓ At most one official entry per 5-segment base key
 *   ✓ At most one official entry per stack
 *   ✓ node and layers are present
 *   ✓ node equals engines.node in the template's root package.json
 *   ✓ Every layer path exists (glob paths such as packages/*: the part before "*" exists)
 *   ✓ Layers with package + version: the dependency's major in apps/frontend/package.json
 *     (frontend) or apps/backend/package.json (backend, orm), dependencies or devDependencies,
 *     equals version (for 0.x versions major.minor, e.g. "0.45")
 *   ✓ layers.frontend.port equals --port N in the frontend dev script
 *   ✓ layers.backend.port equals PORT= in apps/backend/.env.example
 *   ✓ docker-compose.yml (when present): first image tag major equals layers.database.version,
 *     host side of the first ports mapping equals layers.database.port
 *   ✓ supports.docker false → no docker-compose.yml
 *   ✓ welcome (the facts the generated start page shows) is present and matches the files:
 *     routesFile, schema and database.file paths exist; every route's method is handled in
 *     routesFile (and ":id" routes have an :id handler); setup is a script in
 *     apps/backend/package.json; database.service is a docker-compose.yml service;
 *     database.env is set in apps/backend/.env.example; docs is "/api" only for NestJS (Swagger)
 *
 * Checks — contributed section only:
 *   ✓ contributor.github, contributor.url, contributor.repoUrl all present and non-empty
 *   ✓ Key must NOT exactly match any official key (variant suffix required)
 *   ✓ Key must have at least 6 segments (base 5 + at least 1 variant segment)
 *   ✓ Template directory exists (warning only; contributed templates may live in another repo)
 */

import fs   from 'fs/promises';
import { rmSync } from 'fs';
import os   from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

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
const LAYER_KEYS = ['frontend', 'packages', 'backend', 'orm', 'database'];
const REQUIRED_LAYERS = ['frontend', 'backend', 'orm', 'database'];
const LAYER_STRING_FIELDS = ['path', 'name', 'package', 'version'];
const LAYER_FIELDS = [...LAYER_STRING_FIELDS, 'port', 'notes'];
/** package.json that declares each layer's package. */
const LAYER_PACKAGE_JSON = { frontend: 'apps/frontend/package.json', backend: 'apps/backend/package.json', orm: 'apps/backend/package.json' };
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** "^0.45.4" → "0.45", "^11.0.0" → "11", ">=20" → "20"; undefined when no number. */
function majorOf(spec) {
  const m = String(spec).replace(/^[\s^~>=<v]+/, '').match(/^(\d+)(?:\.(\d+))?/);
  if (!m) return undefined;
  return m[1] === '0' && m[2] !== undefined ? `0.${m[2]}` : m[1];
}
async function readText(file) {
  try { return await fs.readFile(file, 'utf-8'); } catch { return undefined; }
}
async function exists(file) {
  try { await fs.access(file); return true; } catch { return false; }
}
/** Temp folders holding composed projects (source "parts"); removed when the run ends. */
const composedDirs = new Map();
const composedTmp = [];
process.on('exit', () => { for (const dir of composedTmp) rmSync(dir, { recursive: true, force: true }); });
/**
 * The folder whose files an entry is checked against: templates/<key>/ for source "folder",
 * the project composed from templates/parts/ for source "parts" (needs the CLI built).
 */
async function templateDirOf(key, entry) {
  if (entry.source !== 'parts') return path.resolve(TEMPLATES_ROOT, entry.subfolder ?? `templates/${key}`);
  if (composedDirs.has(key)) return composedDirs.get(key);
  const { composeProject } = await import(pathToFileURL(path.resolve(TEMPLATES_ROOT, '../packages/cli/dist/core/compose.js')).href);
  const s = entry.stack;
  const target = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'validate-registry-')), key);
  await composeProject(path.join(TEMPLATES_ROOT, 'parts'), { base: s.monorepo, frontend: s.frontend, backend: s.backend, data: `${s.database}-${s.orm}` }, target);
  composedDirs.set(key, target);
  composedTmp.push(path.dirname(target));
  return target;
}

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

    // node / layers shape (optional for contributed; required for official, see checkLayerFiles)
    if ('node' in entry && (typeof entry.node !== 'string' || !entry.node.trim())) {
      fail(`${ctx}: node must be a non-empty string`);
    }
    if ('layers' in entry) {
      if (!isPlainObject(entry.layers)) {
        fail(`${ctx}: layers must be a plain object`);
      } else {
        for (const name of Object.keys(entry.layers)) {
          if (!LAYER_KEYS.includes(name)) fail(`${ctx}: layers.${name} is not a known layer (${LAYER_KEYS.join(', ')})`);
        }
        for (const name of REQUIRED_LAYERS) {
          if (!(name in entry.layers)) fail(`${ctx}: layers.${name} is required`);
        }
        for (const [name, layer] of Object.entries(entry.layers)) {
          if (!LAYER_KEYS.includes(name)) continue;
          const lctx = `${ctx}: layers.${name}`;
          if (!isPlainObject(layer)) { fail(`${lctx} must be a plain object`); continue; }
          for (const field of Object.keys(layer)) {
            if (!LAYER_FIELDS.includes(field)) fail(`${lctx}.${field} is not a known field (${LAYER_FIELDS.join(', ')})`);
          }
          for (const field of LAYER_STRING_FIELDS) {
            if (field in layer && (typeof layer[field] !== 'string' || !layer[field].trim())) {
              fail(`${lctx}.${field} must be a non-empty string`);
            }
          }
          if ('port' in layer && !(Number.isInteger(layer.port) && layer.port > 0)) {
            fail(`${lctx}.port must be a positive integer`);
          }
          if ('notes' in layer) {
            if (!Array.isArray(layer.notes)) fail(`${lctx}.notes must be an array`);
            else layer.notes.forEach((n, i) => {
              if (typeof n !== 'string' || !n.trim()) fail(`${lctx}.notes[${i}] must be a non-empty string`);
            });
          }
        }
      }
    }
    // auth: which auth parts the stack offers, tied to templates/parts/auth/<name>/part.json
    if ('auth' in entry) {
      if (!Array.isArray(entry.auth) || entry.auth.some(a => a !== 'jwt')) {
        fail(`${ctx}: auth must be an array containing only "jwt"`);
      } else if (entry.auth.length > 0 && entry.source !== 'parts') {
        fail(`${ctx}: auth needs source "parts" (the auth part is composed with the project)`);
      }
    }
    if (entry.source === 'parts' && isPlainObject(entry.stack) && (section === 'official' || 'auth' in entry)) {
      const jwtDir = path.join(TEMPLATES_ROOT, 'parts', 'auth', 'jwt');
      const manifestText = await readText(path.join(jwtDir, 'part.json'));
      const backend = entry.stack.backend;
      const listed = Array.isArray(entry.auth) && entry.auth.includes('jwt');
      if (manifestText === undefined) {
        if (listed) fail(`${ctx}: auth lists "jwt" but templates/parts/auth/jwt/part.json does not exist`);
      } else {
        let required;
        try { required = JSON.parse(manifestText)?.requires?.backend; } catch { fail(`${ctx}: templates/parts/auth/jwt/part.json is not valid JSON`); }
        if (Array.isArray(required)) {
          const supported = required.includes(backend);
          if (listed && !supported) fail(`${ctx}: auth lists "jwt" but the jwt part does not support backend "${backend}" (requires.backend: ${required.join(', ')})`);
          if (!listed && supported) fail(`${ctx}: the jwt part supports backend "${backend}" but auth does not list "jwt"`);
          if (listed && !(await exists(path.join(jwtDir, 'variants', `backend=${backend}`)))) {
            fail(`${ctx}: templates/parts/auth/jwt/variants/backend=${backend} is missing`);
          }
        } else if (listed) {
          fail(`${ctx}: templates/parts/auth/jwt/part.json has no requires.backend list`);
        }
      }
    }
    // Template directory existence (error for official, warning for contributed)
    const sub = entry.subfolder ?? `templates/${key}`;
    const templateDir = entry.source === 'parts' ? path.join(TEMPLATES_ROOT, 'parts') : path.resolve(TEMPLATES_ROOT, sub);
    try {
      await fs.access(templateDir);
    } catch {
      if (section === 'official') fail(`${ctx}: template directory not found at "${sub}"`);
      else warn(`${ctx}: template directory not found at "${sub}"`);
    }
  }

  // ── Helper: official node/layers against the template's files ────────────
  async function checkLayerFiles(key, entry) {
    const ctx = `[official] "${key}"`;
    if (!('node' in entry)) fail(`${ctx}: missing required field "node" (official entries)`);
    if (!('layers' in entry)) fail(`${ctx}: missing required field "layers" (official entries)`);
    const dir = await templateDirOf(key, entry);
    if (!(await exists(dir))) return; // already reported by validateEntry
    const readJson = async (rel) => {
      const text = await readText(path.join(dir, rel));
      if (text === undefined) return undefined;
      try { return JSON.parse(text); } catch { fail(`${ctx}: ${rel} is not valid JSON`); return undefined; }
    };

    const rootPkg = await readJson('package.json');
    if (typeof entry.node === 'string' && entry.node !== rootPkg?.engines?.node) {
      fail(`${ctx}: node "${entry.node}" does not match engines.node "${rootPkg?.engines?.node}" in package.json`);
    }

    const composeRel = 'docker-compose.yml';
    const compose = await readText(path.join(dir, composeRel));
    if (entry.supports?.docker === false && compose !== undefined) {
      fail(`${ctx}: supports.docker is false but ${composeRel} exists`);
    }

    const layers = isPlainObject(entry.layers) ? entry.layers : {};
    for (const [name, layer] of Object.entries(layers)) {
      if (!LAYER_KEYS.includes(name) || !isPlainObject(layer)) continue;
      const lctx = `${ctx}: layers.${name}`;
      if (typeof layer.path === 'string' && layer.path.trim()) {
        const star = layer.path.indexOf('*');
        const checked = star === -1 ? layer.path : layer.path.slice(0, star);
        if (!(await exists(path.join(dir, checked)))) fail(`${lctx}.path "${layer.path}" does not exist in the template`);
      }
      const pkgRel = LAYER_PACKAGE_JSON[name];
      if (pkgRel && typeof layer.package === 'string' && typeof layer.version === 'string') {
        const pkg = await readJson(pkgRel);
        const spec = pkg?.dependencies?.[layer.package] ?? pkg?.devDependencies?.[layer.package];
        if (spec === undefined) {
          fail(`${lctx}.package "${layer.package}" is not a dependency in ${pkgRel}`);
        } else if (majorOf(spec) !== layer.version) {
          fail(`${lctx}.version "${layer.version}" does not match ${layer.package} "${spec}" in ${pkgRel} (expected "${majorOf(spec)}")`);
        }
      }
    }

    if (isPlainObject(layers.frontend) && 'port' in layers.frontend) {
      const rel = 'apps/frontend/package.json';
      const dev = (await readJson(rel))?.scripts?.dev ?? '';
      const port = Number(dev.match(/--port[\s=]+(\d+)/)?.[1]);
      if (layers.frontend.port !== port) {
        fail(`${ctx}: layers.frontend.port ${layers.frontend.port} does not match --port in ${rel} scripts.dev ("${dev}")`);
      }
    }
    if (isPlainObject(layers.backend) && 'port' in layers.backend) {
      const rel = 'apps/backend/.env.example';
      const port = Number((await readText(path.join(dir, rel)))?.match(/^\s*PORT\s*=\s*(\d+)/m)?.[1]);
      if (layers.backend.port !== port) {
        fail(`${ctx}: layers.backend.port ${layers.backend.port} does not match PORT= in ${rel} (${Number.isNaN(port) ? 'not found' : port})`);
      }
    }
    if (compose !== undefined && isPlainObject(layers.database)) {
      const tag = compose.match(/^\s*image:\s*["']?[^\s"':]+:([^\s"']+)/m)?.[1];
      const tagMajor = tag === undefined ? undefined : majorOf(tag);
      if (layers.database.version !== tagMajor) {
        fail(`${ctx}: layers.database.version "${layers.database.version}" does not match the image tag "${tag}" in ${composeRel} (expected "${tagMajor}")`);
      }
      const hostPort = Number(compose.match(/^\s*ports:\s*\n\s*-\s*["']?(?:[\d.]+:)?(\d+):\d+/m)?.[1]);
      if (layers.database.port !== hostPort) {
        fail(`${ctx}: layers.database.port ${layers.database.port} does not match the host port in ${composeRel} (${Number.isNaN(hostPort) ? 'not found' : hostPort})`);
      }
    }
    await checkWelcome(ctx, entry, dir, compose, readJson);
  }

  // ── Helper: the welcome block against the template's files ───────────────
  async function checkWelcome(ctx, entry, dir, compose, readJson) {
    const w = entry.welcome;
    if (!isPlainObject(w)) { fail(`${ctx}: missing required field "welcome" (official entries)`); return; }
    const wctx = `${ctx}: welcome`;
    const str = (v) => typeof v === 'string' && v.trim() !== '';
    for (const field of ['health', 'probe', 'routesFile', 'schema']) {
      if (!str(w[field])) fail(`${wctx}.${field} must be a non-empty string`);
    }
    for (const field of ['health', 'probe']) {
      if (str(w[field]) && !w[field].startsWith('/')) fail(`${wctx}.${field} "${w[field]}" must start with "/"`);
    }
    const nest = entry.stack?.backend === 'nest.js';
    if (w.docs !== (nest ? '/api' : null)) fail(`${wctx}.docs must be ${nest ? '"/api" (Swagger)' : 'null (no API docs page)'}`);
    for (const field of ['routesFile', 'schema']) {
      if (str(w[field]) && !(await exists(path.join(dir, w[field])))) fail(`${wctx}.${field} "${w[field]}" does not exist in the template`);
    }
    const routesCode = str(w.routesFile) ? await readText(path.join(dir, w.routesFile)) : undefined;
    if (!Array.isArray(w.routes) || w.routes.length === 0) {
      fail(`${wctx}.routes must be a non-empty array of [method, path] pairs`);
    } else {
      w.routes.forEach((route, i) => {
        const [method, routePath] = Array.isArray(route) ? route : [];
        if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) || !str(routePath) || !routePath.startsWith('/')) {
          fail(`${wctx}.routes[${i}] must be [GET|POST|PUT|PATCH|DELETE, "/path"]`);
          return;
        }
        if (routesCode === undefined) return;
        const lower = method.toLowerCase();
        const decorator = method[0] + lower.slice(1);
        const handled = new RegExp(String.raw`(\.${lower}\s*[<(]|@${decorator}\()`).test(routesCode);
        if (!handled) fail(`${wctx}.routes[${i}] ${method} ${routePath}: no ${method} handler in ${w.routesFile}`);
        else if (routePath.includes(':id') && !routesCode.includes(':id')) fail(`${wctx}.routes[${i}] ${method} ${routePath}: no :id route in ${w.routesFile}`);
      });
    }
    const backendPkg = await readJson('apps/backend/package.json');
    if (w.setup !== null && (!str(w.setup) || backendPkg?.scripts?.[w.setup] === undefined)) {
      fail(`${wctx}.setup must be null or a script in apps/backend/package.json (got ${JSON.stringify(w.setup)})`);
    }
    const db = w.database;
    if (!isPlainObject(db)) { fail(`${wctx}.database must be a plain object`); return; }
    if (!str(db.env)) fail(`${wctx}.database.env must be a non-empty string`);
    else {
      const envExample = await readText(path.join(dir, 'apps/backend/.env.example'));
      if (!new RegExp(String.raw`^\s*${db.env}\s*=`, 'm').test(envExample ?? '')) fail(`${wctx}.database.env ${db.env} is not set in apps/backend/.env.example`);
    }
    if (entry.stack?.database === 'sqlite') {
      if (!str(db.file)) fail(`${wctx}.database.file must name the SQLite file (e.g. apps/backend/dev.db)`);
      if ('service' in db) fail(`${wctx}.database.service must be absent for SQLite`);
    } else if (!str(db.service)) {
      fail(`${wctx}.database.service must name the docker-compose.yml service`);
    } else if (compose !== undefined && !new RegExp(String.raw`^  ${db.service}:\s*$`, 'm').test(compose)) {
      fail(`${wctx}.database.service "${db.service}" is not a service in docker-compose.yml`);
    }
    if ('blocksStart' in db && typeof db.blocksStart !== 'boolean') fail(`${wctx}.database.blocksStart must be a boolean`);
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
    await checkLayerFiles(key, entry);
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
