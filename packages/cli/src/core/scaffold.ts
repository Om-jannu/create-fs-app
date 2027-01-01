/**
 * Project Scaffolding
 *
 * planScaffold() resolves the template and where its files come from without
 * writing anything (also used by --dry-run); scaffoldProject() executes a plan
 * and removes the target directory again if copying or customizing fails.
 */

import path from 'path';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import { ProjectConfig } from '../types/index.js';
import { TemplateMetadata, getOfficialTemplates, type RegisteredTemplate } from './template-registry.js';
import { withAuth } from './auth/support.js';
import { findTemplate, suggestTemplates, describeStack } from './stack.js';
import { tarballUrl } from './download.js';
import { getCacheEntry } from './template-cache.js';
import {
  cloneTemplate,
  customizeTemplate,
  initializeGit,
  installDependencies,
  type CloneSource,
  type TemplateKind,
} from './template-clone.js';
import { CliError } from '../utils/cli-error.js';
import { supportsWelcome } from './welcome.js';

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

export interface StepInfo {
  /** Duration of the step in milliseconds. */
  ms: number;
  /** For the copy step: where the template files came from. */
  source?: CloneSource;
}

export interface ScaffoldHooks {
  /** Called before each step starts. */
  onStep?: (step: ScaffoldStep) => void;
  /** Called after each step finished. */
  onStepDone?: (step: ScaffoldStep, info: StepInfo) => void;
}

/** Thrown when dependency installation fails; the project itself was created. */
export class InstallError extends CliError {
  constructor(details: { reason?: string; fix?: string }) {
    super('Dependency install failed', details);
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
  const found = options.template
    ?? (config.stack ? findTemplate(getOfficialTemplates(), config.stack) : null);
  if (!found) {
    throw new TemplateNotFoundError(config);
  }

  const kind = options.kind ?? 'official';
  // The auth part is chosen here once: cloneTemplate composes it and customizeTemplate renders the README from it
  const template = kind === 'custom' ? found : withAuth(found, config);
  const noCache = options.noCache === true;
  const templateLabel = isRegistered(template)
    ? template.key
    : `${template.url ?? 'unknown'}${template.subfolder ? ` (${template.subfolder})` : ''}`;

  return {
    // A template without Docker files has nothing to keep; one without welcome data keeps its start page
    config: { ...config, docker: config.docker && template.supports.docker, welcome: config.welcome && supportsWelcome(template) },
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

  let started = 0;
  const start = (step: ScaffoldStep) => {
    hooks.onStep?.(step);
    started = performance.now();
  };
  const done = (step: ScaffoldStep, source?: CloneSource) => {
    hooks.onStepDone?.(step, { ms: performance.now() - started, ...(source ? { source } : {}) });
  };

  try {
    start('copy');
    const source = await cloneTemplate(plan.template, targetDir, { noCache: plan.noCache });
    done('copy', source);
    start('customize');
    await customizeTemplate(targetDir, config, { kind: plan.kind, template: plan.template });
    done('customize');
  } catch (error) {
    await fs.rm(targetDir, { recursive: true, force: true });
    throw error;
  }

  if (config.git) {
    start('git');
    await initializeGit(targetDir, config);
    done('git');
  }

  if (config.install) {
    start('install');
    try {
      await installDependencies(targetDir, config.packageManager);
    } catch (error) {
      const reason = (error instanceof Error ? error.message : String(error)).replace(/^Failed to install dependencies: /, '');
      throw new InstallError({
        reason: `${reason}\nThe project was created in ${targetDir}.`,
        fix: `cd ${config.name} && ${config.packageManager} install`,
      });
    }
    done('install');
  }
}

/**
 * Custom error for when a template doesn't exist
 */
export class TemplateNotFoundError extends CliError {
  public suggestions: string[];

  constructor(config: ProjectConfig) {
    const suggestions = suggestTemplates(getOfficialTemplates(), config.stack ?? {}).map(t => t.key);
    super(`No template for ${config.stack ? describeStack(config.stack) : 'this configuration'}`, {
      reason: suggestions.length > 0 ? ['Closest:', ...suggestions.map(key => `  ${key}`)].join('\n') : undefined,
      fix: 'create-fs-app list',
    });
    this.name = 'TemplateNotFoundError';
    this.suggestions = suggestions;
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
  const name = path.basename(targetDir);
  let n = 2;
  while (existsSync(path.join(path.dirname(targetDir), `${name}-${n}`))) n++;
  throw new CliError(`Directory "${name}" already exists`, {
    reason: 'create-fs-app only writes into a new directory.',
    fix: `create-fs-app ${name}-${n}`,
  });
}
