/**
 * templates/registry.json is frozen for CLI 3.0 to 3.3 (design 7c). Those CLIs always fetch it from
 * master and download template files from its "branch", so it must stay exactly the v3.3.0 file
 * with "branch": "v3.3.0", and the template folders must exist at the v3.3.0 tag. No network.
 */
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { RegistrySchema as RegistrySchemaV330 } from './fixtures/registry-schema-v3.3.0.js';
import { REGISTRY_V3_FILE, REPO_ROOT } from './helpers.js';

/** sha256 of templates/registry.json: the v3.3.0 file with "branch" set to "v3.3.0". Never change it. */
const FROZEN_SHA256 = '4b0bdf2f5c990a67142755c6aacb42ba67f55e378982171e7de88138c0fff20d';
const TAG = 'v3.3.0';

function git(...args: string[]): string {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
}
function hasTag(): boolean {
  try {
    git('rev-parse', '--verify', '--quiet', `refs/tags/${TAG}^{commit}`);
    return true;
  } catch {
    return false;
  }
}
// CI fetches tags; a local clone without them skips the git checks (and the tag test says so in CI).
const tagAvailable = hasTag();
const gitTest = it.skipIf(!tagAvailable && !process.env.CI);

const raw = fs.readFileSync(REGISTRY_V3_FILE);

describe('templates/registry.json is frozen for CLI 3.0 to 3.3', () => {
  it('is byte-identical to the frozen content (never edit it; new stacks go to registry.v4.json)', () => {
    expect(createHash('sha256').update(raw).digest('hex')).toBe(FROZEN_SHA256);
  });

  it('points old CLIs at the v3.3.0 tag', () => {
    expect(JSON.parse(raw.toString('utf-8')).branch).toBe(TAG);
  });

  gitTest('is the v3.3.0 registry.json with only "branch" changed (needs the v3.3.0 tag)', () => {
    expect(tagAvailable, `the ${TAG} tag is missing: fetch tags (git fetch --tags)`).toBe(true);
    const atTag = git('show', `${TAG}:templates/registry.json`);
    expect(raw.toString('utf-8')).toBe(atTag.replace('"branch": "master"', `"branch": "${TAG}"`));
  });
});

describe('an old CLI (3.3.0) can still use it', () => {
  const parsed = RegistrySchemaV330.safeParse(JSON.parse(raw.toString('utf-8')));

  it('parses with the v3.3.0 RegistrySchema', () => {
    expect(parsed.success, parsed.success ? '' : parsed.error.message).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.branch).toBe(TAG);
    expect(Object.keys(parsed.data.official)).toHaveLength(12);
  });

  gitTest('has every template folder at the v3.3.0 tag (git ls-tree, no download)', () => {
    expect(tagAvailable, `the ${TAG} tag is missing: fetch tags (git fetch --tags)`).toBe(true);
    if (!parsed.success) throw new Error('registry does not parse');
    const { path: base, official, contributed } = parsed.data;
    for (const [key, entry] of [...Object.entries(official), ...Object.entries(contributed)]) {
      // the v3.3.0 CLI downloads <path>/<subfolder ?? templates/<key>> from the registry's branch
      const folder = path.posix.join(base, entry.subfolder ?? `templates/${key}`);
      const listing = git('ls-tree', TAG, `${folder}/`).trim();
      expect(listing, `${folder} at ${TAG}`).not.toBe('');
      expect(git('ls-tree', TAG, `${folder}/package.json`), `${folder}/package.json at ${TAG}`).toContain('package.json');
    }
  });
});
