import type { Metadata } from 'next';
import { OG_IMAGE } from '@/lib/og';
import Link from 'next/link';
import { Children, cloneElement, isValidElement } from 'react';
import CodeText from '@/components/CodeText';
import CopyButton from '@/components/CopyButton';
import DocsActiveLink from '@/components/DocsActiveLink';
import LogHeader from '@/components/core/LogHeader';
import DocsSearch, { type DocsSearchEntry } from '@/components/docs/DocsSearch';
import { PACKAGE_MANAGERS, authBackends, buildCommand } from '@/lib/command';
import { layerLogLines } from '@/lib/layer-log';
import { contributedCount, contributingUrl, getTemplates, templatesUrl } from '@/lib/registry';
import { CLI_NODE, CLI_VERSION, ISSUES_URL, REPO_URL, SITE_NAME } from '@/lib/site';
import { availableOptions, findTemplate, labelFor, layerRows, nodeRange, nodeRequirement } from '@/lib/stack';
import type { LayerRow, StackField, Template } from '@/lib/types';
import styles from './page.module.css';

const templates = getTemplates();
const defaultTemplate = templates[0];
const NODE = nodeRange(CLI_NODE);
const NODE_TEXT = NODE.replace('≥', '');
const NODE_REQUIREMENT = nodeRequirement(CLI_NODE);

/* ── Values from the registry ─────────────────────────── */

const label = (field: StackField, value: string) => labelFor(templates, field, value);

function list(values: string[], last = 'or'): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} ${last} ${values[values.length - 1]}`;
}

const FIELDS: StackField[] = ['monorepo', 'frontend', 'backend', 'database', 'orm'];
const values = Object.fromEntries(FIELDS.map(f => [f, availableOptions(templates, f, {})])) as Record<
  StackField,
  string[]
>;

/** Accepted spellings; mirrors ALIASES in packages/cli/src/core/stack.ts. */
const ALIASES: Partial<Record<StackField, Record<string, string>>> = {
  frontend: { nextjs: 'next.js' },
  backend: { nestjs: 'nest.js', 'fastify-ts': 'fastify' },
  database: { postgres: 'postgresql', mongo: 'mongodb' },
};

/** Built-in presets; mirrors BUILTIN_PRESETS in packages/cli/src/core/presets.ts. */
const PRESETS = [
  {
    name: 'saas-starter',
    stack: { frontend: 'next.js', backend: 'nest.js', database: 'postgresql', orm: 'prisma' },
    pm: 'pnpm',
    off: [] as string[],
  },
  {
    name: 'ecommerce',
    stack: { frontend: 'react', backend: 'express', database: 'mongodb', orm: 'mongoose' },
    pm: 'npm',
    off: [] as string[],
  },
  {
    name: 'minimal',
    stack: { frontend: 'react', backend: 'express', database: 'postgresql', orm: 'prisma' },
    pm: 'npm',
    off: ['ESLint', 'Prettier', 'Docker'],
  },
];

/** Backends whose templates list jwt in the registry `auth` field. */
const AUTH_BACKENDS = authBackends(templates);
const authLabels = list(
  AUTH_BACKENDS.map(b => label('backend', b)),
  'and',
);
const noAuthBackends = values.backend.filter(b => !AUTH_BACKENDS.includes(b));
const dockerTemplates = templates.filter(t => t.supports.docker);
const noDockerTemplates = templates.filter(t => !t.supports.docker);

/** "Vue works with Express." for every value that narrows the next field. */
function restrictions(): string[] {
  const out: string[] = [];
  for (const f of values.frontend) {
    const fits = availableOptions(templates, 'backend', { monorepo: values.monorepo[0], frontend: f });
    if (fits.length < values.backend.length) {
      out.push(`${label('frontend', f)} works with ${list(fits.map(b => label('backend', b)))}.`);
    }
  }
  for (const d of values.database) {
    const orms = values.orm.filter(o => templates.some(t => t.stack.database === d && t.stack.orm === o));
    if (orms.length < values.orm.length) {
      out.push(`${label('database', d)} works with ${list(orms.map(o => label('orm', o)))}.`);
    }
  }
  return out;
}

function stackLabel(t: Pick<Template, 'stack'>): string {
  return (['frontend', 'backend', 'database', 'orm'] as const).map(f => label(f, t.stack[f])).join(' + ');
}

/* ── Example output, in the CLI's plain-text form ─────── */

function logHead(name: string, t: Template, pm = 'npm'): string {
  const facts = [label('monorepo', t.stack.monorepo), pm, t.node ? `node ${nodeRange(t.node)}` : '']
    .filter(Boolean)
    .join(' · ');
  return `  ${name}  ${facts}`;
}

function reviewLines(): string[] {
  const t = defaultTemplate;
  return [
    logHead('demo', t),
    ...layerLogLines(layerRows(t)),
    '',
    `  template  ${t.key}`,
    `  extras    ESLint, Prettier, ${t.supports.docker ? 'Docker, ' : ''}git init`,
    '  auth      none',
    '  install   no',
  ];
}

/** The dry run recorded from the built CLI (registry v4, NO_COLOR=1), layer log from the registry. */
const DRY_RUN_ARGS = 'demo --frontend next.js --backend nest.js --database postgresql --auth jwt --dry-run --local-templates templates';

function dryRunLines(): string[] | null {
  const t = findTemplate(templates, {
    monorepo: 'turborepo',
    frontend: 'next.js',
    backend: 'nest.js',
    database: 'postgresql',
    orm: 'prisma',
  });
  if (!t) return null;
  const rows: LayerRow[] = layerRows(t, { auth: 'jwt' });
  return [
    `create-fs-app v${CLI_VERSION}  Planning demo`,
    `Dry run  ${t.key} (official)`,
    '',
    logHead('demo', t),
    ...layerLogLines(rows),
    '',
    'Would create  demo/',
    '  apps/backend/    2 files',
    '  apps/frontend/   5 files',
    '  auth/           28 files',
    '  backend/        87 files',
    '  base/           38 files',
    '  data/           56 files',
    '  frontend/       75 files',
    '',
    'Customizations',
    '  - Set package names: demo, demo-frontend, demo-backend',
    '  - Set packageManager to npm',
    '  - Replace {{PROJECT_NAME}} and stack placeholders (project name "demo")',
    '  - Add JWT auth (auth part): POST /auth/login and GET /auth/me, 5 login',
    '    attempts per 15 min per IP',
    '  - Add auth env vars to .env.example: JWT_SECRET, AUTH_USER_EMAIL,',
    '    AUTH_USER_PASSWORD_HASH, AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS',
    '  - Add the auth:hash-password script and an Authentication section to the',
    '    README',
    '  - Use the welcome page as the start page (apps/frontend/src/app/page.tsx),',
    '    which checks the frontend, backend and database',
    '',
    'Git init  yes',
    'Install   no (run npm install yourself)',
    'Nothing was written.',
  ];
}

function missingExample(): string {
  const fields = ['backend', 'database', 'orm'] as const;
  const width = Math.max(...fields.map(f => `--${f}`.length));
  return [
    `✗ Missing required options: ${fields.map(f => `--${f}`).join(', ')}`,
    '  No terminal to ask in.',
    ...fields.map(f => `    ${`--${f}`.padEnd(width)}  ${values[f].join(', ')}`),
    `  Try: ${fields.map(f => `--${f} ${defaultTemplate.stack[f]}`).join(' ')}`,
  ].join('\n');
}

function noTemplateExample(): string | null {
  for (const f of values.frontend) {
    const fits = availableOptions(templates, 'backend', { monorepo: values.monorepo[0], frontend: f });
    const bad = values.backend.find(b => !fits.includes(b));
    if (bad) {
      return [
        `✗ No template for ${label('frontend', f)} + ${label('backend', bad)}`,
        `  ${label('frontend', f)} works with: ${fits.join(', ')}`,
        `  Try: --backend ${fits[0]}`,
      ].join('\n');
    }
  }
  return null;
}

function authErrorExample(): string | null {
  const b = noAuthBackends[0];
  if (!b) return null;
  return [`✗ --auth jwt is not available for ${b}`, `  JWT auth works with: ${AUTH_BACKENDS.join(', ')}`, '  Try: --auth none'].join(
    '\n',
  );
}

/* ── Sections (sidebar, search index and the page share this list) ── */

interface Section {
  id: string;
  title: string;
  keywords: string[];
}

const GROUPS: Array<{ name: string; sections: Section[] }> = [
  {
    name: 'Get started',
    sections: [
      { id: 'install', title: 'Install and requirements', keywords: ['npx', 'node', NODE_TEXT, 'npm', 'pnpm', 'yarn', 'git', 'docker', 'requirements'] },
      { id: 'quick-start', title: 'Quick start', keywords: ['example', 'yes', 'first project'] },
      { id: 'wizard', title: 'Interactive wizard', keywords: ['prompts', 'review', 'change an answer', 'cancel', 'steps'] },
    ],
  },
  {
    name: 'Options',
    sections: [
      { id: 'stack-flags', title: 'Stack flags', keywords: ['--frontend', '--backend', '--database', '--orm', '--monorepo', '--package-manager', 'aliases', ...FIELDS.flatMap(f => values[f])] },
      { id: 'missing-values', title: 'Missing or invalid values', keywords: ['errors', 'exit code', 'ci', 'no terminal', '--yes', 'defaults'] },
      { id: 'output-flags', title: 'Output flags', keywords: ['--eslint', '--no-eslint', '--prettier', '--no-prettier', '--docker', '--no-docker', '--welcome', '--no-welcome', '--ci', '--agents', 'AGENTS.md', 'CLAUDE.md', 'cursor', 'copilot', 'kiro', '--no-git', '--install', '--yes', '-y'] },
      { id: 'dry-run', title: 'Dry run', keywords: ['--dry-run', 'preview', 'nothing was written'] },
      { id: 'auth', title: 'JWT auth', keywords: ['--auth', 'jwt', 'login', 'JWT_SECRET', 'password', ...AUTH_BACKENDS] },
      { id: 'presets', title: 'Presets', keywords: ['--preset', 'preset save', 'preset list', 'preset delete', ...PRESETS.map(p => p.name)] },
    ],
  },
  {
    name: 'Templates',
    sections: [
      { id: 'templates', title: 'Official templates', keywords: ['registry', ...templates.map(t => t.key)] },
      { id: 'contributed', title: 'Contributed templates', keywords: ['--template', '-t', 'uuid', 'community', 'list --contributed'] },
      { id: 'template-url', title: 'Templates from a URL', keywords: ['--template-url', 'github', 'custom'] },
      { id: 'local-templates', title: 'Local templates and the cache', keywords: ['--local-templates', '--no-cache', 'offline', 'registry.v4.json'] },
    ],
  },
  {
    name: 'Commands',
    sections: [
      { id: 'cmd-list', title: 'list', keywords: ['ls', 'search', '--contributed', '--all', 'templates'] },
      { id: 'cmd-info', title: 'info', keywords: ['template details', 'uuid', 'flags'] },
      { id: 'cmd-preset', title: 'preset', keywords: ['save', 'list', 'delete', '--force', '--description'] },
      { id: 'cmd-health', title: 'health', keywords: ['node', 'npm', 'git', 'docker', 'pnpm', 'yarn', 'check'] },
      { id: 'cmd-cache', title: 'cache', keywords: ['stats', 'clear', '24 hours', 'offline'] },
    ],
  },
  {
    name: 'Reference',
    sections: [
      { id: 'docker', title: 'Docker', keywords: ['docker compose', 'Dockerfile', 'images', '--no-docker'] },
      { id: 'terminal-output', title: 'Terminal output', keywords: ['NO_COLOR', 'colours', 'colors', 'CI', 'DEBUG', 'windows'] },
      { id: 'changes', title: 'Changes from 2.x', keywords: ['upgrade', 'migration', 'breaking', '--styling', '--api-style', '--turbopack', 'v3'] },
    ],
  },
];

const SEARCH_INDEX: DocsSearchEntry[] = GROUPS.flatMap(g =>
  g.sections.map(s => ({ id: s.id, title: s.title, group: g.name, keywords: s.keywords })),
);

const sectionTitle = Object.fromEntries(SEARCH_INDEX.map(s => [s.id, s.title]));

/* ── Metadata ─────────────────────────────────────────── */

const title = 'Docs';
const description = `How to use the create-fs-app CLI: the wizard, every flag (including --dry-run and --auth jwt), presets, the ${templates.length} official templates, contributed templates, and the list, info, preset, health and cache commands. Requires ${NODE_REQUIREMENT}.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/docs' },
  openGraph: {
    title: `${title} · ${SITE_NAME}`,
    description,
    url: '/docs',
    images: [OG_IMAGE],
    siteName: SITE_NAME,
    locale: 'en_US',
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} · ${SITE_NAME}`,
    description,
    images: [OG_IMAGE],
  },
};

/* ── Building blocks ──────────────────────────────────── */

function Code({ label: kind, children, copy }: { label: string; children: string; copy?: string }) {
  return (
    <figure className={styles.code}>
      <figcaption className={styles.codeHead}>
        <span className="label">{kind}</span>
        {copy ? <CopyButton text={copy} subject="command" className={styles.codeCopy} /> : null}
      </figcaption>
      <pre tabIndex={0} aria-label={kind} className={kind === 'Output' ? styles.output : undefined}>
        <code>
          <CodeText lines={children.split('\n')} />
        </code>
      </pre>
    </figure>
  );
}

function Section({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id}>
        <a href={`#${id}`} className={styles.anchor}>
          {sectionTitle[id]}
        </a>
      </h2>
      {children}
    </section>
  );
}

const TABLE_ROLES: Record<string, string> = {
  thead: 'rowgroup',
  tbody: 'rowgroup',
  tr: 'row',
  th: 'columnheader',
  td: 'cell',
};

/** Text of the header cells, in column order. */
function columnNames(node: React.ReactNode): string[] {
  const names: string[] = [];
  Children.forEach(node, child => {
    if (!isValidElement<{ children?: React.ReactNode }>(child)) return;
    if (child.type === 'th') names.push(String(child.props.children ?? ''));
    else if (child.type === 'thead' || child.type === 'tr') names.push(...columnNames(child.props.children));
  });
  return names;
}

/**
 * Phones stack each row (CSS sets the table parts to display: block), so every
 * table part gets its role explicitly, which keeps the table semantics where a
 * display change would drop them, and every cell gets its column name for the
 * stacked label.
 */
function withRoles(node: React.ReactNode, columns: string[]): React.ReactNode {
  return Children.map(node, child => {
    if (!isValidElement<{ children?: React.ReactNode }>(child) || typeof child.type !== 'string') return child;
    const role = TABLE_ROLES[child.type];
    if (!role) return child;
    if (child.type === 'tr') {
      let column = 0;
      const cells = Children.map(child.props.children, cell => {
        if (!isValidElement<{ children?: React.ReactNode }>(cell) || typeof cell.type !== 'string') return cell;
        const label = cell.type === 'td' && column > 0 ? columns[column] : undefined;
        column += 1;
        return cloneElement(cell as React.ReactElement<Record<string, unknown>>, {
          role: TABLE_ROLES[cell.type],
          'data-label': label,
        });
      });
      return cloneElement(child as React.ReactElement<Record<string, unknown>>, { role }, cells);
    }
    return cloneElement(child as React.ReactElement<Record<string, unknown>>, { role }, withRoles(child.props.children, columns));
  });
}

function Table({ caption, children }: { caption: string; children: React.ReactNode }) {
  const columns = columnNames(children);
  return (
    <div className={styles.tableWrap} role="region" aria-label={caption} tabIndex={0}>
      <table className={columns.length > 2 ? `${styles.table} ${styles.labelled}` : styles.table} role="table">
        <caption className="visually-hidden">{caption}</caption>
        {withRoles(children, columns)}
      </table>
    </div>
  );
}

/** Inline code. A flag (`--frontend vue`) never breaks inside a word, so it moves to the next line whole. */
const C = ({ children }: { children: React.ReactNode }) => {
  const parts = Children.toArray(children);
  const flag = parts.every(p => typeof p === 'string' || typeof p === 'number') && parts.join('').startsWith('-');
  return <code className={flag ? styles.flag : undefined}>{children}</code>;
};

/* ── Page ─────────────────────────────────────────────── */

export default function DocsPage() {
  const defaultCommand = buildCommand({
    name: 'my-app',
    stack: defaultTemplate.stack,
    supportsDocker: defaultTemplate.supports.docker,
  });
  const dryRun = dryRunLines();
  const noTemplate = noTemplateExample();
  const authError = authErrorExample();
  const narrowFrontend = values.frontend.find(
    f => availableOptions(templates, 'backend', { monorepo: values.monorepo[0], frontend: f }).length === 1,
  );

  return (
    <main id="main" className={styles.page}>
      <DocsActiveLink />
      <header className={styles.head}>
        <div className={styles.headInner}>
          <h1 className={styles.title}>create-fs-app docs</h1>
          <p className={styles.lede}>
            How to run the CLI, every option it accepts, the templates it can create, and its commands.
          </p>
          <LogHeader
            className={styles.facts}
            cells={[
              { label: 'Package', value: SITE_NAME },
              { label: 'CLI', value: CLI_VERSION },
              { label: 'Node', value: NODE },
              { label: 'Templates', value: `${templates.length} official`, href: '/templates' },
            ]}
          />
        </div>
      </header>
      <div className={styles.shell}>
        <aside className={styles.side}>
          <div className={styles.sideInner}>
            <DocsSearch entries={SEARCH_INDEX} />
            <nav aria-label="Docs sections" className={styles.nav} data-docs-nav>
              {GROUPS.map(g => (
                <div key={g.name} className={styles.navGroup}>
                  <p className="label" id={`nav-${g.name.toLowerCase().replace(/\s+/g, '-')}`}>
                    {g.name}
                  </p>
                  <ul role="list" aria-labelledby={`nav-${g.name.toLowerCase().replace(/\s+/g, '-')}`}>
                    {g.sections.map(s => (
                      <li key={s.id}>
                        <a href={`#${s.id}`}>{s.title}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
        </aside>

        <div className={styles.main} data-docs-main>

          <Section id="install">
            <p>
              There is nothing to install globally. Run the CLI with <C>npx</C>; <C>@latest</C> always gets the newest
              version, because the CLI does not check for updates itself.
            </p>
            <Code label="Shell" copy="npx create-fs-app@latest my-app">
              npx create-fs-app@latest my-app
            </Code>
            <Table caption="Requirements">
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">Version</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Node.js</td>
                  <td>
                    <strong>{NODE_REQUIREMENT}</strong>. Older versions get a clear error and exit code 1.
                  </td>
                </tr>
                <tr>
                  <td>npm, pnpm or yarn</td>
                  <td>npm comes with Node.js</td>
                </tr>
                <tr>
                  <td>git</td>
                  <td>Optional, only for <C>git init</C> in the new project</td>
                </tr>
                <tr>
                  <td>Docker</td>
                  <td>Optional, runs the database of the generated project and builds its app images</td>
                </tr>
              </tbody>
            </Table>
            <p>
              <C>npx create-fs-app@latest health</C> checks these for you (see <a href="#cmd-health">health</a>).
            </p>
          </Section>

          <Section id="quick-start">
            <p>Pass a name and answer the wizard, or pass the whole stack and skip every question.</p>
            <Code label="Shell">
              {[
                '# Interactive wizard: asks for everything you did not pass',
                'npx create-fs-app@latest my-app',
                '',
                '# Pick your stack and skip all prompts',
                defaultCommand.text,
                '',
                '# Let the CLI choose defaults for anything missing',
                `npx create-fs-app@latest my-app --frontend ${values.frontend[values.frontend.length - 1]} --yes`,
                '',
                '# See what would be created, without writing anything',
                `npx create-fs-app@latest my-app --frontend next.js --backend ${values.backend.find(b => !AUTH_BACKENDS.includes(b)) ?? values.backend[0]} --dry-run`,
                '',
                '# Use a preset',
                `npx create-fs-app@latest my-app --preset ${PRESETS[0].name}`,
              ].join('\n')}
            </Code>
            <p>
              The <Link href="/builder">builder</Link> writes the full command for any stack, with the package manager,
              auth and extras you pick.
            </p>
          </Section>

          <Section id="wizard">
            <p>
              In a terminal, when the project name or a stack field is missing, a short wizard asks for it. Values you
              passed as flags or through <C>--preset</C> are filled in and their questions skipped.
            </p>
            <Table caption="Wizard steps">
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Choices</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Project name</td>
                  <td>Validated as an npm package name and checked against existing folders</td>
                </tr>
                {(['monorepo', 'frontend', 'backend', 'database', 'orm'] as const).map(f => (
                  <tr key={f}>
                    <td>{f === 'orm' ? 'ORM' : f.charAt(0).toUpperCase() + f.slice(1)}</td>
                    <td>{list(values[f].map(v => label(f, v)))}</td>
                  </tr>
                ))}
                <tr>
                  <td>Package manager</td>
                  <td>{list([...PACKAGE_MANAGERS])} (default: the one you ran the CLI with)</td>
                </tr>
                <tr>
                  <td>Extras</td>
                  <td>
                    ESLint, Prettier, Docker (only for templates with Docker files), GitHub Actions CI, initialize git
                  </td>
                </tr>
                <tr>
                  <td>Authentication</td>
                  <td>None or JWT (only for {authLabels})</td>
                </tr>
                <tr>
                  <td>Install dependencies</td>
                  <td>Yes or no (default: no)</td>
                </tr>
                <tr>
                  <td>Review</td>
                  <td>Create project, Change an answer, or Cancel</td>
                </tr>
              </tbody>
            </Table>
            <p>
              Every list only shows values that have a template with your earlier answers:{' '}
              {restrictions().join(' ')} When only one value is left, the wizard picks it and says so.
            </p>
            <p>
              The <strong>Review</strong> step shows the layer log of the project (each app and package with its
              framework version and port) and your extras, auth and install choice. <em>Change an answer</em> asks
              again for the answer you pick; later stack answers that no longer fit are asked again too. Ctrl+C prints{' '}
              <C>Cancelled</C> and exits without writing anything.
            </p>
            <Code label="Output">{reviewLines().join('\n')}</Code>
            <p>
              After you confirm, the CLI copies the template, sets the package names and your project name, applies
              your extras, runs <C>git init</C> (unless <C>--no-git</C>) and installs dependencies only if you asked.
              It ends with <C>✓ &lt;name&gt; is ready</C>, the layer log and the next steps: <C>cd</C>, install, copy
              the <C>.env.example</C> files, <C>docker compose up -d</C> when the project has a compose file, and{' '}
              <C>&lt;pm&gt; run dev</C>.
            </p>
          </Section>

          <Section id="stack-flags">
            <p>Pass the stack as flags to skip those questions. Values are case-insensitive.</p>
            <Table caption="Stack flags and their values">
              <thead>
                <tr>
                  <th scope="col">Flag</th>
                  <th scope="col">Values</th>
                  <th scope="col">Aliases</th>
                </tr>
              </thead>
              <tbody>
                {FIELDS.map(f => (
                  <tr key={f}>
                    <td>
                      <C>--{f}</C>
                    </td>
                    <td>
                      {values[f].map((v, i) => (
                        <span key={v}>
                          {i > 0 ? ', ' : null}
                          <C>{v}</C>
                        </span>
                      ))}
                    </td>
                    <td>
                      {Object.entries(ALIASES[f] ?? {}).map(([alias, value], i) => (
                        <span key={alias}>
                          {i > 0 ? ', ' : null}
                          <C>{alias}</C> → <C>{value}</C>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>
                    <C>--package-manager</C>
                  </td>
                  <td>
                    {PACKAGE_MANAGERS.map((pm, i) => (
                      <span key={pm}>
                        {i > 0 ? ', ' : null}
                        <C>{pm}</C>
                      </span>
                    ))}
                  </td>
                  <td />
                </tr>
                <tr>
                  <td>
                    <C>--auth</C>
                  </td>
                  <td>
                    <C>none</C>, <C>jwt</C> (<C>jwt</C> only with{' '}
                    {AUTH_BACKENDS.map((b, i) => (
                      <span key={b}>
                        {i > 0 ? ' or ' : null}
                        <C>{b}</C>
                      </span>
                    ))}
                    )
                  </td>
                  <td />
                </tr>
                <tr>
                  <td>
                    <C>--preset</C>
                  </td>
                  <td>
                    A built-in or saved preset name (see <a href="#presets">Presets</a>)
                  </td>
                  <td />
                </tr>
              </tbody>
            </Table>
            <p>
              You do not need to pass a field that has only one possible value.
              {narrowFrontend ? (
                <>
                  {' '}
                  For example <C>--frontend {narrowFrontend}</C> picks{' '}
                  {label(
                    'backend',
                    availableOptions(templates, 'backend', { monorepo: values.monorepo[0], frontend: narrowFrontend })[0],
                  )}
                  .
                </>
              ) : null}{' '}
              {values.monorepo.length === 1 ? (
                <>
                  <C>--monorepo</C> is always <C>{values.monorepo[0]}</C>.
                </>
              ) : null}
            </p>
          </Section>

          <Section id="missing-values">
            <ul className={styles.list}>
              <li>
                <strong>In a terminal</strong>, the wizard asks for the missing values.
              </li>
              <li>
                <strong>With </strong>
                <C>--yes</C>, missing values get defaults ({stackLabel(defaultTemplate)} when they fit, otherwise the
                first value that fits).
              </li>
              <li>
                <strong>Without a terminal</strong> (CI, scripts, piped input) and without <C>--yes</C>, the CLI exits
                with code 1, lists the missing flags and their values, and suggests the <C>--yes</C> defaults. It never
                prompts when stdin or stdout is not a terminal, or when the <C>CI</C> variable is set.
              </li>
            </ul>
            <Code label="Output">{missingExample()}</Code>
            <p>A value without a template exits with code 1 and names the values that fit:</p>
            {noTemplate ? <Code label="Output">{noTemplate}</Code> : null}
            <p>
              <strong>Exit codes.</strong> 0 when the project was created (or the dry run finished). 1 when a check
              fails: an unavailable option, an invalid name, a missing template or a failed download. Option parse
              errors, such as an unknown option, print commander&apos;s one-line <C>error: …</C> message and also exit
              1. If scaffolding fails, the CLI removes the folder it created, so you can retry.
            </p>
          </Section>

          <Section id="output-flags">
            <p>These change what the generated project contains. The defaults match a plain run of the wizard.</p>
            <Table caption="Output flags">
              <thead>
                <tr>
                  <th scope="col">Flag</th>
                  <th scope="col">Effect</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <C>--eslint</C> / <C>--no-eslint</C>
                  </td>
                  <td>Keep (default) or remove the ESLint configs, lint scripts and the turbo lint task</td>
                </tr>
                <tr>
                  <td>
                    <C>--prettier</C> / <C>--no-prettier</C>
                  </td>
                  <td>Keep (default) or remove Prettier and the format script</td>
                </tr>
                <tr>
                  <td>
                    <C>--docker</C> / <C>--no-docker</C>
                  </td>
                  <td>
                    Keep (default) or remove the Docker files
                    {noDockerTemplates.length > 0
                      ? `. ${list(noDockerTemplates.map(stackLabel), 'and')} ${noDockerTemplates.length === 1 ? 'has' : 'have'} none`
                      : ''}
                  </td>
                </tr>
                <tr>
                  <td>
                    <C>--welcome</C> / <C>--no-welcome</C>
                  </td>
                  <td>
                    Use the welcome page as the start page (default): it checks that the frontend, the backend and
                    the database are connected and shows the command that fixes a broken part. With{' '}
                    <C>--no-welcome</C> the project keeps the template&apos;s plain start page
                  </td>
                </tr>
                <tr>
                  <td>
                    <C>--ci</C> / <C>--no-ci</C>
                  </td>
                  <td>Add a GitHub Actions CI workflow (default: no)</td>
                </tr>
                <tr>
                  <td>
                    <C>--agents</C> <C>&lt;list&gt;</C>
                  </td>
                  <td>
                    Every project has an <C>AGENTS.md</C> (commands, layout, how to add a resource, testing, files not
                    to edit). <C>--agents</C> also writes a pointer file to it for the tools you name:{' '}
                    <C>claude</C> (<C>CLAUDE.md</C>), <C>cursor</C> (<C>.cursor/rules/project.mdc</C>),{' '}
                    <C>copilot</C> (<C>.github/copilot-instructions.md</C>) and <C>kiro</C> (
                    <C>.kiro/steering/project.md</C>), as a comma-separated list, <C>all</C> or <C>none</C> (default: <C>AGENTS.md</C>{' '}
                    only). Saved in presets
                  </td>
                </tr>
                <tr>
                  <td>
                    <C>--no-git</C>
                  </td>
                  <td>Skip git initialization</td>
                </tr>
                <tr>
                  <td>
                    <C>--install</C>
                  </td>
                  <td>Install dependencies after scaffolding (default: no)</td>
                </tr>
                <tr>
                  <td>
                    <C>--dry-run</C>
                  </td>
                  <td>
                    Show what would be created without writing anything (see <a href="#dry-run">Dry run</a>)
                  </td>
                </tr>
                <tr>
                  <td>
                    <C>-y</C>, <C>--yes</C>
                  </td>
                  <td>Use defaults for missing options, with no prompts</td>
                </tr>
                <tr>
                  <td>
                    <C>-V</C>, <C>--version</C> · <C>-h</C>, <C>--help</C>
                  </td>
                  <td>Print the version or the help</td>
                </tr>
              </tbody>
            </Table>
          </Section>

          <Section id="dry-run">
            <p>
              <C>--dry-run</C> resolves the template exactly like a real run and prints the template, the layer log, a{' '}
              <em>Would create</em> list, every customization, and whether git init and install would run. It creates
              no files and does not touch the cache. The last line is <C>Nothing was written.</C>
            </p>
            {dryRun ? (
              <>
                <Code label="Shell">{`create-fs-app ${DRY_RUN_ARGS}`}</Code>
                <Code label="Output">{dryRun.join('\n')}</Code>
                <p className={styles.note}>
                  Recorded from a checkout of the repo with <C>--local-templates</C>, so it lists file counts. For a
                  template it would download, the <em>Would create</em> list shows the layer folders and the download
                  URL instead.
                </p>
              </>
            ) : null}
          </Section>

          <Section id="auth">
            <p>
              <C>--auth jwt</C> (or JWT in the wizard) adds login to {authLabels} backends.{' '}
              {noAuthBackends.length > 0
                ? `It is not offered for ${list(noAuthBackends.map(b => label('backend', b)), 'and')}.`
                : null}{' '}
              The backend gets <C>POST /auth/login</C> and <C>GET /auth/me</C>. There is no default secret and no
              &ldquo;accept any password&rdquo; shortcut:
            </p>
            <ol className={styles.list}>
              <li>
                Set <C>JWT_SECRET</C> in <C>apps/backend/.env</C>, for example with <C>openssl rand -hex 32</C>. The
                backend refuses to start without it.
              </li>
              <li>
                Set <C>AUTH_USER_EMAIL</C>, then create the password hash and put it in{' '}
                <C>AUTH_USER_PASSWORD_HASH</C>.
              </li>
              <li>Log in and call the protected route.</li>
            </ol>
            <Code label="Shell">
              {[
                "cd apps/backend && npm run auth:hash-password -- 'your-password'",
                '',
                "curl -s -X POST http://localhost:3001/auth/login -H 'content-type: application/json' \\",
                `  -d '{"email":"you@example.com","password":"your-password"}'`,
                'curl -s http://localhost:3001/auth/me -H "Authorization: Bearer <access_token>"',
              ].join('\n')}
            </Code>
            <p>
              Wrong credentials get a 401. Passwords are checked with async scrypt from <C>node:crypto</C>, and tokens
              are signed and verified with HS256 only. For real user accounts, replace <C>verifyCredentials()</C> in{' '}
              <C>apps/backend/src/auth/credentials.ts</C> with a database lookup.
            </p>
            {authError ? <Code label="Output">{authError}</Code> : null}
          </Section>

          <Section id="presets">
            <p>
              A preset stores a stack and project options under a name. Flags you pass on top override it; preset stack
              values that no longer fit those flags are dropped and picked again.
            </p>
            <Table caption="Built-in presets">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Stack</th>
                  <th scope="col">Options</th>
                </tr>
              </thead>
              <tbody>
                {PRESETS.map(p => (
                  <tr key={p.name}>
                    <td>
                      <C>{p.name}</C>
                    </td>
                    <td>{stackLabel({ stack: { monorepo: 'turborepo', ...p.stack } })}</td>
                    <td>
                      {p.pm}
                      {p.off.length > 0 ? `, without ${list(p.off, 'and')}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Code label="Shell">
              {[
                '# Save a preset (stack fields you leave out get the --yes defaults)',
                'npx create-fs-app@latest preset save my-stack \\',
                '  --frontend react --backend express --database mongodb \\',
                '  --description "React + Express + MongoDB"',
                '',
                '# Use it, list presets, overwrite or delete one',
                'npx create-fs-app@latest new-project --preset my-stack',
                'npx create-fs-app@latest preset list',
                'npx create-fs-app@latest preset save my-stack --frontend next.js --force',
                'npx create-fs-app@latest preset delete my-stack',
              ].join('\n')}
            </Code>
            <p>
              Presets are stored in <C>~/.create-fs-app/presets/presets.json</C>. Built-ins are read-only. Presets saved
              with 2.x are converted when they are read.
            </p>
          </Section>

          <Section id="templates">
            <p>
              Official templates live in the <a href={templatesUrl}>templates folder</a> of the repo. Each is a
              Turborepo with <C>apps/frontend</C>, <C>apps/backend</C> and shared <C>packages/*</C>, in strict
              TypeScript. The <Link href="/templates">templates page</Link> shows each one&apos;s layers, versions and
              ports.
            </p>
            <Table caption="Official templates">
              <thead>
                <tr>
                  <th scope="col">Template</th>
                  <th scope="col">Stack</th>
                  <th scope="col">Docker</th>
                </tr>
              </thead>
              <tbody>
                {templates.map(t => (
                  <tr key={t.key}>
                    <td>
                      <Link href={`/templates#${t.key}`}>
                        <C>{t.key}</C>
                      </Link>
                    </td>
                    <td>{t.description}</td>
                    <td>{t.supports.docker ? 'yes' : 'no'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Section>

          <Section id="contributed">
            <p>
              Community templates are listed in the registry with a permanent UUID v4 (
              {contributedCount === 0 ? 'none yet' : `${contributedCount} today`}). List them, then scaffold one by its
              UUID:
            </p>
            <Code label="Shell">
              {[
                'npx create-fs-app@latest list --contributed      # UUID and contributor',
                'npx create-fs-app@latest my-app --template <uuid>',
              ].join('\n')}
            </Code>
            <p>
              <C>-t</C> is short for <C>--template</C>. To add a template, read the{' '}
              <a href={contributingUrl}>template contribution guide</a>.
            </p>
          </Section>

          <Section id="template-url">
            <p>
              <C>--template-url</C> scaffolds from any GitHub repository or folder. The CLI downloads it as a tarball,
              so git is not needed. A URL without <C>/tree/&lt;branch&gt;</C> uses the repository&apos;s default
              branch.
            </p>
            <Code label="Shell">
              {[
                'npx create-fs-app@latest my-app --template-url https://github.com/owner/repo',
                'npx create-fs-app@latest my-app --template-url https://github.com/owner/repo/tree/main/path/to/template',
              ].join('\n')}
            </Code>
            <p>
              For these templates the CLI only sets the root package name and <C>packageManager</C>, replaces{' '}
              <C>{'{{PROJECT_NAME}}'}</C>, applies the pnpm workspace settings for <C>--package-manager pnpm</C>, and
              adds CI with <C>--ci</C>. <C>--auth jwt</C>, <C>--agents</C>, <C>--no-eslint</C>, <C>--no-prettier</C> and{' '}
              <C>--no-docker</C> are not applied, and the CLI warns.
            </p>
          </Section>

          <Section id="local-templates">
            <p>
              <C>--local-templates &lt;dir&gt;</C> takes a folder that contains <C>registry.v4.json</C> (<C>templates/</C>{' '}
              in a checkout of this repo). The CLI reads that registry and composes the stack from the parts on disk,
              with no network access.
            </p>
            <Code label="Shell">
              {`npx create-fs-app@latest my-app ${defaultCommand.args.slice(1).join(' ')} \\\n  --local-templates /path/to/create-fs-app/templates`}
            </Code>
            <p>
              Downloaded templates are cached in <C>~/.create-fs-app/cache</C> for 24 hours; after that the CLI
              downloads them again, and when you are offline it uses the old copy and warns. The registry is cached for
              1 hour, and a copy ships with the CLI for offline use. <C>--no-cache</C> skips the template cache for one
              run; <a href="#cmd-cache">cache</a> shows or clears it.
            </p>
          </Section>

          <Section id="cmd-list">
            <p>
              Lists official templates grouped by frontend, one line each with the backend, the database and ORM, and
              notes (<C>no Docker</C>, <C>JWT available</C>). Contributed templates follow with their author and{' '}
              <C>--template &lt;uuid&gt;</C>. Alias: <C>ls</C>.
            </p>
            <Code label="Shell">
              {[
                'npx create-fs-app@latest list                 # official templates',
                'npx create-fs-app@latest list --contributed   # community templates',
                'npx create-fs-app@latest list --all           # both',
                `npx create-fs-app@latest list ${values.orm[values.orm.length - 1]}       # keyword search`,
              ].join('\n')}
            </Code>
          </Section>

          <Section id="cmd-info">
            <p>
              Shows one template, found by key, part of a key, or UUID: its description, layer log, features and, for
              official templates, the exact flags that select it.
            </p>
            <Code label="Shell">{`npx create-fs-app@latest info ${defaultTemplate.key}`}</Code>
          </Section>

          <Section id="cmd-preset">
            <Code label="Shell">
              {[
                'npx create-fs-app@latest preset list',
                'npx create-fs-app@latest preset save <name> [stack flags] [--description "..."] [--force]',
                'npx create-fs-app@latest preset delete <name>',
              ].join('\n')}
            </Code>
            <p>
              <C>preset save</C> fills stack fields you leave out with the <C>--yes</C> defaults. See{' '}
              <a href="#presets">Presets</a>.
            </p>
          </Section>

          <Section id="cmd-health">
            <Code label="Shell" copy="npx create-fs-app@latest health">
              npx create-fs-app@latest health
            </Code>
            <p>
              Required: Node.js {NODE} and npm. Optional: git (only for <C>git init</C>), Docker (binary and daemon),
              pnpm and yarn. It exits with code 1 only when a required tool is missing.
            </p>
          </Section>

          <Section id="cmd-cache">
            <Code label="Shell">
              {[
                'npx create-fs-app@latest cache stats   # cache size and template count',
                'npx create-fs-app@latest cache clear   # remove cached templates and the cached registry',
              ].join('\n')}
            </Code>
          </Section>

          <Section id="docker">
            <p>
              {dockerTemplates.length} of the {templates.length} templates include a <C>docker-compose.yml</C> for the
              database and a Dockerfile for <C>apps/frontend</C> and <C>apps/backend</C>. The images build from the
              project root after you install dependencies, from your npm, pnpm or yarn lockfile. Each template&apos;s
              README has the build and run commands.
            </p>
            <Code label="Shell">docker compose up -d</Code>
            <p>
              <C>--no-docker</C> removes these files.
              {noDockerTemplates.map(t => (
                <span key={t.key}>
                  {' '}
                  {stackLabel(t)} has no Docker files
                  {t.layers?.database?.notes?.length ? `: ${t.layers.database.notes.join(', ')}` : ''}.
                </span>
              ))}
            </p>
          </Section>

          <Section id="terminal-output">
            <p>
              Colours and symbols are only for terminals. <C>NO_COLOR</C>, output that is not a terminal (pipes,
              files), <C>CI</C> and <C>TERM=dumb</C> give plain text. Terminals that report 24-bit colour get the full
              palette, others 16 colours. Legacy Windows consoles get ASCII symbols (<C>|-</C>, <C>+</C>, <C>x</C>).
              Warnings print as <C>Warning: …</C> on stderr. Set <C>DEBUG=1</C> to see the stack trace of an error.
            </p>
          </Section>

          <Section id="changes">
            <p>What changed for people who used create-fs-app 2.x:</p>
            <ul className={styles.list}>
              <li>
                {NODE_REQUIREMENT} is required (was 18). Node 20 is no longer supported from 3.3.
              </li>
              <li>
                Templates come from the <a href={templatesUrl}>templates folder</a> of this repo instead of the old
                separate templates repository.
              </li>
              <li>
                Only exact stack matches are scaffolded. 2.x silently picked a close template; 3.x exits 1 and names the
                values that fit. Values with no template (Nx, Angular, Nuxt, Koa, MySQL, TypeORM) are gone.
              </li>
              <li>
                Without a terminal the CLI no longer prompts. Pass the flags or <C>--yes</C>.
              </li>
              <li>
                <C>--styling</C>, <C>--api-style</C> and <C>--turbopack</C> / <C>--no-turbopack</C> are no longer
                options. They are still accepted but ignored with a warning: every template uses Tailwind CSS and REST,
                and Next.js 16 already uses Turbopack. Presets that contain them still load.
              </li>
              <li>Errors exit with code 1 (2.x exited 0).</li>
              <li>
                New: the wizard only offers stacks that exist and ends with a review step, <C>--dry-run</C>, stack
                aliases, <C>info</C> prints the exact flags, and the CLI prints the next steps after scaffolding.
              </li>
            </ul>
            <p>
              Something missing or wrong? <a href={ISSUES_URL}>Open an issue</a> or read the{' '}
              <a href={`${REPO_URL}#readme`}>README</a>.
            </p>
          </Section>
        </div>
      </div>
    </main>
  );
}
