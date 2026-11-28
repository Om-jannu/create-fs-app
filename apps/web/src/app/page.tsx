import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import CopyButton from '@/components/CopyButton';
import { HATCH_ID } from '@/components/core/HatchDefs';
import HomeDrill, { type DrillTemplate } from '@/components/home/HomeDrill';
import { buildCommand } from '@/lib/command';
import { getDownloads } from '@/lib/downloads';
import { layerLogLines } from '@/lib/layer-log';
import { nextSteps } from '@/lib/next-steps';
import { getTemplates } from '@/lib/registry';
import { CLI_NODE, CLI_VERSION, DESCRIPTION, LICENSE_URL, NPM_URL, REPO_URL, SITE_NAME, SITE_URL, TAGLINE } from '@/lib/site';
import { availableOptions, dataPairs, labelFor, layerRows, nodeRange } from '@/lib/stack';
import type { LayerKey, LayerRow, PackageManager, Template } from '@/lib/types';
import styles from './page.module.css';

// The npm downloads figure is fetched with a one-day revalidate; the page follows it.
export const revalidate = 86400;

const templates = getTemplates();
const defaultTemplate = templates[0];
const PROJECT = 'my-app';
/** The shown command passes no --package-manager, so the CLI uses npm. */
const PACKAGE_MANAGER: PackageManager = 'npm';

function list(values: string[], last = 'or'): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} ${last} ${values[values.length - 1]}`;
}

const frontendLabels = availableOptions(templates, 'frontend', {}).map(v => labelFor(templates, 'frontend', v));
const backendLabels = availableOptions(templates, 'backend', {}).map(v => labelFor(templates, 'backend', v));

const title = `${SITE_NAME} · Full-stack TypeScript monorepo in one command`;
const description = `One command generates a Turborepo with a frontend app, a backend service and a database already connected. ${templates.length} official templates: ${list(frontendLabels)} with ${list(backendLabels)}.`;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  openGraph: {
    title,
    description,
    url: '/',
    siteName: SITE_NAME,
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
  },
};

/* ── Layers explained ─────────────────────────────────── */

const LAYER_ORDER: LayerKey[] = ['frontend', 'packages', 'backend', 'orm', 'database'];

const LAYER_TEXT: Record<Exclude<LayerKey, 'database'>, string> = {
  frontend: 'The web app, its own package in the Turborepo.',
  packages: 'Shared ESLint and TypeScript configs that both apps use.',
  backend: 'The API, a separate service next to the frontend, with REST routes.',
  orm: 'Schema and database client code, inside the backend.',
};

function unique(values: string[]): string[] {
  return values.filter((v, i) => v !== '' && values.indexOf(v) === i);
}

interface LayerSummary {
  layer: LayerKey;
  paths: string[];
  values: string[];
  notes: string[];
  text: string;
}

function databaseText(): string {
  const docker = unique(templates.filter(t => t.supports.docker).map(t => labelFor(templates, 'database', t.stack.database)));
  const parts = [`${list(docker, 'and')} run in Docker Compose.`];
  for (const t of templates.filter(x => !x.supports.docker)) {
    const db = t.layers?.database;
    const notes = db?.notes?.length ? `: ${db.notes.join(' · ')}` : '';
    parts.push(`${db?.name ?? t.stack.database} needs no Docker${notes}.`);
  }
  return unique(parts).join(' ');
}

function layerSummaries(): LayerSummary[] {
  const all = templates.map(t => layerRows(t, { docker: false }));
  return LAYER_ORDER.map(layer => {
    const rows = all.flatMap(r => r.filter(row => row.layer === layer));
    return {
      layer,
      paths: unique(rows.map(r => r.path)),
      values: unique(rows.map(r => [r.name, r.port].filter(Boolean).join(' '))),
      // Database notes are already part of its sentence.
      notes: layer === 'database' ? [] : unique(rows.flatMap(r => r.notes)),
      text: layer === 'database' ? databaseText() : LAYER_TEXT[layer],
    };
  });
}

/* ── The CLI session (packages/cli/src/cli/output.ts renderSuccess) ── */

interface SessionLine {
  text: string;
  kind?: 'prompt' | 'dim' | 'head';
}

function sessionLines(): SessionLine[] {
  const t = defaultTemplate;
  const cmd = buildCommand({ name: PROJECT, stack: t.stack, supportsDocker: t.supports.docker });
  const facts = [labelFor(templates, 'monorepo', t.stack.monorepo), PACKAGE_MANAGER, t.node ? `node ${nodeRange(t.node)}` : '']
    .filter(Boolean)
    .join(' · ');
  return [
    { text: `$ ${cmd.lines[0]} \\`, kind: 'prompt' },
    { text: `    ${cmd.lines.slice(1, 3).join(' ')} \\`, kind: 'prompt' },
    { text: `    ${cmd.lines.slice(3).join(' ')}`, kind: 'prompt' },
    { text: `create-fs-app v${CLI_VERSION}  Creating ${PROJECT}`, kind: 'dim' },
    { text: '✓ Template downloaded' },
    { text: '✓ Project customized' },
    { text: '✓ Git repository initialized' },
    { text: `✓ ${PROJECT} is ready` },
    { text: '' },
    { text: `  ${PROJECT}  ${facts}`, kind: 'head' },
    ...layerLogLines(layerRows(t)).map(text => ({ text })),
    { text: '' },
    { text: 'Next steps', kind: 'head' },
    // Docker stays on by default wherever the template supports it.
    ...nextSteps({
      name: PROJECT,
      templateKey: t.key,
      packageManager: PACKAGE_MANAGER,
      docker: t.supports.docker,
    }).map(text => ({ text: `  ${text}` })),
  ];
}

/** "Node.js 20.19 or newer" from an engines range such as ">=20.19.0". */
function nodeRequirement(range: string): string {
  const shown = nodeRange(range);
  return shown.startsWith('≥') ? `Node.js ${shown.slice(1)} or newer` : `Node.js ${shown}`;
}

/* ── Tray of templates, grouped by frontend like `create-fs-app list` ── */

const WEIGHTS: Record<LayerKey, number> = { frontend: 5, packages: 2, backend: 5, orm: 2, database: 4 };

function CoreStrip({ rows }: { rows: LayerRow[] }) {
  const total = rows.reduce((sum, r) => sum + WEIGHTS[r.layer], 0);
  const offsets = rows.map((_, i) => rows.slice(0, i).reduce((sum, r) => sum + WEIGHTS[r.layer], 0));
  return (
    <svg className={styles.strip} width="100%" height="16" aria-hidden="true" focusable="false">
      {rows.map((row, i) => {
        const start = (offsets[i] / total) * 100;
        const width = (WEIGHTS[row.layer] / total) * 100;
        return (
          <g key={row.layer}>
            <rect x={`${start}%`} y="0" width={`${width}%`} height="100%" fill={`url(#${HATCH_ID[row.layer]})`} />
            {start > 0 ? <line x1={`${start}%`} x2={`${start}%`} y1="0" y2="100%" /> : null}
          </g>
        );
      })}
    </svg>
  );
}

function groupedTemplates(): Array<{ frontend: string; items: Template[] }> {
  return availableOptions(templates, 'frontend', {}).map(frontend => ({
    frontend,
    items: templates.filter(t => t.stack.frontend === frontend),
  }));
}

function layerName(t: Template, field: 'frontend' | 'backend' | 'database' | 'orm'): string {
  const row = layerRows(t).find(r => r.layer === field);
  return row?.name || labelFor(templates, field, t.stack[field]);
}

/* ── How it differs (PRODUCT.md positioning only) ── */

const DIFFERENCES = [
  {
    name: 'create-fs-app',
    text: 'A separate frontend app and a real backend service in one Turborepo, already connected to a database.',
  },
  { name: 'create-turbo', text: 'An empty monorepo with no backend or database.' },
  { name: 'create-t3-app', text: 'A single Next.js app with tRPC.' },
  { name: 'Nx', text: 'Powerful generators that take a lot of setup.' },
];

export default async function HomePage() {
  const downloads = await getDownloads();
  const drillTemplates: DrillTemplate[] = templates.map(({ key, stack, supports, node, layers }) => ({
    key,
    stack,
    supports,
    node,
    layers,
  }));
  const command = buildCommand({
    name: PROJECT,
    stack: defaultTemplate.stack,
    supportsDocker: defaultTemplate.supports.docker,
  });
  const summaries = layerSummaries();
  const session = sessionLines();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    description: DESCRIPTION,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'macOS, Linux, Windows',
    softwareVersion: CLI_VERSION,
    softwareRequirements: nodeRequirement(CLI_NODE),
    url: SITE_URL,
    downloadUrl: NPM_URL,
    license: 'https://opensource.org/licenses/ISC',
    sameAs: [REPO_URL, NPM_URL],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  };

  return (
    <main id="main">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <HomeDrill templates={drillTemplates} dataPairs={dataPairs(templates)} initial={defaultTemplate.stack} />

      <section className={styles.section} aria-labelledby="layers-title">
        <div className={styles.split}>
          <div className={styles.aside}>
            <h2 id="layers-title">Five layers in every template.</h2>
            <p className={styles.note}>
              Each template is a Turborepo with the same layers in the same folders. What changes is the framework
              inside them.
            </p>
          </div>
          <div className={styles.body}>
            <ol className={styles.legend} role="list">
              {summaries.map(s => (
                <li key={s.layer} className={styles.legendRow}>
                  <svg className={styles.swatch} aria-hidden="true" focusable="false">
                    <rect width="100%" height="100%" fill={`url(#${HATCH_ID[s.layer]})`} />
                  </svg>
                  <div className={styles.legendText}>
                    <h3 className={styles.legendPaths}>
                      {s.paths.map(path => (
                        <code key={path}>{path}</code>
                      ))}
                    </h3>
                    <p>{s.text}</p>
                    {s.values.length > 0 ? (
                      <p className={styles.values}>
                        {s.values.map((value, i) => (
                          <span key={value}>
                            {i > 0 ? <span className={styles.sep}> / </span> : null}
                            {value}
                          </span>
                        ))}
                      </p>
                    ) : null}
                    {s.notes.length > 0 ? <p className={styles.notes}>{s.notes.join(' · ')}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="session-title">
        <div className={styles.split}>
          <div className={styles.aside}>
            <h2 id="session-title">What your terminal prints.</h2>
            <p className={styles.note}>
              The run for the default stack. The CLI logs the same layers you see above, then the commands that
              start the project.
            </p>
          </div>
          <div className={styles.body}>
            <figure className={styles.session}>
              <figcaption className={styles.sessionHead}>
                <span>
                  <span className="label">Command</span> <code>npx create-fs-app@latest</code>
                </span>
                <span>
                  <span className="label">CLI</span> <code>{CLI_VERSION}</code>
                </span>
                <span>
                  <span className="label">Timings</span> omitted
                </span>
              </figcaption>
              <pre className={styles.sessionBody} tabIndex={0} aria-label="Terminal output">
                {session.map((line, i) => (
                  <span key={i} className={line.kind ? styles[line.kind] : undefined}>
                    {line.text}
                    {'\n'}
                  </span>
                ))}
              </pre>
            </figure>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="tray-title">
        <div className={styles.split}>
          <div className={styles.aside}>
            <h2 id="tray-title">{templates.length} templates. All five layers in each.</h2>
            <p className={styles.note}>
              Every template is a maintained folder in the repo. The CLI and this site only offer stacks that have
              one.
            </p>
            <p className={styles.more}>
              <Link href="/templates">All templates</Link>
            </p>
          </div>
          <div className={styles.body}>
            <div className={styles.tray}>
              {groupedTemplates().map(group => (
                <div key={group.frontend} className={styles.trayGroup}>
                  <h3 className="label">{labelFor(templates, 'frontend', group.frontend)}</h3>
                  <ul className={styles.trayRow} role="list">
                    {group.items.map(t => (
                      <li key={t.key}>
                        <Link href={`/templates#${t.key}`} className={styles.box}>
                          <CoreStrip rows={layerRows(t)} />
                          <span className={styles.boxStack}>
                            {layerName(t, 'frontend')} · {layerName(t, 'backend')}
                          </span>
                          <span className={styles.boxData}>
                            {layerName(t, 'database')} · {layerName(t, 'orm')}
                          </span>
                          <span className={styles.boxKey}>{t.key}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="differs-title">
        <div className={styles.split}>
          <div className={styles.aside}>
            <h2 id="differs-title">How it differs.</h2>
          </div>
          <div className={styles.body}>
            <dl className={styles.compare}>
              {DIFFERENCES.map(d => (
                <div key={d.name} className={styles.compareRow}>
                  <dt>{d.name}</dt>
                  <dd>{d.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.close}`} aria-labelledby="close-title">
        <div className={styles.split}>
          <div className={styles.aside}>
            <h2 id="close-title">{TAGLINE}</h2>
          </div>
          <div className={styles.body}>
            <div className={`${styles.closeCommand} on-ink`}>
              {/* Wrap only between words and flag pairs, never inside "my-app" or "--backend". */}
              <code>
                {command.lines
                  .flatMap((line, i) => (i === 0 ? line.split(' ') : [line]))
                  .map((part, i) => (
                    <Fragment key={i}>
                      {i > 0 ? ' ' : null}
                      <span className={styles.nowrap}>{part}</span>
                    </Fragment>
                  ))}
              </code>
              <CopyButton text={command.text} tone="ink" />
            </div>
            <p className={styles.closeNote}>
              The default stack. <Link href="/builder">Change any option in the builder</Link>.
            </p>
            {downloads ? (
              <p className={styles.downloads}>
                <span className="num">{downloads.total.toLocaleString('en-US')}</span>
                {` downloads ${downloads.label}, from npm`}
              </p>
            ) : null}
            <ul className={styles.facts} role="list">
              <li>
                <a href={REPO_URL}>GitHub</a>
              </li>
              <li>
                <a href={NPM_URL}>npm</a>
              </li>
              <li>
                <a href={LICENSE_URL}>ISC license</a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
