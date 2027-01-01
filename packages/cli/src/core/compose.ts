/**
 * Parts composition.
 *
 * A project is one part per slot (base, frontend, backend, data, optional auth).
 * Parts live in <partsDir>/<slot>/<name>/:
 *
 *   part.json            manifest (PartManifestSchema)
 *   files/**             copied into the project
 *   variants/<slot>=<name>/**
 *                        copied only when the part chosen for <slot> is <name>
 *                        (glue between two parts, e.g. data/postgresql-prisma
 *                        with variants/backend=nest.js/)
 *   variants/capability=<c>/**
 *                        copied only when some chosen part lists <c> in its
 *                        manifest "capabilities" (e.g. every Dockerfile needs "docker")
 *   compose.service.yml  a docker-compose service (2-space indented, under "services:")
 *   compose.volumes.yml  named volumes (2-space indented, under "volumes:")
 *   readme/<NN>-*.md     README sections, ordered by file name across all parts. A variants/<...>/
 *                        folder may have its own readme/ folder (sections used only when that
 *                        variant applies, e.g. the Docker section under variants/capability=docker);
 *                        it is not copied into the project. A section named *.cont.md continues
 *                        the previous section (joined by one newline, for table rows, list items
 *                        and the rest of a paragraph); any other section is a new block.
 *   agents/<NN>-*.md     AGENTS.md sections, joined exactly like the readme/ sections (same
 *                        variants/<...>/agents/ folders, same *.cont.md rule). AGENTS.md is written
 *                        only when some part has agent sections.
 *
 * Merge rules (a path two parts both provide):
 *   package.json, turbo.json   deep merge; arrays are unioned; dependency maps are
 *                              sorted; two different scalars are an error
 *   .gitignore, .dockerignore, .env.example   lines are appended, duplicates dropped
 *   anything else              an error, unless the later part lists the path in
 *                              part.json "overrides"
 *
 * "catalog:" as a dependency version resolves to <partsDir>/catalog.json.
 */
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { z } from 'zod';

export const PART_SLOTS = ['base', 'frontend', 'backend', 'data', 'auth'] as const;
export type PartSlot = (typeof PART_SLOTS)[number];
export type PartSelection = Partial<Record<PartSlot, string>> & { base: string };

export const PartManifestSchema = z.object({
  name: z.string().min(1),
  slot: z.enum(PART_SLOTS),
  description: z.string().optional(),
  /** Paths (project-relative, POSIX) this part may replace from an earlier part. */
  overrides: z.array(z.string()).default([]),
  /** What this part offers to the others (a database with a compose service offers "docker"). */
  capabilities: z.array(z.string()).default([]),
  /** Slots whose chosen part must be one of these names. */
  requires: z.record(z.string(), z.array(z.string())).default({}),
  /**
   * Facts for the registry entries (names, notes, feature lines, welcome data). Read by
   * templates/scripts/build-registry.mjs; composing ignores it.
   */
  registry: z.record(z.string(), z.unknown()).optional(),
});
export type PartManifest = z.infer<typeof PartManifestSchema>;

export class ComposeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ComposeError';
  }
}

interface Contribution {
  /** "<slot>/<name>", for messages. */
  from: string;
  absolute: string;
  overrides: Set<string>;
}

const JSON_MERGE = new Set(['package.json', 'turbo.json']);
const LINE_MERGE = new Set(['.gitignore', '.dockerignore', '.env.example']);
const DEPENDENCY_KEYS = new Set(['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies', 'overrides', 'resolutions']);

/** Section folders a part may have: each is joined into one project file. */
const SECTION_FILES = [['readme', 'README.md'], ['agents', 'AGENTS.md']] as const;
const toPosix = (p: string): string => p.split(path.sep).join('/');

async function walk(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

export async function readManifest(partDir: string): Promise<PartManifest> {
  const file = path.join(partDir, 'part.json');
  let raw: unknown;
  try {
    raw = JSON.parse(await fs.readFile(file, 'utf-8'));
  } catch (error) {
    throw new ComposeError(`Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = PartManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ComposeError(`Invalid ${file}: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  return parsed.data;
}

export async function readCatalog(partsDir: string): Promise<Record<string, string>> {
  const file = path.join(partsDir, 'catalog.json');
  if (!existsSync(file)) return {};
  return JSON.parse(await fs.readFile(file, 'utf-8')) as Record<string, string>;
}

/** Slots in composition order with the chosen part name. */
function chosen(selection: PartSelection): [PartSlot, string][] {
  return PART_SLOTS.flatMap(slot => (selection[slot] ? [[slot, selection[slot]!] as [PartSlot, string]] : []));
}

// ── JSON merge ────────────────────────────────────────────────────────────────

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
const isObject = (v: Json | undefined): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v);

function sortKeys(obj: { [key: string]: Json }): { [key: string]: Json } {
  return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
}

export function mergeJson(base: Json, extra: Json, where: string): Json {
  if (isObject(base) && isObject(extra)) {
    const out: { [key: string]: Json } = { ...base };
    for (const [key, value] of Object.entries(extra)) {
      out[key] = key in out ? mergeJson(out[key]!, value, `${where}.${key}`) : value;
    }
    const last = where.split('.').pop() ?? '';
    return DEPENDENCY_KEYS.has(last) ? sortKeys(out) : out;
  }
  if (Array.isArray(base) && Array.isArray(extra)) {
    const seen = new Set(base.map(v => JSON.stringify(v)));
    return [...base, ...extra.filter(v => !seen.has(JSON.stringify(v)))];
  }
  if (JSON.stringify(base) === JSON.stringify(extra)) return base;
  throw new ComposeError(`Two parts set ${where} to different values (${JSON.stringify(base)} and ${JSON.stringify(extra)})`);
}

function resolveCatalog(value: Json, catalog: Record<string, string>, where: string): Json {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((v, i) => resolveCatalog(v, catalog, `${where}[${i}]`));
  if (isObject(value)) {
    const out: { [key: string]: Json } = {};
    for (const [key, v] of Object.entries(value)) {
      const inDependencies = DEPENDENCY_KEYS.has(where.split('.').pop() ?? '');
      if (inDependencies && v === 'catalog:') {
        const version = catalog[key];
        if (!version) throw new ComposeError(`${where}.${key} is "catalog:" but catalog.json has no "${key}"`);
        out[key] = version;
      } else {
        out[key] = resolveCatalog(v, catalog, `${where}.${key}`);
      }
    }
    return out;
  }
  return value;
}

// ── Compose ───────────────────────────────────────────────────────────────────

export interface ComposeResult {
  /** Project-relative POSIX paths written. */
  files: string[];
  /** The parts used, in order, as "<slot>/<name>". */
  parts: string[];
}

/** Compose `selection` from `partsDir` into the (new or empty) `targetDir`. */
export async function composeProject(partsDir: string, selection: PartSelection, targetDir: string): Promise<ComposeResult> {
  const catalog = await readCatalog(partsDir);
  const order = chosen(selection);
  const capabilities = new Set<string>();
  for (const [slot, name] of order) {
    const partDir = path.join(partsDir, slot, name);
    if (existsSync(path.join(partDir, 'part.json'))) {
      for (const c of (await readManifest(partDir)).capabilities) capabilities.add(c);
    }
  }
  const contributions = new Map<string, Contribution[]>();
  const sections: Record<string, { name: string; file: string }[]> = Object.fromEntries(SECTION_FILES.map(([dir]) => [dir, []]));
  const services: string[] = [];
  const volumes: string[] = [];

  for (const [slot, name] of order) {
    const partDir = path.join(partsDir, slot, name);
    if (!existsSync(path.join(partDir, 'part.json'))) {
      throw new ComposeError(`No part "${name}" for ${slot} (${path.join(slot, name)}/part.json is missing)`);
    }
    const manifest = await readManifest(partDir);
    if (manifest.slot !== slot || manifest.name !== name) {
      throw new ComposeError(`${path.join(slot, name)}/part.json says ${manifest.slot}/${manifest.name}`);
    }
    for (const [needSlot, allowed] of Object.entries(manifest.requires)) {
      const have = selection[needSlot as PartSlot];
      if (!have || !allowed.includes(have)) {
        throw new ComposeError(`${slot}/${name} needs ${needSlot} to be ${allowed.join(' or ')} (got ${have ?? 'none'})`);
      }
    }
    const overrides = new Set(manifest.overrides);
    const roots = [path.join(partDir, 'files')];
    for (const [otherSlot, otherName] of order) {
      if (otherSlot !== slot) roots.push(path.join(partDir, 'variants', `${otherSlot}=${otherName}`));
    }
    for (const capability of [...capabilities].sort()) roots.push(path.join(partDir, 'variants', `capability=${capability}`));
    for (const [index, root] of roots.entries()) {
      const isVariant = index > 0; // roots[0] is files/
      if (isVariant) {
        for (const [dir] of SECTION_FILES) {
          for (const file of await walk(path.join(root, dir))) sections[dir]!.push({ name: path.basename(file), file });
        }
      }
      for (const file of await walk(root)) {
        const rel = toPosix(path.relative(root, file));
        if (isVariant && SECTION_FILES.some(([dir]) => rel.startsWith(`${dir}/`))) continue; // README/AGENTS.md sections, not project files
        const list = contributions.get(rel) ?? [];
        list.push({ from: `${slot}/${name}`, absolute: file, overrides });
        contributions.set(rel, list);
      }
    }
    for (const [dir] of SECTION_FILES) {
      for (const file of await walk(path.join(partDir, dir))) sections[dir]!.push({ name: path.basename(file), file });
    }
    const service = path.join(partDir, 'compose.service.yml');
    if (existsSync(service)) services.push((await fs.readFile(service, 'utf-8')).replace(/\s+$/, ''));
    const vols = path.join(partDir, 'compose.volumes.yml');
    if (existsSync(vols)) volumes.push((await fs.readFile(vols, 'utf-8')).replace(/\s+$/, ''));
  }

  const written: string[] = [];
  const write = async (rel: string, content: string | Buffer): Promise<void> => {
    const dest = path.join(targetDir, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, content);
    written.push(rel);
  };

  for (const [rel, list] of [...contributions].sort(([a], [b]) => a.localeCompare(b))) {
    const base = path.posix.basename(rel);
    if (list.length === 1) {
      const only = list[0]!;
      if (JSON_MERGE.has(base)) {
        const json = JSON.parse(await fs.readFile(only.absolute, 'utf-8')) as Json;
        await write(rel, JSON.stringify(resolveCatalog(json, catalog, rel), null, 2) + '\n');
      } else {
        await write(rel, await fs.readFile(only.absolute));
      }
      continue;
    }
    if (JSON_MERGE.has(base)) {
      let merged: Json | undefined;
      for (const c of list) {
        const json = resolveCatalog(JSON.parse(await fs.readFile(c.absolute, 'utf-8')) as Json, catalog, `${rel}(${c.from})`);
        try {
          merged = merged === undefined ? json : mergeJson(merged, json, rel);
        } catch (error) {
          throw new ComposeError(`${error instanceof Error ? error.message : String(error)} (in ${c.from})`);
        }
      }
      await write(rel, JSON.stringify(merged, null, 2) + '\n');
    } else if (LINE_MERGE.has(base)) {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const c of list) {
        for (const line of (await fs.readFile(c.absolute, 'utf-8')).replace(/\s+$/, '').split('\n')) {
          // comments and blank lines are kept in order; real entries are de-duplicated
          const key = line.trim();
          if (key === '' || key.startsWith('#') || !seen.has(key)) out.push(line);
          if (key !== '' && !key.startsWith('#')) seen.add(key);
        }
        out.push('');
      }
      await write(rel, out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n');
    } else {
      const last = list[list.length - 1]!;
      if (!last.overrides.has(rel)) {
        throw new ComposeError(`${list.map(c => c.from).join(' and ')} both provide ${rel}; the later part must list it in "overrides"`);
      }
      await write(rel, await fs.readFile(last.absolute));
    }
  }

  if (services.length > 0) {
    const volumeBlock = volumes.length > 0 ? `volumes:\n${volumes.join('\n')}\n` : '';
    await write('docker-compose.yml', `services:\n${services.join('\n')}\n${volumeBlock}`);
  }

  for (const [dir, target] of SECTION_FILES) {
    const found = sections[dir]!;
    if (found.length === 0) continue;
    const ordered = found.sort((a, b) => a.name.localeCompare(b.name));
    let text = '';
    for (const [i, section] of ordered.entries()) {
      const body = (await fs.readFile(section.file, 'utf-8')).replace(/\s+$/, '');
      text += i === 0 ? body : (section.name.endsWith('.cont.md') ? '\n' : '\n\n') + body;
    }
    await write(target, text + '\n');
  }
  return { files: written.sort(), parts: order.map(([slot, name]) => `${slot}/${name}`) };
}
