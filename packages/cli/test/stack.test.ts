import { describe, expect, it } from 'vitest';
import { RegistrySchema, toTemplates } from '../src/core/template-registry.js';
import {
  autoPick,
  availableOptions,
  findTemplate,
  normalizeStack,
  normalizeValue,
  suggestTemplates,
} from '../src/core/stack.js';
import { readRealRegistry } from './helpers.js';

const templates = toTemplates(RegistrySchema.parse(readRealRegistry())).official;

describe('availableOptions (real registry)', () => {
  it('offers every value of the first field', () => {
    expect(availableOptions(templates, 'monorepo', {})).toEqual(['turborepo']);
    expect(availableOptions(templates, 'frontend', {}).sort()).toEqual(['next.js', 'react', 'vue']);
  });

  it('next.js offers nest.js, express, fastify and hono', () => {
    expect(availableOptions(templates, 'backend', { frontend: 'next.js' }).sort())
      .toEqual(['express', 'fastify', 'hono', 'nest.js']);
  });

  it('vue offers all four backends', () => {
    expect(availableOptions(templates, 'backend', { frontend: 'vue' }).sort()).toEqual(['express', 'fastify', 'hono', 'nest.js']);
  });

  it('mongodb offers only mongoose', () => {
    expect(availableOptions(templates, 'orm', { database: 'mongodb' })).toEqual(['mongoose']);
  });

  it('sqlite offers only drizzle', () => {
    expect(availableOptions(templates, 'orm', { database: 'sqlite' })).toEqual(['drizzle']);
  });

  it('only looks at earlier fields', () => {
    // orm is after backend: an orm answer must not narrow the backend list
    expect(availableOptions(templates, 'backend', { frontend: 'next.js', orm: 'mongoose' }).sort())
      .toEqual(['express', 'fastify', 'hono', 'nest.js']);
  });

  it('returns nothing for an impossible combination', () => {
    expect(availableOptions(templates, 'orm', { frontend: 'vue', backend: 'nest.js', database: 'mongodb' })).toEqual(['mongoose']);
    expect(availableOptions(templates, 'orm', { frontend: 'vue', backend: 'nest.js', database: 'mysql' })).toEqual([]);
  });
});

describe('autoPick', () => {
  it('picks the only option', () => {
    expect(autoPick(['express'])).toBe('express');
    expect(autoPick(['express', 'nest.js'])).toBeUndefined();
    expect(autoPick([])).toBeUndefined();
  });
});

describe('aliases', () => {
  it('normalizes case and aliases', () => {
    expect(normalizeValue('frontend', 'NextJS')).toBe('next.js');
    expect(normalizeValue('frontend', ' Next.js ')).toBe('next.js');
    expect(normalizeValue('backend', 'nestjs')).toBe('nest.js');
    expect(normalizeValue('backend', 'fastify-ts')).toBe('fastify');
    expect(normalizeValue('database', 'postgres')).toBe('postgresql');
    expect(normalizeValue('database', 'Mongo')).toBe('mongodb');
    expect(normalizeValue('orm', 'Prisma')).toBe('prisma');
  });

  it('normalizes a partial stack', () => {
    expect(normalizeStack({ frontend: 'nextjs', database: 'postgres' }))
      .toEqual({ frontend: 'next.js', database: 'postgresql' });
  });
});

describe('findTemplate', () => {
  it('matches all five fields exactly', () => {
    const t = findTemplate(templates, {
      monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma',
    });
    expect(t?.key).toBe('turborepo-nextjs-nestjs-postgresql-prisma');
  });

  it('finds the new templates', () => {
    expect(findTemplate(templates, {
      monorepo: 'turborepo', frontend: 'vue', backend: 'express', database: 'postgresql', orm: 'prisma',
    })?.key).toBe('turborepo-vue-express-postgresql-prisma');
    expect(findTemplate(templates, {
      monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'sqlite', orm: 'drizzle',
    })?.key).toBe('turborepo-nextjs-express-sqlite-drizzle');
  });

  it('has no partial or prefix fallback', () => {
    expect(findTemplate(templates, { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql' })).toBeNull();
    expect(findTemplate(templates, {
      monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'mysql', orm: 'prisma',
    })).toBeNull();
  });

  it('returns null plus suggestions for an unavailable combination', () => {
    const stack = { monorepo: 'turborepo', frontend: 'vue', backend: 'nest.js', database: 'mongodb', orm: 'prisma' };
    expect(findTemplate(templates, stack)).toBeNull();
    const suggestions = suggestTemplates(templates, stack);
    expect(suggestions).toHaveLength(3);
    // 4 of 5 fields shared
    expect(suggestions.map(s => s.key)).toContain('turborepo-vue-nestjs-mongodb-mongoose');
    expect(suggestions.map(s => s.key)).toContain('turborepo-vue-nestjs-postgresql-prisma');
  });

  it('suggests nothing when no field matches', () => {
    expect(suggestTemplates(templates, { monorepo: 'nx' })).toEqual([]);
  });
});
