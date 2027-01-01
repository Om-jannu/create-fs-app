import assert from 'node:assert/strict';
import { test } from 'node:test';
import { npmLatestUrl } from '../../templates/scripts/npm-registry-url.mjs';
test('plain package names are used as they are', () => {
  assert.equal(npmLatestUrl('vitest'), 'https://registry.npmjs.org/vitest/latest');
});
test('scoped package names keep "@" and encode only the slash', () => {
  assert.equal(npmLatestUrl('@types/node'), 'https://registry.npmjs.org/@types%2Fnode/latest');
});
test('every "%40" is replaced, not only the first', () => {
  assert.equal(npmLatestUrl('@a/@b'), 'https://registry.npmjs.org/@a%2F@b/latest');
});
