/**
 * Terminal output helpers (picocolors): warnings, errors, the config summary,
 * the --dry-run plan and the next steps after a scaffold.
 */

import fs from 'fs';
import path from 'path';
import pc from 'picocolors';
import type { ProjectConfig } from '../types/index.js';
import { describeStack } from '../core/stack.js';
import { describeCustomizations } from '../core/template-clone.js';
import { TemplateNotFoundError, type ScaffoldPlan } from '../core/scaffold.js';
import { Logger } from '../utils/logger.js';

/** A user error: printed without a stack trace, exit 1. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export function warn(message: string): void {
  Logger.warn(message);
}

/** Print an error (stack trace only with DEBUG=1) and exit 1. */
export function fail(error: unknown): never {
  if (error instanceof TemplateNotFoundError) {
    console.error(pc.red(error.message));
    if (error.suggestions.length > 0) {
      console.error(pc.cyan('\nSimilar templates:'));
      error.suggestions.forEach((s, i) => console.error(pc.cyan(`  ${i + 1}. ${s}`)));
    }
  } else {
    console.error(pc.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
    if (Logger.isDebug() && error instanceof Error && error.stack) console.error(pc.dim(error.stack));
  }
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
export function describeExtras(config: Pick<ProjectConfig, 'eslint' | 'prettier' | 'docker' | 'ci' | 'git'>): string {
  const on = [
    config.eslint && 'ESLint',
    config.prettier && 'Prettier',
    config.docker && 'Docker',
    config.ci && 'GitHub Actions CI',
    config.git && 'git init',
  ].filter((v): v is string => Boolean(v));
  return on.length > 0 ? on.join(', ') : 'none';
}

function countFiles(dir: string): number {
  try {
    return fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).length;
  } catch {
    return 0;
  }
}

function describeSource(plan: ScaffoldPlan): string {
  const { source } = plan;
  switch (source.type) {
    case 'local':
      return `local copy of ${source.path} (${countFiles(source.path)} files)`;
    case 'cache':
      return `cached copy ${source.path} (cached ${source.cachedAt.toLocaleString()}, ${countFiles(source.path)} files)`;
    case 'download': {
      const folder = source.subfolder ? ` → ${source.subfolder}` : '';
      const stale = source.staleCache
        ? `\n${' '.repeat(18)}(offline fallback: cached copy from ${source.staleCache.cachedAt.toLocaleString()})`
        : '';
      return `download ${source.url}${folder}${stale}`;
    }
  }
}

/** --dry-run output. Reads the source directory (file count) but writes nothing. */
export function printDryRun(plan: ScaffoldPlan): void {
  const { config } = plan;
  const actions = describeCustomizations(config, plan.kind);
  const install = config.install
    ? `yes (${config.packageManager} install)`
    : `no (run ${config.packageManager} install yourself)`;

  console.log();
  console.log(pc.bold('Dry run: nothing was written.'));
  console.log();
  for (const line of rows([
    ['Target directory', plan.targetDir],
    ['Template', `${plan.templateLabel} (${plan.kind})`],
    ['Stack', config.stack ? describeStack(config.stack) : 'custom'],
    ['Source', describeSource(plan)],
    ['Git init', yesNo(config.git)],
    ['Install', install],
  ])) {
    console.log(`  ${line}`);
  }
  console.log();
  console.log(pc.bold('  Customizations'));
  for (const action of actions) console.log(`    - ${action}`);
  console.log();
}

/** Commands to run after scaffolding, in order. */
export function nextSteps(plan: ScaffoldPlan): string[] {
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
    steps.push('set JWT_SECRET and AUTH_USER_* in apps/backend/.env (see README "Authentication")');
  }
  if (config.docker && fs.existsSync(path.join(targetDir, 'docker-compose.yml'))) {
    steps.push('docker compose up -d');
  }
  steps.push(`${pm} run dev`);
  return steps;
}
