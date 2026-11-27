'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Star, ArrowUpRight } from 'lucide-react';

const navLinks = [
  { href: '/', label: 'home' },
  { href: '/builder', label: 'builder' },
  { href: '/templates', label: 'templates' },
  { href: '/docs', label: 'docs' },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <nav className="nav">
      <div className="nav-inner">
        <Link className="brand" href="/">
          <span className="prompt">$</span>create-fs-app
          <span className="ver">v2.0.5</span>
        </Link>
        <div className="nav-links">
          {navLinks.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </div>
        <a
          className="nav-gh"
          href="https://github.com/Om-jannu/create-fs-app"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Star size={12} /> github <ArrowUpRight size={12} />
        </a>
      </div>
    </nav>
  );
}
