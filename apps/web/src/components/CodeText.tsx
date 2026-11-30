/**
 * The lines of a code or output block, laid out so nothing is cut off on a
 * narrow screen: each line wraps between words with a hanging indent, and the
 * rows of a layer log (`├─ path  name version  port  notes`, see
 * lib/layer-log.ts) reflow when the block is narrower than the log: the path
 * keeps its line and the name, port and notes move under it. Wide blocks show
 * the same text as the CLI prints it. Presentational, no hooks.
 */
import styles from './CodeText.module.css';

export interface CodeLine {
  text: string;
  className?: string;
}

/** `  ├─ apps/frontend        Next.js 16     :3000  App Router` → lead, path, then cells split by 2+ spaces. */
const LAYER_ROW = /^(\s*[├└]─ )(\S+)(\s{2,}.*)?$/;

function join(...names: Array<string | false | undefined>): string {
  return names.filter(Boolean).join(' ');
}

function LayerRow({ match, className }: { match: RegExpMatchArray; className?: string }) {
  const [, lead, path, rest] = match;
  // ['  ', 'Next.js 16', '     ', ':3000', …]: gaps at even indexes, cells at odd ones.
  const parts = rest ? rest.split(/(\s{2,})/).filter(part => part !== '') : [];
  return (
    <span className={join(styles.line, styles.layer, lead.includes('└') && styles.last, className)}>
      {lead}
      {path}
      {parts.length > 0 ? (
        <span className={styles.cells}>
          {parts.map((part, i) => (
            <span key={i} className={i % 2 === 0 ? styles.gap : styles.cell}>
              {part}
            </span>
          ))}
          {'\n'}
        </span>
      ) : (
        '\n'
      )}
    </span>
  );
}

export default function CodeText({ lines }: { lines: Array<string | CodeLine> }) {
  return (
    <span className={styles.text}>
      {lines.map((entry, i) => {
        const { text, className } = typeof entry === 'string' ? { text: entry, className: undefined } : entry;
        const match = text.match(LAYER_ROW);
        if (match) return <LayerRow key={i} match={match} className={className} />;
        return (
          <span key={i} className={join(styles.line, className)}>
            {text}
            {'\n'}
          </span>
        );
      })}
    </span>
  );
}
