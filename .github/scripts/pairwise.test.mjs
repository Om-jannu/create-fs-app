import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { pairsOf, pairwise, uncoveredPairs } from './pairwise.mjs';
import { stacksOf } from './plan.mjs';

const registry = JSON.parse(fs.readFileSync(new URL('../../templates/registry.v4.json', import.meta.url), 'utf8'));
const stacks = stacksOf(registry);

test('the registry gives 48 stacks of three slots', () => {
  assert.equal(stacks.length, 48);
  assert.ok(stacks.every((stack) => Object.keys(stack.parts).length === 3));
});

test('pairwise covers every cross-slot pair of all 48 stacks with about 16 stacks', () => {
  const set = pairwise(stacks);
  assert.deepEqual(uncoveredPairs(stacks, set), []);
  assert.ok(set.length >= 16 && set.length <= 18, `got ${set.length}`);
  // 3 x 4 + 3 x 4 + 4 x 4 = 40 distinct pairs exist
  assert.equal(new Set(stacks.flatMap(pairsOf)).size, 40);
});

test('pairwise is deterministic and independent of input order', () => {
  const first = pairwise(stacks).map((stack) => stack.key);
  assert.deepEqual(pairwise([...stacks].reverse()).map((stack) => stack.key), first);
  assert.deepEqual(pairwise(stacks).map((stack) => stack.key), first);
});

test('pairwise has no redundant stack', () => {
  const set = pairwise(stacks);
  for (const stack of set) {
    assert.notDeepEqual(uncoveredPairs(stacks, set.filter((other) => other !== stack)), [], `${stack.key} is redundant`);
  }
});

test('pairwise restricted to stacks that include a part stays inside them and covers their pairs', () => {
  const noVue = stacks.filter((stack) => stack.parts.frontend !== 'vue');
  const set = pairwise(noVue);
  assert.ok(set.every((stack) => stack.parts.frontend !== 'vue'));
  assert.deepEqual(uncoveredPairs(noVue, set), []);
  assert.equal(noVue.length, 32);
  assert.ok(set.length >= 16 && set.length <= 18, `got ${set.length}`);
  // with one frontend fixed the 16 backend x data pairs need all 16 stacks
  const next = stacks.filter((stack) => stack.parts.frontend === 'next.js');
  assert.equal(pairwise(next).length, 16);
});

test('pairwise of Docker-capable stacks covers their pairs (no SQLite)', () => {
  const docker = stacks.filter((stack) => stack.docker);
  const set = pairwise(docker);
  assert.equal(docker.length, 36);
  assert.deepEqual(uncoveredPairs(docker, set), []);
  assert.ok(set.length <= 14, `got ${set.length}`);
});

test('pairwise of nothing is nothing, of one stack is that stack', () => {
  assert.deepEqual(pairwise([]), []);
  assert.deepEqual(pairwise([stacks[0]]), [stacks[0]]);
});
