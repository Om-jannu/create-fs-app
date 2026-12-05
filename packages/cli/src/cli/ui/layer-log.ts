/**
 * The layer log: where each layer of a template lives and what it runs.
 *
 *   <title>  <monorepo> · <pm> · node ≥<node>    (facts on a second line if too wide)
 *   ├─ <frontend path>   <name> <version>  :<port>  <notes · …>
 *   ├─ packages/*        <notes · …>
 *   ├─ <backend path>    <name> <version>  :<port>  <notes · …>
 *   ├─ <orm path>        <name> <version>           <notes · …>
 *   └─ database          <name> <version>  :<port>  <notes · …>
 *
 * Every fact comes from the registry (template.layers / template.node);
 * templates without layer data fall back to their stack labels.
 */

import type { AuthStrategy } from '../../types/index.js';
import type { TemplateLayer, TemplateMetadata } from '../../core/template-registry.js';
import { labelFor } from '../../core/stack.js';
import { visibleWidth, type Style, type Theme } from '../../utils/theme.js';
import { pad, truncate } from './text.js';

export type LayerKey = 'frontend' | 'packages' | 'backend' | 'orm' | 'database';

export interface LayerRow {
  layer: LayerKey | 'custom';
  path: string;
  /** Layer name and major version from the registry. */
  name: string;
  /** ":<port>" or "". */
  port: string;
  notes: string[];
  /** Notes take the name column (packages row) or the whole rest of the line (custom row). */
  span?: boolean;
}

export interface ProjectLayerOptions {
  docker?: boolean;
  auth?: AuthStrategy;
}

const LAYER_ORDER: LayerKey[] = ['frontend', 'packages', 'backend', 'orm', 'database'];

function fromLayer(layer: LayerKey, data: TemplateLayer): LayerRow {
  const name = [data.name, data.version].filter(Boolean).join(' ');
  return {
    layer,
    path: layer === 'database' ? 'database' : data.path ?? layer,
    name: layer === 'packages' ? '' : name,
    port: data.port ? `:${data.port}` : '',
    notes: [...(data.notes ?? [])],
    span: layer === 'packages',
  };
}

/** Rows for `template`, with the project-only notes (JWT /auth, docker compose). */
export function layerRows(template: TemplateMetadata, project: ProjectLayerOptions = {}): LayerRow[] {
  let rows: LayerRow[];
  if (template.layers) {
    const layers = template.layers;
    rows = LAYER_ORDER.flatMap(key => (layers[key] ? [fromLayer(key, layers[key])] : []));
  } else if (template.stack) {
    const stack = template.stack;
    rows = (['frontend', 'backend', 'orm', 'database'] as const).map(key => ({
      layer: key, path: key, name: labelFor(stack[key]), port: '', notes: [],
    }));
  } else {
    return [{ layer: 'custom', path: 'custom template', name: '', port: '', notes: [template.url ?? 'unknown'], span: true }];
  }

  for (const row of rows) {
    if (row.layer === 'backend' && project.auth === 'jwt') row.notes.push('JWT /auth');
    if (row.layer === 'database' && template.supports.docker && project.docker !== false) row.notes.push('docker compose');
  }
  return rows;
}

/** ">=20.19.0" → "≥20.19" (ASCII: ">=20.19"); other ranges are shown as they are. */
export function nodeRange(range: string, ge: string): string {
  const match = range.trim().match(/^>=\s*(\d+(?:\.\d+)*)$/);
  if (!match) return range;
  return ge + match[1]!.replace(/(\.0)+$/, '');
}

export interface LayerLogInput {
  title: string;
  template: TemplateMetadata;
  packageManager?: string;
  docker?: boolean;
  auth?: AuthStrategy;
}

function styleFor(layer: LayerRow['layer'], theme: Theme): Style {
  switch (layer) {
    case 'frontend': return theme.frontend;
    case 'backend':  return theme.backend;
    case 'orm':
    case 'database': return theme.data;
    default:         return (text) => text;
  }
}

export function renderLayerLog(input: LayerLogInput, theme: Theme, width = 80): string {
  const { glyphs } = theme;
  const { template } = input;
  const sep = ` ${glyphs.dot} `;

  const facts = [
    template.stack ? labelFor(template.stack.monorepo) : undefined,
    input.packageManager,
    template.node ? `node ${nodeRange(template.node, glyphs.ge)}` : undefined,
  ].filter((v): v is string => Boolean(v));
  const headerPlain = `  ${input.title}${facts.length ? `  ${facts.join(sep)}` : ''}`;
  // Too wide for one line (long title or Node range): the facts go on their own line
  const header = visibleWidth(headerPlain) <= width
    ? `  ${theme.bold(input.title)}${facts.length ? `  ${theme.dim(facts.join(sep))}` : ''}`
    : [
      `  ${theme.bold(truncate(input.title, Math.max(1, width - 2), glyphs.ellipsis))}`,
      ...(facts.length ? [`  ${theme.dim(truncate(facts.join(sep), Math.max(1, width - 2), glyphs.ellipsis))}`] : []),
    ].join('\n');

  const rows = layerRows(template, { docker: input.docker, auth: input.auth });
  const columns = rows.filter(r => !r.span);
  const pathWidth = Math.max(...rows.map(r => visibleWidth(r.path)));
  const nameWidth = Math.max(0, ...columns.map(r => visibleWidth(r.name)));
  const portWidth = Math.max(0, ...columns.map(r => visibleWidth(r.port)));

  const lines = rows.map((row, i) => {
    const glyph = i === rows.length - 1 ? glyphs.corner : glyphs.tee;
    const lead = `  ${glyph} `;
    const cells: Array<{ plain: string; styled: string }> = [
      { plain: pad(row.path, pathWidth), styled: pad(styleFor(row.layer, theme)(row.path), pathWidth) },
    ];
    if (!row.span) {
      if (nameWidth > 0) cells.push({ plain: pad(row.name, nameWidth), styled: pad(row.name, nameWidth) });
      if (portWidth > 0) cells.push({ plain: pad(row.port, portWidth), styled: pad(row.port, portWidth) });
    }
    const fixed = lead + cells.map(c => c.plain).join('  ');
    const budget = width - visibleWidth(fixed) - 2;
    const notes = row.notes.length > 0 && budget > 0
      ? truncate(row.notes.join(sep), budget, glyphs.ellipsis)
      : '';
    const styled = theme.dim(lead.trimEnd()) + ' ' + cells.map(c => c.styled).join('  ')
      + (notes ? `  ${theme.dim(notes)}` : '');
    return notes ? styled : styled.trimEnd();
  });

  return [header, ...lines].join('\n');
}
