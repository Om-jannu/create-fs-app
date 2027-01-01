import type { Metadata } from 'next';
import { OG_IMAGE } from '@/lib/og';
import Builder, { type BuilderTemplate } from '@/components/builder/Builder';
import { getTemplates, templateSourceUrl } from '@/lib/registry';
import { SITE_NAME } from '@/lib/site';
import styles from './page.module.css';

const templates = getTemplates();

const title = 'Builder';
const description = `Pick a frontend, backend, database, ORM, package manager, auth and extras, and copy the create-fs-app command. Only the ${templates.length} stacks that have a template can be picked.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/builder' },
  openGraph: {
    title: `${title} · ${SITE_NAME}`,
    description,
    url: '/builder',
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

export default function BuilderPage() {
  const builderTemplates: BuilderTemplate[] = templates.map(
    ({ key, description: about, features, stack, supports, auth, node, layers }) => ({
      key,
      description: about,
      features,
      stack,
      supports,
      auth,
      node,
      layers,
      sourceUrl: templateSourceUrl(key),
    }),
  );

  return (
    <main id="main">
      <header className={styles.head}>
        <div className={styles.headInner}>
          <h1 className={styles.title}>Pick a stack. Copy the command.</h1>
          <p className={styles.intro}>
            Every option is a real CLI flag. Stacks without a template cannot be picked, and with a name and all
            four stack flags the CLI runs without asking anything.
          </p>
        </div>
      </header>
      <Builder templates={builderTemplates} initial={templates[0].stack} />
    </main>
  );
}
