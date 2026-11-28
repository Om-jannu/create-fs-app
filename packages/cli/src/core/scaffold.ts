/**
 * Project Scaffolding
 *
 * planScaffold() resolves the template and where its files come from without
 * writing anything (also used by --dry-run); scaffoldProject() executes a plan
 * and removes the target directory again if copying or customizing fails.
 */

import path from 'path';
import fs from 'fs/promises';
import { ProjectConfig } from '../types/index.js';
import { TemplateMetadata, getOfficialTemplates, type RegisteredTemplate } from './template-registry.js';
import { findTemplate, suggestTemplates, describeStack, STACK_FIELDS, FIELD_LABELS } from './stack.js';
import { tarballUrl } from './download.js';
import { getCacheEntry } from './template-cache.js';
import {
  cloneTemplate,
  customizeTemplate,
  initializeGit,
  installDependencies,
  type TemplateKind,
} from './template-clone.js';

export type TemplateSource =
  | { type: 'local'; path: string }
  | { type: 'cache'; path: string; cachedAt: Date }
  | { type: 'download'; url: string; subfolder?: string; staleCache?: { path: string; cachedAt: Date } };

export interface ScaffoldPlan {
  config: ProjectConfig;
  targetDir: string;
  template: TemplateMetadata;
  /** Registry key, or the repository URL for --template-url. */
  templateLabel: string;
  kind: TemplateKind;
  source: TemplateSource;
  /** --no-cache: neither read nor write the template cache. */
  noCache: boolean;
}

export interface PlanOptions {
  /** Template to use (--template-url / --template); default: the official template for config.stack. */
  template?: TemplateMetadata;
  /** Kind of `template`; default "official". */
  kind?: TemplateKind;
  noCache?: boolean;
  /** Directory the project is created in; default process.cwd(). */
  cwd?: string;
}

export type ScaffoldStep = 'copy' | 'customize' | 'git' | 'install';

export interface ScaffoldHooks {
  /** Called before each step starts. */
  onStep?: (step: ScaffoldStep) => void;
}

/** Thrown when dependency installation fails; the project itself was created. */
export class InstallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InstallError';
  }
}

function isRegistered(template: TemplateMetadata): template is RegisteredTemplate {
  return 'key' in template && typeof (template as RegisteredTemplate).key === 'string';
}

async function resolveSource(template: TemplateMetadata, noCache: boolean): Promise<TemplateSource> {
  if (template.localPath) return { type: 'local', path: template.localPath };
  if (!template.url) throw new Error('Template has neither a local path nor a repository URL');

  const download = { type: 'download' as const, url: tarballUrl(template.url, template.branch ?? 'HEAD'), subfolder: template.subfolder };
  if (noCache) return download;

  const entry = await getCacheEntry(template);
  if (entry?.fresh) return { type: 'cache', path: entry.path, cachedAt: entry.cachedAt };
  if (entry) return { ...download, staleCache: { path: entry.path, cachedAt: entry.cachedAt } };
  return download;
}

/** Resolve template and source for `config`. Reads the cache index; writes nothing. */
export async function planScaffold(config: ProjectConfig, options: PlanOptions = {}): Promise<ScaffoldPlan> {
  const template = options.template
    ?? (config.stack ? findTemplate(getOfficialTemplates(), config.stack) : null);
  if (!template) {
    throw new TemplateNotFoundError(config);
  }

  const kind = options.kind ?? 'official';
  const noCache = options.noCache === true;
  const templateLabel = isRegistered(template)
    ? template.key
    : `${template.url ?? 'unknown'}${template.subfolder ? ` (${template.subfolder})` : ''}`;

  return {
    // A template without Docker files has nothing to keep
    config: template.supports.docker ? config : { ...config, docker: false },
    targetDir: path.join(options.cwd ?? process.cwd(), config.name),
    template,
    templateLabel,
    kind,
    source: await resolveSource(template, noCache),
    noCache,
  };
}

/**
 * Execute a plan. If copying or customizing fails, the target directory is
 * removed so a retry can use the same name. A failed install keeps the
 * project and throws InstallError.
 */
export async function scaffoldProject(plan: ScaffoldPlan, hooks: ScaffoldHooks = {}): Promise<void> {
  const { config, targetDir } = plan;
  await validateProjectDirectory(targetDir);

  try {
    hooks.onStep?.('copy');
    await cloneTemplate(plan.template, targetDir, { noCache: plan.noCache });
    hooks.onStep?.('customize');
    await customizeTemplate(targetDir, config, { kind: plan.kind });
  } catch (error) {
    await fs.rm(targetDir, { recursive: true, force: true });
    throw error;
  }

  if (config.git) {
    hooks.onStep?.('git');
    await initializeGit(targetDir, config);
  }

  if (config.install) {
    hooks.onStep?.('install');
    try {
      await installDependencies(targetDir, config.packageManager);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new InstallError(`${reason}\nThe project was created in ${targetDir}; run "${config.packageManager} install" there manually.`);
    }
  }
}

/**
 * Custom error for when a template doesn't exist
 */
export class TemplateNotFoundError extends Error {
  public suggestions: string[];

  constructor(config: ProjectConfig) {
    const lines = STACK_FIELDS.map(f => `   - ${FIELD_LABELS[f]}: ${config.stack?.[f] ?? '(not set)'}`);
    super(`Template not found for your configuration:\n${lines.join('\n')}\n\nThis combination doesn't have a template yet. Run "create-fs-app list" to see all templates.`);
    this.name = 'TemplateNotFoundError';
    this.suggestions = suggestTemplates(getOfficialTemplates(), config.stack ?? {})
      .map(t => `${t.key} (${describeStack(t.stack)})`);
  }
}

/**
 * Validate that a project directory doesn't already exist.
 * `nameOrPath` is resolved against the current directory.
 */
export async function validateProjectDirectory(nameOrPath: string): Promise<void> {
  const targetDir = path.resolve(nameOrPath);
  try {
    await fs.access(targetDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; // what we want
    throw error;
  }
  throw new Error(`Directory "${path.basename(targetDir)}" already exists. Please choose a different name or remove the existing directory.`);
}
