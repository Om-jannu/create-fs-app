'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import BrandMark from './core/BrandMark';
import styles from './Nav.module.css';

const links = [
  { href: '/builder', label: 'Builder' },
  { href: '/templates', label: 'Templates' },
  { href: '/docs', label: 'Docs' },
];

export default function Nav({ repoUrl }: { repoUrl: string }) {
  const pathname = usePathname();
  return (
    <header className={styles.bar}>
      <nav className={styles.inner} aria-label="Main">
        <Link className={styles.brand} href="/" aria-current={pathname === '/' ? 'page' : undefined}>
          <BrandMark />
          create-fs-app
        </Link>
        <ul className={styles.links} role="list">
          {links.map(({ href, label }) => (
            <li key={href}>
              <Link
                className={styles.link}
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
              >
                {label}
              </Link>
            </li>
          ))}
          <li>
            <a className={`${styles.link} ${styles.boxed}`} href={repoUrl}>
              GitHub
            </a>
          </li>
        </ul>
      </nav>
    </header>
  );
}
