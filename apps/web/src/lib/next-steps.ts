/**
 * The "Next steps" lines the CLI prints after a scaffold without --install or
 * --auth, mirroring nextSteps() in packages/cli/src/cli/output.ts: cd,
 * install, one cp per env example file the template ships, docker compose
 * (only with Docker on and a compose file), then dev.
 *
 * Every official stack is composed from the parts in templates/parts/, so the
 * env examples and the compose file are read from the parts the stack is made
 * of (base, frontend, backend, data part `<database>-<orm>`) at build time:
 * server components only. next.config.ts traces these files for the routes
 * that call it, so ISR regeneration finds them too.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { PackageManager } from './types';

import { getTemplates } from './registry';

const PARTS_DIR = join(process.cwd(), '..', '..', 'templates', 'parts');

const ENV_EXAMPLES: Array<[example: string, env: string]> = [
  ['.env.example', '.env'],
  ['.env.local.example', '.env.local'],
];

export interface NextStepsOptions {
  name: string;
  templateKey: string;
  packageManager: PackageManager;
  /** Docker kept (the CLI default for templates that support it). */
  docker: boolean;
}

export function nextSteps(opts: NextStepsOptions): string[] {
  const template = getTemplates().find((t) => t.key === opts.templateKey);
  if (!template) throw new Error(`Unknown template key: ${opts.templateKey}`);
  const { frontend, backend, database, orm } = template.stack;
  const partDirs = [
    join(PARTS_DIR, 'base', 'turborepo'),
    join(PARTS_DIR, 'frontend', frontend),
    join(PARTS_DIR, 'backend', backend),
    join(PARTS_DIR, 'data', `${database}-${orm}`),
  ];
  // Fail the render rather than print steps for files that were not found.
  for (const dir of partDirs) {
    if (!existsSync(dir)) throw new Error(`Part folder not found: ${dir}`);
  }
  const pm = opts.packageManager;
  const steps = [`cd ${opts.name}`, `${pm} install`];
  for (const app of ['backend', 'frontend']) {
    for (const [example, env] of ENV_EXAMPLES) {
      if (partDirs.some((dir) => existsSync(join(dir, 'files', 'apps', app, example)))) {
        steps.push(`cp apps/${app}/${example} apps/${app}/${env}`);
      }
    }
  }
  // The data part ships the compose service; compose.ts writes docker-compose.yml from it.
  if (opts.docker && existsSync(join(partDirs[3], 'compose.service.yml'))) {
    steps.push('docker compose up -d');
  }
  steps.push(`${pm} run dev`);
  return steps;
}
