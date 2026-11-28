/**
 * Log header: a row of boxed cells, each a small tracked label over a value
 * (Template, Layers, Node, PM, Docker…). The first cell takes the spare width
 * and its value may wrap, so long template keys fit on phones.
 */
import Link from 'next/link';
import styles from './LogHeader.module.css';

export interface LogCell {
  label: string;
  value: React.ReactNode;
  /** Optional link for the value (internal paths use next/link). */
  href?: string;
}

interface LogHeaderProps {
  cells: LogCell[];
  className?: string;
}

export default function LogHeader({ cells, className }: LogHeaderProps) {
  return (
    <dl className={[styles.header, className].filter(Boolean).join(' ')}>
      {cells.map(cell => (
        <div key={cell.label} className={styles.cell}>
          <dt className="label">{cell.label}</dt>
          <dd className={styles.value}>
            {cell.href ? (
              cell.href.startsWith('/') ? (
                <Link href={cell.href}>{cell.value}</Link>
              ) : (
                <a href={cell.href}>{cell.value}</a>
              )
            ) : (
              cell.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
