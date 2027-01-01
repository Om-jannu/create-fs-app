import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_REGISTRY,
  RegistrySchema,
  getOfficialTemplates,
  setActiveRegistry,
  toTemplates,
} from '../src/core/template-registry.js';
import { loadRegistry, registryCacheFile, registryUrl } from '../src/core/registry-fetch.js';
import fallbackJson from '../src/core/registry.fallback.json' with { type: 'json' };
import { makeTempDir, readLegacyRegistry, readRealRegistry, useTempHome } from './helpers.js';

const realRegistry = readRealRegistry() as Record<string, unknown> & { official: Record<string, Record<string, unknown>> };

describe('RegistrySchema', () => {
  it('accepts the real templates/registry.v4.json', () => {
    const parsed = RegistrySchema.parse(realRegistry);
    expect(parsed.version).toBe(4);
    expect(Object.keys(parsed.official)).toHaveLength(48);
  });

  it('still accepts the frozen v3 templates/registry.json', () => {
    const parsed = RegistrySchema.parse(readLegacyRegistry());
    expect(parsed.version).toBe(3);
    expect(Object.keys(parsed.official)).toHaveLength(12);
  });

  it('rejects a v2 registry', () => {
    const v2 = {
      version: 2,
      repoUrl: 'https://github.com/Om-jannu/create-fs-app-templates',
      branch: 'master',
      official: {
        'turborepo-nextjs-nestjs-postgresql-prisma': {
          description: 'x', features: [], supports: { eslint: true, prettier: true, docker: true, turbopack: true },
        },
      },
      contributed: {},
    };
    expect(RegistrySchema.safeParse(v2).success).toBe(false);
  });

  it('rejects an entry without stack', () => {
    const copy = structuredClone(realRegistry);
    const first = Object.keys(copy.official)[0]!;
    delete copy.official[first]!.stack;
    expect(RegistrySchema.safeParse(copy).success).toBe(false);
  });

  it('every official template has node and the four required layers', () => {
    const parsed = RegistrySchema.parse(realRegistry);
    for (const [key, entry] of Object.entries(parsed.official)) {
      expect(entry.node, key).toBe('^22.12.0 || >=24.0.0');
      expect(entry.layers?.frontend.version, key).toBeTruthy();
      expect(entry.layers?.backend.version, key).toBeTruthy();
      expect(entry.layers?.orm.version, key).toBeTruthy();
      expect(entry.layers?.database.name, key).toBeTruthy();
    }
    const t = toTemplates(parsed).official.find(x => x.key === 'turborepo-nextjs-nestjs-postgresql-prisma')!;
    expect(t.node).toBe('^22.12.0 || >=24.0.0');
    expect(t.layers?.backend).toMatchObject({ name: 'NestJS', version: '12', port: 3001 });
  });

  it('parses an entry without node and layers (contributed style)', () => {
    const copy = structuredClone(realRegistry);
    const first = Object.keys(copy.official)[0]!;
    delete copy.official[first]!.node;
    delete copy.official[first]!.layers;
    const parsed = RegistrySchema.parse(copy);
    expect(parsed.official[first]!.layers).toBeUndefined();
    expect(toTemplates(parsed).official[0]!.layers).toBeUndefined();
  });

  it('rejects a layer with a non-numeric port', () => {
    const copy = structuredClone(realRegistry) as { official: Record<string, { layers: { backend: { port: unknown } } }> };
    const first = Object.keys(copy.official)[0]!;
    copy.official[first]!.layers.backend.port = '3001';
    expect(RegistrySchema.safeParse(copy).success).toBe(false);
  });
});

describe('bundled fallback', () => {
  it('registry.fallback.json deep-equals templates/registry.v4.json (run pnpm run sync-registry)', () => {
    expect(fallbackJson).toEqual(realRegistry);
    expect(FALLBACK_REGISTRY).toEqual(RegistrySchema.parse(realRegistry));
  });
});

describe('toTemplates', () => {
  afterEach(() => {
    delete process.env.CFA_TEMPLATES_REF;
  });

  it('points composed templates at the shared parts folder and picks their parts from the stack', () => {
    const t = toTemplates(FALLBACK_REGISTRY).official.find(x => x.key === 'turborepo-nextjs-express-postgresql-prisma')!;
    expect(t.url).toBe('https://github.com/Om-jannu/create-fs-app');
    expect(t.branch).toBe('master');
    expect(t.subfolder).toBe('templates/parts');
    expect(t.parts).toEqual({ base: 'turborepo', frontend: 'next.js', backend: 'express', data: 'postgresql-prisma' });
    expect(t.localPath).toBeUndefined();
  });

  it('composes all 48 official stacks from parts', () => {
    const official = toTemplates(FALLBACK_REGISTRY).official;
    expect(official).toHaveLength(48);
    expect(official.every(t => t.subfolder === 'templates/parts' && t.parts !== undefined)).toBe(true);
  });
  it('keeps the template folder for an entry without source "parts"', () => {
    const key = 'turborepo-nextjs-hono-postgresql-drizzle';
    const entry = { ...FALLBACK_REGISTRY.official[key]!, source: 'folder' as const };
    const t = toTemplates({ ...FALLBACK_REGISTRY, official: { [key]: entry } }).official[0]!;
    expect(t.subfolder).toBe('templates/templates/turborepo-nextjs-hono-postgresql-drizzle');
    expect(t.parts).toBeUndefined();
  });

  it('CFA_TEMPLATES_REF overrides the branch and the registry URL', () => {
    process.env.CFA_TEMPLATES_REF = 'fix-v2';
    expect(toTemplates(FALLBACK_REGISTRY).official[0]!.branch).toBe('fix-v2');
    expect(registryUrl()).toBe('https://raw.githubusercontent.com/Om-jannu/create-fs-app/fix-v2/templates/registry.v4.json');
    delete process.env.CFA_TEMPLATES_REF;
    expect(registryUrl()).toBe('https://raw.githubusercontent.com/Om-jannu/create-fs-app/master/templates/registry.v4.json');
  });
});

describe('loadRegistry', () => {
  let home: ReturnType<typeof useTempHome>;
  let tmp: string;

  beforeEach(() => {
    home = useTempHome();
    tmp = makeTempDir();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    home.restore();
    fs.rmSync(tmp, { recursive: true, force: true });
    setActiveRegistry(FALLBACK_REGISTRY);
  });

  function writeLocalRegistry(dir: string, description: string, file = 'registry.v4.json', source = realRegistry): void {
    const copy = structuredClone(source);
    for (const entry of Object.values(copy.official)) entry.description = description;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, file), JSON.stringify(copy));
  }

  it('reads a local registry without the network and resolves local paths', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    writeLocalRegistry(tmp, 'local copy');

    const loaded = await loadRegistry({ localDir: tmp });
    expect(loaded.source).toBe('local');
    expect(loaded.localDir).toBe(tmp);
    expect(Object.values(loaded.registry.official)[0]!.description).toBe('local copy');
    expect(fetchSpy).not.toHaveBeenCalled();

    setActiveRegistry(loaded.registry, { localDir: loaded.localDir });
    const t = getOfficialTemplates().find(x => x.key === 'turborepo-vue-express-postgresql-prisma')!;
    expect(t.localPath).toBe(path.join(tmp, 'parts'));
    expect(t.url).toBeUndefined();
  });

  it('accepts a directory that contains templates/registry.v4.json', async () => {
    writeLocalRegistry(path.join(tmp, 'templates'), 'nested');
    const loaded = await loadRegistry({ localDir: tmp });
    expect(loaded.localDir).toBe(path.join(tmp, 'templates'));
  });

  it('prefers registry.v4.json over registry.json in the same folder', async () => {
    writeLocalRegistry(tmp, 'v3 file', 'registry.json', readLegacyRegistry() as typeof realRegistry);
    writeLocalRegistry(tmp, 'v4 file');
    const loaded = await loadRegistry({ localDir: tmp });
    expect(loaded.registry.version).toBe(4);
    expect(Object.values(loaded.registry.official)[0]!.description).toBe('v4 file');
  });

  it('still loads a folder that has only a v3 registry.json', async () => {
    writeLocalRegistry(tmp, 'v3 only', 'registry.json', readLegacyRegistry() as typeof realRegistry);
    const loaded = await loadRegistry({ localDir: tmp });
    expect(loaded.registry.version).toBe(3);
    expect(Object.keys(loaded.registry.official)).toHaveLength(12);
  });

  it('uses the v4 names for the URL and the cache file', () => {
    expect(registryUrl('master')).toMatch(/\/templates\/registry\.v4\.json$/);
    expect(path.basename(registryCacheFile())).toBe('registry-v4.json');
  });

  it('fails clearly when the local registry is missing or invalid', async () => {
    await expect(loadRegistry({ localDir: tmp })).rejects.toThrow(/No registry\.v4\.json or registry\.json in/);
    fs.writeFileSync(path.join(tmp, 'registry.json'), JSON.stringify({ version: 2 }));
    await expect(loadRegistry({ localDir: tmp })).rejects.toThrow(/not a valid registry/);
  });

  it('fetches, caches, then serves from the fresh cache', async () => {
    const remote = structuredClone(realRegistry);
    Object.values(remote.official)[0]!.description = 'from network';
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify(remote)));
    vi.stubGlobal('fetch', fetchSpy);

    const first = await loadRegistry();
    expect(first.source).toBe('network');
    expect(Object.values(first.registry.official)[0]!.description).toBe('from network');
    expect(registryCacheFile().startsWith(home.home)).toBe(true);
    expect(fs.existsSync(registryCacheFile())).toBe(true);

    const second = await loadRegistry();
    expect(second.source).toBe('cache');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('does not write the cache with noCacheWrite', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(realRegistry))));
    const loaded = await loadRegistry({ noCacheWrite: true });
    expect(loaded.source).toBe('network');
    expect(fs.existsSync(registryCacheFile())).toBe(false);
  });

  it('falls back to a stale cache, then to the bundled registry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    expect((await loadRegistry()).source).toBe('fallback');

    fs.mkdirSync(path.dirname(registryCacheFile()), { recursive: true });
    fs.writeFileSync(registryCacheFile(), JSON.stringify({ fetchedAt: 0, ref: 'master', registry: realRegistry }));
    expect((await loadRegistry()).source).toBe('stale-cache');
  });

  it('ignores a remote registry that is not v3 or v4', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 2, official: {} }))));
    expect((await loadRegistry()).source).toBe('fallback');
  });
});
