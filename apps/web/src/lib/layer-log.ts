/**
 * The layer log as the CLI prints it in plain text (packages/cli/src/cli/ui/layer-log.ts):
 * one `├─` line per layer with padded path, name + version and port columns,
 * then the notes. Used by the home session block and the docs transcripts.
 */
import type { LayerRow } from './types';

function pad(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - text.length));
}

export function layerLogLines(rows: LayerRow[]): string[] {
  const columns = rows.filter(r => r.layer !== 'packages');
  const pathWidth = Math.max(...rows.map(r => r.path.length));
  const nameWidth = Math.max(0, ...columns.map(r => r.name.length));
  const portWidth = Math.max(0, ...columns.map(r => r.port.length));
  return rows.map((row, i) => {
    const lead = `  ${i === rows.length - 1 ? '└─' : '├─'} `;
    const cells = [pad(row.path, pathWidth)];
    if (row.layer !== 'packages') {
      if (nameWidth > 0) cells.push(pad(row.name, nameWidth));
      if (portWidth > 0) cells.push(pad(row.port, portWidth));
    }
    const notes = row.notes.join(' · ');
    return (lead + cells.join('  ') + (notes ? `  ${notes}` : '')).trimEnd();
  });
}
