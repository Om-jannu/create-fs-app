/**
 * The drilled core: a depth scale, a hatched column with one band per layer,
 * and each layer's path, then name + version, notes and port as text beside it.
 * Presentational, no hooks, so server pages and client islands can both use it.
 *   hero    — the column keeps a fixed minimum height per breakpoint, so a
 *             change of template does not shift the layout
 *   compact — bands grow with their text (builder, template cards)
 */
import type { LayerKey, LayerRow } from '@/lib/types';
import { HATCH_ID } from './HatchDefs';
import styles from './CoreColumn.module.css';

/** Band thickness per layer (sketch proportions: apps thick, packages and ORM thin). */
const WEIGHT: Record<LayerKey, number> = {
  frontend: 5,
  packages: 2,
  backend: 5,
  orm: 2,
  database: 4,
};

interface CoreColumnProps {
  rows: LayerRow[];
  size?: 'hero' | 'compact';
  /** Accessible name of the layer list, e.g. the template key. */
  label?: string;
  className?: string;
}

function metaParts(row: LayerRow): Array<{ key: string; text: string; className?: string }> {
  const parts: Array<{ key: string; text: string; className?: string }> = [];
  if (row.name) parts.push({ key: 'name', text: row.name, className: styles.name });
  row.notes.forEach((note, i) => parts.push({ key: `note-${i}`, text: note }));
  if (row.port) parts.push({ key: 'port', text: row.port, className: styles.port });
  return parts;
}

export default function CoreColumn({ rows, size = 'compact', label, className }: CoreColumnProps) {
  const ticks = rows.length * 2;
  return (
    <div className={[styles.root, styles[size], className].filter(Boolean).join(' ')}>
      <div className={styles.log}>
        <div className={styles.scale} aria-hidden="true">
          {Array.from({ length: ticks + 1 }, (_, i) => (
            <span
              key={i}
              className={i % 2 === 0 ? styles.major : styles.minor}
              style={{ top: `${(i / ticks) * 100}%` }}
            >
              {i % 2 === 0 ? <em>{i / 2}</em> : null}
            </span>
          ))}
        </div>
        <ol className={styles.layers} role="list" aria-label={label}>
          {rows.map(row => (
            <li
              key={row.layer}
              className={styles.layer}
              data-layer={row.layer}
              style={{ '--w': WEIGHT[row.layer] } as React.CSSProperties}
            >
              <span className={styles.band} aria-hidden="true">
                <svg width="100%" height="100%" focusable="false">
                  <rect width="100%" height="100%" fill={`url(#${HATCH_ID[row.layer]})`} />
                </svg>
              </span>
              <span className={styles.text}>
                <span className={styles.path}>{row.path}</span>
                <span className={styles.meta}>
                  {metaParts(row).map((part, i) => (
                    <span key={part.key}>
                      {i > 0 ? ' · ' : null}
                      <span className={part.className}>{part.text}</span>
                    </span>
                  ))}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
