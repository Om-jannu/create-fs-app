import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { composeProject } from '../src/core/compose.js';
import {
  ReadmeError, buildStackSummary, buildStackTable, envCopyCommands, renderReadmeText, workspaceRun, type ReadmeContext,
} from '../src/core/readme.js';
import { withAuth } from '../src/core/auth/support.js';
import { customizeTemplate } from '../src/core/template-clone.js';
import { FALLBACK_REGISTRY, toTemplates, type RegisteredTemplate } from '../src/core/template-registry.js';
import { ProjectConfigSchema, type ProjectConfig } from '../src/types/index.js';
import { makeTempDir, TEMPLATES_DIR } from './helpers.js';

const OFFICIAL = toTemplates(FALLBACK_REGISTRY).official;
const byKey = (key: string): RegisteredTemplate => OFFICIAL.find(t => t.key === key)!;
const NEST_PRISMA = byKey('turborepo-nextjs-nestjs-postgresql-prisma');
const SQLITE = byKey('turborepo-nextjs-express-sqlite-drizzle');
const MONGO = byKey('turborepo-react-express-mongodb-mongoose');

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function ctx(overrides: Partial<ReadmeContext> = {}): ReadmeContext {
  return {
    name: 'demo', packageManager: 'npm', flags: { docker: true, eslint: true, prettier: true },
    stackTable: '| table |', stackSummary: 'A · B', envCopy: ['cp a b', 'cp c d'], ...overrides,
  };
}

describe('workspaceRun', () => {
  it('uses the form of each package manager, with the scaffolded package name', () => {
    expect(workspaceRun('npm', 'demo', 'backend', 'db:push')).toBe('npm run db:push --workspace demo-backend');
    expect(workspaceRun('pnpm', 'demo', 'backend', 'db:push')).toBe('pnpm --filter demo-backend run db:push');
    expect(workspaceRun('yarn', 'demo', 'frontend', 'test')).toBe('yarn workspace demo-frontend run test');
  });
});

describe('renderReadmeText', () => {
  it('replaces {{run}}, {{ENV_COPY}}, {{STACK_TABLE}} and {{STACK_SUMMARY}}', () => {
    const text = '{{STACK_SUMMARY}}\n{{STACK_TABLE}}\n```\n{{ENV_COPY}}\n```\n`{{run backend prisma:migrate}}` `{{run frontend test}}`\n';
    expect(renderReadmeText(text, ctx({ packageManager: 'pnpm' }))).toBe(
      'A · B\n| table |\n```\ncp a b\ncp c d\n```\n`pnpm --filter demo-backend run prisma:migrate` `pnpm --filter demo-frontend run test`\n',
    );
  });
  it('keeps or drops conditional blocks by flag', () => {
    const text = 'a\n<!-- if docker -->\nD\n<!-- end -->\n<!-- if not docker -->\nN\n<!-- end -->\n<!-- if eslint -->\nE\n<!-- end -->\nz\n';
    expect(renderReadmeText(text, ctx())).toBe('a\nD\nE\nz\n');
    expect(renderReadmeText(text, ctx({ flags: { docker: false, eslint: false, prettier: true } }))).toBe('a\nN\nz\n');
  });
  it('replaces {{LOCKFILE}} per package manager', () => {
    expect(renderReadmeText('{{LOCKFILE}}\n', ctx())).toBe('package-lock.json\n');
    expect(renderReadmeText('{{LOCKFILE}}\n', ctx({ packageManager: 'pnpm' }))).toBe('pnpm-lock.yaml\n');
    expect(renderReadmeText('{{LOCKFILE}}\n', ctx({ packageManager: 'yarn' }))).toBe('yarn.lock\n');
  });
  it('supports the welcome condition (off when the flag is absent)', () => {
    const text = '<!-- if welcome -->\nW\n<!-- end -->\nz\n';
    expect(renderReadmeText(text, ctx())).toBe('z\n');
    expect(renderReadmeText(text, ctx({ flags: { docker: true, eslint: true, prettier: true, welcome: true } }))).toBe('W\nz\n');
  });
  it('does not treat $ in values as a replacement pattern', () => {
    expect(renderReadmeText('{{ENV_COPY}}\n', ctx({ envCopy: ['echo $&'] }))).toBe('echo $&\n');
  });
  it('collapses the blank lines a removed block leaves and ends with one newline', () => {
    const text = 'a\n\n<!-- if docker -->\nD\n<!-- end -->\n\nb\n\n\n';
    expect(renderReadmeText(text, ctx({ flags: { docker: false, eslint: true, prettier: true } }))).toBe('a\n\nb\n');
  });
  it('rejects an unknown condition and an unbalanced marker', () => {
    expect(() => renderReadmeText('<!-- if nope -->\nx\n<!-- end -->\n', ctx())).toThrow(ReadmeError);
    expect(() => renderReadmeText('<!-- if docker -->\nx\n', ctx())).toThrow(/Unbalanced/);
  });
});

describe('stack table and summary', () => {
  it('fills the table from the registry layers and the Turborepo version', () => {
    const table = buildStackTable(NEST_PRISMA, '2', true);
    expect(table).toContain('| Monorepo | Turborepo 2');
    expect(table).toMatch(/\| Frontend \| Next\.js 16 · App Router · Tailwind CSS 4 +\|/);
    expect(table).toMatch(/\| Backend +\| NestJS 12 · Swagger · rate limit +\|/);
    expect(table).toMatch(/\| ORM +\| Prisma 7 +\|/);
    expect(table).toMatch(/\| Database +\| PostgreSQL 16 \(Docker Compose\) +\|/);
    expect(table).toContain('| Language | TypeScript (strict)');
  });
  it('leaves Docker Compose out without Docker, and for a database without a service', () => {
    expect(buildStackTable(NEST_PRISMA, '2', false)).toMatch(/\| Database +\| PostgreSQL 16 +\|/);
    expect(buildStackTable(SQLITE, '2', true)).toMatch(/\| Database +\| SQLite \(libSQL, apps\/backend\/dev\.db\) +\|/);
  });
  it('names the layers in the summary', () => {
    expect(buildStackSummary(NEST_PRISMA)).toBe('Next.js · NestJS · PostgreSQL · Prisma');
  });
});

describe('envCopyCommands', () => {
  it('lists the env example files that exist, backend first', () => {
    const dir = makeTempDir('cfa-env-');
    dirs.push(dir);
    fs.mkdirSync(path.join(dir, 'apps/backend'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'apps/frontend'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'apps/backend/.env.example'), '');
    fs.writeFileSync(path.join(dir, 'apps/frontend/.env.local.example'), '');
    expect(envCopyCommands(dir)).toEqual([
      'cp apps/backend/.env.example apps/backend/.env',
      'cp apps/frontend/.env.local.example apps/frontend/.env.local',
    ]);
  });
});

// The real parts, composed and customized like the CLI does
async function scaffold(template: RegisteredTemplate, overrides: Partial<ProjectConfig> = {}): Promise<string> {
  const root = makeTempDir('cfa-readme-');
  dirs.push(root);
  const dir = path.join(root, 'demo');
  const config = ProjectConfigSchema.parse({ name: 'demo', stack: template.stack, git: false, ...overrides });
  const selected = withAuth(template, config) as RegisteredTemplate;
  await composeProject(path.join(TEMPLATES_DIR, 'parts'), selected.parts!, dir);
  await customizeTemplate(dir, config, { kind: 'official', template: selected });
  return fs.readFileSync(path.join(dir, 'README.md'), 'utf-8');
}

describe('README of a composed project', () => {
  it('has every section, filled for npm, with no marker left', async () => {
    const readme = await scaffold(NEST_PRISMA);
    for (const heading of ['# demo', '## Stack', '### Prerequisites', '### Install', '### Configure environment', '### Start PostgreSQL',
      '### Create the database tables', '### Start dev', '## Docker images', '## Testing', '## Rate limiting', '## Scripts', '## Layout']) {
      expect(readme, heading).toContain(`${heading}\n`);
    }
    expect(readme).not.toMatch(/\{\{|<!--/);
    expect(readme).toContain('npm install\n');
    expect(readme).toContain('cp apps/frontend/.env.local.example apps/frontend/.env.local');
    expect(readme).toContain('npm run prisma:migrate --workspace demo-backend');
    expect(readme).toContain('| Swagger  | http://localhost:3001/api');
    expect(readme).toContain('docker run -p 3000:3000 demo-frontend');
    expect(readme).toContain('/demo?schema=public');
  });
  it.each([
    ['pnpm', 'pnpm --filter demo-backend run prisma:migrate', /\b(npm|yarn) (run|install)\b/],
    ['yarn', 'yarn workspace demo-backend run prisma:migrate', /\b(npm|pnpm) (run|install)\b/],
  ] as const)('%s: uses only its own commands', async (pm, command, other) => {
    const readme = await scaffold(NEST_PRISMA, { packageManager: pm });
    expect(readme).toContain(command);
    expect(readme).toContain(`${pm} install\n`);
    expect(readme).toContain(`\`${pm} run test\``);
    expect(readme).not.toMatch(other);
  });
  it('--no-docker leaves no Docker instruction and says to bring your own database', async () => {
    const readme = await scaffold(NEST_PRISMA, { docker: false });
    expect(readme).not.toMatch(/docker|compose/i);
    expect(readme).toContain('- A running PostgreSQL 16 server');
    expect(readme).toContain('### Database\n');
    expect(readme).toMatch(/\| Database +\| PostgreSQL 16 +\|/);
  });
  it('--no-eslint and --no-prettier drop their script rows', async () => {
    const readme = await scaffold(NEST_PRISMA, { eslint: false, prettier: false });
    expect(readme).not.toMatch(/run lint|run format|Prettier/);
    expect(readme).toContain('`npm run test`');
  });
  it('SQLite has no Docker, no database step and no table step', async () => {
    const readme = await scaffold(SQLITE);
    expect(readme).not.toMatch(/docker|compose/i);
    expect(readme).not.toContain('### Create the database tables');
    expect(readme).toContain('`DATABASE_URL` defaults to `file:./dev.db`');
    expect(readme).toContain('applies the SQL migrations in `apps/backend/drizzle/` when it starts');
  });
  it('MongoDB starts a container and needs no table step', async () => {
    const readme = await scaffold(MONGO);
    expect(readme).toContain('docker compose up -d mongo');
    expect(readme).toContain('connects in the background');
    expect(readme).not.toContain('### Create the database tables');
    expect(readme).toContain('docker run -p 3000:80 demo-frontend');
  });
  it('--auth jwt adds the Authentication section between Rate limiting and Scripts', async () => {
    const readme = await scaffold(byKey('turborepo-nextjs-express-postgresql-prisma'), { auth: 'jwt', packageManager: 'pnpm' });
    expect(readme.indexOf('## Authentication')).toBeGreaterThan(readme.indexOf('## Rate limiting'));
    expect(readme.indexOf('## Authentication')).toBeLessThan(readme.indexOf('## Scripts'));
    expect(readme).toContain('pnpm --filter demo-backend run auth:hash-password --');
    expect(readme).not.toMatch(/\{\{|<!--/);
  });
});
