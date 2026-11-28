/**
 * Template listing, search, and selection utilities.
 *
 * Official templates  → shown by default in `create-fs-app list`; selected by wizard/--yes/stack flags
 * Contributed templates → shown with `list --contributed`; selected only via `--template <uuid>`
 */

import {
  listOfficialTemplates,
  listContributedTemplates,
  type TemplateMatch,
} from './template-registry.js';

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

// ── Search ──────────────────────────────────────────────────────────────────

export function applySearch(templates: TemplateMatch[], search?: string): TemplateMatch[] {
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

// ── Listing ───────────────────────────────────────────────────────────────────

/** The templates `list` shows for `opts` (rendering lives in src/cli/ui/list.ts). */
export function listTemplates(opts: ListOptions = {}): {
  official: TemplateMatch[];
  contributed: TemplateMatch[];
  totalAll: number;
} {
  const official    = listOfficialTemplates();
  const contributed = listContributedTemplates();
  const showOfficial    = opts.all || !opts.contributed;
  const showContributed = opts.all || opts.contributed;
  return {
    official:    showOfficial    ? applySearch(official,    opts.search) : [],
    contributed: showContributed ? applySearch(contributed, opts.search) : [],
    totalAll:    official.length + contributed.length,
  };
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
