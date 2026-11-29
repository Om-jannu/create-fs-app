/**
 * The "Next steps" lines the CLI prints after a scaffold without --install or
 * --auth, mirroring nextSteps() in packages/cli/src/cli/output.ts: cd,
 * install, one cp per env example file the template ships, docker compose
 * (only with Docker on and a compose file), then dev.
 *
 * Reads the template folders under templates/templates/<key>/ at build time,
 * so server components only. next.config.ts traces these files for the
 * routes that call it, so ISR regeneration finds them too.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { PackageManager } from './types';

const TEMPLATES_DIR = join(process.cwd(), '..', '..', 'templates', 'templates');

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
  const dir = join(TEMPLATES_DIR, opts.templateKey);
  // Fail the render rather than print steps for files that were not found.
  if (!existsSync(dir)) throw new Error(`Template folder not found: ${dir}`);
  const pm = opts.packageManager;
  const steps = [`cd ${opts.name}`, `${pm} install`];

  for (const app of ['backend', 'frontend']) {
    for (const [example, env] of ENV_EXAMPLES) {
      if (existsSync(join(dir, 'apps', app, example))) {
        steps.push(`cp apps/${app}/${example} apps/${app}/${env}`);
      }
    }
  }

  if (opts.docker && existsSync(join(dir, 'docker-compose.yml'))) {
    steps.push('docker compose up -d');
  }
  steps.push(`${pm} run dev`);
  return steps;
}
