'use client';

/**
 * Filters the docs sections by title and keywords and links to their anchors.
 * `/` focuses the field from anywhere on the page, Escape clears it, Enter
 * jumps to the first result. The index comes from the server-rendered page.
 */

import { useEffect, useId, useRef, useState } from 'react';
import styles from './DocsSearch.module.css';

export interface DocsSearchEntry {
  id: string;
  title: string;
  group: string;
  keywords: string[];
}

interface DocsSearchProps {
  entries: DocsSearchEntry[];
}

function matches(entry: DocsSearchEntry, terms: string[]): boolean {
  const haystack = [entry.title, entry.group, ...entry.keywords].join(' ').toLowerCase();
  return terms.every(term => haystack.includes(term));
}

export default function DocsSearch({ entries }: DocsSearchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = terms.length > 0 ? entries.filter(e => matches(e, terms)) : [];
  const statusId = `${id}-status`;

  function go(entryId: string) {
    window.location.hash = entryId;
  }

  return (
    <search className={styles.search}>
      <label htmlFor={`${id}-q`} className={`label ${styles.label}`}>
        Search the docs <kbd className={styles.kbd}>/</kbd>
      </label>
      <input
        ref={input}
        id={`${id}-q`}
        className={styles.input}
        type="search"
        value={query}
        placeholder="--dry-run, cache…"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={statusId}
        aria-controls={results.length > 0 ? `${id}-results` : undefined}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') {
            if (query) {
              e.preventDefault();
              setQuery('');
            } else {
              input.current?.blur();
            }
          } else if (e.key === 'Enter' && results[0]) {
            e.preventDefault();
            go(results[0].id);
          }
        }}
      />
      <p id={statusId} className={styles.status} role="status" aria-live="polite">
        {terms.length === 0
          ? ''
          : results.length === 0
            ? `No section matches “${query.trim()}”. Try a flag such as --auth or a command such as info.`
            : `${results.length} ${results.length === 1 ? 'section' : 'sections'}. Enter opens the first.`}
      </p>
      {results.length > 0 ? (
        <ul id={`${id}-results`} className={styles.results} role="list">
          {results.map(r => (
            <li key={r.id}>
              <a href={`#${r.id}`}>
                <span className={styles.title}>{r.title}</span>
                <span className={styles.group}>{r.group}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </search>
  );
}
