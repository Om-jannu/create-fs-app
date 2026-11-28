/**
 * Template Caching System
 *
 * Downloaded templates are kept in ~/.create-fs-app/cache/<key> for 24 h.
 * Older copies are re-downloaded; when that fails (offline), the stale copy
 * is used with a warning. Local templates are never cached.
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { randomUUID } from 'crypto';
import { Logger } from '../utils/logger.js';
import { CliError } from '../utils/cli-error.js';
import { TemplateMetadata } from './template-registry.js';
import { downloadTemplate } from './download.js';

export const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_VERSION = '1';
const CACHE_METADATA_FILE = 'cache-metadata.json';

interface CacheEntryMetadata {
  url: string;
  branch: string;
  subfolder?: string;
  cachedAt: string;
  lastUsed: string;
}

interface CacheMetadata {
  version: string;
  templates: Record<string, CacheEntryMetadata>;
}

export interface CacheEntry {
  key: string;
  path: string;
  cachedAt: Date;
  fresh: boolean;
}

/** Resolved lazily so HOME can change (tests). */
export function getCacheDir(): string {
  return path.join(os.homedir(), '.create-fs-app', 'cache');
}

async function getCacheMetadata(): Promise<CacheMetadata> {
  try {
    const content = await fs.readFile(path.join(getCacheDir(), CACHE_METADATA_FILE), 'utf-8');
    const parsed = JSON.parse(content) as Partial<CacheMetadata>;
    return { version: CACHE_VERSION, templates: parsed.templates ?? {} };
  } catch {
    return { version: CACHE_VERSION, templates: {} };
  }
}

async function saveCacheMetadata(metadata: CacheMetadata): Promise<void> {
  await fs.mkdir(getCacheDir(), { recursive: true });
  await fs.writeFile(path.join(getCacheDir(), CACHE_METADATA_FILE), JSON.stringify(metadata, null, 2));
}

function refOf(template: TemplateMetadata): string {
  return template.branch ?? 'HEAD';
}

/** Cache key = repo + ref + subfolder. */
export function getCacheKey(template: TemplateMetadata): string {
  if (!template.url) {
    throw new Error('Only remote templates can be cached');
  }
  const url = template.url.replace(/https?:\/\//, '').replace(/\.git$/, '');
  const subfolder = template.subfolder || '';
  return `${url}-${refOf(template)}-${subfolder}`.replace(/[^a-z0-9-]/gi, '_');
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

/** Look up the cached copy without writing anything. */
export async function getCacheEntry(template: TemplateMetadata): Promise<CacheEntry | null> {
  if (template.localPath || !template.url) return null;
  const key = getCacheKey(template);
  const cachePath = path.join(getCacheDir(), key);
  const meta = (await getCacheMetadata()).templates[key];
  if (!meta || !(await exists(cachePath))) return null;
  const cachedAt = new Date(meta.cachedAt);
  const age = Date.now() - cachedAt.getTime();
  return { key, path: cachePath, cachedAt, fresh: Number.isFinite(age) && age < CACHE_TTL };
}

async function touch(key: string): Promise<void> {
  const metadata = await getCacheMetadata();
  const entry = metadata.templates[key];
  if (entry) {
    entry.lastUsed = new Date().toISOString();
    await saveCacheMetadata(metadata);
  }
}

/** Download a template into the cache, replacing any previous copy. Returns the cache path. */
export async function cacheTemplate(template: TemplateMetadata): Promise<string> {
  if (!template.url) throw new Error('Only remote templates can be cached');

  const key = getCacheKey(template);
  const cacheDir = getCacheDir();
  const cachePath = path.join(cacheDir, key);
  const incoming = path.join(cacheDir, `.${key}.incoming-${randomUUID()}`);

  Logger.verbose(`Downloading template into cache: ${key}`);
  await downloadTemplate({ repoUrl: template.url, ref: refOf(template), subfolder: template.subfolder }, incoming);

  await fs.rm(cachePath, { recursive: true, force: true });
  await fs.rename(incoming, cachePath);

  const now = new Date().toISOString();
  const metadata = await getCacheMetadata();
  metadata.templates[key] = { url: template.url, branch: refOf(template), subfolder: template.subfolder, cachedAt: now, lastUsed: now };
  await saveCacheMetadata(metadata);
  return cachePath;
}

/**
 * Path of an up-to-date copy of `template`: the fresh cache, a new download,
 * or (when the download fails) the stale cache with a warning.
 */
export async function getTemplateFromCache(
  template: TemplateMetadata,
): Promise<{ path: string; from: 'cache' | 'download' | 'stale-cache' }> {
  const entry = await getCacheEntry(template);
  if (entry?.fresh) {
    Logger.verbose(`Using cached template (${entry.key})`);
    await touch(entry.key);
    return { path: entry.path, from: 'cache' };
  }

  try {
    return { path: await cacheTemplate(template), from: 'download' };
  } catch (error) {
    if (!entry) throw error;
    const reason = error instanceof CliError && error.reason
      ? error.reason
      : error instanceof Error ? error.message : String(error);
    Logger.warn(`Could not refresh the template (${reason}). Using the cached copy from ${entry.cachedAt.toLocaleString()}.`);
    await touch(entry.key);
    return { path: entry.path, from: 'stale-cache' };
  }
}

/**
 * Clear template cache
 */
export async function clearCache(): Promise<void> {
  try {
    await fs.rm(getCacheDir(), { recursive: true, force: true });
    Logger.success('Cache cleared successfully');
  } catch (error) {
    Logger.error('Failed to clear cache');
    throw error;
  }
}

async function getDirSize(dirPath: string): Promise<number> {
  let size = 0;
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return 0; // missing directory counts as empty
  }
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      size += await getDirSize(full);
    } else {
      size += (await fs.stat(full)).size;
    }
  }
  return size;
}

/**
 * Get cache statistics
 */
export async function getCacheStats(): Promise<{
  totalTemplates: number;
  cacheSize: string;
  templates: Array<{ key: string; url: string; cachedAt: string; lastUsed: string }>;
}> {
  const metadata = await getCacheMetadata();

  let totalSize = 0;
  for (const key of Object.keys(metadata.templates)) {
    totalSize += await getDirSize(path.join(getCacheDir(), key));
  }

  const cacheSizeMB = (totalSize / (1024 * 1024)).toFixed(2);

  return {
    totalTemplates: Object.keys(metadata.templates).length,
    cacheSize: `${cacheSizeMB} MB`,
    templates: Object.entries(metadata.templates).map(([key, data]) => ({
      key,
      url: data.url,
      cachedAt: data.cachedAt,
      lastUsed: data.lastUsed,
    })),
  };
}
