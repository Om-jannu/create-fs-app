#!/usr/bin/env node
/**
 * Composes every official template key from templates/parts/ and compares the result
 * with templates/templates/<key>/ (the current templates). Used while the templates
 * are being replaced by parts, so each step can prove "the same project comes out".
 *
 * Usage: node templates/scripts/verify-parts.mjs [--key <key>] [--verbose]
 * Needs the CLI built (pnpm --filter create-fs-app run build).
 *
 * Equal means: same set of files (README.md is not compared yet), identical bytes,
 * except package.json / turbo.json (same data, key and array order ignored, "description"
 * ignored because the CLI sets it), .gitignore / .env.example (same set of lines) and
 * docker-compose.yml (blank lines ignored).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { composeProject } = await import(pathToFileURL(path.join(root, 'packages/cli/dist/core/compose.js')).href);
const registry = JSON.parse(fs.readFileSync(path.join(root, 'templates/registry.json'), 'utf8'));

const args = process.argv.slice(2);
const only = args.includes('--key') ? args[args.indexOf('--key') + 1] : null;
const verbose = args.includes('--verbose');

const SKIP = new Set(['README.md', 'package-lock.json']);
// Start pages are intentionally one generic page per frontend now (the old ones were one per stack and
// named the wrong database in places); they only have to exist.
const GENERIC = new Set(['apps/frontend/src/app/page.tsx', 'apps/frontend/src/app/layout.tsx', 'apps/frontend/src/App.tsx', 'apps/frontend/src/App.vue']);
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'generated', '.turbo']);

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else if (!SKIP.has(path.relative(base, full))) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

const norm = (v) => {
  if (Array.isArray(v)) return v.map(norm).map((x) => JSON.stringify(x)).sort();
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, norm(x)]));
  return v;
};
const jsonKey = (text) => {
  const data = JSON.parse(text);
  delete data.description;
  return JSON.stringify(norm(data));
};
const lines = (text) => [...new Set(text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')))].sort().join('\n');

function same(rel, a, b) {
  if (GENERIC.has(rel)) return true;
  const base = path.posix.basename(rel);
  if (base === 'package.json' || base === 'turbo.json') return jsonKey(a.toString()) === jsonKey(b.toString());
  if (['.gitignore', '.dockerignore', '.env.example', '.env.local.example'].includes(base)) return lines(a.toString()) === lines(b.toString());
  // The old templates differ in blank lines here (drift); compose output has none
  if (base === 'docker-compose.yml') return a.toString().replace(/\n\s*\n/g, '\n') === b.toString().replace(/\n\s*\n/g, '\n');
  return Buffer.compare(a, b) === 0;
}

let failed = 0;
for (const [key, entry] of Object.entries(registry.official)) {
  if (only && key !== only) continue;
  const { frontend, backend, database, orm } = entry.stack;
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'cfa-verify-'));
  const problems = [];
  try {
    await composeProject(path.join(root, 'templates/parts'), { base: 'turborepo', frontend, backend, data: `${database}-${orm}` }, target);
    const expected = path.join(root, 'templates/templates', key);
    const want = walk(expected);
    const got = walk(target);
    for (const rel of want) if (!got.includes(rel)) problems.push(`missing   ${rel}`);
    for (const rel of got) if (!want.includes(rel)) problems.push(`extra     ${rel}`);
    for (const rel of want.filter((r) => got.includes(r))) {
      let ok = false;
      try { ok = same(rel, fs.readFileSync(path.join(expected, rel)), fs.readFileSync(path.join(target, rel))); } catch (error) { problems.push(`unreadable ${rel}: ${error.message}`); continue; }
      if (!ok) problems.push(`different ${rel}`);
    }
  } catch (error) {
    problems.push(`compose failed: ${error.message}`);
  } finally {
    fs.rmSync(target, { recursive: true, force: true });
  }
  if (problems.length) failed++;
  console.log(`${problems.length ? '✗' : '✓'} ${key}${problems.length ? `  (${problems.length} problems)` : ''}`);
  for (const p of problems.slice(0, verbose ? 999 : 6)) console.log(`    ${p}`);
}
console.log(failed ? `\n${failed} key(s) differ` : '\nAll keys compose to the current templates');
process.exit(failed ? 1 : 0);
