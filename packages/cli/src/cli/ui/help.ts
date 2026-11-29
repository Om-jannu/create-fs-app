/**
 * Root `--help`: usage, description, options grouped as Stack / Output /
 * Templates, Commands (subcommands, --version, --help) and three examples.
 * Groups come from commander's Option.helpGroup(); subcommand help keeps
 * commander's default layout.
 */

import type { Command, Help, Option } from 'commander';
import type { Theme } from '../../utils/theme.js';

export const OPTION_GROUPS = ['Stack', 'Output', 'Templates'] as const;
export const COMMANDS_GROUP = 'Commands';

export const HELP_EXAMPLES = [
  'npx create-fs-app my-app',
  'npx create-fs-app my-app --frontend next.js --backend hono --yes',
  'npx create-fs-app my-app --preset saas-starter --auth jwt --dry-run',
];

export function formatRootHelp(cmd: Command, helper: Help, theme: Theme, width: number): string {
  helper.helpWidth = width; // formatItem wraps descriptions to this width
  const options = helper.visibleOptions(cmd);
  const commands = helper.visibleCommands(cmd);
  const inGroup = (group: string) => options.filter((o: Option) => o.helpGroupHeading === group);

  const optionWidth = Math.max(0, ...OPTION_GROUPS.flatMap(inGroup).map(o => helper.displayWidth(helper.optionTerm(o))));
  const commandItems: Array<[string, string]> = [
    ...commands.map((c): [string, string] => [helper.subcommandTerm(c), helper.subcommandDescription(c)]),
    ...inGroup(COMMANDS_GROUP).map((o): [string, string] => [helper.optionTerm(o), helper.optionDescription(o)]),
  ];
  const commandWidth = Math.max(0, ...commandItems.map(([term]) => helper.displayWidth(term)));

  const out = [`${theme.bold('Usage:')} ${helper.commandUsage(cmd)}`, ''];
  const description = helper.commandDescription(cmd);
  if (description) out.push(helper.boxWrap(description, width), '');

  for (const group of OPTION_GROUPS) {
    const items = inGroup(group);
    if (items.length === 0) continue;
    out.push(theme.bold(group));
    for (const o of items) out.push(helper.formatItem(helper.optionTerm(o), optionWidth, helper.optionDescription(o), helper));
    out.push('');
  }

  out.push(theme.bold(COMMANDS_GROUP));
  for (const [term, desc] of commandItems) out.push(helper.formatItem(term, commandWidth, desc, helper));
  out.push('', theme.bold('Examples'), ...HELP_EXAMPLES.map(e => `  ${theme.accent(e)}`), '');
  return out.join('\n');
}
