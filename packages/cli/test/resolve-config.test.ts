import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveCreate, resolveStack, type ResolveContext } from '../src/cli/resolve-config.js';
import { getOfficialTemplates } from '../src/core/template-registry.js';
import { scaffoldProject, type ScaffoldPlan } from '../src/core/scaffold.js';
import { ProjectConfigSchema } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const NON_INTERACTIVE: ResolveContext = { interactive: false, gitGiven: false, installGiven: false };

describe('resolveCreate with a preset and flags', () => {
  it('drops a later preset value that no longer fits the flags (ecommerce + --database postgresql)', async () => {
    const resolved = await resolveCreate('app', { preset: 'ecommerce', database: 'postgresql', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
    // Non-stack preset values are kept
    expect(resolved.config?.packageManager).toBe('npm');
  });

  it('re-picks later fields after an earlier override (saas-starter + --frontend vue)', async () => {
    const resolved = await resolveCreate('app', { preset: 'saas-starter', frontend: 'vue', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'vue', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
  });

  it('keeps preset values that still fit', async () => {
    const resolved = await resolveCreate('app', { preset: 'saas-starter', backend: 'express', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'next.js', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
  });

  it('still rejects an explicit flag that does not fit', async () => {
    await expect(resolveCreate('app', { preset: 'saas-starter', frontend: 'vue', backend: 'nest.js', dryRun: true }, NON_INTERACTIVE))
      .rejects.toThrow('--backend nest.js is not available with --monorepo turborepo (from the preset) --frontend vue. Available: express');
  });

  it('names preset values in the error for an explicit flag', async () => {
    await expect(resolveCreate('app', { preset: 'ecommerce', orm: 'prisma', dryRun: true }, NON_INTERACTIVE))
      .rejects.toThrow('--database mongodb (from the preset). Available: mongoose');
  });

  it('seeds the wizard with the merged stack when the name is missing', async () => {
    const resolved = await resolveCreate(undefined, { preset: 'ecommerce', database: 'postgresql', dryRun: true },
      { ...NON_INTERACTIVE, interactive: true });
    expect(resolved.wizard?.stack).toEqual({
      monorepo: 'turborepo', frontend: 'react', backend: 'express', database: 'postgresql', orm: 'prisma',
    });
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
    const localPath = path.join(TEMPLATES_DIR, 'templates', key);
    const root = makeTempDir('cfa-cleanup-');
    dirs.push(root);
    const targetDir = path.join(root, 'demo');
    // --auth jwt is not available for Hono, so customizeTemplate throws after the copy
    const config = ProjectConfigSchema.parse({ name: 'demo', stack: registered.stack, auth: 'jwt', git: false, install: false });
    const plan: ScaffoldPlan = {
      config,
      targetDir,
      template: { ...registered, localPath },
      templateLabel: key,
      kind: 'official',
      source: { type: 'local', path: localPath },
      noCache: true,
    };

    await expect(scaffoldProject(plan)).rejects.toThrow('--auth jwt is not available for the hono backend');
    expect(fs.existsSync(targetDir)).toBe(false);
    expect(fs.existsSync(root)).toBe(true);
  });
});
