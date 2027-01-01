import type { Metadata } from 'next';
import { OG_IMAGE } from '@/lib/og';
import Link from 'next/link';
import CodeText from '@/components/CodeText';
import CopyButton from '@/components/CopyButton';
import CoreColumn from '@/components/core/CoreColumn';
import LogHeader from '@/components/core/LogHeader';
import { COMMAND_PREFIX, buildCommand } from '@/lib/command';
import { contributedCount, contributingUrl, getTemplates, partsUrl, templatesUrl } from '@/lib/registry';
import { SITE_NAME } from '@/lib/site';
import { availableOptions, labelFor, layerRows, nodeRange } from '@/lib/stack';
import type { Template } from '@/lib/types';
import styles from './page.module.css';

const templates = getTemplates();
const PROJECT = 'my-app';

function list(values: string[]): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
}

const frontends = availableOptions(templates, 'frontend', {});
const groups = frontends.map(frontend => ({
  frontend,
  label: labelFor(templates, 'frontend', frontend),
  items: templates.filter(t => t.stack.frontend === frontend),
}));

const title = 'Templates';
const description = `The ${templates.length} official create-fs-app templates, each a Turborepo with a ${list(
  groups.map(g => g.label),
)} frontend, a backend service and a database: layers, versions, ports and the command for each.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/templates' },
  openGraph: {
    title: `${title} · ${SITE_NAME}`,
    description,
    url: '/templates',
    images: [OG_IMAGE],
    siteName: SITE_NAME,
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${title} · ${SITE_NAME}`,
    description,
    images: [OG_IMAGE],
  },
};

function stackName(t: Template): string {
  return (['frontend', 'backend', 'database', 'orm'] as const).map(f => labelFor(templates, f, t.stack[f])).join(' + ');
}

function TemplateCard({ template: t }: { template: Template }) {
  const rows = layerRows(t);
  const command = buildCommand({ name: PROJECT, stack: t.stack, supportsDocker: t.supports.docker });
  const headingId = `${t.key}-title`;
  return (
    <article id={t.key} className={styles.card} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.cardTitle}>
        {stackName(t)}
      </h3>
      <LogHeader
        className={styles.cardHeader}
        cells={[
          { label: 'Template', value: t.key },
          { label: 'Layers', value: rows.length },
          { label: 'Node', value: t.node ? nodeRange(t.node) : 'any' },
          { label: 'Docker', value: t.supports.docker ? 'yes' : 'no' },
        ]}
      />
      <div className={styles.cardBody}>
        <CoreColumn rows={rows} size="compact" label={`Layers of ${t.key}`} className={styles.core} />
        <div className={styles.about}>
          <p className={styles.description}>{t.description}</p>
          <ul className={styles.features} role="list">
            {t.features.map(feature => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
        <div className={styles.use}>
          <div className={`${styles.command} on-ink`} role="group" aria-label={`Command for ${t.key}`}>
            <code className="visually-hidden">{command.text}</code>
            <code className={styles.lines} aria-hidden="true">
              {command.lines.map((line, i) => (
                <span key={line} className={i === 0 ? styles.first : undefined}>
                  {i === 0 ? (
                    <>
                      {COMMAND_PREFIX} <b>{PROJECT}</b>
                    </>
                  ) : (
                    line
                  )}
                  {i < command.lines.length - 1 ? ' \\' : null}
                </span>
              ))}
            </code>
            <CopyButton text={command.text} tone="ink" />
          </div>
          <dl className={styles.facts}>
            <div>
              <dt className="label">ID</dt>
              <dd className="mono">{t.id}</dd>
            </div>
          </dl>
          <p className={styles.links}>
            <a href={partsUrl}>Parts on GitHub</a>
          </p>
        </div>
      </div>
    </article>
  );
}

export default function TemplatesPage() {
  return (
    <main id="main">
      <header className={styles.head}>
        <div className={styles.headInner}>
          <h1 className={styles.title}>{`${templates.length} official templates`}</h1>
          <div className={styles.intro}>
            <p>
              Each template is a Turborepo with <code>apps/frontend</code>, <code>apps/backend</code> and shared{' '}
              <code>packages/*</code>, composed from the <a href={partsUrl}>parts</a> in the{' '}
              <a href={templatesUrl}>templates folder</a> of the repo. The CLI
              and this site only offer these stacks. To change the package manager, auth or extras, use the{' '}
              <Link href="/builder">builder</Link>.
            </p>
            <nav aria-label="Template groups" className={styles.jump}>
              <ul role="list">
                {groups.map(g => (
                  <li key={g.frontend}>
                    <a href={`#${g.frontend}`}>
                      {g.label} <span className="num">{g.items.length}</span>
                    </a>
                  </li>
                ))}
                <li>
                  <a href="#contributed">
                    Contributed <span className="num">{contributedCount}</span>
                  </a>
                </li>
              </ul>
            </nav>
          </div>
        </div>
      </header>

      {groups.map(g => (
        <section key={g.frontend} id={g.frontend} className={styles.group} aria-labelledby={`${g.frontend}-group`}>
          <div className={styles.groupInner}>
            <h2 id={`${g.frontend}-group`} className={styles.groupTitle}>
              {g.label}
              <span className={styles.count}>
                {g.items.length} {g.items.length === 1 ? 'template' : 'templates'}
              </span>
            </h2>
            <div className={styles.cards}>
              {g.items.map(t => (
                <TemplateCard key={t.key} template={t} />
              ))}
            </div>
          </div>
        </section>
      ))}

      <section id="contributed" className={styles.group} aria-labelledby="contributed-title">
        <div className={`${styles.groupInner} ${styles.contributed}`}>
          <h2 id="contributed-title" className={styles.groupTitle}>
            Contributed templates
            <span className={styles.count}>
              {contributedCount} {contributedCount === 1 ? 'template' : 'templates'}
            </span>
          </h2>
          <div className={styles.contributedBody}>
            <p>
              {contributedCount === 0
                ? 'No community templates are in the registry yet. '
                : `The registry lists ${contributedCount} community ${contributedCount === 1 ? 'template' : 'templates'}. `}
              Each contributed template has a permanent UUID. List them with the CLI and scaffold one by its UUID:
            </p>
            <pre className={styles.shell} tabIndex={0} aria-label="Contributed template commands">
              <code>
                <CodeText
                  lines={['npx create-fs-app@latest list --contributed', `npx create-fs-app@latest ${PROJECT} --template <uuid>`]}
                />
              </code>
            </pre>
            <p>
              <a href={contributingUrl}>How to contribute a template</a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
