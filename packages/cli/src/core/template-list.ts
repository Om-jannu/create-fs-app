/**
 * Template listing, search, and selection utilities.
 *
 * Official templates  → shown by default in `create-fs-app list`; selected by wizard/--yes/stack flags
 * Contributed templates → shown with `list --contributed`; selected only via `--template <uuid>`
 */

import pc from 'picocolors';
import {
  listOfficialTemplates,
  listContributedTemplates,
  type TemplateMatch,
} from './template-registry.js';
import { describeStack } from './stack.js';

export type { TemplateMatch };

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ListOptions {
  /** Show contributed templates (instead of official) */
  contributed?: boolean;
  /** Show both official and contributed */
  all?: boolean;
  /** Keyword filter — applied to key, description, features, stack, contributor github */
  search?: string;
}

export interface TemplateResolution {
  match?:     TemplateMatch;
  ambiguous?: TemplateMatch[];
}

// ── Internal ──────────────────────────────────────────────────────────────────

function applySearch(templates: TemplateMatch[], search?: string): TemplateMatch[] {
  if (!search) return templates;
  const q = search.toLowerCase();
  return templates.filter(({ key, metadata }) =>
    key.toLowerCase().includes(q) ||
    metadata.description.toLowerCase().includes(q) ||
    metadata.features.some(f => f.toLowerCase().includes(q)) ||
    Object.values(metadata.stack).some(v => v.includes(q)) ||
    (metadata.contributor?.github.toLowerCase().includes(q) ?? false)
  );
}

function resolveFrom(templates: TemplateMatch[], name: string): TemplateResolution {
  const q = name.toLowerCase();

  const exactKey = templates.find(t => t.key === name);
  if (exactKey) return { match: exactKey };

  const exactUUID = templates.find(t => t.metadata.id === name);
  if (exactUUID) return { match: exactUUID };

  const matches = templates.filter(t => t.key.toLowerCase().includes(q));
  if (matches.length === 0) return {};
  if (matches.length === 1) return { match: matches[0] };
  return { ambiguous: matches };
}

// ── displayAvailableTemplates ─────────────────────────────────────────────────

export function displayAvailableTemplates(opts: ListOptions = {}): void {
  const official    = listOfficialTemplates();
  const contributed = listContributedTemplates();

  const showOfficial    = opts.all || !opts.contributed;
  const showContributed = opts.all || opts.contributed;

  const officialShown    = showOfficial    ? applySearch(official,    opts.search) : [];
  const contributedShown = showContributed ? applySearch(contributed, opts.search) : [];
  const totalShown = officialShown.length + contributedShown.length;
  const totalAll   = official.length + contributed.length;

  if (totalShown === 0) {
    const hint = opts.search
      ? `No templates match "${opts.search}".`
      : opts.contributed
        ? 'No contributed templates yet.'
        : 'No official templates found.';
    console.log(`\n${pc.yellow(hint)} Run ${pc.cyan('create-fs-app list --all')} to see everything.\n`);
    return;
  }

  console.log();
  console.log(pc.bold(`Templates (${totalShown} of ${totalAll})`) + (opts.search ? pc.dim(`  search: "${opts.search}"`) : ''));

  if (officialShown.length > 0) {
    console.log();
    console.log(pc.green('Official'));
    for (const { key, metadata } of officialShown) {
      console.log(`  ${pc.bold(key)}`);
      console.log(`    ${describeStack(metadata.stack)}`);
      console.log(pc.dim(`    ${metadata.description}`));
    }
  }

  if (contributedShown.length > 0) {
    console.log();
    console.log(pc.yellow('Contributed'));
    for (const { key, metadata } of contributedShown) {
      const by = metadata.contributor ? `  by @${metadata.contributor.github}` : '';
      console.log(`  ${pc.bold(key)}${pc.dim(by)}`);
      console.log(`    ${describeStack(metadata.stack)}`);
      console.log(pc.dim(`    ${metadata.description}`));
      console.log(pc.dim(`    --template ${metadata.id ?? '(no id)'}`));
    }
  }

  console.log();
  console.log(pc.dim('Create a project:'));
  console.log(`  ${pc.cyan('npx create-fs-app my-app')}`);
  console.log(`  ${pc.cyan('npx create-fs-app my-app --frontend next.js --backend nest.js --database postgresql')}`);
  console.log(`  ${pc.cyan('npx create-fs-app my-app --template <uuid>')} ${pc.dim('(contributed)')}`);
  console.log();
}

// ── displayTemplateInfo ───────────────────────────────────────────────────────

/** `info`: details plus the exact command that creates this template. */
export function displayTemplateInfo({ key, metadata }: TemplateMatch): void {
  const s = metadata.stack;
  console.log();
  console.log(`${pc.bold(key)}  ${metadata.kind === 'official' ? pc.green('official') : pc.yellow('contributed')}`);
  console.log(metadata.description);
  console.log(pc.dim(`Stack: ${describeStack(s)} (${s.monorepo})`));
  if (metadata.id) console.log(pc.dim(`ID:    ${metadata.id}`));
  if (metadata.contributor) console.log(pc.dim(`By:    @${metadata.contributor.github} (${metadata.contributor.url})`));
  console.log();
  metadata.features.forEach(f => console.log(pc.green(`  ✓ ${f}`)));
  if (!metadata.supports.docker) console.log(pc.dim('  (no Docker files)'));
  console.log();
  console.log(pc.dim('Create it:'));
  console.log(`  ${pc.cyan(metadata.kind === 'official'
    ? `npx create-fs-app my-app --frontend ${s.frontend} --backend ${s.backend} --database ${s.database} --orm ${s.orm}`
    : `npx create-fs-app my-app --template ${metadata.id ?? key}`)}`);
  console.log();
}

// ── Resolution functions ──────────────────────────────────────────────────────

/** Resolve a user-supplied name within the CONTRIBUTED registry only. */
export function getContributedByName(name: string): TemplateResolution {
  return resolveFrom(listContributedTemplates(), name);
}

/** Resolve a contributed template by its exact UUID v4 (--template). */
export function getContributedByUUID(uuid: string): TemplateMatch | null {
  return listContributedTemplates().find(t => t.metadata.id === uuid) ?? null;
}

/** Resolve a user-supplied name within the OFFICIAL registry only (`info`). */
export function getOfficialByName(name: string): TemplateResolution {
  return resolveFrom(listOfficialTemplates(), name);
}

// ── Stats ─────────────────────────────────────────────────────────────────────

export function getTemplateStats() {
  const official    = listOfficialTemplates();
  const contributed = listContributedTemplates();
  return {
    total:       official.length + contributed.length,
    official:    official.length,
    contributed: contributed.length,
  };
}
