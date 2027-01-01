#!/usr/bin/env node
/**
 * build-registry.mjs
 *
 * Generates templates/registry.v4.json: one official entry for every
 * frontend x backend x data part (3 x 4 x 4 = 48 stacks), all "source": "parts".
 *
 * What is derived from the parts' files (never written by hand):
 *   - versions: the major of the part's dependency in its package.json (0.x: major.minor)
 *   - frontend port: --port in the frontend dev script; backend port: PORT= in the base
 *     apps/backend/.env.example; database port and version: compose.service.yml
 *   - node: engines.node of the base package.json
 *   - supports.docker: the data part's "docker" capability
 *   - auth: the backends listed in auth/jwt/part.json requires.backend
 *
 * What lives in the part's part.json "registry" block (facts no file can tell):
 *   names, notes, feature lines, description fragments, supports.turbopack (frontend only),
 *   welcome data (backend: routes and docs; data: schema, setup, database) and "order".
 *   Text fields may contain {version}, {dbVersion} and {database}.
 *
 * Ids: the id already in registry.v4.json, else the one in the frozen registry.json,
 * else a UUID v4 derived from md5(key) (stable, so regenerating never rotates an id).
 * "contributed" is copied from the existing registry.v4.json.
 *
 * Usage:
 *   node templates/scripts/build-registry.mjs            # write templates/registry.v4.json
 *   node templates/scripts/build-registry.mjs --check    # exit 1 when the file is stale
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATES_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PARTS = path.join(TEMPLATES_ROOT, 'parts');
const OUT = path.join(TEMPLATES_ROOT, 'registry.v4.json');
const LEGACY = path.join(TEMPLATES_ROOT, 'registry.json');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf-8'));
const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : undefined);

/** "^0.45.4" -> "0.45", "^11.0.0" -> "11"; undefined when there is no number. */
function majorOf(spec) {
  const m = String(spec).replace(/^[\s^~>=<v]+/, '').match(/^(\d+)(?:\.(\d+))?/);
  if (!m) return undefined;
  return m[1] === '0' && m[2] !== undefined ? `0.${m[2]}` : m[1];
}

function need(value, what) {
  if (value === undefined || value === null || Number.isNaN(value)) throw new Error(`build-registry: cannot derive ${what}`);
  return value;
}

function loadPart(slot, name) {
  const dir = path.join(PARTS, slot, name);
  const manifest = readJson(path.join(dir, 'part.json'));
  const registry = manifest.registry;
  if (!registry) throw new Error(`build-registry: ${slot}/${name}/part.json has no "registry" block`);
  return { slot, name, dir, manifest, registry };
}

function partsOf(slot) {
  const dir = path.join(PARTS, slot);
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'part.json')))
    .map((d) => loadPart(slot, d.name))
    .sort((a, b) => (a.registry.order ?? 99) - (b.registry.order ?? 99) || a.name.localeCompare(b.name));
}

/** Version of `pkg` in <part>/files/<rel>/package.json (dependencies or devDependencies). */
function partVersion(part, rel, pkg) {
  const json = readJson(path.join(part.dir, 'files', rel));
  const spec = json.dependencies?.[pkg] ?? json.devDependencies?.[pkg];
  return need(majorOf(need(spec, `${pkg} in ${part.slot}/${part.name}/files/${rel}`)), `version of ${pkg}`);
}

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => need(vars[k], `{${k}} in "${text}"`));

/** The registry key segment for a stack value: "next.js" -> "nextjs". */
const seg = (value) => value.replace(/\./g, '');

function idFor(key, known) {
  if (known[key]) return known[key];
  const b = crypto.createHash('md5').update(key).digest();
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function buildRegistry() {
  const base = loadPart('base', 'turborepo');
  const frontends = partsOf('frontend');
  const backends = partsOf('backend');
  const datas = partsOf('data');
  const jwt = readJson(path.join(PARTS, 'auth', 'jwt', 'part.json'));
  const jwtBackends = jwt.requires?.backend ?? [];

  const basePkg = readJson(path.join(base.dir, 'files', 'package.json'));
  const node = need(basePkg.engines?.node, 'engines.node of the base part');
  const backendPort = Number(need(readText(path.join(base.dir, 'files/apps/backend/.env.example'))?.match(/^\s*PORT\s*=\s*(\d+)/m)?.[1], 'backend PORT'));

  const knownIds = {};
  const legacy = readJson(LEGACY);
  for (const [k, e] of Object.entries(legacy.official)) knownIds[k] = e.id;
  const existing = fs.existsSync(OUT) ? readJson(OUT) : undefined;
  for (const [k, e] of Object.entries(existing?.official ?? {})) knownIds[k] = e.id;

  const official = {};
  for (const fe of frontends) {
    const fr = fe.registry;
    const feVersion = partVersion(fe, 'apps/frontend/package.json', fr.package);
    const devScript = readJson(path.join(fe.dir, 'files/apps/frontend/package.json')).scripts?.dev ?? '';
    const fePort = Number(need(devScript.match(/--port[\s=]+(\d+)/)?.[1], `--port in the ${fe.name} dev script`));
    for (const be of backends) {
      const br = be.registry;
      const beVersion = partVersion(be, 'apps/backend/package.json', br.package);
      for (const data of datas) {
        const dr = data.registry;
        const ormVersion = partVersion(data, 'apps/backend/package.json', dr.orm.package);
        const [dbName, ormName] = data.name.split('-');
        const stack = { monorepo: 'turborepo', frontend: fe.name, backend: be.name, database: dbName, orm: ormName };
        const key = ['turborepo', seg(fe.name), seg(be.name), dbName, ormName].join('-');

        // Database facts: the compose service for Docker databases, hand-written notes otherwise.
        const compose = readText(path.join(data.dir, 'compose.service.yml'));
        const database = { name: dr.database.name };
        let dbVersion;
        if (compose !== undefined) {
          const tag = need(compose.match(/^\s*image:\s*["']?[^\s"':]+:([^\s"']+)/m)?.[1], `image tag in ${data.name}/compose.service.yml`);
          dbVersion = need(majorOf(tag), 'database version');
          database.version = dbVersion;
          database.port = Number(need(compose.match(/^\s*ports:\s*\n\s*-\s*["']?(?:[\d.]+:)?(\d+):\d+/m)?.[1], `host port in ${data.name}/compose.service.yml`));
        }
        if (dr.database.notes) database.notes = dr.database.notes;
        const vars = { version: '', dbVersion, database: dr.database.name };
        const text = (t, version) => fill(t, { ...vars, version });

        const feature = (lines, version) => lines.map((l) => text(l, version));
        const docker = data.manifest.capabilities?.includes('docker') === true;

        official[key] = {
          id: idFor(key, knownIds),
          source: 'parts',
          auth: jwtBackends.includes(be.name) ? ['jwt'] : [],
          description: [
            text(fr.summary, feVersion),
            `${br.name} ${beVersion} REST API`,
            text(dr.summary, ormVersion),
          ].join(' + '),
          features: [
            ...base.registry.featuresFirst,
            ...feature(fr.features, feVersion),
            ...feature(br.features, beVersion),
            ...feature(dr.features, ormVersion),
            ...base.registry.featuresLast,
          ],
          stack,
          supports: {
            eslint: base.registry.supports.eslint,
            prettier: base.registry.supports.prettier,
            docker,
            turbopack: fr.turbopack === true,
          },
          node,
          layers: {
            frontend: { path: 'apps/frontend', name: fr.name, package: fr.package, version: feVersion, port: fePort, notes: fr.notes },
            packages: base.registry.packages,
            backend: { path: 'apps/backend', name: br.name, package: br.package, version: beVersion, port: backendPort, notes: br.notes },
            orm: { path: dr.orm.path, name: dr.orm.name, package: dr.orm.package, version: ormVersion, notes: dr.orm.notes },
            database,
          },
          welcome: {
            health: br.health,
            probe: br.probe,
            docs: br.docs,
            routesFile: br.routesFile,
            routes: br.routes,
            schema: dr.welcome.schema,
            setup: dr.welcome.setup,
            database: dr.welcome.database,
          },
        };
      }
    }
  }

  return {
    version: 4,
    repoUrl: legacy.repoUrl,
    // registry.json is frozen on "branch": "v3.3.0" for old CLIs; the current CLI reads the parts from master
    branch: 'master',
    path: legacy.path,
    official,
    contributed: existing?.contributed ?? {},
  };
}

function main() {
  const check = process.argv.includes('--check');
  const next = JSON.stringify(buildRegistry(), null, 2) + '\n';
  const current = readText(OUT);
  const count = Object.keys(JSON.parse(next).official).length;
  if (check) {
    if (current === next) {
      console.log(`build-registry: registry.v4.json is up to date (${count} official stacks)`);
      return;
    }
    console.error('build-registry: templates/registry.v4.json is stale. Run `pnpm run build:registry` and commit the result.');
    if (current !== undefined) {
      const a = JSON.parse(current).official ?? {};
      const b = JSON.parse(next).official;
      const changed = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      console.error(`  ${changed.length} entr${changed.length === 1 ? 'y differs' : 'ies differ'}: ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ', ...' : ''}`);
    }
    process.exit(1);
  }
  if (current === next) {
    console.log(`build-registry: registry.v4.json is up to date (${count} official stacks)`);
  } else {
    fs.writeFileSync(OUT, next);
    console.log(`build-registry: wrote templates/registry.v4.json (${count} official stacks)`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
