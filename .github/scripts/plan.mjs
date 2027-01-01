/**
 * The decision logic of ci-plan.mjs as pure functions (unit tests: plan.test.mjs).
 * The rules are documented at the top of ci-plan.mjs.
 */
import { pairwise } from './pairwise.mjs';

/** A pull request that touches one part runs every stack with that part when there are at most this many. */
export const PR_STACK_LIMIT = 16;

/** Single stacks for the jobs that test the package managers and JWT in Docker (checked against the registry). */
export const SINGLE_STACKS = {
  pnpm: 'turborepo-nextjs-nestjs-postgresql-prisma',
  yarn: 'turborepo-react-express-postgresql-prisma',
  dockerPm: 'turborepo-nextjs-nestjs-postgresql-prisma',
  // one per backend, so every backend's JWT part runs inside its Docker image
  dockerAuth: [
    'turborepo-react-express-postgresql-prisma',
    'turborepo-react-nestjs-mongodb-mongoose',
    'turborepo-vue-fastify-postgresql-drizzle',
    'turborepo-nextjs-hono-mongodb-mongoose',
  ],
};

/** Stacks of a registry (registry.v4.json) with the part of every slot they are composed of. */
export function stacksOf(registry) {
  return Object.entries(registry.official)
    .filter(([, entry]) => entry.source === 'parts')
    .map(([key, entry]) => ({
      key,
      parts: {
        frontend: entry.stack.frontend,
        backend: entry.stack.backend,
        data: `${entry.stack.database}-${entry.stack.orm}`,
      },
      docker: entry.supports?.docker === true,
    }));
}

const WORKFLOW = String.raw`\.github\/(workflows\/test\.yml|scripts\/)`;
const ROOT_CONFIG = String.raw`(pnpm-lock\.yaml|pnpm-workspace\.yaml|package\.json|turbo\.json)$`;
// Anything that changes how every stack is scaffolded, installed, built or tested.
const WIDE = new RegExp(
  String.raw`^(packages\/cli\/(src|scripts)\/|packages\/cli\/(package\.json|tsconfig[^/]*\.json)$|${ROOT_CONFIG}|${WORKFLOW}|templates\/parts\/(base|auth)\/|templates\/parts\/[^/]+$|templates\/registry(\.v4)?\.json$)`,
);
const PART = /^templates\/parts\/(frontend|backend|data)\/([^/]+)\//;

/**
 * Stacks to test for a change.
 * @param {ReturnType<typeof stacksOf>} stacks candidates (pass the Docker-capable ones for the Docker job)
 * @param {{ full: boolean, wide: boolean, parts: { slot: string, name: string }[] }} change
 */
export function selectStacks(stacks, change) {
  if (change.full) return stacks;
  if (change.wide) return pairwise(stacks);
  const touched = stacks.filter((stack) => change.parts.some(({ slot, name }) => stack.parts[slot] === name));
  return touched.length > PR_STACK_LIMIT ? pairwise(touched) : touched;
}

/** What a list of changed files means. `files: null` means unknown or "everything" (push, schedule, manual run). */
export function classify(files, stacks) {
  if (files === null) return { full: true, wide: true, parts: [], reason: 'everything runs' };
  const parts = new Map();
  let wide = false;
  for (const file of files) {
    const part = PART.exec(file);
    if (part) parts.set(`${part[1]}/${part[2]}`, { slot: part[1], name: part[2] });
    else if (WIDE.test(file)) wide = true;
  }
  // A part folder that no stack uses (registry not regenerated yet): test the general set.
  for (const [id, { slot, name }] of parts) {
    if (!stacks.some((stack) => stack.parts[slot] === name)) {
      wide = true;
      parts.delete(id);
    }
  }
  return { full: false, wide, parts: [...parts.values()] };
}

/**
 * @param {{ event: string, files: string[] | null, registry: object }} input
 * `files` is only used for pull requests; null there means the diff is unknown.
 */
export function plan({ event, files, registry }) {
  const stacks = stacksOf(registry);
  const keys = new Set(stacks.map((stack) => stack.key));
  const single = [SINGLE_STACKS.pnpm, SINGLE_STACKS.yarn, SINGLE_STACKS.dockerPm, ...SINGLE_STACKS.dockerAuth];
  for (const key of single) if (!keys.has(key)) throw new Error(`ci-plan: SINGLE_STACKS names ${key}, which is not in the registry`);
  const change = classify(event === 'pull_request' ? files : null, stacks);
  const e2e = selectStacks(stacks, change);
  const docker = selectStacks(stacks.filter((stack) => stack.docker), change);
  const touches = (pattern) => change.full || files.some((file) => pattern.test(file));
  const outputs = {
    // CLI lint, typecheck, unit tests on Node 22/24 (the unit tests scaffold from templates/)
    cli: touches(new RegExp(String.raw`^(packages\/cli\/|${ROOT_CONFIG}|templates\/|${WORKFLOW})`)),
    // Website build and the check of every command the site shows (it reads templates/)
    web: touches(new RegExp(String.raw`^(apps\/web\/|packages\/cli\/package\.json$|templates\/|${ROOT_CONFIG}|${WORKFLOW})`)),
    // Registry validation, generated registry check, generated README and AGENTS.md check, planner tests
    // (the README check also runs on engine changes: packages/cli/src and scripts decide what is generated)
    registry: touches(new RegExp(String.raw`^(templates\/|packages\/cli\/(src|scripts)\/|${WORKFLOW})`)),
    // pnpm, yarn, Windows and the Docker package-manager and --auth jobs
    heavy: change.full || change.wide || e2e.length > 0,
    templates: e2e.map((stack) => stack.key),
    docker_templates: docker.map((stack) => stack.key),
  };
  outputs.pnpm_template = SINGLE_STACKS.pnpm;
  outputs.yarn_template = SINGLE_STACKS.yarn;
  outputs.docker_pm_template = SINGLE_STACKS.dockerPm;
  outputs.docker_auth_templates = outputs.heavy ? SINGLE_STACKS.dockerAuth : [];
  const reason = change.full
    ? `${event === 'pull_request' ? 'changed files unknown' : event}: running everything`
    : change.wide
      ? 'the scaffolding engine, the base or auth part, the registry, lockfile or this workflow changed: pairwise set over all stacks'
      : change.parts.length
        ? `parts changed: ${change.parts.map(({ slot, name }) => `${slot}/${name}`).join(', ')}`
        : 'no part or engine change';
  return { outputs, reason, change, counts: { stacks: stacks.length, e2e: e2e.length, docker: docker.length } };
}
