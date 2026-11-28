/** Wizard option hints, taken from the registry layer data. */

import type { RegisteredTemplate, TemplateLayer } from '../../core/template-registry.js';
import { STACK_FIELDS, type PartialStack, type StackField } from '../../core/stack.js';

/**
 * Hint for `value` of `field`, from the first template with that value that
 * matches `answers` (the earlier fields): "v16 · App Router"; databases add
 * "no Docker" when the template has no Docker files.
 */
export function optionHint(
  templates: readonly RegisteredTemplate[],
  field: StackField,
  value: string,
  answers: PartialStack = {},
  dot = '·',
): string | undefined {
  const matches = (t: RegisteredTemplate) => t.stack[field] === value;
  const before = STACK_FIELDS.slice(0, STACK_FIELDS.indexOf(field));
  const earlier = (t: RegisteredTemplate) => before.every(f => answers[f] === undefined || t.stack[f] === answers[f]);
  const template = templates.find(t => matches(t) && earlier(t)) ?? templates.find(matches);
  if (!template || field === 'monorepo') return undefined;

  const layer: TemplateLayer | undefined = template.layers?.[field];
  const parts = [
    layer?.version && `v${layer.version}`,
    layer?.notes?.[0],
    field === 'database' && !template.supports.docker && 'no Docker',
  ].filter((v): v is string => Boolean(v));
  return parts.length > 0 ? parts.join(` ${dot} `) : undefined;
}
