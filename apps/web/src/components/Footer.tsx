import Link from 'next/link';
import BrandMark from './core/BrandMark';
import { contributingUrl, templatesUrl } from '@/lib/registry';
import { CLI_VERSION, ISSUES_URL, LICENSE_URL, NPM_URL, REPO_URL, TAGLINE } from '@/lib/site';
import styles from './Footer.module.css';

const siteLinks = [
  { href: '/builder', label: 'Builder' },
  { href: '/templates', label: 'Templates' },
  { href: '/docs', label: 'Docs' },
];

const projectLinks = [
  { href: REPO_URL, label: 'GitHub' },
  { href: NPM_URL, label: 'npm' },
  { href: templatesUrl, label: 'Templates folder' },
  { href: contributingUrl, label: 'Contribute a template' },
  { href: ISSUES_URL, label: 'Issues' },
];

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brandBlock}>
          <Link className={styles.brand} href="/">
            <BrandMark size={24} />
            create-fs-app
          </Link>
          <p className={styles.tagline}>{TAGLINE}</p>
        </div>
        <nav className={styles.group} aria-labelledby="footer-site">
          <p id="footer-site" className="label">
            Site
          </p>
          <ul role="list">
            {siteLinks.map(link => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav className={styles.group} aria-labelledby="footer-project">
          <p id="footer-project" className="label">
            Project
          </p>
          <ul role="list">
            {projectLinks.map(link => (
              <li key={link.label}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className={styles.base}>
        <p>
          CLI <code>{CLI_VERSION}</code> · <a href={LICENSE_URL}>ISC license</a>
        </p>
        <p>
          <code>npx create-fs-app@latest</code>
        </p>
      </div>
    </footer>
  );
}
