/** Plain-text layout helpers for the renderers (inputs without ANSI codes unless noted). */

import { visibleWidth } from '../../utils/theme.js';

/** Pad a (possibly styled) string to `width` visible columns. */
export function pad(text: string, width: number): string {
  return text + ' '.repeat(Math.max(0, width - visibleWidth(text)));
}

/** Cut plain `text` to `width` columns, ending with `ellipsis` when cut. */
export function truncate(text: string, width: number, ellipsis: string): string {
  const chars = [...text];
  if (chars.length <= width) return text;
  if (width <= ellipsis.length) return ellipsis.slice(0, Math.max(0, width));
  return chars.slice(0, width - ellipsis.length).join('').trimEnd() + ellipsis;
}

/** Word-wrap plain `text` to lines of at most `width` columns (long words are kept whole). */
export function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && [...line].length + 1 + [...word].length > width) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Break a shell command before ` --flag` so each line fits `width` after
 * `indent`; continued lines end with ` \` and get two more spaces.
 */
export function wrapCommand(command: string, width: number, indent = '  '): string[] {
  const parts = command.split(/ (?=--?\w)/);
  const lines: string[] = [];
  let line = '';
  for (const part of parts) {
    const prefix = lines.length === 0 ? indent : `${indent}  `;
    const candidate = line ? `${line} ${part}` : part;
    // room for " \" on a line that continues
    if (line && visibleWidth(prefix + candidate) + 2 > width) {
      lines.push(`${prefix}${line} \\`);
      line = part;
    } else {
      line = candidate;
    }
  }
  lines.push(`${lines.length === 0 ? indent : `${indent}  `}${line}`);
  return lines;
}
