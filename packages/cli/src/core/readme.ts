/**
 * README.md and AGENTS.md of a project composed from parts.
 *
 * compose.ts joins the README sections of the chosen parts (readme/<NN>-*.md). The sections are
 * written once, in npm-neutral form, with these markers. renderReadme() resolves them for the
 * chosen package manager, the toggles and the stack:
 *
 *   {{run <app> <script>}}    the package manager's command for a script of apps/<app>:
 *                               npm  -> npm run <script> --workspace <name>-<app>
 *                               pnpm -> pnpm --filter <name>-<app> run <script>
 *                               yarn -> yarn workspace <name>-<app> run <script>
 *                             (for the root package write "{{PACKAGE_MANAGER}} run <script>")
 *   {{ENV_COPY}}              the `cp` commands for the .env files the project ships
 *   {{STACK_TABLE}}           the Stack table, filled from the registry layers (versions) and the
 *                             root package.json (Turborepo)
 *   {{STACK_SUMMARY}}         "Next.js · NestJS · PostgreSQL · Prisma", from the registry layers
 *   <!-- if docker -->        lines kept only when the project has Docker (docker-compose.yml and
 *   <!-- if not docker -->    --docker on); also `eslint` and `prettier` (the --no-eslint and
 *   <!-- end -->              --no-prettier toggles). Markers sit on their own line; no nesting.
 *
 *   {{LOCKFILE}}              the chosen package manager's lockfile (package-lock.json, pnpm-lock.yaml, yarn.lock)
 *
 * AGENTS.md is composed from the parts' agents/ sections (compose.ts) and resolved with the same
 * markers; `welcome` is a fourth condition for it (the <cfa-welcome> start page is in the project).
 * {{PROJECT_NAME}} and {{PACKAGE_MANAGER}} are replaced by customizeTemplate like in every file.
 */
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import type { ProjectConfig } from '../types/index.js';
import type { TemplateLayer, TemplateMetadata } from './template-registry.js';

export type ReadmeFlag = 'docker' | 'eslint' | 'prettier' | 'welcome';
const FLAGS: readonly string[] = ['docker', 'eslint', 'prettier', 'welcome'] satisfies ReadmeFlag[];
const LOCKFILES: Record<ProjectConfig['packageManager'], string> = {
  npm: 'package-lock.json', pnpm: 'pnpm-lock.yaml', yarn: 'yarn.lock',
};

export interface ReadmeContext {
  name: string;
  packageManager: ProjectConfig['packageManager'];
  /** `welcome` is only set for AGENTS.md; absent means false. */
  flags: Record<Exclude<ReadmeFlag, 'welcome'>, boolean> & { welcome?: boolean };
  /** Markdown table for {{STACK_TABLE}}. */
  stackTable: string;
  /** Text for {{STACK_SUMMARY}}. */
  stackSummary: string;
  /** Lines for {{ENV_COPY}}. */
  envCopy: string[];
}

export class ReadmeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReadmeError';
  }
}

/** The package manager's command that runs `script` in the package of apps/<app>. */
export function workspaceRun(pm: ProjectConfig['packageManager'], name: string, app: string, script: string): string {
  const pkg = `${name}-${app}`;
  switch (pm) {
    case 'pnpm': return `pnpm --filter ${pkg} run ${script}`;
    case 'yarn': return `yarn workspace ${pkg} run ${script}`;
    default:     return `npm run ${script} --workspace ${pkg}`;
  }
}

/** `cp` commands for the env example files of apps/backend and apps/frontend that exist. */
export function envCopyCommands(targetDir: string): string[] {
  const steps: string[] = [];
  for (const app of ['backend', 'frontend']) {
    for (const [example, env] of [['.env.example', '.env'], ['.env.local.example', '.env.local']] as const) {
      if (existsSync(path.join(targetDir, 'apps', app, example))) steps.push(`cp apps/${app}/${example} apps/${app}/${env}`);
    }
  }
  return steps;
}

function layerLabel(layer: TemplateLayer | undefined): string | undefined {
  if (!layer?.name) return undefined;
  return [layer.name, layer.version].filter(Boolean).join(' ');
}

function table(rows: [string, string][]): string {
  const all: [string, string][] = [['Layer', 'Technology'], ...rows];
  const w0 = Math.max(...all.map(([a]) => a.length));
  const w1 = Math.max(...all.map(([, b]) => b.length));
  const line = ([a, b]: [string, string]) => `| ${a.padEnd(w0)} | ${b.padEnd(w1)} |`;
  return [line(all[0]!), `|${'-'.repeat(w0 + 2)}|${'-'.repeat(w1 + 2)}|`, ...all.slice(1).map(line)].join('\n');
}

/** The Stack table: Turborepo version from the root package.json, the rest from the registry layers. */
export function buildStackTable(template: TemplateMetadata, turboVersion: string | undefined, docker: boolean): string {
  const layers = template.layers;
  const rows: [string, string][] = [['Monorepo', turboVersion ? `Turborepo ${turboVersion}` : 'Turborepo']];
  const withNotes = (layer: TemplateLayer | undefined) => {
    const label = layerLabel(layer);
    return label ? [label, ...(layer?.notes ?? [])].join(' · ') : undefined;
  };
  const frontend = withNotes(layers?.frontend);
  const backend = withNotes(layers?.backend);
  const orm = layerLabel(layers?.orm);
  if (frontend) rows.push(['Frontend', frontend]);
  if (backend) rows.push(['Backend', backend]);
  if (orm) rows.push(['ORM', orm]);
  const database = layers?.database;
  const dbLabel = layerLabel(database);
  if (dbLabel) {
    const notes = [...(database?.notes ?? [])];
    if (docker && template.supports.docker) notes.push('Docker Compose');
    rows.push(['Database', notes.length > 0 ? `${dbLabel} (${notes.join(', ')})` : dbLabel]);
  }
  rows.push(['Language', 'TypeScript (strict)']);
  return table(rows);
}

/** "Next.js · NestJS · PostgreSQL · Prisma" */
export function buildStackSummary(template: TemplateMetadata): string {
  const layers = template.layers;
  return [layers?.frontend, layers?.backend, layers?.database, layers?.orm]
    .flatMap(layer => (layer?.name ? [layer.name] : []))
    .join(' · ');
}

const CONDITIONAL = /^<!-- if (not )?(\S+) -->\n([\s\S]*?)^<!-- end -->\n?/gm;

/** Apply the markers of the module comment to README text. Pure. */
export function renderReadmeText(text: string, ctx: ReadmeContext): string {
  let out = text.replace(CONDITIONAL, (_match, not: string | undefined, flag: string, body: string) => {
    if (!FLAGS.includes(flag)) throw new ReadmeError(`Unknown README condition "${flag}"`);
    const on = ctx.flags[flag as ReadmeFlag] ?? false;
    return (not ? !on : on) ? body : '';
  });
  out = out
    .replace(/\{\{run (frontend|backend) ([^\s}]+)\}\}/g, (_m, app: string, script: string) => workspaceRun(ctx.packageManager, ctx.name, app, script))
    .replace(/\{\{LOCKFILE\}\}/g, () => LOCKFILES[ctx.packageManager])
    .replace(/\{\{ENV_COPY\}\}/g, () => ctx.envCopy.join('\n'))
    .replace(/\{\{STACK_TABLE\}\}/g, () => ctx.stackTable)
    .replace(/\{\{STACK_SUMMARY\}\}/g, () => ctx.stackSummary);
  const left = out.match(/<!-- (?:if|end)\b[^>]*-->/);
  if (left) throw new ReadmeError(`Unbalanced README marker ${left[0]}`);
  return out.replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
}

async function turboMajor(targetDir: string): Promise<string | undefined> {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(targetDir, 'package.json'), 'utf-8')) as { devDependencies?: Record<string, string> };
    return pkg.devDependencies?.turbo?.match(/\d+/)?.[0];
  } catch {
    return undefined;
  }
}

async function buildContext(targetDir: string, config: ProjectConfig, template: TemplateMetadata): Promise<ReadmeContext> {
  const docker = config.docker && existsSync(path.join(targetDir, 'docker-compose.yml'));
  return {
    name: config.name,
    packageManager: config.packageManager,
    flags: {
      docker, eslint: config.eslint, prettier: config.prettier,
      welcome: existsSync(path.join(targetDir, 'apps', 'frontend', 'src', 'cfa-welcome', 'cfa-welcome.js')),
    },
    stackTable: buildStackTable(template, await turboMajor(targetDir), docker),
    stackSummary: buildStackSummary(template),
    envCopy: envCopyCommands(targetDir),
  };
}
/** Resolve the markers in targetDir/<file> (does nothing without one). */
async function renderFile(file: string, targetDir: string, config: ProjectConfig, template: TemplateMetadata): Promise<void> {
  const fullPath = path.join(targetDir, file);
  let text: string;
  try {
    text = await fs.readFile(fullPath, 'utf-8');
  } catch {
    return;
  }
  await fs.writeFile(fullPath, renderReadmeText(text, await buildContext(targetDir, config, template)));
}
/** Resolve the markers in targetDir/README.md (does nothing without one). */
export const renderReadme = (targetDir: string, config: ProjectConfig, template: TemplateMetadata): Promise<void> =>
  renderFile('README.md', targetDir, config, template);
/** Resolve the markers in targetDir/AGENTS.md (does nothing without one). Run after the welcome page is applied. */
export const renderAgents = (targetDir: string, config: ProjectConfig, template: TemplateMetadata): Promise<void> =>
  renderFile('AGENTS.md', targetDir, config, template);
