import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { pairwise, uncoveredPairs } from './pairwise.mjs';
import { plan, PR_STACK_LIMIT, SINGLE_STACKS, stacksOf } from './plan.mjs';

const registry = JSON.parse(fs.readFileSync(new URL('../../templates/registry.v4.json', import.meta.url), 'utf8'));
const stacks = stacksOf(registry);
const pr = (...files) => plan({ event: 'pull_request', files, registry });
const partsOfKeys = (keys) => keys.map((key) => stacks.find((stack) => stack.key === key));

test('push, schedule and manual runs test all 48 stacks and every Docker stack', () => {
  for (const event of ['push', 'schedule', 'workflow_dispatch']) {
    const { outputs } = plan({ event, files: null, registry });
    assert.equal(outputs.templates.length, 48);
    assert.equal(outputs.docker_templates.length, 36);
    assert.deepEqual(outputs.docker_templates, stacks.filter((stack) => stack.docker).map((stack) => stack.key));
    assert.equal(outputs.heavy, true);
    assert.equal(outputs.docker_auth_templates.length, 4);
  }
});

test('a pull request with an unknown diff runs everything', () => {
  assert.equal(plan({ event: 'pull_request', files: null, registry }).outputs.templates.length, 48);
});

test('a backend part runs the stacks that include it', () => {
  const { outputs } = pr('templates/parts/backend/hono/files/apps/backend/src/index.ts');
  assert.equal(outputs.templates.length, 12);
  assert.ok(outputs.templates.every((key) => key.includes('-hono-')));
  assert.equal(outputs.docker_templates.length, 9);
  assert.ok(outputs.docker_templates.every((key) => key.includes('-hono-') && !key.includes('sqlite')));
});

test('a frontend part runs its 16 stacks, a data part its 12', () => {
  assert.equal(pr('templates/parts/frontend/vue/part.json').outputs.templates.length, 16);
  const sqlite = pr('templates/parts/data/sqlite-drizzle/part.json').outputs;
  assert.equal(sqlite.templates.length, 12);
  assert.deepEqual(sqlite.docker_templates, []);
  assert.equal(pr('templates/parts/data/mongodb-mongoose/variants/capability=docker/x').outputs.templates.length, 12);
});

test('several parts over the limit run a pairwise set restricted to their stacks', () => {
  const { outputs } = pr('templates/parts/frontend/vue/a', 'templates/parts/frontend/react/a', 'templates/parts/backend/hono/a');
  const touched = stacks.filter((s) => s.parts.frontend !== 'next.js' || s.parts.backend === 'hono');
  assert.ok(touched.length > PR_STACK_LIMIT);
  const set = partsOfKeys(outputs.templates);
  assert.ok(set.every((s) => touched.includes(s)));
  assert.deepEqual(uncoveredPairs(touched, set), []);
  assert.ok(set.length < touched.length);
});

test('engine, base, auth, registry and workflow changes run the pairwise set over all stacks', () => {
  for (const file of [
    'packages/cli/src/core/compose.ts',
    'packages/cli/scripts/e2e-templates.mjs',
    'templates/parts/base/turborepo/files/package.json',
    'templates/parts/auth/jwt/part.json',
    'templates/registry.v4.json',
    'templates/registry.json',
    'pnpm-lock.yaml',
    '.github/workflows/test.yml',
    '.github/scripts/plan.mjs',
  ]) {
    const { outputs } = pr(file);
    assert.deepEqual(outputs.templates, pairwise(stacks).map((stack) => stack.key), file);
    assert.equal(outputs.templates.length, 16, file);
    assert.equal(outputs.docker_templates.length, 12, file);
    assert.equal(outputs.heavy, true, file);
  }
});

test('the pairwise sets cover every cross-slot pair of all stacks and of the Docker stacks', () => {
  const { outputs } = pr('packages/cli/src/core/compose.ts');
  assert.deepEqual(uncoveredPairs(stacks, partsOfKeys(outputs.templates)), []);
  const docker = stacks.filter((stack) => stack.docker);
  assert.deepEqual(uncoveredPairs(docker, partsOfKeys(outputs.docker_templates)), []);
});

test('docs, assets and contributed template folders run no e2e and no heavy job', () => {
  for (const file of ['README.md', 'CHANGELOG.md', 'assets/banner.png', 'templates/templates/turborepo-react-express-sqlite-drizzle-variant/package.json', 'templates/scripts/check-readmes.mjs']) {
    const { outputs } = pr(file);
    assert.deepEqual(outputs.templates, [], file);
    assert.deepEqual(outputs.docker_templates, [], file);
    assert.equal(outputs.heavy, false, file);
    assert.deepEqual(outputs.docker_auth_templates, [], file);
  }
  const docs = pr('README.md').outputs;
  assert.deepEqual([docs.cli, docs.web, docs.registry], [false, false, false]);
});

test('a website-only change builds the website and nothing else', () => {
  const { outputs } = pr('apps/web/src/app/page.tsx');
  assert.deepEqual([outputs.web, outputs.cli, outputs.registry, outputs.heavy], [true, false, false, false]);
});

test('a part folder that no stack uses falls back to the pairwise set', () => {
  assert.equal(pr('templates/parts/backend/koa/part.json').outputs.templates.length, 16);
});

test('the single stacks for pnpm, yarn and Docker jobs exist and the JWT Docker set has one stack per backend', () => {
  const keys = new Set(stacks.map((stack) => stack.key));
  for (const key of [SINGLE_STACKS.pnpm, SINGLE_STACKS.yarn, SINGLE_STACKS.dockerPm, ...SINGLE_STACKS.dockerAuth]) assert.ok(keys.has(key), key);
  const backends = partsOfKeys(SINGLE_STACKS.dockerAuth).map((stack) => stack.parts.backend);
  assert.deepEqual([...backends].sort(), ['express', 'fastify', 'hono', 'nest.js']);
  assert.ok(partsOfKeys(SINGLE_STACKS.dockerAuth).every((stack) => stack.docker));
  const p = pr('packages/cli/src/index.ts').outputs;
  assert.equal(p.pnpm_template, SINGLE_STACKS.pnpm);
});

test('every stack supports jwt, so --auth runs on all four backends', () => {
  assert.equal(stacks.length, Object.values(registry.official).filter((entry) => entry.auth?.includes('jwt')).length);
});
test('the Docker --auth jwt set covers every backend, and engine changes run the README check job', () => {
  const { outputs } = plan({ event: 'push', files: null, registry });
  const backends = new Set(stacks.map((stack) => stack.parts.backend));
  const covered = new Set(partsOfKeys(outputs.docker_auth_templates).map((stack) => stack.parts.backend));
  assert.deepEqual([...covered].sort(), [...backends].sort());
  assert.ok(covered.has('fastify') && covered.has('hono'));
  for (const file of ['packages/cli/src/core/readme.ts', 'packages/cli/scripts/e2e-templates.mjs']) {
    assert.equal(pr(file).outputs.registry, true, file);
  }
});
