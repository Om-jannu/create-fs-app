/**
 * One error format for the whole CLI:
 *
 *   ✗ No template for Vue + NestJS
 *     Vue works with: express
 *     Try: --backend express
 *
 * Line 1 is what failed, then why (any number of lines), then one command or
 * flag set to try. Errors without details print line 1 only.
 */

import { CliError } from '../../utils/cli-error.js';
import type { Theme } from '../../utils/theme.js';

export function renderError(error: unknown, theme: Theme): string {
  const message = error instanceof Error ? error.message : String(error);
  const [what = '', ...more] = message.split('\n');
  const lines = [theme.error(`${theme.glyphs.cross} ${what}`)];
  for (const line of more) lines.push(line.trim() === '' ? '' : `  ${line}`);

  if (error instanceof CliError) {
    if (error.reason) {
      for (const line of error.reason.split('\n')) lines.push(`  ${line}`);
    }
    if (error.fix) lines.push(`  ${theme.dim('Try:')} ${theme.accent(error.fix)}`);
  }
  return lines.join('\n');
}
