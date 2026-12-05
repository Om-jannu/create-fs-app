#!/usr/bin/env node
/**
 * Checks that a published create-fs-app release is shown correctly on every public surface:
 * npm, the GitHub release and repo settings, the README (and its images), the website and the links.
 *
 *   node scripts/verify-release.mjs                    # current version of packages/cli, no waiting
 *   node scripts/verify-release.mjs --wait 20          # retry for up to 20 min while npm / Vercel catch up
 *   node scripts/verify-release.mjs --version 3.1.0 --only npm,website
 *   node scripts/verify-release.mjs --pre              # BEFORE releasing: lint the local files that are about to be published
 *
 * Default mode checks what the PUBLIC sees: the README served by GitHub (and the images it actually renders),
 * the README on npm, the release, the repo settings and the live website. `--pre` checks the local files
 * only, because nothing new is public yet; a pass in `--pre` mode is not proof that the public sees it.
 *
 * Groups: npm, github, readme, assets, website, links. Exit code 1 when anything fails.
 * Expected public values (description, topics, required assets) live in .github/repo-metadata.json.
 * Needs Node 20+ and no dependencies. `gh` is not required; set GITHUB_TOKEN to avoid API rate limits.
 */
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const meta = JSON.parse(readFileSync(path.join(ROOT, '.github/repo-metadata.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(path.join(ROOT, 'packages/cli/package.json'), 'utf8'));

// ── arguments ───────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const VERSION = opt('version', pkg.version);
const WAIT_MIN = Number(opt('wait', '0'));
const PRE = argv.includes('--pre');
const SITE = opt('site', meta.site).replace(/\/$/, '');
const REPO = meta.repo;
const BRANCH = meta.branch;
const ALL_GROUPS = ['npm', 'github', 'readme', 'assets', 'website', 'links'];
const ONLY = opt('only', ALL_GROUPS.join(',')).split(',').map((s) => s.trim());

// ── helpers ─────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const norm = (s) => s.replace(/\r\n/g, '\n').trim();
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function http(url, init = {}) {
  const headers = { 'user-agent': 'create-fs-app-verify-release', 'cache-control': 'no-cache', ...(init.headers ?? {}) };
  try {
    return await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25_000), ...init, headers });
  } catch (error) {
    return { ok: false, status: 0, error: String(error?.cause?.code ?? error?.message ?? error), headers: new Headers() };
  }
}
async function text(url, init) {
  const res = await http(url, init);
  return { res, body: res.ok ? await res.text() : '' };
}
async function bytes(url) {
  const res = await http(url);
  return { res, body: res.ok ? Buffer.from(await res.arrayBuffer()) : null };
}
async function gh(apiPath, accept = 'application/vnd.github+json') {
  const headers = { accept };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await http(`https://api.github.com${apiPath}`, { headers });
  if (!res.ok) return { res, json: null, body: '' };
  const body = await res.text();
  let json = null;
  try { json = JSON.parse(body); } catch { /* html */ }
  return { res, json, body };
}
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.next', 'dist', '.turbo', '.git', '.tmp', '.worktrees'].includes(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const rel = (full) => path.relative(ROOT, full).split(path.sep).join('/');
const stripTags = (html) =>
  html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?--!?>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&') // last, so "&amp;quot;" is not decoded twice
    .replace(/\s+/g, ' ');

/** Absolute and relative URLs used by a markdown / HTML / YAML document. */
function urlsIn(source) {
  const found = new Set();
  for (const m of source.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) found.add(m[1]);
  for (const m of source.matchAll(/(?:src|href)="([^"]+)"/g)) found.add(m[1]);
  for (const m of source.matchAll(/\burl:\s*(https?:\/\/\S+)/g)) found.add(m[1]);
  for (const m of source.matchAll(/https?:\/\/[^\s)\]"'<>`]+/g)) found.add(m[0].replace(/[.,;:]+$/, ''));
  return [...found];
}
// Not checked: bot-blocking sites, local examples and placeholders used in the docs.
const SKIP_STATUS_CHECK = /^(https?:\/\/(www\.)?(npmjs\.com|img\.shields\.io|nodejs\.org|opensource\.org)\b|https?:\/\/(localhost|127\.0\.0\.1)|https?:\/\/github\.com\/(owner\/repo|username(\/|$)|your-github-username)|https?:\/\/(www\.)?example\.(com|org)|mailto:|#)/;

function changelogSection(version) {
  const lines = read('CHANGELOG.md').replace(/\r\n/g, '\n').split('\n');
  const start = lines.findIndex((l) => new RegExp(`^## \\[${esc(version)}\\]`).test(l));
  if (start < 0) return '';
  const end = lines.findIndex((l, i) => i > start && /^## \[/.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

// ── checks: each returns [{ level: 'ok' | 'fail' | 'warn', msg }] ────────────
const ok = (msg) => ({ level: 'ok', msg });
const fail = (msg) => ({ level: 'fail', msg });
const warn = (msg) => ({ level: 'warn', msg });
const expect = (cond, good, bad) => (cond ? ok(good) : fail(bad));

async function checkNpm() {
  const out = [];
  const { res, body } = await text('https://registry.npmjs.org/create-fs-app');
  if (!res.ok) return [fail(`npm registry answered ${res.status || res.error}`)];
  const doc = JSON.parse(body);
  out.push(expect(doc['dist-tags']?.latest === VERSION, `latest dist-tag is ${VERSION}`, `latest dist-tag is ${doc['dist-tags']?.latest}, expected ${VERSION}`));
  const m = doc.versions?.[VERSION];
  if (!m) return [...out, fail(`version ${VERSION} is not on npm yet`)];

  const strip = (p) => String(p ?? '').replace(/^\.\//, '');
  out.push(expect(m.description === pkg.description, 'description matches packages/cli/package.json', `description on npm is "${m.description}", package.json says "${pkg.description}"`));
  out.push(expect(JSON.stringify([...(m.keywords ?? [])].sort()) === JSON.stringify([...(pkg.keywords ?? [])].sort()), `${(m.keywords ?? []).length} keywords match package.json`, 'keywords on npm differ from package.json'));
  out.push(expect(m.homepage?.replace(/\/$/, '') === meta.homepage, `homepage is ${meta.homepage}`, `homepage is ${m.homepage}, expected ${meta.homepage}`));
  out.push(expect(m.engines?.node === pkg.engines?.node, `engines.node is ${m.engines?.node}`, `engines.node is ${m.engines?.node}, package.json says ${pkg.engines?.node}`));
  out.push(expect(strip(m.bin?.['create-fs-app']) === strip(pkg.bin?.['create-fs-app']), 'bin entry present', `bin entry is ${JSON.stringify(m.bin)}`));
  out.push(expect(Boolean(m.dist?.attestations?.provenance) || Boolean(m._npmUser), m.dist?.attestations?.provenance ? 'published with provenance' : 'published', 'no publisher information on npm'));

  const localReadme = norm(read('packages/cli/README.md'));
  const npmReadme = norm(doc.readme ?? '');
  out.push(expect(npmReadme === localReadme, 'README on npm is the README of this checkout', 'README on npm differs from packages/cli/README.md (was it edited after publishing?)'));

  // Real install path: what a new user runs.
  const dir = mkdtempSync(path.join(tmpdir(), 'cfa-verify-'));
  try {
    const run = (args) => execFileSync('npx', ['-y', '--prefer-online', `create-fs-app@${VERSION}`, ...args], { cwd: dir, encoding: 'utf8', timeout: 180_000, env: { ...process.env, NO_COLOR: '1' } });
    out.push(expect(run(['--version']).trim().endsWith(VERSION), `npx create-fs-app@${VERSION} --version prints ${VERSION}`, 'npx --version printed another version'));
    const dry = run(['verify-app', '--yes', '--dry-run', '--no-git']);
    out.push(expect(/Nothing was written/i.test(dry) && !existsSync(path.join(dir, 'verify-app')), 'a --dry-run scaffold works against master templates and writes nothing', 'dry-run output unexpected'));
    const help = run(['--help']) + run(['list', '--help']) + run(['preset', 'save', '--help']);
    const readme = read('packages/cli/README.md');
    const undocumented = [...new Set(help.match(/--[a-z][a-z-]+/g) ?? [])].filter((flag) => !readme.includes(flag));
    out.push(expect(undocumented.length === 0, 'every flag in the published --help is documented in the README', `flags in --help but not in the README: ${undocumented.join(', ')}`));
  } catch (error) {
    out.push(fail(`npx smoke test failed: ${String(error.stderr || error.message).split('\n').slice(0, 2).join(' ')}`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

async function checkGithub() {
  const out = [];
  const rep = await gh(`/repos/${REPO}`);
  if (!rep.res.ok) return [fail(`GitHub API answered ${rep.res.status} for the repo`)];
  const r = rep.json;
  out.push(expect(r.description === meta.description, 'repo description matches .github/repo-metadata.json', `repo description is "${r.description}"`));
  out.push(expect((r.homepage ?? '').replace(/\/$/, '') === meta.homepage, 'repo homepage is set', `repo homepage is "${r.homepage}"`));
  out.push(expect(meta.topics.length <= 20, `${meta.topics.length} topics in repo-metadata.json (GitHub allows 20)`, `repo-metadata.json lists ${meta.topics.length} topics, GitHub allows 20`));
  const missing = meta.topics.filter((t) => !(r.topics ?? []).includes(t));
  out.push(expect(missing.length === 0, `${meta.topics.length} topics present`, `missing topics: ${missing.join(', ')}`));
  const extra = (r.topics ?? []).filter((t) => !meta.topics.includes(t));
  if (extra.length) out.push(warn(`topics on GitHub that are not in repo-metadata.json: ${extra.join(', ')}`));
  out.push(expect(Boolean(r.license?.spdx_id), `license shown (${r.license?.spdx_id})`, 'GitHub shows no license'));
  out.push(expect(r.has_issues === true, 'issues enabled', 'issues are disabled'));

  const rel2 = await gh(`/repos/${REPO}/releases/tags/v${VERSION}`);
  if (!rel2.res.ok) return [...out, fail(`no GitHub release for v${VERSION}`)];
  const rl = rel2.json;
  out.push(expect(!rl.draft && !rl.prerelease, 'release is published (not draft or pre-release)', 'release is a draft or pre-release'));
  const section = changelogSection(VERSION);
  const first = section.split('\n').find((l) => l.trim() && !l.startsWith('#'))?.trim().slice(0, 40) ?? '';
  out.push(expect(Boolean(section) && (rl.body ?? '').includes(first), 'release notes contain this version\'s CHANGELOG entry', `release notes do not contain the ${VERSION} CHANGELOG entry (generic notes?)`));

  const tagged = await gh(`/repos/${REPO}/contents/packages/cli/package.json?ref=v${VERSION}`);
  if (tagged.res.ok) {
    const v = JSON.parse(Buffer.from(tagged.json.content, 'base64').toString('utf8')).version;
    out.push(expect(v === VERSION, `tag v${VERSION} contains package.json ${v}`, `tag v${VERSION} contains package.json ${v}`));
  } else out.push(fail('could not read package.json at the release tag'));

  for (const f of ['SECURITY.md', 'LICENSE', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md']) {
    const c = await gh(`/repos/${REPO}/contents/${f}?ref=${BRANCH}`);
    out.push(expect(c.res.ok, `${f} on ${BRANCH}`, `${f} missing on ${BRANCH}`));
  }
  return out;
}

/** The READMEs the public reads: GitHub's copy of README.md and npm's copy of the package README. With --pre, the local files. */
async function publicReadmes() {
  if (PRE) return [{ name: 'README.md (local, not public yet)', text: read('README.md') }, { name: 'packages/cli/README.md (local, not public yet)', text: read('packages/cli/README.md') }];
  const list = [];
  const raw = await text(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/README.md`);
  list.push({ name: `README on GitHub (${BRANCH})`, text: raw.body, error: raw.res.ok ? '' : `HTTP ${raw.res.status || raw.res.error}` });
  const reg = await text('https://registry.npmjs.org/create-fs-app');
  let npmReadme = '';
  try { npmReadme = JSON.parse(reg.body).readme ?? ''; } catch { /* ignore */ }
  list.push({ name: 'README on npm (latest)', text: npmReadme, error: npmReadme ? '' : 'no README in the npm registry' });
  return list;
}

async function checkReadme() {
  const out = [];
  out.push(expect(norm(read('README.md')) === norm(read('packages/cli/README.md')), 'README.md and packages/cli/README.md are identical', 'README.md and packages/cli/README.md differ (npm shows the second one)'));

  for (const src of await publicReadmes()) {
    if (src.error) { out.push(fail(`${src.name}: ${src.error}`)); continue; }
    const t = src.text;
    const relative = urlsIn(t).filter((u) => !/^(https?:|mailto:|#)/.test(u));
    out.push(expect(relative.length === 0, `${src.name}: absolute URLs only`, `${src.name}: relative links/images (they break on npm): ${relative.slice(0, 5).join(', ')}`));
    out.push(expect(!/logo-no-bg/.test(t), `${src.name}: no old logo`, `${src.name}: still uses the OLD logo (assets/logo-no-bg.png)`));
    for (const asset of meta.requiredAssets) {
      const used = t.includes(asset) || (asset === 'assets/create-fs-app.mp4' && /create-fs-app\.mp4|user-attachments/.test(t));
      out.push(expect(used, `${src.name}: shows ${asset}`, `${src.name}: does NOT show ${asset}`));
    }
    out.push(expect(!/in 60 seconds/i.test(t), `${src.name}: no unmeasured "60 seconds" claim`, `${src.name}: still says "in 60 seconds"`));
    const fences = []; let inFence = false;
    for (const line of t.split('\n')) {
      const f = /^\s*```(\w*)\s*$/.exec(line);
      if (!f) continue;
      if (!inFence) fences.push(f[1]);
      inFence = !inFence;
    }
    const odd = fences.filter((l) => l === 'zsh' || l === 'shell' || l === 'console');
    out.push(expect(odd.length === 0, `${src.name}: code blocks are labelled bash or text`, `${src.name}: ${odd.length} code block(s) labelled zsh/shell/console, use bash (commands) or text (output)`));
    out.push(expect(fences.every((l) => l !== ''), `${src.name}: every code block has a language`, `${src.name}: ${fences.filter((l) => l === '').length} code block(s) without a language (use text for output)`));
    out.push(expect(!/\\\n\s*--/.test(t) || /windows|powershell/i.test(t), `${src.name}: multi-line commands come with a Windows note`, `${src.name}: has multi-line commands with "\\" but no Windows/PowerShell note`));
  }

  if (PRE) return out;

  // What GitHub actually renders on the repo page, including the images it serves through its image cache.
  const html = await gh(`/repos/${REPO}/readme`, 'application/vnd.github.html+json');
  if (!html.res.ok) return [...out, fail(`could not read the rendered README from GitHub (HTTP ${html.res.status})`)];
  const rawBase = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
  const imgs = [...html.body.matchAll(/<img\b[^>]*>/g)].map((m) => ({ src: /\bsrc="([^"]+)"/.exec(m[0])?.[1], canonical: /data-canonical-src="([^"]+)"/.exec(m[0])?.[1] })).filter((i) => i.src);
  for (const img of imgs) {
    const canonical = (img.canonical ?? img.src).replace(/&amp;/g, '&');
    if (!canonical.startsWith(rawBase)) continue;
    const file = canonical.slice(rawBase.length);
    const local = path.join(ROOT, file);
    const { res, body } = await bytes(img.src.replace(/&amp;/g, '&'));
    if (!res.ok) { out.push(fail(`GitHub shows ${file} through its image cache but it does not load (HTTP ${res.status})`)); continue; }
    out.push(expect(existsSync(local) && sha(body) === sha(readFileSync(local)), `the repo page shows the latest ${file}`, `the repo page shows an OLD or different ${file} (merge the new file to ${BRANCH}; GitHub's image cache can take a few minutes to refresh)`));
  }
  out.push(expect(imgs.some((i) => (i.canonical ?? '').includes('banner.png')), 'the repo page shows the new banner', 'the repo page does not show the new banner'));
  out.push(expect(!/logo-no-bg/.test(html.body), 'the repo page does not show the old logo', 'the repo page still shows the OLD logo'));

  for (const f of ['README.md', 'CHANGELOG.md', 'SECURITY.md']) {
    const { res, body } = await text(`https://raw.githubusercontent.com/${REPO}/${BRANCH}/${f}`);
    out.push(expect(res.ok && norm(body) === norm(read(f)), `${f} on ${BRANCH} is the one in this checkout`, `${f} on ${BRANCH} differs from this checkout${res.ok ? '' : ` (HTTP ${res.status})`}`));
  }
  return out;
}

async function checkAssets() {
  const out = [];
  // 1. Every asset the public README points at is served by GitHub, byte for byte, as in this checkout.
  const rawBase = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
  if (PRE) {
    for (const asset of meta.requiredAssets) out.push(expect(existsSync(path.join(ROOT, asset)), `${asset} exists (local)`, `${asset} is missing`));
  } else {
    for (const asset of meta.requiredAssets) {
      const { res, body } = await bytes(rawBase + asset);
      const local = path.join(ROOT, asset);
      out.push(expect(res.ok && existsSync(local) && sha(body) === sha(readFileSync(local)), `${asset} on ${BRANCH} is the latest file`, `${asset} on ${BRANCH} is ${res.ok ? 'an OLD version' : `missing (HTTP ${res.status})`}`));
    }
  }

  // 3. No unused assets: every file in assets/ is referenced by a public document or the website.
  const corpusFiles = [
    'README.md', 'packages/cli/README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'templates/README.md',
    ...walk(path.join(ROOT, 'apps/web/src')).map(rel),
    ...walk(path.join(ROOT, 'apps/web/public')).map(rel),
  ].filter((f) => existsSync(path.join(ROOT, f)));
  const corpus = corpusFiles.map((f) => { try { return readFileSync(path.join(ROOT, f), 'utf8'); } catch { return ''; } }).join('\n');
  const unused = walk(path.join(ROOT, 'assets')).map(rel).filter((f) => !meta.assetSourcePrefixes.some((p) => f.startsWith(p)) && !corpus.includes(f));
  out.push(expect(unused.length === 0, 'every file in assets/ is used somewhere public', `unused assets (use or delete): ${unused.join(', ')}`));

  // 4. The website's icon draws the brand mark (same three coloured facets).
  const mark = path.join(ROOT, 'assets/brand/mark.svg');
  const icon = path.join(ROOT, 'apps/web/src/app/icon0.svg');
  if (existsSync(mark) && existsSync(icon)) {
    const facets = (f) => [...readFileSync(f, 'utf8').matchAll(/<polygon[^>]*points="([^"]+)"[^>]*fill="(#[0-9a-fA-F]{6})"/g)].map((m) => `${m[1]}|${m[2].toLowerCase()}`).sort().join(';');
    out.push(facets(mark) && facets(mark) === facets(icon) ? ok('website icon draws the brand mark (same facets and colours)') : warn('apps/web/src/app/icon0.svg does not match assets/brand/mark.svg (old mark on the website or favicon?)'));
  }
  return out;
}

async function checkWebsite() {
  const out = [];
  const registry = JSON.parse(read('templates/registry.json'));
  const pages = {};
  for (const p of ['/', '/builder', '/templates', '/docs']) {
    const { res, body } = await text(`${SITE}${p}`);
    pages[p] = body;
    out.push(expect(res.ok, `${p} answers 200`, `${p} answered ${res.status || res.error}`));
    if (!res.ok) continue;
    out.push(expect(/<title>[^<]{5,}/.test(body), `${p} has a title`, `${p} has no title`));
    out.push(expect(/<h1[\s>]/.test(body), `${p} has an h1 in the HTML (no JS needed)`, `${p} has no h1 in the HTML`));
    out.push(expect(/rel="canonical"/.test(body), `${p} has a canonical link`, `${p} has no canonical link`));
  }
  const docsText = stripTags(pages['/docs'] ?? '');
  out.push(expect(new RegExp(`(?<![\\d.])${esc(VERSION)}(?![\\d.])`).test(docsText), `/docs shows CLI ${VERSION}`, `/docs does not show CLI ${VERSION} (old deploy?)`));

  const tpl = stripTags(pages['/templates'] ?? '');
  const keys = Object.keys(registry.official);
  const missing = keys.filter((k) => !tpl.includes(k));
  out.push(expect(missing.length === 0, `/templates lists all ${keys.length} official templates`, `/templates is missing: ${missing.join(', ')}`));
  const tokens = new Set();
  for (const e of Object.values(registry.official)) for (const m of e.description.matchAll(/\b(Next\.js|React|Vue|NestJS|Express|Fastify|Hono|Prisma|Mongoose|Drizzle|PostgreSQL|MongoDB) (\d+(?:\.\d+)?)/g)) tokens.add(m[0]);
  const stale = [...tokens].filter((t) => !tpl.includes(t));
  out.push(expect(stale.length === 0, `/templates shows the current framework versions (${tokens.size} checked)`, `/templates is missing versions from the registry: ${stale.join(', ')} (old deploy?)`));

  const all = Object.values(pages).map(stripTags).join(' ');
  const old = ['create-fs-app-templates', 'create-fs-app-web'].filter((t) => all.includes(t));
  out.push(expect(old.length === 0, 'no links or text pointing at the archived repos', `site mentions archived repos: ${old.join(', ')}`));

  const sm = await text(`${SITE}/sitemap.xml`);
  const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  out.push(expect(sm.res.ok && locs.length >= 4, `sitemap lists ${locs.length} URLs`, 'sitemap.xml missing or too short'));
  for (const u of locs) { const r = await http(u); if (!r.ok) out.push(fail(`sitemap URL ${u} answers ${r.status}`)); }
  const rb = await text(`${SITE}/robots.txt`);
  out.push(expect(rb.res.ok && /sitemap/i.test(rb.body), 'robots.txt names the sitemap', 'robots.txt missing or has no sitemap line'));
  const og = await http(`${SITE}/opengraph-image`);
  out.push(expect(og.ok && /image\/png/.test(og.headers.get('content-type') ?? ''), 'share image (opengraph-image) is a PNG', 'share image missing'));
  const nf = await http(`${SITE}/this-page-does-not-exist`);
  out.push(expect(nf.status === 404, 'unknown paths return 404', `unknown path answered ${nf.status}`));
  return out;
}

async function checkLinks() {
  const out = [];
  const files = ['README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'templates/README.md', 'templates/CONTRIBUTING.md', '.github/PULL_REQUEST_TEMPLATE.md', ...walk(path.join(ROOT, '.github/ISSUE_TEMPLATE')).map(rel)];
  const urls = new Map();
  for (const f of files) {
    if (!existsSync(path.join(ROOT, f))) continue;
    for (const u of urlsIn(read(f))) {
      if (!/^https?:\/\//.test(u) || SKIP_STATUS_CHECK.test(u) || /[<>{}]/.test(u)) continue;
      urls.set(u.split('#')[0], f);
    }
  }
  const dead = [];
  const archived = [];
  for (const [u, f] of urls) {
    if (/Om-jannu\/create-fs-app-(templates\/issues|web)/.test(u)) archived.push(`${f}: ${u}`);
    const r = await http(u);
    if (!r.ok && r.status !== 429) dead.push(`${f}: ${u} (${r.status || r.error})`);
  }
  out.push(expect(dead.length === 0, `${urls.size} links in the public docs all answer`, `broken links:\n      ${dead.join('\n      ')}`));
  out.push(expect(archived.length === 0, 'no issue or site links into the archived repos', `links into archived repos:\n      ${archived.join('\n      ')}`));
  return out;
}

// ── runner ──────────────────────────────────────────────────────────────────
const GROUPS = { npm: checkNpm, github: checkGithub, readme: checkReadme, assets: checkAssets, website: checkWebsite, links: checkLinks };
const mark = { ok: '\u2714', fail: '\u2716', warn: '\u26A0' };
const deadline = Date.now() + WAIT_MIN * 60_000;
let failed = 0;
let warned = 0;

console.log(`Verifying create-fs-app ${VERSION} on every public surface (${REPO}, ${SITE})\n`);
for (const name of ONLY) {
  const fn = GROUPS[name];
  if (!fn) { console.log(`Unknown group "${name}"`); failed++; continue; }
  let results;
  for (let attempt = 1; ; attempt++) {
    results = await fn();
    const bad = results.some((r) => r.level === 'fail');
    if (!bad || Date.now() >= deadline) break;
    console.log(`  ${name}: not ready yet (attempt ${attempt}), retrying in 30 s...`);
    await sleep(30_000);
  }
  console.log(`${name}`);
  for (const r of results) {
    console.log(`  ${mark[r.level]} ${r.msg}`);
    if (r.level === 'fail') failed++;
    if (r.level === 'warn') warned++;
  }
  console.log('');
}
console.log(failed ? `\u2716 ${failed} check(s) failed${warned ? `, ${warned} warning(s)` : ''}` : `\u2714 every public surface is up to date${warned ? ` (${warned} warning(s))` : ''}`);
process.exit(failed ? 1 : 0);
