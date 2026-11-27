'use client';

import { useEffect } from 'react';

/** Highlights the sidebar link matching whichever h2 is currently in view. Renders nothing. */
export default function DocsActiveLink() {
  useEffect(() => {
    const headings = Array.from(document.querySelectorAll<HTMLHeadingElement>('.docs-main h2[id]'));
    if (headings.length === 0) return;

    const setActive = (id: string) => {
      document.querySelectorAll<HTMLAnchorElement>('.docs-side a').forEach(a => {
        a.classList.toggle('active', a.getAttribute('href') === `#${id}`);
      });
    };

    const observer = new IntersectionObserver(
      entries => {
        const visible = entries.filter(e => e.isIntersecting).map(e => (e.target as HTMLElement).id);
        if (visible.length === 0) return;
        const first = headings.find(h => visible.includes(h.id));
        if (first) setActive(first.id);
      },
      { rootMargin: '0px 0px -70% 0px', threshold: 0 }
    );

    headings.forEach(h => observer.observe(h));
    return () => observer.disconnect();
  }, []);

  return null;
}
