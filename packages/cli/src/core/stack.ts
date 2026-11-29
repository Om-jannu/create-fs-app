/**
 * Stack filtering over the template registry.
 *
 * Pure functions: given the official templates and the answers so far, they
 * tell which values are still possible for the next field, find the exact
 * template for a complete stack, and suggest close alternatives.
 */

import type { Stack } from '../types/index.js';

/** Question order in the wizard; filtering only looks at earlier fields. */
export const STACK_FIELDS = ['monorepo', 'frontend', 'backend', 'database', 'orm'] as const;
export type StackField = (typeof STACK_FIELDS)[number];
export type PartialStack = Partial<Stack>;

export interface StackTemplate {
  stack: Stack;
}

/** Accepted spellings (lowercase) mapped to registry values. */
export const ALIASES: Record<StackField, Record<string, string>> = {
  monorepo: {},
  frontend: { nextjs: 'next.js' },
  backend:  { nestjs: 'nest.js', 'fastify-ts': 'fastify' },
  database: { postgres: 'postgresql', mongo: 'mongodb' },
  orm:      {},
};

export const FIELD_LABELS: Record<StackField, string> = {
  monorepo: 'Monorepo',
  frontend: 'Frontend',
  backend:  'Backend',
  database: 'Database',
  orm:      'ORM',
};

/** Display names for registry values. Unknown values are shown as-is. */
export const LABELS: Record<string, string> = {
  turborepo:  'Turborepo',
  'next.js':  'Next.js',
  react:      'React',
  vue:        'Vue',
  'nest.js':  'NestJS',
  express:    'Express',
  fastify:    'Fastify',
  hono:       'Hono',
  postgresql: 'PostgreSQL',
  mongodb:    'MongoDB',
  sqlite:     'SQLite',
  prisma:     'Prisma',
  mongoose:   'Mongoose',
  drizzle:    'Drizzle',
};

export function labelFor(value: string): string {
  return LABELS[value] ?? value;
}

/** Lowercase, trim and resolve aliases ("NextJS" → "next.js"). */
export function normalizeValue(field: StackField, value: string): string {
  const v = value.trim().toLowerCase();
  return ALIASES[field][v] ?? v;
}

/** Normalize every given field of a partial stack. */
export function normalizeStack(stack: PartialStack): PartialStack {
  const out: PartialStack = {};
  for (const field of STACK_FIELDS) {
    const value = stack[field];
    if (value !== undefined) out[field] = normalizeValue(field, value);
  }
  return out;
}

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
 * fields before it (in STACK_FIELDS order). Registry order, no duplicates.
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

/** The only option, when exactly one remains. */
export function autoPick(options: readonly string[]): string | undefined {
  return options.length === 1 ? options[0] : undefined;
}

/** Exact match on all five fields; no partial or prefix fallbacks. */
export function findTemplate<T extends StackTemplate>(
  templates: readonly T[],
  stack: PartialStack,
): T | null {
  return templates.find(t => STACK_FIELDS.every(f => t.stack[f] === stack[f])) ?? null;
}

/** Up to `max` templates sharing the most fields with `stack` (at least one). */
export function suggestTemplates<T extends StackTemplate>(
  templates: readonly T[],
  stack: PartialStack,
  max = 3,
): T[] {
  return templates
    .map((template, index) => ({
      template,
      index,
      score: STACK_FIELDS.filter(f => stack[f] !== undefined && template.stack[f] === stack[f]).length,
    }))
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, max)
    .map(s => s.template);
}

/** "Next.js + NestJS + PostgreSQL + Prisma" (monorepo omitted). */
export function describeStack(stack: Stack): string {
  return [stack.frontend, stack.backend, stack.database, stack.orm].map(labelFor).join(' + ');
}
