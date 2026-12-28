/**
 * Registry loading (format v3).
 *
 * With --local-templates <dir>: read <dir>/registry.json (or
 * <dir>/templates/registry.json); no network.
 *
 * Otherwise, in order:
 *   1. Fresh cache (< 1 h)         → use it
 *   2. Network fetch succeeds       → write the cache, use it
 *   3. Network fails + stale cache  → use the stale cache (offline)
 *   4. Nothing available            → bundled fallback (registry.fallback.json)
 *
 * Cache: ~/.create-fs-app/registry-v3.json (v2 CLIs use registry.json).
 * Every source is validated with RegistrySchema.
 */

import fs   from 'fs/promises';
import path from 'path';
import os   from 'os';
import {
  FALLBACK_REGISTRY,
  RegistrySchema,
  templatesRefOverride,
  type Registry,
} from './template-registry.js';
import { Logger } from '../utils/logger.js';
import { CliError } from '../utils/cli-error.js';

// ── Constants ─────────────────────────────────────────────────────────────────

const REGISTRY_REPO = 'Om-jannu/create-fs-app';
const DEFAULT_REF   = 'master';
const CACHE_TTL     = 60 * 60 * 1000; // 1 hour
const FETCH_TIMEOUT = 5_000;

export function registryRef(): string {
  return templatesRefOverride() ?? DEFAULT_REF;
}

export function registryUrl(ref: string = registryRef()): string {
  return `https://raw.githubusercontent.com/${REGISTRY_REPO}/${ref}/templates/registry.json`;
}

/** Resolved lazily so HOME can change (tests). */
export function registryCacheFile(): string {
  return path.join(os.homedir(), '.create-fs-app', 'registry-v3.json');
}

export type RegistrySource = 'local' | 'cache' | 'network' | 'stale-cache' | 'fallback';

export interface LoadedRegistry {
  registry: Registry;
  source: RegistrySource;
  /** Directory that contains registry.json (source "local" only). */
  localDir?: string;
}

export interface LoadRegistryOptions {
  /** --local-templates directory. */
  localDir?: string;
  /** Do not write the registry cache (--dry-run). */
  noCacheWrite?: boolean;
}

// ── Cache ─────────────────────────────────────────────────────────────────────

interface RegistryCache {
  fetchedAt: number;
  ref:       string;
  registry:  unknown;
}

async function readCache(ref: string, requireFresh: boolean): Promise<Registry | null> {
  try {
    const cache = JSON.parse(await fs.readFile(registryCacheFile(), 'utf-8')) as Partial<RegistryCache>;
    if (cache.ref !== ref) return null;
    if (requireFresh && Date.now() - (cache.fetchedAt ?? 0) >= CACHE_TTL) return null;
    const parsed = RegistrySchema.safeParse(cache.registry);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function writeCache(ref: string, registry: Registry): Promise<void> {
  try {
    const file = registryCacheFile();
    await fs.mkdir(path.dirname(file), { recursive: true });
    const cache: RegistryCache = { fetchedAt: Date.now(), ref, registry };
    await fs.writeFile(file, JSON.stringify(cache, null, 2));
  } catch (error) {
    Logger.debug(`Could not write registry cache: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// ── Sources ───────────────────────────────────────────────────────────────────

async function fetchRegistry(ref: string): Promise<Registry | null> {
  try {
    const res = await fetch(registryUrl(ref), {
      signal:  AbortSignal.timeout(FETCH_TIMEOUT),
      headers: { 'User-Agent': 'create-fs-app' },
    });
    if (!res.ok) {
      Logger.debug(`Registry fetch: HTTP ${res.status}`);
      return null;
    }
    const parsed = RegistrySchema.safeParse(await res.json());
    if (!parsed.success) {
      Logger.debug(`Remote registry is not a valid v3 registry: ${parsed.error.message}`);
      return null;
    }
    return parsed.data;
  } catch (error) {
    Logger.debug(`Registry fetch failed: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

async function fileExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

/** Load registry.json from a --local-templates directory. Throws with a clear message. */
export async function loadLocalRegistry(dir: string): Promise<LoadedRegistry> {
  const root = path.resolve(dir);
  const candidates = [root, path.join(root, 'templates')];
  for (const candidate of candidates) {
    const file = path.join(candidate, 'registry.json');
    if (!(await fileExists(file))) continue;
    let data: unknown;
    try {
      data = JSON.parse(await fs.readFile(file, 'utf-8'));
    } catch (error) {
      throw new Error(`Could not read ${file}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    const parsed = RegistrySchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(`${file} is not a valid v3 registry:\n${parsed.error.message}`);
    }
    return { registry: parsed.data, source: 'local', localDir: candidate };
  }
  throw new CliError(`No registry.json in ${root}`, {
    reason: `Looked in ${root} and ${path.join(root, 'templates')}.`,
    fix: '--local-templates <dir that contains registry.json>',
  });
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function loadRegistry(options: LoadRegistryOptions = {}): Promise<LoadedRegistry> {
  if (options.localDir) return loadLocalRegistry(options.localDir);

  const ref = registryRef();

  const fresh = await readCache(ref, true);
  if (fresh) return { registry: fresh, source: 'cache' };

  const fetched = await fetchRegistry(ref);
  if (fetched) {
    if (!options.noCacheWrite) await writeCache(ref, fetched);
    return { registry: fetched, source: 'network' };
  }

  const stale = await readCache(ref, false);
  if (stale) return { registry: stale, source: 'stale-cache' };

  return { registry: FALLBACK_REGISTRY, source: 'fallback' };
}

export async function clearRegistryCache(): Promise<void> {
  await fs.rm(registryCacheFile(), { force: true });
}
