/**
 * Terminal output for create: warnings, errors, the progress lines, the
 * --dry-run plan and the success screen with the next steps.
 */

import fs from 'fs';
import path from 'path';
import type { ProjectConfig } from '../types/index.js';
import { describeCustomizations, plannedFileChanges } from '../core/template-clone.js';
import type { ScaffoldPlan, ScaffoldStep, StepInfo } from '../core/scaffold.js';
import { CliError } from '../utils/cli-error.js';
import { Logger } from '../utils/logger.js';
import { detectTheme, type Theme } from '../utils/theme.js';
import { renderError } from './ui/errors.js';
import { renderLayerLog } from './ui/layer-log.js';
import { pad, wrapText } from './ui/text.js';

/** A user error: printed without a stack trace, exit 1. */
export class UsageError extends CliError {
  constructor(message: string, details?: { reason?: string; fix?: string }) {
    super(message, details);
    this.name = 'UsageError';
  }
}

export function warn(message: string): void {
  Logger.warn(message);
}

/** Print an error (what / why / Try; stack trace only with DEBUG=1) and exit 1. */
export function fail(error: unknown): never {
  const theme = detectTheme(process.stderr);
  console.error(renderError(error, theme));
  if (Logger.isDebug() && error instanceof Error && error.stack) console.error(theme.dim(error.stack));
  process.exit(1);
}

/** Align "label  value" rows. */
export function rows(entries: Array<[string, string]>): string[] {
  const width = Math.max(...entries.map(([label]) => label.length));
  return entries.map(([label, value]) => `${label.padEnd(width)}  ${value}`);
}

export function yesNo(value: boolean): string {
  return value ? 'yes' : 'no';
}

/** Extras that are on, e.g. "ESLint, Prettier, Docker, git init". */
export function describeExtras(config: Pick<ProjectConfig, 'eslint' | 'prettier' | 'docker' | 'ci' | 'git'> & { welcome?: boolean }): string {
  const on = [
    config.eslint && 'ESLint',
    config.prettier && 'Prettier',
    config.docker && 'Docker',
    config.welcome && 'welcome page',
    config.ci && 'GitHub Actions CI',
    config.git && 'git init',
  ].filter((v): v is string => Boolean(v));
  return on.length > 0 ? on.join(', ') : 'none';
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

// ── Progress ──────────────────────────────────────────────────────────────────

/** What a finished step did, e.g. "Template copied from local templates". */
export function stepText(step: ScaffoldStep, info: StepInfo, plan: ScaffoldPlan): string {
  switch (step) {
    case 'copy': {
      const { source } = plan;
      const cachedAt = source.type === 'cache'
        ? source.cachedAt
        : source.type === 'download' ? source.staleCache?.cachedAt : undefined;
      const date = cachedAt ? `cached ${cachedAt.toLocaleString()}` : '';
      switch (info.source) {
        case 'local':       return 'Template copied from local templates';
        case 'download':    return 'Template downloaded';
        case 'stale-cache': return `Template from cache (${['offline', date].filter(Boolean).join(', ')})`;
        default:            return date ? `Template from cache (${date})` : 'Template from cache';
      }
    }
    case 'customize': return 'Project customized';
    case 'git':       return 'Git repository initialized';
    case 'install':   return `Dependencies installed (${plan.config.packageManager})`;
  }
}

/** "✓ Project customized  0.2s" */
export function stepLine(step: ScaffoldStep, info: StepInfo, plan: ScaffoldPlan, theme: Theme): string {
  return `${theme.success(theme.glyphs.check)} ${stepText(step, info, plan)}  ${theme.dim(seconds(info.ms))}`;
}

// ── --dry-run ─────────────────────────────────────────────────────────────────

function listFiles(dir: string): string[] | null {
  try {
    return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter(e => e.isFile())
      .map(e => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
  } catch {
    return null;
  }
}

/** Join `items` with `sep` into lines that fit `width` after `indent`. */
function joinLines(items: string[], sep: string, width: number, indent: string): string[] {
  const lines: string[] = [];
  let line = '';
  for (const item of items) {
    const candidate = line ? `${line}${sep}${item}` : item;
    if (line && indent.length + [...candidate].length > width) {
      lines.push(indent + line);
      line = item;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(indent + line);
  return lines;
}

/** Root files, then apps/<app>/ and packages/<pkg>/ (other top-level dirs as <dir>/) with file counts. */
function layoutLines(files: string[], theme: Theme, width: number): string[] {
  const rootFiles = files.filter(f => !f.includes('/')).sort((a, b) => a.localeCompare(b));
  const dirs = new Map<string, number>();
  for (const file of files) {
    const parts = file.split('/');
    if (parts.length === 1) continue;
    const depth = (parts[0] === 'apps' || parts[0] === 'packages') && parts.length > 2 ? 2 : 1;
    const dir = `${parts.slice(0, depth).join('/')}/`;
    dirs.set(dir, (dirs.get(dir) ?? 0) + 1);
  }
  const rank = (dir: string) => (dir.startsWith('apps/') ? 0 : dir.startsWith('packages/') ? 1 : 2);
  const sorted = [...dirs.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  const dirWidth = Math.max(0, ...sorted.map(([dir]) => dir.length));
  const countWidth = Math.max(0, ...sorted.map(([, n]) => String(n).length));
  return [
    ...joinLines(rootFiles, ` ${theme.glyphs.dot} `, width, '  '),
    ...sorted.map(([dir, n]) => `  ${pad(dir, dirWidth)}  ${theme.dim(`${String(n).padStart(countWidth)} ${n === 1 ? 'file' : 'files'}`)}`),
  ];
}

function sourceDir(plan: ScaffoldPlan): string | undefined {
  return plan.source.type === 'local' || plan.source.type === 'cache' ? plan.source.path : undefined;
}

/** The --dry-run screen. Reads the source directory (local or cache) but writes nothing. */
export function renderDryRun(plan: ScaffoldPlan, theme: Theme, width = 80): string {
  const { config, template } = plan;
  const { added, removed } = plannedFileChanges(config, plan.kind, template);
  const out: string[] = [
    `${theme.bold('Dry run')}  ${plan.templateLabel} ${theme.dim(`(${plan.kind})`)}`,
    '',
    renderLayerLog({
      title: config.name, template, packageManager: config.packageManager, docker: config.docker, auth: config.auth,
    }, theme, width),
    '',
    `${theme.bold('Would create')}  ${config.name}/`,
  ];

  const dir = sourceDir(plan);
  const files = dir ? listFiles(dir) : null;
  if (files) {
    const removedSet = new Set(removed);
    const planned = [...new Set([...files.filter(f => !removedSet.has(f)), ...added])];
    out.push(...layoutLines(planned, theme, width));
  } else {
    const layers = template.layers;
    const layerPaths = layers
      ? [layers.frontend.path, layers.packages?.path, layers.backend.path]
      : template.stack ? ['apps/frontend', 'apps/backend'] : [];
    for (const p of layerPaths) {
      if (p) out.push(`  ${p.includes('*') ? p : `${p}/`}`);
    }
    for (const file of added) out.push(`  ${file}`);
    if (plan.source.type === 'download') {
      const from = `${template.url ?? plan.source.url}${template.subfolder ? ` (${template.subfolder})` : ''}`;
      out.push(...wrapText(`template files: downloaded from ${from}`, width - 4).map((l, i) => theme.dim(`${i ? '    ' : '  '}${l}`)));
      if (plan.source.staleCache) {
        out.push(theme.dim(`  offline fallback: cached copy from ${plan.source.staleCache.cachedAt.toLocaleString()}`));
      }
    }
  }

  out.push('', theme.bold('Customizations'));
  for (const action of describeCustomizations(config, plan.kind, template)) {
    out.push(...wrapText(action, width - 4).map((l, i) => `${i ? '    ' : '  - '}${l}`));
  }

  const install = config.install
    ? `yes (${config.packageManager} install)`
    : `no (run ${config.packageManager} install yourself)`;
  out.push('', ...rows([['Git init', yesNo(config.git)], ['Install', install]]), '', 'Nothing was written.');
  return out.join('\n');
}

export function printDryRun(plan: ScaffoldPlan, theme: Theme = detectTheme(process.stdout)): void {
  console.log();
  console.log(renderDryRun(plan, theme));
}

// ── Success ───────────────────────────────────────────────────────────────────

/** Commands to run after scaffolding, in order ("# ..." lines are comments). */
export function nextSteps(plan: ScaffoldPlan, arrow = '→'): string[] {
  const { config, targetDir } = plan;
  const pm = config.packageManager;
  const steps = [`cd ${config.name}`];
  if (!config.install) steps.push(`${pm} install`);

  for (const app of ['backend', 'frontend']) {
    for (const [example, env] of [['.env.example', '.env'], ['.env.local.example', '.env.local']]) {
      if (fs.existsSync(path.join(targetDir, 'apps', app, example))) {
        steps.push(`cp apps/${app}/${example} apps/${app}/${env}`);
      }
    }
  }

  if (config.auth === 'jwt') {
    steps.push(
      '# set JWT_SECRET (openssl rand -hex 32) and AUTH_USER_EMAIL',
      '#   in apps/backend/.env',
      `cd apps/backend && ${pm} run auth:hash-password -- '<password>' && cd ../..`,
      `# ${arrow} paste the output into AUTH_USER_PASSWORD_HASH`,
    );
  }
  if (config.docker && fs.existsSync(path.join(targetDir, 'docker-compose.yml'))) {
    steps.push('docker compose up -d');
  }
  steps.push(`${pm} run dev`);
  return steps;
}

/** "✓ demo is ready  3.2s", the layer log and the next steps. */
export function renderSuccess(plan: ScaffoldPlan, totalMs: number, theme: Theme, width = 80): string {
  const { config } = plan;
  return [
    `${theme.success(`${theme.glyphs.check} ${config.name} is ready`)}  ${theme.dim(seconds(totalMs))}`,
    '',
    renderLayerLog({
      title: config.name, template: plan.template, packageManager: config.packageManager, docker: config.docker, auth: config.auth,
    }, theme, width),
    '',
    theme.bold('Next steps'),
    ...nextSteps(plan, theme.glyphs.arrow).map(step => `  ${step.startsWith('#') ? theme.dim(step) : step}`),
  ].join('\n');
}
