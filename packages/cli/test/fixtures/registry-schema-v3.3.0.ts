/**
 * The registry schema of create-fs-app v3.3.0, copied verbatim from
 * packages/cli/src/core/template-registry.ts (and StackSchema from src/types/index.ts) at that tag.
 * CLI 3.0 to 3.3 parse templates/registry.json with this schema; the frozen-registry test uses it to
 * prove they still can. Do not edit and do not import from src/: it must keep describing the OLD CLI.
 */
import { z } from 'zod';

export const StackSchema = z.object({
  monorepo: z.string().min(1),
  frontend: z.string().min(1),
  backend:  z.string().min(1),
  database: z.string().min(1),
  orm:      z.string().min(1),
});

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
    /** The backend waits for the database before it listens (NestJS + Mongoose). */
    blocksStart: z.boolean().optional(),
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
});

export const ContributedEntrySchema = RegistryEntrySchema.extend({
  contributor: ContributorSchema,
});

export const RegistrySchema = z.object({
  version:     z.literal(3),
  repoUrl:     z.string().url(),
  branch:      z.string().min(1),
  path:        z.string(),
  official:    z.record(z.string(), RegistryEntrySchema),
  contributed: z.record(z.string(), ContributedEntrySchema).default({}),
});

