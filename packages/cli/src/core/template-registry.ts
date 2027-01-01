/**
 * Template Registry (format v4; v3 files parse too)
 *
 * The registry lives in templates/registry.v4.json of the create-fs-app repo (generated from
 * the parts by templates/scripts/build-registry.mjs). templates/registry.json is the frozen
 * v3 file that CLI 3.0 to 3.3 read.
 * Every entry carries a `stack` object; the CLI matches on it (see stack.ts),
 * never by parsing template keys.
 *
 *   Official    — maintained by the repo owner; used by the wizard, --yes and
 *                 the stack flags.
 *   Contributed — community variants; only reachable via --template <uuid>.
 *
 * Entry `subfolder` is relative to the registry's `path` (the directory that
 * holds registry.json inside the repo) and defaults to `templates/<key>`.
 */

import { readFileSync } from 'fs';
import path from 'path';
import { z } from 'zod';
import { StackSchema, type Stack } from '../types/index.js';
import type { PartSelection } from './compose.js';

// ── Schema ────────────────────────────────────────────────────────────────────

export const SupportsSchema = z.object({
  eslint:    z.boolean(),
  prettier:  z.boolean(),
  docker:    z.boolean(),
  turbopack: z.boolean(),
});

export const ContributorSchema = z.object({
  /** GitHub username, e.g. "johndoe" */
  github:  z.string().min(1),
  /** GitHub profile URL */
  url:     z.string().min(1),
  /** Repo the template was contributed from (informational) */
  repoUrl: z.string().min(1),
});

/** One row of the layer log: where a layer lives and what it runs. */
export const LayerSchema = z.object({
  path:    z.string().min(1).optional(),
  name:    z.string().min(1).optional(),
  package: z.string().min(1).optional(),
  version: z.string().min(1).optional(),
  port:    z.number().int().positive().optional(),
  notes:   z.array(z.string().min(1)).optional(),
});

export const LayersSchema = z.object({
  frontend: LayerSchema,
  packages: LayerSchema.optional(),
  backend:  LayerSchema,
  orm:      LayerSchema,
  database: LayerSchema,
});

/** What the welcome page (core/welcome.ts) shows beyond the layers; checked against the files by validate-registry. */
export const WelcomeSchema = z.object({
  health:     z.string().min(1),
  /** Route the page calls to see whether the backend reaches the database. */
  probe:      z.string().min(1),
  /** API docs path (NestJS Swagger), null when the backend has none. */
  docs:       z.string().min(1).nullable(),
  routesFile: z.string().min(1),
  routes:     z.array(z.tuple([z.string().min(1), z.string().min(1)])),
  schema:     z.string().min(1),
  /** Backend script that creates the tables on first run, null when the backend does it itself. */
  setup:      z.string().min(1).nullable(),
  database: z.object({
    service:     z.string().min(1).optional(),
    env:         z.string().min(1),
    file:        z.string().min(1).optional(),
  }),
});

export const RegistryEntrySchema = z.object({
  id:          z.string().optional(),
  description: z.string().min(1),
  features:    z.array(z.string()),
  stack:       StackSchema,
  supports:    SupportsSchema,
  subfolder:   z.string().min(1).optional(),
  /** The template's root package.json engines.node (required for official entries by validate-registry). */
  node:        z.string().min(1).optional(),
  /** Layer data for the layer log (required for official entries by validate-registry). */
  layers:      LayersSchema.optional(),
  /** Welcome page data (required for official entries by validate-registry). */
  welcome:     WelcomeSchema.optional(),
  /**
   * Where the project's files come from. "folder" (default): the whole template folder
   * templates/<key>/. "parts": composed from templates/parts/ (core/compose.ts) using
   * stack.frontend, stack.backend and stack.database + stack.orm.
   */
  source:      z.enum(['folder', 'parts']).default('folder'),
  /**
   * Auth strategies the parts engine can add to this stack (templates/parts/auth/<name>).
   * validate-registry checks it against the auth part's requires.backend.
   */
  auth:        z.array(z.enum(['jwt'])).default([]),
});

export const ContributedEntrySchema = RegistryEntrySchema.extend({
  contributor: ContributorSchema,
});

export const RegistrySchema = z.object({
  // 4 is the current file (registry.v4.json); 3 is the frozen file old CLIs read.
  version:     z.union([z.literal(3), z.literal(4)]),
  repoUrl:     z.string().url(),
  branch:      z.string().min(1),
  path:        z.string(),
  official:    z.record(z.string(), RegistryEntrySchema),
  contributed: z.record(z.string(), ContributedEntrySchema).default({}),
});

export type Registry = z.infer<typeof RegistrySchema>;
export type TemplateSupports = z.infer<typeof SupportsSchema>;
export type ContributorMetadata = z.infer<typeof ContributorSchema>;
export type TemplateLayer = z.infer<typeof LayerSchema>;
export type TemplateLayers = z.infer<typeof LayersSchema>;
export type TemplateWelcome = z.infer<typeof WelcomeSchema>;

/** Registry bundled with the CLI (v4, synced from templates/registry.v4.json at build time). */
// Read as a file: a JSON module import prints an ExperimentalWarning on Node < 22.12.
// tsconfig "include" lists src/**/*.json so tsc copies it to dist/core/.
export const FALLBACK_REGISTRY: Registry = RegistrySchema.parse(
  JSON.parse(readFileSync(new URL('./registry.fallback.json', import.meta.url), 'utf-8')),
);

// ── Runtime model ─────────────────────────────────────────────────────────────

export interface TemplateMetadata {
  /** UUID v4 — stable identity. */
  id?: string;
  /** Present only on contributed templates. */
  contributor?: ContributorMetadata;
  /** GitHub repo URL (remote templates). */
  url?: string;
  /** Branch, tag or commit to download ("HEAD" = default branch). */
  branch?: string;
  /** Path of the template inside the repo (remote templates). */
  subfolder?: string;
  /** Directory to copy from (--local-templates). */
  localPath?: string;
  description: string;
  features: string[];
  supports: TemplateSupports;
  /** Undefined for custom (--template-url) templates. */
  stack?: Stack;
  /** Node.js range from the template's engines.node. */
  node?: string;
  /** Layer data from the registry; absent for custom and some contributed templates. */
  layers?: TemplateLayers;
  /** Welcome page data from the registry; without it the project keeps the template's start page. */
  welcome?: TemplateWelcome;
  /**
   * Set for templates composed from parts. `localPath` / `subfolder` then point at the
   * parts folder (shared by every stack), not at a template folder.
   */
  parts?: PartSelection;
  /** Auth strategies available for this template (registry `auth`). */
  auth?: Array<'jwt'>;
}

/** The part chosen for each slot by a stack (frontend, backend, and database + ORM). */
export function partsOf(stack: Stack): PartSelection {
  return { base: stack.monorepo, frontend: stack.frontend, backend: stack.backend, data: `${stack.database}-${stack.orm}` };
}

/** A template from the registry: always has a key and a stack. */
export interface RegisteredTemplate extends TemplateMetadata {
  key: string;
  stack: Stack;
  kind: 'official' | 'contributed';
}

export interface TemplateMatch {
  key: string;
  metadata: RegisteredTemplate;
}

export interface ActiveRegistryOptions {
  /** Directory that contains registry.json; templates are copied from here. */
  localDir?: string;
}

/** CFA_TEMPLATES_REF overrides the branch for both the registry and the tarball. */
export function templatesRefOverride(): string | undefined {
  return process.env.CFA_TEMPLATES_REF?.trim() || undefined;
}

export function toTemplates(
  registry: Registry,
  options: ActiveRegistryOptions = {},
): { official: RegisteredTemplate[]; contributed: RegisteredTemplate[] } {
  const branch = templatesRefOverride() ?? registry.branch;

  function convert(
    key: string,
    entry: z.infer<typeof RegistryEntrySchema> & { contributor?: ContributorMetadata },
    kind: RegisteredTemplate['kind'],
  ): RegisteredTemplate {
    const composed = entry.source === 'parts';
    const relative = composed ? 'parts' : (entry.subfolder ?? `templates/${key}`);
    const base: RegisteredTemplate = {
      key,
      kind,
      id:          entry.id,
      contributor: entry.contributor,
      description: entry.description,
      features:    entry.features,
      supports:    entry.supports,
      stack:       entry.stack,
      node:        entry.node,
      layers:      entry.layers,
      welcome:     entry.welcome,
      parts:       composed ? partsOf(entry.stack) : undefined,
      auth:        entry.auth,
    };
    if (options.localDir) {
      return { ...base, localPath: path.join(options.localDir, relative) };
    }
    return {
      ...base,
      url:       registry.repoUrl,
      branch,
      subfolder: path.posix.join(registry.path, relative),
    };
  }

  return {
    official:    Object.entries(registry.official).map(([k, e]) => convert(k, e, 'official')),
    contributed: Object.entries(registry.contributed).map(([k, e]) => convert(k, e, 'contributed')),
  };
}

// ── Active registry ───────────────────────────────────────────────────────────

let active = toTemplates(FALLBACK_REGISTRY);

/** Replace the active registry (remote, cached, local or fallback data). */
export function setActiveRegistry(registry: Registry, options: ActiveRegistryOptions = {}): void {
  active = toTemplates(registry, options);
}

export function getOfficialTemplates(): RegisteredTemplate[] {
  return active.official;
}

export function getContributedTemplates(): RegisteredTemplate[] {
  return active.contributed;
}

export function listOfficialTemplates(): TemplateMatch[] {
  return active.official.map(metadata => ({ key: metadata.key, metadata }));
}

export function listContributedTemplates(): TemplateMatch[] {
  return active.contributed.map(metadata => ({ key: metadata.key, metadata }));
}

// ── Custom template (--template-url) ──────────────────────────────────────────

export function createCustomTemplate(
  url: string,
  branch: string = 'HEAD',
  subfolder?: string,
): TemplateMetadata {
  return {
    url, branch, subfolder,
    description: 'Custom template from URL',
    features: ['Custom'],
    supports: { eslint: true, prettier: true, docker: true, turbopack: false },
  };
}
