/**
 * Configuration Presets System
 * Save and load favorite stack configurations
 */

import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { z } from 'zod';
import { ProjectOptionsSchema, type ProjectConfig, type ProjectOptions } from '../types/index.js';
import { Logger } from '../utils/logger.js';

/** Resolved lazily so HOME can change (tests). */
function presetsFile(): string {
  return path.join(os.homedir(), '.create-fs-app', 'presets', 'presets.json');
}

export interface Preset {
  name: string;
  description?: string;
  config: ProjectOptions; // project name excluded: it is project-specific
  createdAt: string;
  lastUsed?: string;
}

interface PresetsData {
  version: string;
  presets: Record<string, Preset>;
  /** Entries that failed to parse; written back unchanged so they are not lost. */
  invalid: Record<string, unknown>;
}

/**
 * v2 presets stored `{ monorepo, apps: { frontend: {...}, backend: {...} } }`.
 * Map them to the v3 shape; v2-only keys (styling, apiStyle, turbopack) are dropped.
 */
function migrateV2Config(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || !('apps' in raw)) return raw;
  const v2 = raw as {
    monorepo?: string; packageManager?: string; ci?: boolean;
    apps?: {
      frontend?: { framework?: string; eslint?: boolean; prettier?: boolean };
      backend?: { framework?: string; database?: string; orm?: string; auth?: string; docker?: boolean };
    };
  };
  const fe = v2.apps?.frontend ?? {};
  const be = v2.apps?.backend ?? {};
  const complete = v2.monorepo && fe.framework && be.framework && be.database && be.orm;
  return {
    stack: complete
      ? { monorepo: v2.monorepo, frontend: fe.framework, backend: be.framework, database: be.database, orm: be.orm }
      : undefined,
    packageManager: v2.packageManager,
    ci:             v2.ci,
    eslint:         fe.eslint,
    prettier:       fe.prettier,
    docker:         be.docker,
    auth:           be.auth,
  };
}

export const PresetConfigSchema = z.preprocess(migrateV2Config, ProjectOptionsSchema);

const StoredPresetSchema = z.object({
  name:        z.string(),
  description: z.string().optional(),
  config:      PresetConfigSchema,
  createdAt:   z.string(),
  lastUsed:    z.string().optional(),
});

/**
 * Load all presets. Presets that no longer parse are skipped with a warning.
 */
async function loadPresets(): Promise<PresetsData> {
  let raw: { version?: string; presets?: Record<string, unknown> };
  try {
    raw = JSON.parse(await fs.readFile(presetsFile(), 'utf-8'));
  } catch {
    return { version: '2', presets: {}, invalid: {} };
  }

  const presets: Record<string, Preset> = {};
  const invalid: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(raw.presets ?? {})) {
    const parsed = StoredPresetSchema.safeParse(value);
    if (parsed.success) {
      presets[name] = parsed.data;
    } else {
      invalid[name] = value;
      Logger.warn(`Ignoring preset "${name}": it does not match the current format`);
    }
  }
  return { version: '2', presets, invalid };
}

async function savePresets(data: PresetsData): Promise<void> {
  const file = presetsFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const out = { version: data.version, presets: { ...data.invalid, ...data.presets } };
  await fs.writeFile(file, JSON.stringify(out, null, 2));
}

/** Returns true if the name collides with a built-in preset (case-insensitive). */
export function isBuiltinPresetName(name: string): boolean {
  return Object.keys(BUILTIN_PRESETS).some(k => k.toLowerCase() === name.toLowerCase());
}

/** Returns true if a user-saved preset with this name already exists. */
export async function userPresetExists(name: string): Promise<boolean> {
  const data = await loadPresets();
  return name in data.presets;
}

export async function savePreset(
  name: string,
  config: ProjectConfig | ProjectOptions,
  description?: string
): Promise<void> {
  const data = await loadPresets();

  // Strip the project name (and anything else not part of a preset)
  const options = ProjectOptionsSchema.parse(config);

  // Preserve original createdAt when overwriting an existing preset
  const existingCreatedAt = data.presets[name]?.createdAt;

  data.presets[name] = {
    name,
    description,
    config: options,
    createdAt: existingCreatedAt ?? new Date().toISOString(),
  };

  await savePresets(data);
  Logger.success(`Preset "${name}" saved successfully`);
}

/**
 * Load a preset
 */
export async function loadPreset(name: string): Promise<Preset | null> {
  const data = await loadPresets();
  const preset = data.presets[name];

  if (preset) {
    // Update last used time
    preset.lastUsed = new Date().toISOString();
    await savePresets(data);
  }

  return preset ?? null;
}

/**
 * List all presets
 */
export async function listPresets(): Promise<Preset[]> {
  const data = await loadPresets();
  return Object.values(data.presets);
}

/**
 * Delete a preset
 */
export async function deletePreset(name: string): Promise<boolean> {
  const data = await loadPresets();

  if (data.presets[name] || name in data.invalid) {
    delete data.presets[name];
    delete data.invalid[name];
    await savePresets(data);
    Logger.success(`Preset "${name}" deleted successfully`);
    return true;
  }

  return false;
}

/**
 * Built-in presets
 */
export const BUILTIN_PRESETS: Record<string, Omit<Preset, 'createdAt'>> = {
  'saas-starter': {
    name: 'saas-starter',
    description: 'Modern SaaS application with Next.js, NestJS, PostgreSQL, and Prisma',
    config: ProjectOptionsSchema.parse({
      stack: { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' },
      packageManager: 'pnpm',
    }),
  },
  'ecommerce': {
    name: 'ecommerce',
    description: 'E-commerce platform with React, Express, and MongoDB',
    config: ProjectOptionsSchema.parse({
      stack: { monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'mongodb', orm: 'mongoose' },
      packageManager: 'npm',
    }),
  },
  'minimal': {
    name: 'minimal',
    description: 'Minimal setup with React, Express, PostgreSQL, and Prisma',
    config: ProjectOptionsSchema.parse({
      stack: { monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql', orm: 'prisma' },
      packageManager: 'npm',
      eslint: false,
      prettier: false,
      docker: false,
    }),
  },
};

/**
 * Get built-in preset
 */
export function getBuiltinPreset(name: string): Preset | null {
  const builtin = BUILTIN_PRESETS[name];
  if (!builtin) return null;

  return {
    ...builtin,
    createdAt: new Date().toISOString()
  };
}
