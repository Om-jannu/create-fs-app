/**
 * Shapes of templates/registry.json (v3) and of the values the site derives
 * from it. Types only: scripts/verify-commands.mjs runs the lib modules with
 * Node's type stripping, so nothing here may emit runtime code.
 */

export type StackField = 'monorepo' | 'frontend' | 'backend' | 'database' | 'orm';

export interface Stack {
  monorepo: string;
  frontend: string;
  backend: string;
  database: string;
  orm: string;
}

export type PartialStack = Partial<Stack>;

export type LayerKey = 'frontend' | 'packages' | 'backend' | 'orm' | 'database';

export interface TemplateLayer {
  path?: string;
  name?: string;
  package?: string;
  version?: string;
  port?: number;
  notes?: string[];
}

export type TemplateLayers = Partial<Record<LayerKey, TemplateLayer>>;

export interface TemplateSupports {
  eslint: boolean;
  prettier: boolean;
  docker: boolean;
  turbopack?: boolean;
}

export interface RegistryEntry {
  id: string;
  description: string;
  features: string[];
  stack: Stack;
  supports: TemplateSupports;
  /** Auth strategies the template supports, e.g. ["jwt"]. */
  auth?: string[];
  node?: string;
  layers?: TemplateLayers;
}

export interface Registry {
  version: number;
  repoUrl: string;
  branch: string;
  path: string;
  official: Record<string, RegistryEntry>;
  contributed: Record<string, unknown>;
}

/** A registry entry with its key (the template folder name). */
export interface Template extends RegistryEntry {
  key: string;
}

/** One row of the layer log, as the CLI prints it (packages/cli/src/cli/ui/layer-log.ts). */
export interface LayerRow {
  layer: LayerKey;
  path: string;
  /** Layer name and major version, e.g. "Next.js 16"; "" for packages. */
  name: string;
  /** ":<port>" or "". */
  port: string;
  notes: string[];
}

export type AuthStrategy = 'none' | 'jwt';

export type PackageManager = 'npm' | 'pnpm' | 'yarn';

export interface CommandOptions {
  name: string;
  stack: Pick<Stack, 'frontend' | 'backend' | 'database' | 'orm'>;
  /** The template's supports.docker; --no-docker is only emitted when true. */
  supportsDocker: boolean;
  /** The template's auth list includes jwt; --auth jwt is only emitted when true. */
  supportsAuth?: boolean;
  auth?: AuthStrategy;
  packageManager?: PackageManager;
  eslint?: boolean;
  prettier?: boolean;
  docker?: boolean;
  ci?: boolean;
  git?: boolean;
  install?: boolean;
  dryRun?: boolean;
}

export interface BuiltCommand {
  /** CLI arguments after `npx create-fs-app@latest`. */
  args: string[];
  /** The whole command on one line (what Copy writes). */
  text: string;
  /** Display lines: the command and name, then one line per flag with its value. */
  lines: string[];
}
