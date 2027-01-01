#!/usr/bin/env node
/**
 * Decides which jobs of .github/workflows/test.yml are worth running for a change, and which
 * of the 48 stacks of templates/registry.v4.json they test. Logic: plan.mjs, pairwise.mjs.
 *
 * Rules
 * - Push to master, the weekly schedule and a manual run: everything. All 48 stacks run the
 *   e2e (Node 22 and 24, plain and JWT) and every stack with Docker runs the Docker job.
 * - A pull request runs only what its changed files can break, and never more than a bounded set:
 *   - templates/parts/<frontend|backend|data>/<name>/**: the stacks that include that part
 *     (12 to 16 of the 48). When several parts changed and more than 16 stacks include one of
 *     them, a pairwise set restricted to those stacks runs instead.
 *   - the engine (packages/cli/src and scripts, package.json and tsconfig of the CLI, root
 *     config, lockfile, this workflow and planner), templates/parts/base/**, templates/parts/auth/**,
 *     other files directly in templates/parts/, registry.json / registry.v4.json: a pairwise
 *     set over all stacks (every pair of parts from two different slots, about 16 stacks;
 *     about 12 of them with Docker), not all 48.
 *   - docs, assets, CHANGELOG, templates/scripts, contributed template folders (templates/templates/**): no e2e. The
 *     cheap jobs (CLI unit tests, website, registry validation) still run when they read the changed files.
 * - The pnpm, yarn, Windows, Docker package-manager and Docker JWT jobs run when any stack runs.
 *   Their stacks are fixed in plan.mjs (SINGLE_STACKS) and come out as job outputs.
 *
 * Reads EVENT_NAME, BASE_SHA and HEAD_SHA (pull requests), writes the job outputs to $GITHUB_OUTPUT
 * (lists as JSON). CI_PLAN_FILES (newline separated) replaces the git diff, for testing:
 *   EVENT_NAME=pull_request CI_PLAN_FILES=$'README.md' node .github/scripts/ci-plan.mjs
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { plan } from './plan.mjs';

const event = process.env.EVENT_NAME ?? 'push';
const registry = JSON.parse(fs.readFileSync('templates/registry.v4.json', 'utf8'));
let files = null; // null: unknown, run everything
if (event === 'pull_request') {
  if (process.env.CI_PLAN_FILES !== undefined) {
    files = process.env.CI_PLAN_FILES.split('\n').filter(Boolean);
  } else {
    try {
      const { BASE_SHA, HEAD_SHA } = process.env;
      files = execFileSync('git', ['diff', '--name-only', `${BASE_SHA}...${HEAD_SHA}`], { encoding: 'utf8' }).split('\n').filter(Boolean);
    } catch (error) {
      console.error(`git diff failed (${error.message.split('\n')[0]}), running everything`);
    }
  }
}
const { outputs, reason, change, counts } = plan({ event, files, registry });
const lines = Object.entries(outputs).map(([key, value]) => `${key}=${typeof value === 'boolean' || typeof value === 'string' ? value : JSON.stringify(value)}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) {
  const yes = (value) => (value ? 'yes' : 'skipped');
  const nodeRuns = outputs.templates.length * 2;
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      '## What this run tests',
      '',
      `${reason}${change.full ? '' : ` (${files.length} changed file${files.length === 1 ? '' : 's'})`}`,
      '',
      '| Job | Runs |',
      '|---|---|',
      `| CLI lint, types, tests | ${yes(outputs.cli)} |`,
      `| Website build | ${yes(outputs.web)} |`,
      `| Registry validation | ${yes(outputs.registry)} |`,
      `| Template e2e | ${outputs.templates.length} of ${counts.stacks} stacks, Node 22 and 24 (${nodeRuns} jobs) |`,
      `| Docker images | ${outputs.docker_templates.length} stack(s) |`,
      `| pnpm, yarn, Windows, Docker pnpm/yarn/JWT | ${yes(outputs.heavy)} |`,
      '',
      ...(outputs.templates.length ? ['<details><summary>Stacks</summary>', '', ...outputs.templates.map((key) => `- ${key}`), '', '</details>', ''] : []),
    ].join('\n'),
  );
}
