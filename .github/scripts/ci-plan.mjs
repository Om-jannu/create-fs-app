#!/usr/bin/env node
/**
 * Decides which jobs of .github/workflows/test.yml are worth running for a change.
 *
 * - A pull request runs only what its changed files can break.
 * - A push to master, the weekly schedule and a manual run always run everything.
 * - Changes to the scaffolding engine (packages/cli/src, the e2e scripts, lockfile, this workflow)
 *   run every template, because any template can break.
 * - Changes inside templates/templates/<key>/ run only those templates.
 * - Docs, assets and CHANGELOG changes run nothing heavy.
 *
 * Reads EVENT_NAME, BASE_SHA and HEAD_SHA (pull requests), writes the job outputs to $GITHUB_OUTPUT.
 * CI_PLAN_FILES (newline separated) replaces the git diff, for testing:
 *   EVENT_NAME=pull_request CI_PLAN_FILES=$'README.md' node .github/scripts/ci-plan.mjs
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const event = process.env.EVENT_NAME ?? 'push';
const registry = JSON.parse(fs.readFileSync('templates/registry.json', 'utf8'));
const all = Object.keys(registry.official);
const dockerAll = all.filter((key) => registry.official[key].supports?.docker);

let files = null; // null: run everything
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

const everything = files === null;
const touches = (pattern) => everything || files.some((file) => pattern.test(file));

const WORKFLOW = String.raw`\.github\/(workflows\/test\.yml|scripts\/)`;
const ROOT_CONFIG = String.raw`(pnpm-lock\.yaml|pnpm-workspace\.yaml|package\.json|turbo\.json)$`;

// Anything that changes how a template is scaffolded, installed, built or tested.
const engine = touches(new RegExp(String.raw`^(packages\/cli\/(src|scripts)\/|packages\/cli\/(package\.json|tsconfig[^/]*\.json)$|${ROOT_CONFIG}|${WORKFLOW})`));

const changedKeys = everything
  ? all
  : [...new Set(files.map((file) => /^templates\/templates\/([^/]+)\//.exec(file)?.[1]).filter(Boolean))].filter((key) => all.includes(key));

const plan = {
  // CLI lint, typecheck, unit tests on Node 20/22/24 (the unit tests scaffold from templates/)
  cli: touches(new RegExp(String.raw`^(packages\/cli\/|${ROOT_CONFIG}|templates\/|${WORKFLOW})`)),
  // Website build and the check of every command the site shows (it reads templates/)
  web: touches(new RegExp(String.raw`^(apps\/web\/|packages\/cli\/package\.json$|templates\/|${ROOT_CONFIG}|${WORKFLOW})`)),
  // Registry validation
  registry: touches(new RegExp(String.raw`^(templates\/|${WORKFLOW})`)),
  // pnpm, yarn, Windows and the Docker package-manager and --auth jobs
  heavy: engine || changedKeys.length > 0,
  templates: JSON.stringify(engine ? all : changedKeys),
  docker_templates: JSON.stringify(engine ? dockerAll : changedKeys.filter((key) => dockerAll.includes(key))),
};

const lines = Object.entries(plan).map(([key, value]) => `${key}=${value}`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
console.log(lines.join('\n'));

const reason = everything
  ? `${event === 'pull_request' ? 'changed files unknown' : event}: running everything`
  : engine
    ? 'the scaffolding engine, lockfile or this workflow changed: every template runs'
    : changedKeys.length
      ? `templates changed: ${changedKeys.join(', ')}`
      : 'no template or engine change';
if (process.env.GITHUB_STEP_SUMMARY) {
  const yes = (value) => (value ? 'yes' : 'skipped');
  fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      '## What this run tests',
      '',
      `${reason}${everything ? '' : ` (${files.length} changed file${files.length === 1 ? '' : 's'})`}`,
      '',
      '| Job | Runs |',
      '|---|---|',
      `| CLI lint, types, tests | ${yes(plan.cli)} |`,
      `| Website build | ${yes(plan.web)} |`,
      `| Registry validation | ${yes(plan.registry)} |`,
      `| Template e2e | ${JSON.parse(plan.templates).length} template(s) |`,
      `| Docker images | ${JSON.parse(plan.docker_templates).length} template(s) |`,
      `| pnpm, yarn, Windows, Docker pnpm/yarn/JWT | ${yes(plan.heavy)} |`,
      '',
    ].join('\n'),
  );
}
