/**
 * Stack filtering and layer rows over the template registry.
 *
 * Mirrors packages/cli/src/core/stack.ts (availableOptions, findTemplate) and
 * packages/cli/src/cli/ui/layer-log.ts (layerRows, nodeRange) so the site
 * offers exactly what the CLI accepts. No runtime imports: this file also runs
 * under Node type stripping in scripts/verify-commands.mjs.
 */
import type {
  AuthStrategy,
  LayerKey,
  LayerRow,
  PartialStack,
  Stack,
  StackField,
  Template,
  TemplateLayer,
} from './types';

/** Question order in the CLI wizard; filtering only looks at earlier fields. */
export const STACK_FIELDS: readonly StackField[] = ['monorepo', 'frontend', 'backend', 'database', 'orm'];

type StackTemplate = Pick<Template, 'stack'>;

function matchesEarlier(template: StackTemplate, field: StackField, answers: PartialStack): boolean {
  for (const earlier of STACK_FIELDS) {
    if (earlier === field) return true;
    const answer = answers[earlier];
    if (answer !== undefined && template.stack[earlier] !== answer) return false;
  }
  return true;
}

/**
 * Values of `field` that have at least one template given the answers to the
 * fields before it. Registry order, no duplicates.
 */
export function availableOptions(
  templates: readonly StackTemplate[],
  field: StackField,
  answers: PartialStack,
): string[] {
  const values: string[] = [];
  for (const template of templates) {
    if (!matchesEarlier(template, field, answers)) continue;
    const value = template.stack[field];
    if (!values.includes(value)) values.push(value);
  }
  return values;
}

/** Exact match on all five fields; no partial fallbacks. */
export function findTemplate<T extends StackTemplate>(templates: readonly T[], stack: PartialStack): T | null {
  return templates.find(t => STACK_FIELDS.every(f => t.stack[f] === stack[f])) ?? null;
}

/**
 * A complete stack from partial answers: each answer that still fits the
 * earlier ones is kept, otherwise the first fitting value in registry order is
 * picked (the CLI's "picked again" behavior).
 */
export function resolveStack(templates: readonly StackTemplate[], answers: PartialStack): Stack {
  const out: PartialStack = {};
  for (const field of STACK_FIELDS) {
    const options = availableOptions(templates, field, out);
    const answer = answers[field];
    out[field] = answer !== undefined && options.includes(answer) ? answer : options[0];
  }
  return out as Stack;
}

/**
 * Display name for a stack value, taken from the registry layer names
 * ("nest.js" → "NestJS"). The monorepo has no layer, so its value is
 * capitalized ("turborepo" → "Turborepo"). Unknown values are shown as-is.
 */
export function labelFor(templates: readonly Pick<Template, 'stack' | 'layers'>[], field: StackField, value: string): string {
  if (field === 'monorepo') return value.charAt(0).toUpperCase() + value.slice(1);
  for (const template of templates) {
    if (template.stack[field] !== value) continue;
    const name = template.layers?.[field]?.name;
    if (name) return name;
  }
  return value;
}

const LAYER_ORDER: readonly LayerKey[] = ['frontend', 'packages', 'backend', 'orm', 'database'];

function fromLayer(layer: LayerKey, data: TemplateLayer): LayerRow {
  return {
    layer,
    path: layer === 'database' ? 'database' : data.path ?? layer,
    name: layer === 'packages' ? '' : [data.name, data.version].filter(Boolean).join(' '),
    port: data.port ? `:${data.port}` : '',
    notes: [...(data.notes ?? [])],
  };
}

/** Layer rows for `template`, with the project-only notes (JWT /auth, docker compose). */
export function layerRows(
  template: Pick<Template, 'layers' | 'stack' | 'supports'>,
  project: { auth?: AuthStrategy; docker?: boolean } = {},
): LayerRow[] {
  const layers = template.layers;
  const rows: LayerRow[] = layers
    ? LAYER_ORDER.flatMap(key => {
        const data = layers[key];
        return data ? [fromLayer(key, data)] : [];
      })
    : (['frontend', 'backend', 'orm', 'database'] as const).map(key => ({
        layer: key,
        path: key,
        name: template.stack[key],
        port: '',
        notes: [],
      }));
  for (const row of rows) {
    if (row.layer === 'backend' && project.auth === 'jwt') row.notes.push('JWT /auth');
    if (row.layer === 'database' && template.supports.docker && project.docker !== false) {
      row.notes.push('docker compose');
    }
  }
  return rows;
}

/** ">=20.19.0" → "≥20.19"; other ranges are shown as they are. */
export function nodeRange(range: string): string {
  const match = range.trim().match(/^>=\s*(\d+(?:\.\d+)*)$/);
  if (!match) return range;
  return '≥' + match[1].replace(/(\.0)+$/, '');
}
/** "Node.js 20.19 or newer" for ">=20.19.0"; "Node.js <range>" for other ranges. */
export function nodeRequirement(range: string): string {
  const shown = nodeRange(range);
  return shown.startsWith('≥') ? `Node.js ${shown.slice(1)} or newer` : `Node.js ${shown}`;
}

/** Unique database · ORM pairs in registry order. */
export function dataPairs(templates: readonly StackTemplate[]): Array<{ database: string; orm: string }> {
  const pairs: Array<{ database: string; orm: string }> = [];
  for (const { stack } of templates) {
    if (!pairs.some(p => p.database === stack.database && p.orm === stack.orm)) {
      pairs.push({ database: stack.database, orm: stack.orm });
    }
  }
  return pairs;
}
