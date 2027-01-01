/**
 * Registry v4 (templates/registry.v4.json): the 48 official stacks generated from the parts,
 * the frozen v3 file old CLIs read, and composing every stack (no installs).
 */
import fs from 'fs';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import { composeProject } from '../src/core/compose.js';
import { authBackends } from '../src/core/auth/support.js';
import { DEFAULT_PREFERENCE } from '../src/cli/resolve-config.js';
import { BUILTIN_PRESETS } from '../src/core/presets.js';
import { findTemplate } from '../src/core/stack.js';
import { getOfficialByName } from '../src/core/template-list.js';
import { RegistrySchema, partsOf, setActiveRegistry, toTemplates } from '../src/core/template-registry.js';
import { makeTempDir, readLegacyRegistry, readRealRegistry, TEMPLATES_DIR } from './helpers.js';

/** The 12 stacks CLI 3.0 to 3.3 know. templates/registry.json must list exactly these until it is retired. */
const ORIGINAL_KEYS = [
  'turborepo-nextjs-nestjs-postgresql-prisma',
  'turborepo-nextjs-express-postgresql-prisma',
  'turborepo-react-express-mongodb-mongoose',
  'turborepo-nextjs-express-mongodb-mongoose',
  'turborepo-nextjs-nestjs-mongodb-mongoose',
  'turborepo-react-nestjs-postgresql-prisma',
  'turborepo-react-express-postgresql-prisma',
  'turborepo-react-nestjs-mongodb-mongoose',
  'turborepo-nextjs-hono-postgresql-drizzle',
  'turborepo-nextjs-fastify-postgresql-prisma',
  'turborepo-vue-express-postgresql-prisma',
  'turborepo-nextjs-express-sqlite-drizzle',
];

const PARTS_DIR = path.join(TEMPLATES_DIR, 'parts');
const v4 = RegistrySchema.parse(readRealRegistry());
const v3 = RegistrySchema.parse(readLegacyRegistry());
const OFFICIAL = toTemplates(v4).official;

const partNames = (slot: string): string[] =>
  fs.readdirSync(path.join(PARTS_DIR, slot), { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(PARTS_DIR, slot, d.name, 'part.json')))
    .map(d => d.name);
const seg = (value: string): string => value.replace(/\./g, '');

describe('registry.v4.json', () => {
  it('is version 4 with 48 unique keys and 48 unique ids', () => {
    expect(v4.version).toBe(4);
    const keys = Object.keys(v4.official);
    expect(keys).toHaveLength(48);
    expect(new Set(Object.values(v4.official).map(e => e.id)).size).toBe(48);
  });

  it('has a key for every frontend x backend x data part (regenerate with pnpm run build:registry)', () => {
    const expected: string[] = [];
    for (const fe of partNames('frontend')) {
      for (const be of partNames('backend')) {
        for (const data of partNames('data')) {
          const [db, orm] = data.split('-');
          expected.push(['turborepo', seg(fe), seg(be), db, orm].join('-'));
        }
      }
    }
    expect(Object.keys(v4.official).sort()).toEqual(expected.sort());
  });

  it('names every key turborepo-<frontend>-<backend>-<database>-<orm> from its stack', () => {
    for (const [key, entry] of Object.entries(v4.official)) {
      const s = entry.stack;
      expect(key).toBe(['turborepo', seg(s.frontend), seg(s.backend), s.database, s.orm].join('-'));
      expect(key).toMatch(/^turborepo-(nextjs|react|vue)-(nestjs|express|hono|fastify)-(postgresql|mongodb|sqlite)-(prisma|drizzle|mongoose)$/);
    }
  });

  it('marks every official entry as composed from parts, with JWT on all four backends', () => {
    expect(Object.values(v4.official).every(e => e.source === 'parts')).toBe(true);
    expect(Object.values(v4.official).every(e => e.auth.includes('jwt'))).toBe(true);
    expect([...authBackends(OFFICIAL)].sort()).toEqual(['express', 'fastify', 'hono', 'nest.js']);
  });

  it('sets supports.turbopack from the frontend only', () => {
    for (const entry of Object.values(v4.official)) {
      expect(entry.supports.turbopack, entry.description).toBe(entry.stack.frontend === 'next.js');
    }
  });

  it('keeps the id of the 12 original stacks', () => {
    for (const key of ORIGINAL_KEYS) {
      expect(v4.official[key]?.id, key).toBe(v3.official[key]!.id);
    }
  });

  it('keeps the data of the 12 original stacks, except the corrected facts, Prisma 8 and the database majors', () => {
    const corrected = new Set([
      // feature line named @nestjs/mongoose, but no part uses it
      'turborepo-nextjs-nestjs-mongodb-mongoose',
      'turborepo-react-nestjs-mongodb-mongoose',
      // the SQLite schema lives in src/data, like the Postgres Drizzle part (drizzle/ holds only migrations)
      'turborepo-nextjs-express-sqlite-drizzle',
    ]);
    for (const key of ORIGINAL_KEYS) {
      const a = structuredClone(v3.official[key]!);
      const b = structuredClone(v4.official[key]!);
      // the compose images moved to PostgreSQL 19 and MongoDB 9 (no other fact changed)
      const dbName = key.includes('postgresql') ? 'PostgreSQL' : key.includes('mongodb') ? 'MongoDB' : '';
      if (dbName) {
        const [from, to] = dbName === 'PostgreSQL' ? ['16', '19'] : ['7', '9'];
        a.description = a.description.replace(`${dbName} ${from}`, `${dbName} ${to}`);
        a.features = a.features.map(f => f.replace(`${dbName} ${from}`, `${dbName} ${to}`));
        a.layers!.database!.version = to;
      }
      // the Drizzle and Mongoose parts keep their schema and ORM files in apps/backend/src/data (v3.3.0: src/models, src/db or drizzle/)
      if (!key.endsWith('prisma')) {
        expect(b.layers!.orm.path, key).toBe('apps/backend/src/data');
        expect(b.welcome!.schema, key).toMatch(/^apps\/backend\/src\/data\//);
        a.layers!.orm.path = b.layers!.orm.path;
        a.welcome!.schema = b.welcome!.schema;
      }
      if (corrected.has(key)) {
        if (key.endsWith('mongoose')) {
          expect(b.features.filter(f => !a.features.includes(f)), key).toEqual(['Mongoose 9 ODM + schema models']);
          a.features = b.features;
        } else {
          expect(b.layers!.orm.path, key).toBe('apps/backend/src/data');
          a.layers!.orm.path = b.layers!.orm.path;
        }
      }
      if (key.endsWith('prisma')) {
        // the registry.json text is Prisma 7; the Prisma part moved to Prisma 8 (no other fact changed)
        a.description = a.description.replace('Prisma 7', 'Prisma 8');
        a.features = a.features.map(f => f.replace('Prisma 7', 'Prisma 8'));
        a.layers!.orm.version = '8';
      }
      // v4 adds source and auth; the frozen v3.3.0 entries have neither (the schema defaults them)
      expect(a.source, key).toBe('folder');
      expect(a.auth, key).toEqual([]);
      expect(b.source, key).toBe('parts');
      expect(b.auth, key).toEqual(['jwt']);
      a.source = b.source;
      a.auth = b.auth;
      expect(b, key).toEqual(a);
    }
  });
});

describe('templates/registry.json (frozen for CLI 3.0 to 3.3)', () => {
  it('lists exactly the 12 original official keys', () => {
    expect(v3.version).toBe(3);
    expect(Object.keys(v3.official).sort()).toEqual([...ORIGINAL_KEYS].sort());
  });
});

describe('the CLI with 48 stacks', () => {
  it('keeps the bare --yes stack', () => {
    expect(DEFAULT_PREFERENCE).toEqual({ frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' });
    expect(findTemplate(OFFICIAL, { monorepo: 'turborepo', ...DEFAULT_PREFERENCE })?.key).toBe('turborepo-nextjs-nestjs-postgresql-prisma');
  });

  it('resolves every built-in preset to an existing stack', () => {
    for (const [name, preset] of Object.entries(BUILTIN_PRESETS)) {
      expect(findTemplate(OFFICIAL, preset.config.stack as never), name).not.toBeNull();
    }
  });

  it('looks up a template by a partial key and reports ambiguity', () => {
    setActiveRegistry(v4);
    expect(getOfficialByName('vue-fastify-mongodb-mongoose').match?.key).toBe('turborepo-vue-fastify-mongodb-mongoose');
    expect(getOfficialByName('hono').ambiguous).toHaveLength(12);
    expect(getOfficialByName('nestjss')).toEqual({});
  });
});

describe('every official stack composes', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it.each(OFFICIAL.map(t => [t.key, t] as const))('%s', async (_key, template) => {
    const welcome = v4.official[template.key]!.welcome!;
    for (const auth of [undefined, 'jwt'] as const) {
      const dir = path.join(makeTempDir('cfa-compose-'), 'demo');
      dirs.push(path.dirname(dir));
      await composeProject(PARTS_DIR, { ...partsOf(template.stack), ...(auth ? { auth } : {}) }, dir);
      for (const file of ['package.json', 'apps/frontend/package.json', 'apps/backend/package.json', welcome.routesFile, welcome.schema]) {
        expect(fs.existsSync(path.join(dir, file)), `${file}${auth ? ' (jwt)' : ''}`).toBe(true);
      }
      if (auth) expect(fs.existsSync(path.join(dir, 'apps/backend/src/auth/credentials.ts'))).toBe(true);
    }
  }, 120_000);
});
