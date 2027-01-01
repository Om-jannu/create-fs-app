#!/usr/bin/env node
// Lists everything in the repo that is behind the latest stable version:
//   - dependencies, devDependencies, optionalDependencies, peerDependencies,
//     packageManager and engines.node in every package.json of templates/parts,
//     packages/cli, apps/web and the repo root, plus pnpm-workspace.yaml overrides
//   - GitHub Actions (`uses: owner/repo@ref`) in .github/workflows
//   - Docker base images (`FROM node:22-alpine`) and `image:` lines (postgres, mongo)
//     in Dockerfiles, compose fragments and workflows
// Latest versions come from the npm registry, GitHub releases, Docker Hub and the
// Node.js release schedule. Every lookup is made once per run (cache) and in parallel.
//
// Intentional holds live in check-versions.allow.json; each needs a blocker and a link.
//
// Usage: node templates/scripts/check-versions.mjs [--json]
// Exit:  0 nothing behind (or only allowlisted), 1 something behind, 2 lookup or
//        allowlist errors and nothing behind.
// Not part of required CI (network). Run it before a release (RELEASING.md).

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { npmLatestUrl } from './npm-registry-url.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ALLOW_FILE = join(ROOT, 'templates/scripts/check-versions.allow.json');
const JSON_OUT = process.argv.includes('--json');
const NOW = Date.now();
const DEP_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
// templates/registry.json is frozen for CLI 3.0 to 3.3 and is never edited; the 3.3.0 templates live at the v3.3.0 tag.
const SCOPES = ['templates/parts', 'packages/cli', 'apps/web', 'package.json', 'pnpm-workspace.yaml', '.github/workflows'];

// ---------- version helpers ----------

/** "^2.11.17" -> [2, 11, 17]; missing parts stay undefined (wildcards). */
function parseVersion(text) {
  const m = /(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?/.exec(String(text));
  if (!m) return null;
  return [m[1], m[2], m[3]].map((p) => (p === undefined || p === 'x' || p === '*' ? undefined : Number(p)));
}

/** Highest version mentioned in a range ("^22.12.0 || >=24.0.0" -> 24.0.0). */
function baseVersion(spec) {
  const parts = String(spec).split('||').map(parseVersion).filter(Boolean);
  if (!parts.length) return null;
  return parts.reduce((a, b) => (cmp(a, b) >= 0 ? a : b));
}

function cmp(a, b) {
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x - y;
  }
  return 0;
}

/** Compare only the parts the pin specifies ("5" vs 5.3.1 is current). */
function behind(pin, latest) {
  for (let i = 0; i < 3; i++) {
    if (pin[i] === undefined) return false;
    if (pin[i] !== latest[i]) return pin[i] < latest[i];
  }
  return false;
}

function gap(pin, latest) {
  if (pin[0] !== latest[0]) return 'major';
  if ((pin[1] ?? 0) !== latest[1]) return 'minor';
  return 'patch';
}

/** Small range matcher: comparators joined by spaces, alternatives by "||". */
function satisfies(version, range) {
  return range.split('||').some((alt) =>
    alt.trim().split(/\s+/).filter(Boolean).every((c) => {
      const m = /^(\^|~|>=|<=|>|<|=)?v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?/.exec(c);
      if (!m) return true;
      const op = m[1] ?? '=';
      const v = [m[2], m[3], m[4]].map((p) => (p === undefined || p === 'x' || p === '*' ? undefined : Number(p)));
      const d = cmp(version, v);
      if (op === '>=') return d >= 0;
      if (op === '>') return d > 0;
      if (op === '<=') return d <= 0;
      if (op === '<') return d < 0;
      if (op === '^') return d >= 0 && version[0] === v[0];
      if (op === '~') return d >= 0 && version[0] === v[0] && version[1] === (v[1] ?? version[1]);
      return v.every((p, i) => p === undefined || p === version[i]);
    }),
  );
}

// ---------- collecting what the repo pins ----------

const items = []; // { kind, name, spec, file }
const problems = []; // lookup and parse errors

function add(kind, name, spec, file) {
  items.push({ kind, name, spec: String(spec), file });
}

function listFiles() {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', ...SCOPES], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split('\n').filter(Boolean);
}

function scanPackageJson(file) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
  } catch (e) {
    problems.push(`${file}: not valid JSON (${e.message})`);
    return;
  }
  for (const field of DEP_FIELDS) {
    for (const [name, spec] of Object.entries(pkg[field] ?? {})) {
      if (!/^(npm:|workspace:|file:|link:|git|https?:|\*$|latest$|next$)/.test(spec) && parseVersion(spec)) {
        add('npm', name, spec, file);
      }
    }
  }
  if (pkg.packageManager) {
    const [name, spec] = String(pkg.packageManager).split('@');
    add('packageManager', name, spec.split('+')[0], file);
  }
  if (pkg.engines?.node) add('engines', 'node', pkg.engines.node, file);
}

function scanWorkspaceYaml(file) {
  // Only the flat "name: range" lines under `overrides:` matter here.
  let inOverrides = false;
  for (const line of readFileSync(join(ROOT, file), 'utf8').split('\n')) {
    if (/^overrides:\s*$/.test(line)) inOverrides = true;
    else if (/^\S/.test(line)) inOverrides = false;
    else if (inOverrides) {
      const m = /^\s+['"]?([^'":\s]+)['"]?:\s*['"]?([^'"\s#]+)/.exec(line);
      if (m && parseVersion(m[2])) add('npm', m[1], m[2], file);
    }
  }
}

function scanWorkflow(file) {
  for (const line of readFileSync(join(ROOT, file), 'utf8').split('\n')) {
    const uses = /^\s*-?\s*uses:\s*['"]?([^\s'"@]+)@([^\s'"#]+)/.exec(line);
    if (uses && !uses[1].startsWith('./') && !uses[1].startsWith('docker://')) {
      add('action', uses[1], uses[2], file);
    }
  }
  scanImages(file);
}

function scanImages(file) {
  const aliases = new Set();
  const isDockerfile = /(^|\/)Dockerfile[^/]*$/.test(file);
  for (const line of readFileSync(join(ROOT, file), 'utf8').split('\n')) {
    let ref;
    if (isDockerfile) {
      const m = /^\s*FROM\s+(?:--\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
      if (m) {
        if (!aliases.has(m[1])) ref = m[1];
        if (m[2]) aliases.add(m[2]);
      }
    } else {
      const m = /^\s*-?\s*image:\s*['"]?([^\s'"#]+)/.exec(line);
      if (m) ref = m[1];
    }
    if (!ref || ref === 'scratch' || ref.includes('$')) continue;
    const [name, tag = 'latest'] = ref.split(':');
    add('image', name, tag, file);
  }
}

function collect() {
  for (const file of listFiles()) {
    const base = basename(file);
    if (base === 'package.json') scanPackageJson(file);
    else if (file === 'pnpm-workspace.yaml') scanWorkspaceYaml(file);
    else if (file.startsWith('.github/workflows/') && /\.ya?ml$/.test(file)) scanWorkflow(file);
    else if (/^Dockerfile/.test(base) || /^compose[^/]*\.ya?ml$/.test(base) || /^docker-compose[^/]*\.ya?ml$/.test(base)) {
      scanImages(file);
    }
  }
}

// ---------- latest-version lookups (cached per run) ----------

const cache = new Map();

function once(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

async function getJson(url, headers = {}) {
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'create-fs-app-check-versions', ...headers }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`${url}: ${last.message}`);
}

const npmPackage = (pkg) => (pkg === 'yarn' ? '@yarnpkg/cli-dist' : pkg);

function npmLatest(pkg) {
  return once(`npm:${pkg}`, async () => {
    const data = await getJson(npmLatestUrl(npmPackage(pkg)));
    return { version: parseVersion(data.version), text: data.version };
  });
}

function nodeSchedule() {
  return once('node-schedule', () => getJson('https://raw.githubusercontent.com/nodejs/Release/main/schedule.json'));
}

/** Highest even-numbered release line that is in LTS today. */
async function nodeLts() {
  const schedule = await nodeSchedule();
  const lines = Object.entries(schedule)
    .map(([key, v]) => ({ major: Number(key.slice(1)), lts: Date.parse(v.lts), end: Date.parse(v.end) }))
    .filter((l) => l.lts <= NOW && l.end > NOW);
  return Math.max(...lines.map((l) => l.major));
}

function githubLatest(action) {
  const [owner, repo] = action.split('/');
  return once(`gh:${owner}/${repo}`, async () => {
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    const headers = token ? { authorization: `Bearer ${token}` } : {};
    const data = await getJson(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, headers);
    return { version: parseVersion(data.tag_name), text: data.tag_name };
  });
}

/** Highest plain numeric tag of an official Docker Hub image (no rc, beta or suffix). */
function dockerLatest(image) {
  return once(`docker:${image}`, async () => {
    const data = await getJson(`https://hub.docker.com/v2/repositories/library/${image}/tags?page_size=100&ordering=last_updated`);
    const versions = data.results.map((t) => t.name).filter((n) => /^\d+(\.\d+){0,2}$/.test(n)).map((n) => ({ text: n, version: parseVersion(n) }));
    if (!versions.length) throw new Error(`no numeric tags for ${image}`);
    return versions.reduce((a, b) => (cmp(a.version, b.version) >= 0 ? a : b));
  });
}

// ---------- checking ----------

async function check(item) {
  const { kind, name, spec } = item;
  if (kind === 'npm' || kind === 'packageManager') {
    const pin = baseVersion(spec);
    const latest = await npmLatest(name);
    return behind(pin, latest.version) ? { latest: latest.text, gap: gap(pin, latest.version) } : null;
  }
  if (kind === 'action') {
    const pin = parseVersion(spec.replace(/^v/, ''));
    if (!pin || /^[0-9a-f]{40}$/.test(spec)) return { skipped: 'pinned by commit SHA or branch' };
    const latest = await githubLatest(name);
    return behind(pin, latest.version) ? { latest: latest.text, gap: gap(pin, latest.version) } : null;
  }
  if (kind === 'engines') {
    const lts = await nodeLts();
    const schedule = await nodeSchedule();
    const floor = Math.min(...spec.split('||').map((alt) => parseVersion(alt)?.[0]).filter((n) => n !== undefined));
    if (!satisfies([lts, 999, 0], spec)) return { latest: `Node ${lts} (LTS)`, gap: 'LTS not allowed' };
    const end = schedule[`v${floor}`]?.end;
    if (end && Date.parse(end) <= NOW) return { latest: `Node ${floor} ended ${end}`, gap: 'EOL floor' };
    return null;
  }
  if (kind === 'image') {
    const pin = parseVersion(spec);
    if (!pin || pin[0] === undefined) return { skipped: `floating tag "${spec}"` };
    if (name === 'node') {
      const lts = await nodeLts();
      return pin[0] < lts ? { latest: `${lts} (LTS)`, gap: 'major' } : null;
    }
    const latest = await dockerLatest(name);
    return behind(pin, latest.version) ? { latest: latest.text, gap: gap(pin, latest.version) } : null;
  }
  return { skipped: `unknown kind ${kind}` };
}

// ---------- allowlist ----------

function loadAllowlist() {
  let list;
  try {
    list = JSON.parse(readFileSync(ALLOW_FILE, 'utf8'));
  } catch (e) {
    problems.push(`${relative(ROOT, ALLOW_FILE)}: ${e.message}`);
    return [];
  }
  list.forEach((entry, i) => {
    for (const key of ['name', 'blocker', 'link']) {
      if (!entry[key]) problems.push(`allowlist entry ${i} (${entry.name ?? '?'}): missing "${key}"`);
    }
    if (entry.link && !/^https:\/\//.test(entry.link)) problems.push(`allowlist entry ${i} (${entry.name}): "link" must be an https URL`);
  });
  return list;
}

const allowed = (entry, r) =>
  entry.name === r.name &&
  (!entry.kind || entry.kind === r.kind) &&
  (!entry.file || r.files.some((f) => f.includes(entry.file))) &&
  (!entry.whileLatest || r.latest.startsWith(entry.whileLatest));

// ---------- main ----------

async function pool(list, size, fn) {
  const results = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        results[i] = await fn(list[i]).catch((e) => ({ error: e.message }));
      }
    }),
  );
  return results;
}

async function main() {
  const started = Date.now();
  collect();
  const allowlist = loadAllowlist();

  // One row per (kind, name, spec); remember every file that carries it.
  const rows = new Map();
  for (const it of items) {
    const key = `${it.kind}\0${it.name}\0${it.spec}`;
    if (!rows.has(key)) rows.set(key, { ...it, files: [] });
    const row = rows.get(key);
    if (!row.files.includes(it.file)) row.files.push(it.file);
  }
  const list = [...rows.values()];
  const results = await pool(list, 24, check);

  const out = { behind: [], held: [], skipped: [], errors: [] };
  const used = new Set();
  list.forEach((row, i) => {
    const r = results[i];
    if (r?.error) return out.errors.push(`${row.kind} ${row.name}@${row.spec}: ${r.error}`);
    if (r?.skipped) return out.skipped.push({ ...row, reason: r.skipped });
    if (!r) return;
    const full = { ...row, latest: r.latest, gap: r.gap };
    const entry = allowlist.find((e) => allowed(e, full));
    if (entry) {
      used.add(entry);
      out.held.push({ ...full, entry });
    } else out.behind.push(full);
  });
  const stale = allowlist.filter((e) => !used.has(e) && e.name);

  const order = { major: 0, 'LTS not allowed': 0, 'EOL floor': 0, minor: 1, patch: 2 };
  const sortRows = (a, b) => (order[a.gap] ?? 3) - (order[b.gap] ?? 3) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name);
  out.behind.sort(sortRows);
  out.held.sort(sortRows);

  if (JSON_OUT) {
    console.log(JSON.stringify({ checked: list.length, ...out, stale, problems }, null, 2));
  } else {
    const where = (files) => (files.length <= 2 ? files.join(', ') : `${files.slice(0, 2).join(', ')} +${files.length - 2} more`);
    const line = (r) => `  ${r.kind.padEnd(14)} ${r.name.padEnd(34)} ${r.spec.padEnd(18)} -> ${String(r.latest).padEnd(22)} ${r.gap.padEnd(8)} ${where(r.files)}`;
    console.log(`Checked ${items.length} pins (${list.length} distinct) in ${((Date.now() - started) / 1000).toFixed(1)} s.\n`);
    console.log(`BEHIND latest stable (${out.behind.length}):`);
    out.behind.forEach((r) => console.log(line(r)));
    console.log(`\nHELD by ${relative(ROOT, ALLOW_FILE)} (${out.held.length}):`);
    out.held.forEach((r) => console.log(`${line(r)}\n${' '.repeat(18)}blocker: ${r.entry.blocker} ${r.entry.link}`));
    if (out.skipped.length) {
      console.log(`\nNot comparable (${out.skipped.length}):`);
      out.skipped.forEach((r) => console.log(`  ${r.kind.padEnd(14)} ${r.name}@${r.spec}: ${r.reason}`));
    }
    if (stale.length) {
      console.log(`\nAllowlist entries that matched nothing behind (remove them if the hold is over):`);
      stale.forEach((e) => console.log(`  ${e.name}${e.file ? ` in ${e.file}` : ''}`));
    }
    if (out.errors.length || problems.length) {
      console.log(`\nERRORS (${out.errors.length + problems.length}):`);
      [...problems, ...out.errors].forEach((e) => console.log(`  ${e}`));
    }
    console.log(`\n${out.behind.length} behind, ${out.held.length} held, ${out.errors.length + problems.length} errors.`);
  }
  process.exit(out.behind.length ? 1 : out.errors.length || problems.length ? 2 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
