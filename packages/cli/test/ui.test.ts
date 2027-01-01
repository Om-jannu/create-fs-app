/**
 * Snapshot tests for the terminal renderers, in a truecolor and a plain theme.
 * test/__snapshots__/ui.test.ts.snap is generated: review a diff, then run
 * `pnpm exec vitest run -u` to accept it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Help } from 'commander';
import { createTheme, visibleWidth, type Theme } from '../src/utils/theme.js';
import { renderLayerLog } from '../src/cli/ui/layer-log.js';
import { renderTemplateInfo, renderTemplateList } from '../src/cli/ui/list.js';
import { renderError } from '../src/cli/ui/errors.js';
import { buildProgram } from '../src/cli/program.js';
import { missingOptionsError, resolveStack } from '../src/cli/resolve-config.js';
import {
  FALLBACK_REGISTRY,
  RegistrySchema,
  getOfficialTemplates,
  listOfficialTemplates,
  setActiveRegistry,
  type RegisteredTemplate,
} from '../src/core/template-registry.js';
import { readRealRegistry } from './helpers.js';

const THEMES: Array<[string, Theme]> = [
  ['truecolor', createTheme({ color: 'truecolor', unicode: true })],
  ['plain', createTheme({ color: 'none', unicode: true })],
];
const PLAIN = THEMES[1]![1];

beforeAll(() => {
  setActiveRegistry(RegistrySchema.parse(readRealRegistry()));
});

afterAll(() => {
  setActiveRegistry(FALLBACK_REGISTRY);
});

function official(key: string): RegisteredTemplate {
  const template = getOfficialTemplates().find(t => t.key === key);
  if (!template) throw new Error(`no template ${key}`);
  return template;
}

const CONTRIBUTED: RegisteredTemplate = {
  key: 'turborepo-nextjs-express-postgresql-prisma-community',
  kind: 'contributed',
  id: '3f0b7a2e-5c1d-4e8f-9a6b-2d4c8e1f7a90',
  contributor: { github: 'someone', url: 'https://github.com/someone', repoUrl: 'https://github.com/someone/starter' },
  description: 'Community variant without layer data',
  features: ['Turborepo monorepo'],
  supports: { eslint: true, prettier: true, docker: true, turbopack: false },
  stack: { monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma' },
};

function caught(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error('expected a throw');
}

/** Every renderer under test, as plain-theme-agnostic factories. */
function screens(theme: Theme): Record<string, string> {
  const templates = getOfficialTemplates();
  return {
    'layer log: nextjs-nestjs-postgresql-prisma (npm, docker, jwt)': renderLayerLog({
      title: 'demo', template: official('turborepo-nextjs-nestjs-postgresql-prisma'), packageManager: 'npm', docker: true, auth: 'jwt',
    }, theme),
    'layer log: nextjs-express-sqlite-drizzle': renderLayerLog({
      title: 'demo', template: official('turborepo-nextjs-express-sqlite-drizzle'), packageManager: 'pnpm',
    }, theme),
    'layer log: contributed template without layers': renderLayerLog({
      title: 'demo', template: CONTRIBUTED, packageManager: 'yarn',
    }, theme),
    'template list': renderTemplateList({ official: listOfficialTemplates(), contributed: [], totalAll: templates.length }, theme),
    'template info': renderTemplateInfo({ key: 'turborepo-nextjs-nestjs-postgresql-prisma', metadata: official('turborepo-nextjs-nestjs-postgresql-prisma') }, theme),
    'error: unavailable stack value': renderError(caught(() => resolveStack({ frontend: 'vue', backend: 'hono', database: 'mongodb', orm: 'prisma' }, templates, false)), theme),
    'error: missing options': renderError(missingOptionsError(['backend', 'database', 'orm'], templates, { monorepo: 'turborepo', frontend: 'next.js' }), theme),
    'error: plain Error': renderError(new Error('Something unexpected happened'), theme),
    'root help': buildProgram({ theme }).helpInformation(),
  };
}

// Names only: the renders run inside the tests, after beforeAll loaded the real registry
const SCREEN_NAMES = Object.keys(screens(PLAIN));

describe.each(THEMES)('renderers (%s)', (_name, theme) => {
  it.each(SCREEN_NAMES)('%s', (name) => {
    expect(screens(theme)[name]).toMatchSnapshot();
  });
});

describe('renderers (plain checks)', () => {
  it('ASCII glyphs for legacy consoles', () => {
    const ascii = createTheme({ color: 'none', unicode: false });
    const output = renderLayerLog({
      title: 'demo', template: official('turborepo-react-express-mongodb-mongoose'), packageManager: 'npm', auth: 'jwt',
    }, ascii);
    expect(output).toMatchSnapshot();
    expect(output).not.toMatch(/[^\x20-\x7e\n]/);
  });

  it('every line of every plain render fits 80 columns', () => {
    for (const [name, output] of Object.entries(screens(PLAIN))) {
      for (const line of output.split('\n')) {
        expect(visibleWidth(line), `${name}: ${line}`).toBeLessThanOrEqual(80);
      }
    }
  });

  it('the truecolor renders use 24-bit colour and the plain ones none', () => {
    const color = Object.values(screens(THEMES[0]![1])).join('\n');
    expect(color).toContain('\x1b[38;2;');
    expect(Object.values(screens(PLAIN)).join('\n')).not.toContain('\x1b[');
  });

  it('the layer log fits a narrow width by cutting notes', () => {
    const output = renderLayerLog({
      title: 'demo', template: official('turborepo-nextjs-nestjs-postgresql-prisma'), packageManager: 'npm', auth: 'jwt',
    }, PLAIN, 60);
    for (const line of output.split('\n')) expect(visibleWidth(line)).toBeLessThanOrEqual(60);
    expect(output).toContain('…');
  });

  it('every visible root option has a help group', () => {
    const program = buildProgram({ theme: PLAIN });
    const ungrouped = new Help().visibleOptions(program).filter(o => !o.helpGroupHeading).map(o => o.flags);
    expect(ungrouped).toEqual([]);
  });
});
