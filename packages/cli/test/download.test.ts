import fs from 'fs';
import path from 'path';
import * as tar from 'tar';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTemplate, tarballUrl } from '../src/core/download.js';
import { getCacheEntry, getTemplateFromCache } from '../src/core/template-cache.js';
import { cloneTemplate } from '../src/core/template-clone.js';
import type { TemplateMetadata } from '../src/core/template-registry.js';
import { makeTempDir, useTempHome } from './helpers.js';

const REPO = 'https://github.com/acme/starter';
const SUBFOLDER = 'templates/templates/x';

let tarball: Buffer;
let work: string;

/** A GitHub-style tarball: one top dir, the template nested, plus a sibling folder. */
beforeAll(async () => {
  const src = makeTempDir('cfa-tar-src-');
  const top = path.join(src, 'starter-0123abc');
  const files: Record<string, string> = {
    'README.md': 'repo readme',
    'templates/registry.json': '{}',
    'templates/templates/x/package.json': '{"name":"x"}',
    'templates/templates/x/apps/backend/src/index.ts': 'console.log(1);',
    'templates/templates/x/.gitignore': 'node_modules',
    'templates/templates/xy/package.json': '{"name":"xy"}',
    'templates/templates/other/package.json': '{"name":"other"}',
  };
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(top, rel)), { recursive: true });
    fs.writeFileSync(path.join(top, rel), content);
  }
  const file = path.join(src, 'repo.tar.gz');
  await tar.c({ gzip: true, cwd: src, file }, ['starter-0123abc']);
  tarball = fs.readFileSync(file);
  fs.rmSync(src, { recursive: true, force: true });
});

function serveTarball() {
  const spy = vi.fn(async (_url: string | URL | Request) => new Response(new Uint8Array(tarball)));
  vi.stubGlobal('fetch', spy);
  return spy;
}

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile())
    .map(e => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .sort();
}

beforeEach(() => {
  work = makeTempDir('cfa-dl-');
});

afterEach(() => {
  vi.unstubAllGlobals();
  fs.rmSync(work, { recursive: true, force: true });
});

describe('tarballUrl', () => {
  it('uses codeload with the ref', () => {
    expect(tarballUrl(REPO, 'master')).toBe('https://codeload.github.com/acme/starter/tar.gz/master');
    expect(tarballUrl(`${REPO}.git`, 'HEAD')).toBe('https://codeload.github.com/acme/starter/tar.gz/HEAD');
  });
});

describe('downloadTemplate', () => {
  it('extracts only the subfolder, with the prefix stripped', async () => {
    const spy = serveTarball();
    const dest = path.join(work, 'out');
    await downloadTemplate({ repoUrl: REPO, ref: 'master', subfolder: SUBFOLDER }, dest);

    expect(spy).toHaveBeenCalledWith('https://codeload.github.com/acme/starter/tar.gz/master', expect.anything());
    expect(listFiles(dest)).toEqual(['.gitignore', 'apps/backend/src/index.ts', 'package.json']);
    expect(fs.readFileSync(path.join(dest, 'package.json'), 'utf-8')).toBe('{"name":"x"}');
    // no temp dirs left next to the destination
    expect(fs.readdirSync(work)).toEqual(['out']);
  });

  it('accepts a trailing slash on the subfolder', async () => {
    serveTarball();
    const dest = path.join(work, 'out');
    await downloadTemplate({ repoUrl: REPO, ref: 'master', subfolder: `${SUBFOLDER}/` }, dest);
    expect(listFiles(dest)).toContain('package.json');
  });

  it('extracts the whole repo without a subfolder', async () => {
    serveTarball();
    const dest = path.join(work, 'out');
    await downloadTemplate({ repoUrl: REPO, ref: 'HEAD' }, dest);
    expect(listFiles(dest)).toContain('README.md');
    expect(listFiles(dest)).toContain('templates/templates/other/package.json');
  });

  it('reports a missing folder and leaves nothing behind', async () => {
    serveTarball();
    const dest = path.join(work, 'out');
    await expect(downloadTemplate({ repoUrl: REPO, ref: 'master', subfolder: 'templates/templates/missing' }, dest))
      .rejects.toMatchObject({
        message: 'Could not download the template',
        reason: 'Folder "templates/templates/missing" not found in acme/starter@master.',
        fix: 'create-fs-app list',
      });
    expect(fs.readdirSync(work)).toEqual([]);
  });

  it('reports HTTP 404', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not Found', { status: 404 })));
    await expect(downloadTemplate({ repoUrl: REPO, ref: 'nope', subfolder: SUBFOLDER }, path.join(work, 'out')))
      .rejects.toMatchObject({
        message: 'Could not download the template',
        reason: 'Template source not found: acme/starter@nope (HTTP 404).\nIf the registry or branch was changed recently, it may not be pushed yet.',
        fix: '--local-templates <dir>',
      });
  });

  it('reports network failures', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND codeload.github.com') });
    }));
    await expect(downloadTemplate({ repoUrl: REPO, ref: 'master', subfolder: SUBFOLDER }, path.join(work, 'out')))
      .rejects.toMatchObject({
        message: 'Could not download the template',
        reason: 'GitHub could not be reached (getaddrinfo ENOTFOUND codeload.github.com). Check your connection.',
        fix: '--local-templates <dir>',
      });
    expect(fs.readdirSync(work)).toEqual([]);
  });

  it('reports a corrupt archive', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('this is not a tarball')));
    await expect(downloadTemplate({ repoUrl: REPO, ref: 'master', subfolder: SUBFOLDER }, path.join(work, 'out')))
      .rejects.toThrow('Could not download the template');
    expect(fs.readdirSync(work)).toEqual([]);
  });
});

describe('template cache (24 h)', () => {
  let home: ReturnType<typeof useTempHome>;
  const template: TemplateMetadata = {
    url: REPO, branch: 'master', subfolder: SUBFOLDER,
    description: 'x', features: [], supports: { eslint: true, prettier: true, docker: true, turbopack: false },
  };

  beforeEach(() => {
    home = useTempHome();
  });

  afterEach(() => {
    home.restore();
  });

  function ageCache(hours: number): void {
    const metaFile = path.join(home.home, '.create-fs-app', 'cache', 'cache-metadata.json');
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
    for (const entry of Object.values(meta.templates) as Array<{ cachedAt: string }>) {
      entry.cachedAt = new Date(Date.now() - hours * 3600_000).toISOString();
    }
    fs.writeFileSync(metaFile, JSON.stringify(meta));
  }

  it('downloads once, then serves the fresh cache', async () => {
    const spy = serveTarball();
    const first = await getTemplateFromCache(template);
    expect(first.from).toBe('download');
    expect(first.path.startsWith(home.home)).toBe(true);
    expect(listFiles(first.path)).toContain('package.json');
    expect((await getTemplateFromCache(template)).from).toBe('cache');
    expect(spy).toHaveBeenCalledTimes(1);
    expect((await getCacheEntry(template))?.fresh).toBe(true);
  });

  it('re-downloads after 24 h', async () => {
    const spy = serveTarball();
    await getTemplateFromCache(template);
    ageCache(25);
    expect((await getCacheEntry(template))?.fresh).toBe(false);
    await getTemplateFromCache(template);
    expect(spy).toHaveBeenCalledTimes(2);
    expect((await getCacheEntry(template))?.fresh).toBe(true);
  });

  it('falls back to the stale copy when offline', async () => {
    serveTarball();
    const cached = await getTemplateFromCache(template);
    ageCache(25);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    // Warnings go to stderr
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await getTemplateFromCache(template)).toEqual({ path: cached.path, from: 'stale-cache' });
    expect(log.mock.calls.flat().join(' ')).toMatch(/Warning: .*Using the cached copy/);
    log.mockRestore();
  });

  it('fails without a cached copy when offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    await expect(getTemplateFromCache(template)).rejects.toThrow('Could not download the template');
  });

  it('cloneTemplate with noCache downloads straight to the target and writes no cache', async () => {
    serveTarball();
    const dest = path.join(work, 'app');
    expect(await cloneTemplate(template, dest, { noCache: true })).toBe('download');
    expect(listFiles(dest)).toContain('package.json');
    expect(fs.existsSync(path.join(home.home, '.create-fs-app', 'cache'))).toBe(false);
  });

  it('cloneTemplate copies local templates without the network', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    const local = path.join(work, 'local');
    fs.mkdirSync(local);
    fs.writeFileSync(path.join(local, 'package.json'), '{}');
    const dest = path.join(work, 'app');
    expect(await cloneTemplate({ ...template, url: undefined, localPath: local }, dest)).toBe('local');
    expect(listFiles(dest)).toEqual(['package.json']);
    expect(spy).not.toHaveBeenCalled();
  });
});
