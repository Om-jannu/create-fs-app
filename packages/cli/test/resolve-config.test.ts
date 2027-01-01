import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveCreate, resolveStack, type ResolveContext } from '../src/cli/resolve-config.js';
import { FALLBACK_REGISTRY, getOfficialTemplates, setActiveRegistry, type Registry } from '../src/core/template-registry.js';
import { scaffoldProject, type ScaffoldPlan } from '../src/core/scaffold.js';
import { savePreset } from '../src/core/presets.js';
import { ProjectConfigSchema } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR, useTempHome } from './helpers.js';

const NON_INTERACTIVE: ResolveContext = { interactive: false, gitGiven: false, installGiven: false };

describe('resolveCreate with a preset and flags', () => {
  it('drops a later preset value that no longer fits the flags (ecommerce + --database postgresql)', async () => {
    const resolved = await resolveCreate('app', { preset: 'ecommerce', database: 'postgresql', yes: true, dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
    // Non-stack preset values are kept
    expect(resolved.config?.packageManager).toBe('npm');
  });

  it('re-picks later fields after an earlier override (saas-starter + --database mongodb)', async () => {
    const resolved = await resolveCreate('app', { preset: 'saas-starter', database: 'mongodb', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'mongodb', orm: 'mongoose',
    });
  });
  it('keeps the whole preset stack when a new frontend still fits (saas-starter + --frontend vue)', async () => {
    const resolved = await resolveCreate('app', { preset: 'saas-starter', frontend: 'vue', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'vue', backend: 'nest.js', database: 'postgresql', orm: 'prisma',
    });
  });

  it('keeps preset values that still fit', async () => {
    const resolved = await resolveCreate('app', { preset: 'saas-starter', backend: 'express', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
  });

  it('still rejects an explicit flag that does not fit', async () => {
    await expect(resolveCreate('app', { preset: 'saas-starter', database: 'mongodb', orm: 'prisma', dryRun: true }, NON_INTERACTIVE))
      .rejects.toMatchObject({
        message: 'No template for Next.js + NestJS + MongoDB + Prisma',
        reason: 'Next.js (from the preset) + NestJS (from the preset) + MongoDB works with: mongoose',
        fix: '--orm mongoose',
      });
  });

  it('names preset values in the error for an explicit flag', async () => {
    await expect(resolveCreate('app', { preset: 'ecommerce', orm: 'prisma', dryRun: true }, NON_INTERACTIVE))
      .rejects.toMatchObject({
        message: 'No template for React + Express + MongoDB + Prisma',
        reason: 'React + Express + MongoDB (from the preset) works with: mongoose',
        fix: '--orm mongoose',
      });
  });

  it('seeds the wizard with the merged stack when the name is missing', async () => {
    const resolved = await resolveCreate(undefined, { preset: 'ecommerce', database: 'postgresql', dryRun: true },
      { ...NON_INTERACTIVE, interactive: true });
    expect(resolved.wizard?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql',
    });
  });
});

describe('resolveCreate with preset auth', () => {
  let restoreHome: () => void;

  beforeEach(async () => {
    restoreHome = useTempHome().restore;
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await savePreset('mine', ProjectConfigSchema.parse({
      name: 'preset',
      stack: { monorepo: 'turborepo', frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' },
      auth: 'jwt',
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    restoreHome();
  });

  // Hono entries without `auth` stand in for a backend without the auth part
  const withoutHonoAuth = (): Registry => ({
    ...FALLBACK_REGISTRY,
    official: Object.fromEntries(Object.entries(FALLBACK_REGISTRY.official)
      .map(([key, entry]) => [key, entry.stack.backend === 'hono' ? { ...entry, auth: [] } : entry])),
  });
  afterEach(() => setActiveRegistry(FALLBACK_REGISTRY));
  it('drops the preset JWT auth with a warning when the backend does not support it', async () => {
    setActiveRegistry(withoutHonoAuth());
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resolved = await resolveCreate('app', { preset: 'mine', backend: 'hono', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.auth).toBe('none');
    expect(resolved.config?.stack?.backend).toBe('hono');
    const output = stderr.mock.calls.flat().join('\n');
    expect(output).toContain("The preset's JWT auth is not available for hono (JWT works with nest.js, express, fastify); continuing without auth.");
  });
  it('still rejects an explicit --auth jwt the backend does not support', async () => {
    setActiveRegistry(withoutHonoAuth());
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(resolveCreate('app', { preset: 'mine', backend: 'hono', auth: 'jwt', dryRun: true }, NON_INTERACTIVE))
      .rejects.toMatchObject({
        message: '--auth jwt is not available for hono',
        reason: 'JWT auth works with: nest.js, express, fastify',
        fix: '--auth none',
      });
  });
  it('keeps the preset JWT auth on hono now that every official backend supports it', async () => {
    const resolved = await resolveCreate('app', { preset: 'mine', backend: 'hono', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.auth).toBe('jwt');
  });
  it('rejects --auth jwt for a contributed template that is not composed from parts', async () => {
    const [key, entry] = Object.entries(FALLBACK_REGISTRY.official)[0]!;
    const id = '0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8';
    setActiveRegistry({
      ...FALLBACK_REGISTRY,
      contributed: {
        [`${key}-contrib`]: {
          ...entry, id, source: 'folder', auth: [],
          contributor: { github: 'someone', url: 'https://github.com/someone', repoUrl: 'https://github.com/someone/tpl' },
        },
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(resolveCreate('app', { template: id, auth: 'jwt', dryRun: true }, NON_INTERACTIVE))
      .rejects.toMatchObject({
        message: `--auth jwt is not available for ${key}-contrib`,
        reason: 'it is not composed from parts (source: parts)',
        fix: '--auth none',
      });
  });
  it('keeps the preset JWT auth when the backend supports it', async () => {
    const resolved = await resolveCreate('app', { preset: 'mine', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.auth).toBe('jwt');
    expect(resolved.config?.stack?.backend).toBe('nest.js');
  });
});

describe('resolveStack soft values', () => {
  const templates = getOfficialTemplates();

  it('treats a dropped soft value as not given', () => {
    const soft = { monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'mysql' };
    expect(resolveStack({}, templates, false, soft)).toEqual({
      stack: { monorepo: 'turborepo', frontend: 'next.js', backend: 'express' },
      missing: ['database', 'orm'],
    });
    expect(resolveStack({}, templates, true, soft).stack).toEqual({
      monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
  });

  it('lets explicit values win over soft ones', () => {
    const { stack } = resolveStack({ frontend: 'react' }, templates, true, { frontend: 'next.js', backend: 'nest.js' });
    expect(stack.frontend).toBe('react');
    expect(stack.backend).toBe('nest.js');
  });
});

describe('scaffoldProject cleanup', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('removes the target directory when customization fails after the copy', async () => {
    const key = 'turborepo-nextjs-hono-postgresql-drizzle';
    const registered = getOfficialTemplates().find(t => t.key === key)!;
    const localPath = path.join(TEMPLATES_DIR, 'parts');
    const root = makeTempDir('cfa-cleanup-');
    dirs.push(root);
    const targetDir = path.join(root, 'demo');
    const config = ProjectConfigSchema.parse({ name: 'demo', stack: registered.stack, git: false, install: false });
    const plan: ScaffoldPlan = {
      config,
      targetDir,
      template: { ...registered, localPath },
      templateLabel: key,
      kind: 'official',
      source: { type: 'local', path: localPath },
      noCache: true,
    };

    // A failure right after the copy step (here from the hook) must remove what was copied
    const hooks = { onStepDone: (step: string) => { if (step === 'copy') throw new Error('boom'); } };
    await expect(scaffoldProject(plan, hooks)).rejects.toThrow('boom');
    expect(fs.existsSync(targetDir)).toBe(false);
    expect(fs.existsSync(root)).toBe(true);
  });
});
