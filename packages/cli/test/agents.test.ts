import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { composeProject } from '../src/core/compose.js';
import { agentPointerPaths, expandAgents, writeAgentPointers } from '../src/core/agents.js';
import { loadPreset, savePreset, PresetConfigSchema } from '../src/core/presets.js';
import { withAuth } from '../src/core/auth/support.js';
import { customizeTemplate, describeCustomizations, plannedFileChanges } from '../src/core/template-clone.js';
import { FALLBACK_REGISTRY, toTemplates, type RegisteredTemplate } from '../src/core/template-registry.js';
import { parseAgents, resolveCreate, type ResolveContext } from '../src/cli/resolve-config.js';
import { UsageError } from '../src/cli/output.js';
import { ProjectConfigSchema, type ProjectConfig } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR, useTempHome } from './helpers.js';

const OFFICIAL = toTemplates(FALLBACK_REGISTRY).official;
const byKey = (key: string): RegisteredTemplate => OFFICIAL.find(t => t.key === key)!;
const NEST_PRISMA = byKey('turborepo-nextjs-nestjs-postgresql-prisma');
const SQLITE = byKey('turborepo-react-express-sqlite-drizzle');
const MONGO = byKey('turborepo-vue-hono-mongodb-mongoose');
const NON_INTERACTIVE: ResolveContext = { interactive: false, gitGiven: false, installGiven: false };

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('--agents parsing', () => {
  it('returns undefined when not given and [] for none', () => {
    expect(parseAgents(undefined)).toBeUndefined();
    expect(parseAgents('none')).toEqual([]);
  });

  it('accepts a comma-separated list, in any case and order, without duplicates', () => {
    expect(parseAgents('Kiro, claude,kiro')).toEqual(['claude', 'kiro']);
  });

  it('expands all to the four tools', () => {
    expect(parseAgents('all')).toEqual(['claude', 'cursor', 'copilot', 'kiro']);
    expect(expandAgents(['all', 'none'])).toEqual(['claude', 'cursor', 'copilot', 'kiro']);
  });

  it('rejects an unknown value with a usage error that lists the valid ones', () => {
    let caught: unknown;
    try {
      parseAgents('claude,vim');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(UsageError);
    expect((caught as UsageError).message).toBe('--agents vim is not supported');
    expect((caught as UsageError).reason).toBe('Supported: claude, cursor, copilot, kiro, all, none (a comma-separated list of tools, or all, or none)');
  });

  it('rejects an empty value and none mixed with a tool', () => {
    expect(() => parseAgents('')).toThrowError(/not supported/);
    expect(() => parseAgents('claude,')).toThrowError(/not supported/);
    expect(() => parseAgents('none,claude')).toThrowError(/cannot be combined/);
  });
});

describe('pointer files', () => {
  function project(withFile = true): string {
    const dir = makeTempDir('cfa-agents-');
    dirs.push(dir);
    if (withFile) fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# demo\n');
    return dir;
  }

  it('writes one file per tool at the documented location, each pointing to AGENTS.md', async () => {
    const dir = project();
    const written = await writeAgentPointers(dir, ['kiro', 'claude', 'cursor', 'copilot']);
    expect(written).toEqual(['CLAUDE.md', '.cursor/rules/project.mdc', '.github/copilot-instructions.md', '.kiro/steering/project.md']);
    const read = (rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8');
    for (const rel of written) expect(read(rel), rel).toContain('AGENTS.md');
    expect(read('CLAUDE.md').startsWith('@AGENTS.md\n')).toBe(true);
    expect(read('.cursor/rules/project.mdc')).toMatch(/^---\ndescription: .+\nalwaysApply: true\n---\n/);
    expect(read('.kiro/steering/project.md')).toMatch(/^---\ninclusion: always\n---\n/);
    expect(read('.github/copilot-instructions.md').startsWith('---')).toBe(false);
  });

  it('does not copy the instructions: each file is a few lines', async () => {
    const dir = project();
    for (const rel of await writeAgentPointers(dir, ['claude', 'cursor', 'copilot', 'kiro'])) {
      expect(fs.readFileSync(path.join(dir, rel), 'utf-8').split('\n').length, rel).toBeLessThanOrEqual(8);
    }
  });

  it('writes only the tools asked for, and nothing for an empty list', async () => {
    const dir = project();
    expect(await writeAgentPointers(dir, ['cursor'])).toEqual(['.cursor/rules/project.mdc']);
    expect(fs.existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false);
    expect(await writeAgentPointers(project(), [])).toEqual([]);
  });

  it('writes nothing when the project has no AGENTS.md to point to', async () => {
    const dir = project(false);
    expect(await writeAgentPointers(dir, ['claude'])).toEqual([]);
    expect(fs.existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false);
  });

  it('lists the paths in a fixed order', () => {
    expect(agentPointerPaths(['kiro', 'claude'])).toEqual(['CLAUDE.md', '.kiro/steering/project.md']);
  });
});

describe('--agents in the config', () => {
  let restoreHome: () => void;
  beforeEach(() => {
    restoreHome = useTempHome().restore;
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    restoreHome();
  });

  it('defaults to none and takes the flag', async () => {
    const plain = await resolveCreate('app', { yes: true, dryRun: true }, NON_INTERACTIVE);
    expect(plain.config?.agents).toEqual([]);
    const flagged = await resolveCreate('app', { yes: true, dryRun: true, agents: 'kiro,claude' }, NON_INTERACTIVE);
    expect(flagged.config?.agents).toEqual(['claude', 'kiro']);
  });

  it('is stored in a preset; the flag overrides it, --agents none clears it', async () => {
    await savePreset('agent-team', ProjectConfigSchema.parse({
      name: 'preset', stack: NEST_PRISMA.stack, agents: ['cursor', 'copilot'],
    }));
    expect((await loadPreset('agent-team'))?.config.agents).toEqual(['cursor', 'copilot']);
    const fromPreset = await resolveCreate('app', { preset: 'agent-team', yes: true, dryRun: true }, NON_INTERACTIVE);
    expect(fromPreset.config?.agents).toEqual(['cursor', 'copilot']);
    const overridden = await resolveCreate('app', { preset: 'agent-team', agents: 'claude', yes: true, dryRun: true }, NON_INTERACTIVE);
    expect(overridden.config?.agents).toEqual(['claude']);
    const cleared = await resolveCreate('app', { preset: 'agent-team', agents: 'none', yes: true, dryRun: true }, NON_INTERACTIVE);
    expect(cleared.config?.agents).toEqual([]);
  });

  it('a preset saved before --agents existed has no pointer files', () => {
    const parsed = PresetConfigSchema.parse({ stack: NEST_PRISMA.stack, packageManager: 'npm' }) as ProjectConfig;
    expect(parsed.agents).toEqual([]);
  });

  it('is ignored with a warning for a custom template (--template-url)', async () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resolved = await resolveCreate('app', { templateUrl: 'https://github.com/a/b', agents: 'all', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.agents).toEqual([]);
    expect(stderr.mock.calls.flat().join('\n')).toContain('--agents');
  });
  it('warns too when the agents come from a preset used with --template-url', async () => {
    await savePreset('agent-url', ProjectConfigSchema.parse({ name: 'preset', stack: NEST_PRISMA.stack, agents: ['cursor'] }));
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resolved = await resolveCreate('app', { preset: 'agent-url', templateUrl: 'https://github.com/a/b', dryRun: true }, NON_INTERACTIVE);
    expect(resolved.config?.agents).toEqual([]);
    expect(stderr.mock.calls.flat().join('\n')).toContain('--agents');
    stderr.mockClear();
    await resolveCreate('app', { preset: 'agent-url', agents: 'none', templateUrl: 'https://github.com/a/b', dryRun: true }, NON_INTERACTIVE);
    expect(stderr.mock.calls.flat().join('\n')).not.toContain('--agents');
  });
});

describe('--dry-run', () => {
  const config = (overrides: Partial<ProjectConfig> = {}) => ProjectConfigSchema.parse({ name: 'demo', stack: NEST_PRISMA.stack, ...overrides });

  it('lists AGENTS.md and the pointer files as added files', () => {
    expect(plannedFileChanges(config(), 'official', NEST_PRISMA).added).toContain('AGENTS.md');
    expect(plannedFileChanges(config(), 'official', NEST_PRISMA).added).not.toContain('CLAUDE.md');
    const added = plannedFileChanges(config({ agents: ['claude', 'kiro'] }), 'official', NEST_PRISMA).added;
    expect(added).toEqual(expect.arrayContaining(['AGENTS.md', 'CLAUDE.md', '.kiro/steering/project.md']));
    expect(added).not.toContain('.cursor/rules/project.mdc');
  });

  it('describes the files in the customizations', () => {
    expect(describeCustomizations(config(), 'official', NEST_PRISMA).join('\n')).toContain('Write AGENTS.md (');
    expect(describeCustomizations(config({ agents: ['cursor'] }), 'official', NEST_PRISMA).join('\n'))
      .toContain('Write AGENTS.md and one-line pointers to it for cursor (.cursor/rules/project.mdc)');
  });

  it('plans nothing for a custom template', () => {
    expect(plannedFileChanges(config({ agents: ['claude'] }), 'custom').added).not.toContain('AGENTS.md');
    expect(describeCustomizations(config({ agents: ['claude'] }), 'custom').join('\n')).not.toContain('AGENTS.md');
  });
});

// The real parts, composed and customized like the CLI does
async function scaffold(template: RegisteredTemplate, overrides: Partial<ProjectConfig> = {}): Promise<string> {
  const root = makeTempDir('cfa-agents-md-');
  dirs.push(root);
  const dir = path.join(root, 'demo');
  const config = ProjectConfigSchema.parse({ name: 'demo', stack: template.stack, git: false, ...overrides });
  const selected = withAuth(template, config) as RegisteredTemplate;
  await composeProject(path.join(TEMPLATES_DIR, 'parts'), selected.parts!, dir);
  await customizeTemplate(dir, config, { kind: 'official', template: selected });
  return dir;
}
const read = (dir: string, rel: string) => fs.readFileSync(path.join(dir, rel), 'utf-8');

describe('AGENTS.md of a composed project', () => {
  it('is written for every official stack, with no marker left and a title', async () => {
    for (const template of OFFICIAL) {
      const text = read(await scaffold(template), 'AGENTS.md');
      expect(text.startsWith('# demo\n'), template.key).toBe(true);
      expect(text, template.key).not.toMatch(/\{\{|<!--/);
    }
  }, 120_000);

  it('has the sections, the npm commands and the Prisma facts', async () => {
    const text = read(await scaffold(NEST_PRISMA), 'AGENTS.md');
    for (const heading of ['## Stack', '## Commands', '## Database (PostgreSQL, Prisma)', '## Where things are',
      '## Add a resource (example: posts)', '## Testing', '## Docker', '## Do not edit by hand']) {
      expect(text, heading).toContain(`${heading}\n`);
    }
    expect(text).toContain('npm run prisma:migrate --workspace demo-backend');
    expect(text).toContain('npm run test ');
    expect(text).toContain('`package-lock.json`');
    expect(text).toContain('apps/backend/src/users/user.repository.ts');
    expect(text).toContain('`apps/backend/generated`');
    expect(text).toContain('apps/frontend/src/cfa-welcome/');
    expect(text).not.toMatch(/\bpnpm\b|\byarn\b|## Authentication/);
  });

  it.each([
    ['pnpm', 'pnpm --filter demo-backend run prisma:migrate', 'pnpm-lock.yaml'],
    ['yarn', 'yarn workspace demo-backend run prisma:migrate', 'yarn.lock'],
  ] as const)('%s: uses only its own commands and lockfile', async (pm, command, lockfile) => {
    const text = read(await scaffold(NEST_PRISMA, { packageManager: pm }), 'AGENTS.md');
    expect(text).toContain(command);
    expect(text).toContain(`\`${lockfile}\``);
    expect(text).not.toMatch(pm === 'pnpm' ? /\b(npm|yarn) (run|install)\b|package-lock|yarn\.lock/ : /\b(npm|pnpm) (run|install)\b|package-lock|pnpm-lock/);
  });

  it('--no-docker, --no-eslint and --no-prettier leave their text out', async () => {
    const text = read(await scaffold(NEST_PRISMA, { docker: false, eslint: false, prettier: false }), 'AGENTS.md');
    expect(text).not.toMatch(/docker|compose|lint|prettier|\bformat\b/i);
    expect(text).toContain('A PostgreSQL 16 server must be running');
  });

  it('documents the database of each data part: SQLite and MongoDB have no server commands', async () => {
    const sqlite = read(await scaffold(SQLITE), 'AGENTS.md');
    expect(sqlite).toContain('## Database (SQLite, Drizzle)');
    expect(sqlite).toContain('npm run db:generate --workspace demo-backend');
    expect(sqlite).not.toMatch(/docker|compose/i);
    const mongo = read(await scaffold(MONGO), 'AGENTS.md');
    expect(mongo).toContain('MONGODB_URI');
    expect(mongo).not.toMatch(/prisma:|db:push|db:generate|db:migrate/);
  });

  it('--auth jwt adds the authentication section; otherwise none', async () => {
    const jwt = read(await scaffold(NEST_PRISMA, { auth: 'jwt' }), 'AGENTS.md');
    expect(jwt).toContain('## Authentication (JWT)');
    for (const needle of ['JWT_SECRET', 'POST /auth/login', 'GET /auth/me', 'npm run auth:hash-password --workspace demo-backend', 'JwtAuthGuard']) {
      expect(jwt, needle).toContain(needle);
    }
    expect(read(await scaffold(NEST_PRISMA), 'AGENTS.md')).not.toMatch(/JWT|\/auth\//);
  });

  it('--no-welcome drops the generated start page from the files not to edit', async () => {
    const text = read(await scaffold(NEST_PRISMA, { welcome: false }), 'AGENTS.md');
    expect(text).not.toContain('cfa-welcome');
  });

  it('writes the pointer files only with --agents', async () => {
    const none = await scaffold(NEST_PRISMA);
    for (const rel of ['CLAUDE.md', '.cursor', '.github/copilot-instructions.md', '.kiro']) {
      expect(fs.existsSync(path.join(none, rel)), rel).toBe(false);
    }
    const all = await scaffold(NEST_PRISMA, { agents: ['claude', 'cursor', 'copilot', 'kiro'], ci: true });
    for (const rel of agentPointerPaths(['claude', 'cursor', 'copilot', 'kiro'])) {
      expect(read(all, rel), rel).toContain('AGENTS.md');
    }
    expect(fs.existsSync(path.join(all, '.github/workflows/ci.yml'))).toBe(true);
  });
});
