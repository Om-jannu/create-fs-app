'use client';

import { useEffect } from 'react';

/**
 * Marks the docs sidebar link of the section in view with aria-current.
 * Watches `[data-docs-main] h2[id]` and updates `[data-docs-nav] a`. Renders nothing.
 */
export default function DocsActiveLink() {
  useEffect(() => {
    const headings = Array.from(document.querySelectorAll<HTMLHeadingElement>('[data-docs-main] h2[id]'));
    if (headings.length === 0) return;

    const setActive = (id: string) => {
      document.querySelectorAll<HTMLAnchorElement>('[data-docs-nav] a').forEach(a => {
        if (a.getAttribute('href') === `#${id}`) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };

    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.filter(e => e.isIntersecting).map(e => (e.target as HTMLElement).id);
        if (visible.length === 0) return;
        const first = headings.find(h => visible.includes(h.id));
        if (first) setActive(first.id);
      },
      { rootMargin: '0px 0px -70% 0px', threshold: 0 },
    );

    headings.forEach(h => observer.observe(h));
    return () => observer.disconnect();
  }, []);

  return null;
}
