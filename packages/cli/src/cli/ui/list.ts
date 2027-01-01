/**
 * `list` and `info` screens. Search and name resolution stay in
 * core/template-list.ts; these functions only render.
 */

import type { TemplateMatch } from '../../core/template-registry.js';
import { describeStack, labelFor } from '../../core/stack.js';
import { templateSupportsAuth } from '../../core/auth/support.js';
import { renderLayerLog } from './layer-log.js';
import { pad, truncate, wrapCommand, wrapText } from './text.js';
import type { Theme } from '../../utils/theme.js';

export interface TemplateListInput {
  official: TemplateMatch[];
  contributed: TemplateMatch[];
  /** Number of templates in the registry (official + contributed). */
  totalAll: number;
  search?: string;
  /** `list --contributed`: only contributed templates were asked for. */
  contributedOnly?: boolean;
}

/** Key without the monorepo prefix: "turborepo-nextjs-…" → "nextjs-…" (still unique for `info`). */
export function shortKey({ key, metadata }: TemplateMatch): string {
  const prefix = `${metadata.stack.monorepo}-`;
  return key.startsWith(prefix) ? key.slice(prefix.length) : key;
}

function backendLabel({ metadata }: TemplateMatch): string {
  return metadata.layers?.backend.name ?? labelFor(metadata.stack.backend);
}

function dataLabel({ metadata }: TemplateMatch, dot: string): string {
  const database = metadata.layers?.database.name ?? labelFor(metadata.stack.database);
  const orm = metadata.layers?.orm.name ?? labelFor(metadata.stack.orm);
  return `${database} ${dot} ${orm}`;
}

function notesFor({ metadata }: TemplateMatch): string[] {
  return [
    !metadata.supports.docker && 'no Docker',
    templateSupportsAuth(metadata) && 'JWT available',
  ].filter((v): v is string => Boolean(v));
}

const CREATE_EXAMPLES = [
  'npx create-fs-app my-app',
  'npx create-fs-app my-app --frontend next.js --backend nest.js --database postgresql',
];

export function renderTemplateList(input: TemplateListInput, theme: Theme, width = 80): string {
  const { glyphs } = theme;
  const { official, contributed, search } = input;
  const shown = official.length + contributed.length;

  if (shown === 0) {
    const hint = search
      ? `No templates match "${search}".`
      : input.contributedOnly ? 'No contributed templates yet.' : 'No official templates found.';
    return `${theme.warn(hint)} Run ${theme.accent('create-fs-app list --all')} to see everything.`;
  }

  const fit = (line: string) => truncate(line, width, glyphs.ellipsis);
  const out: string[] = [
    theme.bold(`Templates (${shown} of ${input.totalAll})`) + (search ? theme.dim(`  search: "${search}"`) : ''),
  ];

  if (official.length > 0) {
    const backendWidth = Math.max('backend'.length, ...official.map(t => backendLabel(t).length));
    const dataWidth = Math.max('data'.length, ...official.map(t => [...dataLabel(t, glyphs.dot)].length));
    out.push('', theme.dim(`  ${pad('backend', backendWidth)}  ${pad('data', dataWidth)}  notes`));

    const groups = new Map<string, TemplateMatch[]>();
    for (const t of official) {
      const label = t.metadata.layers?.frontend.name ?? labelFor(t.metadata.stack.frontend);
      groups.set(label, [...(groups.get(label) ?? []), t]);
    }
    for (const [label, templates] of groups) {
      out.push(theme.frontend(theme.bold(label)));
      for (const t of templates) {
        const notes = notesFor(t).join(` ${glyphs.dot} `);
        const line = `  ${pad(backendLabel(t), backendWidth)}  ${pad(dataLabel(t, glyphs.dot), dataWidth)}  ${notes}`.trimEnd();
        const plain = fit(line);
        // style the cells only when nothing was cut
        out.push(plain === line
          ? `  ${pad(theme.backend(backendLabel(t)), backendWidth)}  ${notes
            ? `${pad(theme.data(dataLabel(t, glyphs.dot)), dataWidth)}  ${theme.dim(notes)}`
            : theme.data(dataLabel(t, glyphs.dot))}`
          : plain);
      }
    }
  }

  if (contributed.length > 0) {
    out.push('', theme.warn(theme.bold('Contributed')));
    for (const { key, metadata } of contributed) {
      const by = metadata.contributor ? `  by @${metadata.contributor.github}` : '';
      out.push(`  ${theme.bold(fit(key))}${theme.dim(by)}`);
      out.push(fit(`    ${describeStack(metadata.stack)}`));
      out.push(theme.dim(fit(`    --template ${metadata.id ?? '(no id)'}`)));
    }
  }

  const first = official[0] ?? contributed[0]!;
  out.push(
    '',
    `${theme.dim('Details:')} ${theme.accent(`create-fs-app info ${shortKey(first)}`)}`,
    ...(official.length > 0 && !search
      ? [`${theme.dim('Filter:')}  ${theme.accent('create-fs-app list <frontend, backend, database or ORM>')}`]
      : []),
theme.dim('Create a project:'),
    ...CREATE_EXAMPLES.map(cmd => `  ${theme.accent(fitCommand(cmd, width - 2))}`),
    `  ${theme.accent('npx create-fs-app my-app --template <uuid>')}  ${theme.dim('(contributed)')}`,
  );
  return out.join('\n');
}

/** Drop trailing "--flag value" pairs until the command fits. */
function fitCommand(command: string, width: number): string {
  const parts = command.split(/ (?=--)/);
  while (parts.length > 1 && [...parts.join(' ')].length > width) parts.pop();
  return parts.join(' ');
}

/** `info`: key, kind, description, layer log, features and the command that creates it. */
export function renderTemplateInfo({ key, metadata }: TemplateMatch, theme: Theme, width = 80): string {
  const { glyphs } = theme;
  const s = metadata.stack;
  const kind = metadata.kind === 'official' ? theme.success('official') : theme.warn('contributed');
  const out: string[] = [
    `${theme.bold(truncate(key, width - 13, glyphs.ellipsis))}  ${kind}`,
    ...wrapText(metadata.description, width),
  ];
  if (metadata.id) out.push(theme.dim(`ID:  ${metadata.id}`));
  if (metadata.contributor) {
    out.push(...wrapText(`By:  @${metadata.contributor.github} (${metadata.contributor.url})`, width).map(l => theme.dim(l)));
  }
  out.push('', renderLayerLog({ title: key, template: metadata }, theme, width), '');
  for (const feature of metadata.features) {
    out.push(...wrapText(feature, width - 4).map((l, i) => (i ? `    ${l}` : `  ${theme.success(glyphs.check)} ${l}`)));
  }
  if (!metadata.supports.docker) out.push(theme.dim('  (no Docker files)'));

  const command = metadata.kind === 'official'
    ? `npx create-fs-app my-app --frontend ${s.frontend} --backend ${s.backend} --database ${s.database} --orm ${s.orm}`
    : `npx create-fs-app my-app --template ${metadata.id ?? key}`;
  out.push('', theme.dim('Create it:'), ...wrapCommand(command, width).map(l => theme.accent(l)));
  return out.join('\n');
}
