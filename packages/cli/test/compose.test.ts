import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { ComposeError, composeProject, mergeJson, type PartSelection } from '../src/core/compose.js';
import { makeTempDir } from './helpers.js';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

type Tree = Record<string, string | object>;

function put(root: string, tree: Tree): void {
  for (const [rel, content] of Object.entries(tree)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
}

/** Build a parts folder from { "<slot>/<name>/<path>": content } and a catalog. */
function makeParts(tree: Tree, catalog: Record<string, string> = {}): string {
  const root = makeTempDir('cfa-parts-');
  dirs.push(root);
  put(root, { 'catalog.json': catalog, ...tree });
  return root;
}

function part(slot: string, name: string, extra: object = {}): Tree {
  return { [`${slot}/${name}/part.json`]: { name, slot, ...extra } };
}

async function compose(partsDir: string, selection: PartSelection) {
  const target = makeTempDir('cfa-compose-');
  dirs.push(target);
  const result = await composeProject(partsDir, selection, target);
  const read = (rel: string) => fs.readFileSync(path.join(target, rel), 'utf-8');
  return { target, result, read, json: (rel: string) => JSON.parse(read(rel)) };
}

describe('mergeJson', () => {
  it('merges objects, unions arrays, sorts dependencies', () => {
    const merged = mergeJson(
      { dependencies: { zod: '1', a: '1' }, workspaces: ['apps/*'], scripts: { build: 'x' } },
      { dependencies: { b: '2' }, workspaces: ['apps/*', 'packages/*'], scripts: { dev: 'y' } },
      'package.json',
    ) as { dependencies: object; workspaces: string[]; scripts: object };
    expect(Object.keys(merged.dependencies)).toEqual(['a', 'b', 'zod']);
    expect(merged.workspaces).toEqual(['apps/*', 'packages/*']);
    expect(merged.scripts).toEqual({ build: 'x', dev: 'y' });
  });

  it('accepts equal scalars and rejects different ones', () => {
    expect(mergeJson({ a: 1 }, { a: 1 }, 'p')).toEqual({ a: 1 });
    expect(() => mergeJson({ a: 1 }, { a: 2 }, 'p')).toThrow(/Two parts set p\.a to different values/);
  });
});

describe('composeProject', () => {
  const base = { ...part('base', 'turborepo'), 'base/turborepo/files/turbo.json': { tasks: { build: { outputs: ['dist/**'] } } }, 'base/turborepo/files/.gitignore': 'node_modules\n' };

  it('copies files from every chosen part and merges package.json with catalog versions', async () => {
    const parts = makeParts({
      ...base,
      'base/turborepo/files/package.json': { name: 'my-app', devDependencies: { turbo: 'catalog:' } },
      ...part('backend', 'express'),
      'backend/express/files/apps/backend/src/app.ts': 'express',
      'backend/express/files/apps/backend/package.json': { name: 'backend', dependencies: { express: 'catalog:' } },
      ...part('data', 'sqlite-drizzle'),
      'data/sqlite-drizzle/files/apps/backend/package.json': { dependencies: { 'drizzle-orm': 'catalog:', 'better-sqlite3': 'catalog:' } },
      'data/sqlite-drizzle/files/apps/backend/src/db.ts': 'db',
    }, { turbo: '^2.1.0', express: '^5.0.0', 'drizzle-orm': '^0.45.0', 'better-sqlite3': '^12.0.0' });
    const { json, read, result } = await compose(parts, { base: 'turborepo', backend: 'express', data: 'sqlite-drizzle' });
    expect(json('apps/backend/package.json')).toEqual({
      name: 'backend',
      dependencies: { 'better-sqlite3': '^12.0.0', 'drizzle-orm': '^0.45.0', express: '^5.0.0' },
    });
    expect(json('package.json').devDependencies).toEqual({ turbo: '^2.1.0' });
    expect(read('apps/backend/src/app.ts')).toBe('express');
    expect(result.parts).toEqual(['base/turborepo', 'backend/express', 'data/sqlite-drizzle']);
    expect(result.files).toContain('apps/backend/src/db.ts');
  });

  it('applies variants only for the chosen part of the other slot', async () => {
    const parts = makeParts({
      ...base,
      ...part('backend', 'express'),
      ...part('backend', 'hono'),
      ...part('data', 'mongodb-mongoose'),
      'data/mongodb-mongoose/files/db.ts': 'shared',
      'data/mongodb-mongoose/variants/backend=express/glue.ts': 'express glue',
      'data/mongodb-mongoose/variants/backend=hono/glue.ts': 'hono glue',
    });
    const express = await compose(parts, { base: 'turborepo', backend: 'express', data: 'mongodb-mongoose' });
    expect(express.read('glue.ts')).toBe('express glue');
    const hono = await compose(parts, { base: 'turborepo', backend: 'hono', data: 'mongodb-mongoose' });
    expect(hono.read('glue.ts')).toBe('hono glue');
    expect(hono.read('db.ts')).toBe('shared');
  });

  it('applies capability variants when any chosen part offers the capability', async () => {
    const parts = makeParts({
      ...base,
      ...part('backend', 'express'),
      'backend/express/variants/capability=docker/Dockerfile': 'FROM node',
      ...part('data', 'postgresql-prisma', { capabilities: ['docker'] }),
      ...part('data', 'sqlite-drizzle'),
    });
    const withDocker = await compose(parts, { base: 'turborepo', backend: 'express', data: 'postgresql-prisma' });
    expect(withDocker.result.files).toContain('Dockerfile');
    const without = await compose(parts, { base: 'turborepo', backend: 'express', data: 'sqlite-drizzle' });
    expect(without.result.files).not.toContain('Dockerfile');
  });

  it('unions ignore and env files without duplicate entries', async () => {
    const parts = makeParts({
      ...base,
      ...part('data', 'sqlite-drizzle'),
      'data/sqlite-drizzle/files/.gitignore': 'node_modules\ndev.db\n',
      'base/turborepo/files/apps/backend/.env.example': 'PORT=3001\n',
      'data/sqlite-drizzle/files/apps/backend/.env.example': '# Database\nDATABASE_URL=file:./dev.db\nPORT=3001\n',
    });
    const { read } = await compose(parts, { base: 'turborepo', data: 'sqlite-drizzle' });
    expect(read('.gitignore')).toBe('node_modules\n\ndev.db\n');
    expect(read('apps/backend/.env.example')).toBe('PORT=3001\n\n# Database\nDATABASE_URL=file:./dev.db\n');
  });

  it('refuses two parts that provide the same file, unless the later part overrides it', async () => {
    const tree = {
      ...base,
      ...part('backend', 'express'),
      'base/turborepo/files/README.txt': 'base',
      'backend/express/files/README.txt': 'backend',
    };
    await expect(compose(makeParts(tree), { base: 'turborepo', backend: 'express' })).rejects.toThrow(/both provide README\.txt/);
    const allowed = makeParts({ ...tree, ...part('backend', 'express', { overrides: ['README.txt'] }) });
    const { read } = await compose(allowed, { base: 'turborepo', backend: 'express' });
    expect(read('README.txt')).toBe('backend');
  });

  it('builds docker-compose.yml from the services and volumes of the parts', async () => {
    const parts = makeParts({
      ...base,
      ...part('data', 'postgresql-prisma'),
      'data/postgresql-prisma/compose.service.yml': '  postgres:\n    image: postgres:19-alpine\n',
      'data/postgresql-prisma/compose.volumes.yml': '  postgres_data:\n',
    });
    const { read } = await compose(parts, { base: 'turborepo', data: 'postgresql-prisma' });
    expect(read('docker-compose.yml')).toBe('services:\n  postgres:\n    image: postgres:19-alpine\nvolumes:\n  postgres_data:\n');
    const none = await compose(makeParts({ ...base, ...part('data', 'sqlite-drizzle') }), { base: 'turborepo', data: 'sqlite-drizzle' });
    expect(none.result.files).not.toContain('docker-compose.yml');
  });

  it('joins README sections in file name order across parts', async () => {
    const parts = makeParts({
      ...base,
      ...part('data', 'sqlite-drizzle'),
      'base/turborepo/readme/10-intro.md': '# my-app\n',
      'data/sqlite-drizzle/readme/30-database.md': '## Database\n',
      'base/turborepo/readme/50-license.md': '## License\n',
    });
    const { read } = await compose(parts, { base: 'turborepo', data: 'sqlite-drizzle' });
    expect(read('README.md')).toBe('# my-app\n\n## Database\n\n## License\n');
  });

  it('takes README sections from variants/ folders only when the variant applies, and never copies them', async () => {
    const tree = {
      ...base,
      ...part('data', 'postgresql-drizzle', { capabilities: ['docker'] }),
      ...part('data', 'sqlite-drizzle'),
      ...part('backend', 'express'),
      'base/turborepo/readme/10-intro.md': '# my-app\n',
      'base/turborepo/variants/capability=docker/readme/50-docker.md': '## Docker\n',
      'base/turborepo/variants/capability=docker/.dockerignore': 'node_modules\n',
      'backend/express/variants/data=sqlite-drizzle/readme/60-sqlite.md': '## SQLite note\n',
    };
    const withDocker = await compose(makeParts(tree), { base: 'turborepo', backend: 'express', data: 'postgresql-drizzle' });
    expect(withDocker.read('README.md')).toBe('# my-app\n\n## Docker\n');
    expect(withDocker.result.files).toContain('.dockerignore');
    expect(withDocker.result.files.some(f => f.startsWith('readme/'))).toBe(false);
    const sqlite = await compose(makeParts(tree), { base: 'turborepo', backend: 'express', data: 'sqlite-drizzle' });
    expect(sqlite.read('README.md')).toBe('# my-app\n\n## SQLite note\n');
    expect(sqlite.result.files).not.toContain('.dockerignore');
    expect(sqlite.result.files.some(f => f.startsWith('readme/'))).toBe(false);
  });
  it('joins a *.cont.md README section to the previous one with a single newline', async () => {
    const parts = makeParts({
      ...base,
      ...part('data', 'sqlite-drizzle'),
      'base/turborepo/readme/10-table.md': '| a |\n|---|\n| 1 |\n',
      'data/sqlite-drizzle/readme/11-rows.cont.md': '| 2 |\n',
      'base/turborepo/readme/20-after.md': 'After\n',
    });
    const { read } = await compose(parts, { base: 'turborepo', data: 'sqlite-drizzle' });
    expect(read('README.md')).toBe('| a |\n|---|\n| 1 |\n| 2 |\n\nAfter\n');
  });
  it('joins AGENTS.md sections like the README ones: by file name, *.cont.md, variants, never copied', async () => {
    const tree = {
      ...base,
      ...part('data', 'postgresql-drizzle', { capabilities: ['docker'] }),
      ...part('data', 'sqlite-drizzle'),
      'base/turborepo/agents/10-intro.md': '# my-app\n',
      'base/turborepo/agents/20-list.md': '## Where\n- a\n',
      'data/postgresql-drizzle/agents/21-more.cont.md': '- b\n',
      'base/turborepo/variants/capability=docker/agents/50-docker.md': '## Docker\n',
      'base/turborepo/readme/10-intro.md': '# readme\n',
    };
    const withDocker = await compose(makeParts(tree), { base: 'turborepo', data: 'postgresql-drizzle' });
    expect(withDocker.read('AGENTS.md')).toBe('# my-app\n\n## Where\n- a\n- b\n\n## Docker\n');
    expect(withDocker.read('README.md')).toBe('# readme\n');
    expect(withDocker.result.files.some(f => f.startsWith('agents/'))).toBe(false);
    const sqlite = await compose(makeParts(tree), { base: 'turborepo', data: 'sqlite-drizzle' });
    expect(sqlite.read('AGENTS.md')).toBe('# my-app\n\n## Where\n- a\n');
  });
  it('writes no AGENTS.md when no part has agent sections', async () => {
    const { result } = await compose(makeParts(base), { base: 'turborepo' });
    expect(result.files).not.toContain('AGENTS.md');
  });
  it('reports a missing part, a bad manifest, an unmet requirement and an unknown catalog entry', async () => {
    await expect(compose(makeParts(base), { base: 'turborepo', backend: 'nope' })).rejects.toThrow(/No part "nope" for backend/);
    await expect(compose(makeParts({ ...base, 'backend/x/part.json': { name: 'y', slot: 'backend' } }), { base: 'turborepo', backend: 'x' }))
      .rejects.toThrow(/says backend\/y/);
    const needs = makeParts({ ...base, ...part('backend', 'hono'), ...part('auth', 'jwt', { requires: { backend: ['express', 'nest.js'] } }) });
    await expect(compose(needs, { base: 'turborepo', backend: 'hono', auth: 'jwt' })).rejects.toThrow(/auth\/jwt needs backend to be express or nest\.js/);
    const missing = makeParts({ ...base, 'base/turborepo/files/package.json': { dependencies: { left: 'catalog:' } } });
    await expect(compose(missing, { base: 'turborepo' })).rejects.toBeInstanceOf(ComposeError);
  });
});
