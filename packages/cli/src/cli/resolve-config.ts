/**
 * Flags / preset / --yes → project config.
 *
 * Stack values are validated against the active registry field by field
 * (monorepo → frontend → backend → database → orm); a field with a single
 * remaining option is picked automatically. When values are missing, an
 * interactive terminal gets the wizard (pre-filled with the given flags);
 * anything else gets "Missing required options" and exit 1.
 */

import {
  AGENT_TOOLS,
  AUTH_STRATEGIES,
  PACKAGE_MANAGERS,
  PackageManagerSchema,
  ProjectConfigSchema,
  type AgentTool,
  type PackageManager,
  type ProjectConfig,
  type ProjectOptions,
  type Stack,
} from '../types/index.js';
import {
  STACK_FIELDS,
  availableOptions,
  autoPick,
  labelFor,
  normalizeValue,
  type PartialStack,
  type StackField,
  type StackTemplate,
} from '../core/stack.js';
import {
  createCustomTemplate,
  getOfficialTemplates,
  type TemplateMetadata,
} from '../core/template-registry.js';
import { expandAgents } from '../core/agents.js';
import { getContributedByUUID } from '../core/template-list.js';
import { getBuiltinPreset, listPresets, loadPreset } from '../core/presets.js';
import { authBackends, supportsAuth, templateSupportsAuth } from '../core/auth/support.js';
import type { TemplateKind } from '../core/template-clone.js';
import { isValidUUID, parseTemplateUrl } from '../utils/validation.js';
import { UsageError, warn } from './output.js';

/** Options commander parses for the create (root) command. */
export interface CreateFlags {
  template?: string;
  templateUrl?: string;
  preset?: string;
  monorepo?: string;
  frontend?: string;
  backend?: string;
  database?: string;
  orm?: string;
  packageManager?: string;
  eslint?: boolean;
  prettier?: boolean;
  docker?: boolean;
  ci?: boolean;
  welcome?: boolean;
  git?: boolean;
  install?: boolean;
  cache?: boolean;
  localTemplates?: string;
  auth?: string;
  agents?: string;
  yes?: boolean;
  dryRun?: boolean;
  // Removed in v3 (hidden, warn and ignore)
  styling?: string;
  apiStyle?: string;
  turbopack?: boolean;
}

/** Options that are not part of the stack; undefined = not given (the wizard asks). */
export type GivenOptions = Partial<Pick<ProjectOptions,
  'packageManager' | 'eslint' | 'prettier' | 'docker' | 'ci' | 'welcome' | 'git' | 'auth' | 'agents' | 'install'>>;

/** What the wizard starts from. */
export interface WizardSeed {
  name?: string;
  stack: PartialStack;
  given: GivenOptions;
}

export interface ResolvedCreate {
  kind: TemplateKind;
  /** Set for --template-url (custom) and --template (contributed). */
  template?: TemplateMetadata;
  /** Complete configuration: no questions needed. */
  config?: ProjectConfig;
  /** Interactive run with missing values: run the wizard from here. */
  wizard?: WizardSeed;
}

export interface ResolveContext {
  interactive: boolean;
  /** Whether --no-git / --install were passed (commander gives them defaults). */
  gitGiven: boolean;
  installGiven: boolean;
}

/** Prompts only when both stdin and stdout are terminals and CI is not set. */
export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !process.env.CI);
}

/** --yes defaults, in preference order per field (else the first available). */
export const DEFAULT_PREFERENCE: PartialStack = {
  frontend: 'next.js',
  backend:  'nest.js',
  database: 'postgresql',
  orm:      'prisma',
};

export function defaultFor(field: StackField, options: readonly string[]): string | undefined {
  const preferred = DEFAULT_PREFERENCE[field];
  return preferred && options.includes(preferred) ? preferred : options[0];
}

// ── Removed / ignored flags ───────────────────────────────────────────────────

export function warnRemovedFlags(flags: CreateFlags): void {
  if (flags.styling !== undefined) {
    warn('--styling is not available in v3 (all templates use Tailwind CSS); ignoring it.');
  }
  if (flags.apiStyle !== undefined) {
    warn('--api-style is not available in v3 (all templates are REST); ignoring it.');
  }
  if (flags.turbopack !== undefined) {
    const flag = flags.turbopack ? '--turbopack' : '--no-turbopack';
    warn(`${flag} is not available in v3 (Next.js 16 templates already use Turbopack); ignoring it.`);
  }
}

// ── Value parsing ─────────────────────────────────────────────────────────────

export function parsePackageManager(value: string | undefined): PackageManager | undefined {
  if (value === undefined) return undefined;
  const parsed = PackageManagerSchema.safeParse(value.toLowerCase());
  if (!parsed.success) {
    throw new UsageError(`--package-manager ${value} is not supported`, {
      reason: `Supported: ${PACKAGE_MANAGERS.join(', ')}`,
      fix: '--package-manager npm',
    });
  }
  return parsed.data;
}

export function parseAuth(value: string | undefined): ProjectOptions['auth'] | undefined {
  if (value === undefined) return undefined;
  const v = value.toLowerCase();
  if (v !== 'none' && v !== 'jwt') {
    throw new UsageError(`--auth ${value} is not supported`, {
      reason: `Supported: ${AUTH_STRATEGIES.join(', ')}`,
      fix: '--auth jwt',
    });
  }
  return v;
}

/** --agents claude,cursor | all | none → the tools that get a pointer file (none: []). */
export function parseAgents(value: string | undefined): AgentTool[] | undefined {
  if (value === undefined) return undefined;
  const valid = [...AGENT_TOOLS, 'all', 'none'];
  const words = value.split(',').map(w => w.trim().toLowerCase());
  const bad = words.filter(w => !valid.includes(w));
  if (bad.length > 0 || words.length === 0) {
    throw new UsageError(`--agents ${bad.length > 0 ? bad.map(w => w || '""').join(', ') : '""'} is not supported`, {
      reason: `Supported: ${valid.join(', ')} (a comma-separated list of tools, or all, or none)`,
      fix: '--agents claude,cursor',
    });
  }
  if (words.includes('none') && words.length > 1) {
    throw new UsageError('--agents none cannot be combined with other values', {
      reason: 'none means AGENTS.md only.',
      fix: '--agents none',
    });
  }
  return expandAgents(words);
}
export function assertAuthSupported(auth: ProjectOptions['auth'] | undefined, backend: string | undefined): void {
  if (auth === 'jwt' && !supportsAuth(backend)) {
    throw new UsageError(`--auth jwt is not available for ${backend ?? 'this template'}`, {
      reason: `JWT auth works with: ${authBackends().join(', ')}`,
      fix: '--auth none',
    });
  }
}

// ── Stack ─────────────────────────────────────────────────────────────────────

export interface StackResolution {
  stack: PartialStack;
  /** Fields still without a value, in order. */
  missing: StackField[];
}

/**
 * Validate the given stack values field by field. Fields with one remaining
 * option are filled in; with `useDefaults`, so is every other missing field.
 * Throws UsageError for a value in `given` (explicit flags) that is not
 * available. `soft` values (from a preset) are used only when available and
 * are otherwise dropped, as if they had not been given.
 */
export function resolveStack(
  given: PartialStack,
  templates: readonly StackTemplate[],
  useDefaults: boolean,
  soft: PartialStack = {},
): StackResolution {
  const answers: PartialStack = {};
  const missing: StackField[] = [];
  const fromSoft = new Set<StackField>();

  for (const field of STACK_FIELDS) {
    const options = availableOptions(templates, field, answers);
    const softRaw = soft[field];
    const softValue = softRaw === undefined ? undefined : normalizeValue(field, softRaw);
    if (given[field] === undefined && softValue !== undefined && options.includes(softValue)) {
      answers[field] = softValue;
      fromSoft.add(field);
      continue;
    }
    const raw = given[field];
    if (raw !== undefined) {
      const value = normalizeValue(field, raw);
      if (!options.includes(value)) throw unavailableError(field, value, options, answers, fromSoft);
      answers[field] = value;
      continue;
    }
    const value = autoPick(options) ?? (useDefaults ? defaultFor(field, options) : undefined);
    if (value !== undefined) {
      answers[field] = value;
    } else {
      // Later fields are still filtered by the answers given so far
      missing.push(field);
    }
  }

  return { stack: answers, missing };
}

/**
 * "No template for Vue + NestJS" / "Vue works with: express" / "Try: --backend express".
 * Without earlier answers: "No template uses --frontend angular" / "Available: ...".
 */
function unavailableError(
  field: StackField,
  value: string,
  options: readonly string[],
  answers: PartialStack,
  fromSoft: ReadonlySet<StackField>,
): UsageError {
  const earlier = STACK_FIELDS.slice(0, STACK_FIELDS.indexOf(field))
    .filter(f => f !== 'monorepo' && answers[f] !== undefined);
  const fix = options[0] ? `--${field} ${options[0]}` : 'create-fs-app list';
  if (earlier.length === 0) {
    return new UsageError(`No template uses --${field} ${value}`, {
      reason: `Available: ${options.join(', ') || '(none)'}`,
      fix,
    });
  }
  const labels = earlier.map(f => labelFor(answers[f]!));
  const allSoft = earlier.every(f => fromSoft.has(f));
  const who = allSoft
    ? `${labels.join(' + ')} (from the preset)`
    : earlier.map((f, i) => `${labels[i]}${fromSoft.has(f) ? ' (from the preset)' : ''}`).join(' + ');
  return new UsageError(`No template for ${[...labels, labelFor(value)].join(' + ')}`, {
    reason: `${who} works with: ${options.join(', ') || '(none)'}`,
    fix,
  });
}

/** "Missing required options: ..." with the values per flag and the --yes defaults as the fix. */
export function missingOptionsError(
  missing: readonly StackField[],
  templates: readonly StackTemplate[],
  answers: PartialStack,
): UsageError {
  const flags = missing.map(f => `--${f}`);
  const width = Math.max(...flags.map(f => f.length));
  const values = missing.map((field, i) =>
    `  ${flags[i]!.padEnd(width)}  ${availableOptions(templates, field, answers).join(', ')}`);
  const defaults = resolveStack(answers, templates, true).stack;
  return new UsageError(`Missing required options: ${flags.join(', ')}`, {
    reason: ['No terminal to ask in.', ...values].join('\n'),
    fix: missing.map(f => `--${f} ${defaults[f]}`).join(' '),
  });
}

// ── Create ────────────────────────────────────────────────────────────────────

async function readPreset(name: string, readOnly: boolean): Promise<Partial<ProjectOptions>> {
  const preset = getBuiltinPreset(name)
    // loadPreset records lastUsed (a write); --dry-run reads only
    ?? (readOnly ? (await listPresets()).find(p => p.name === name) ?? null : await loadPreset(name));
  if (!preset) {
    throw new UsageError(`Preset "${name}" not found`, {
      reason: 'No built-in or saved preset has that name.',
      fix: 'create-fs-app preset list',
    });
  }
  return preset.config;
}

/**
 * Turn the create command's flags into a config, or into a wizard seed when
 * running interactively with values missing.
 */
export async function resolveCreate(
  name: string | undefined,
  flags: CreateFlags,
  ctx: ResolveContext,
): Promise<ResolvedCreate> {
  const base = flags.preset ? await readPreset(flags.preset, flags.dryRun === true) : {};
  const explicitAuth = parseAuth(flags.auth);
  const explicitAgents = parseAgents(flags.agents);
  const given: GivenOptions = {
    packageManager: parsePackageManager(flags.packageManager) ?? base.packageManager,
    eslint:   flags.eslint   ?? base.eslint,
    prettier: flags.prettier ?? base.prettier,
    docker:   flags.docker   ?? base.docker,
    ci:       flags.ci       ?? base.ci,
    welcome:  flags.welcome  ?? base.welcome,
    agents:   explicitAgents ?? base.agents,
    auth:     explicitAuth ?? base.auth,
    git:      ctx.gitGiven     ? flags.git     : base.git,
    install:  ctx.installGiven ? flags.install : base.install,
  };

  const requireName = (): string => {
    if (!name) {
      throw new UsageError('Project name is required', {
        reason: ctx.interactive
          ? 'With --yes the name must be the first argument.'
          : 'Without a terminal the name must be the first argument.',
        fix: 'create-fs-app my-app <flags>',
      });
    }
    return name;
  };

  // Preset auth is soft like preset stack values (D27); an explicit --auth jwt is not
  const checkAuth = (backend: string): void => {
    if (explicitAuth === undefined && given.auth === 'jwt' && !supportsAuth(backend)) {
      given.auth = 'none';
      warn(`The preset's JWT auth is not available for ${backend} (JWT works with ${authBackends().join(', ')}); continuing without auth.`);
      return;
    }
    assertAuthSupported(given.auth, backend);
  };

  // --template-url: custom template, only generic customization (D19)
  if (flags.templateUrl) {
    const parsed = parseTemplateUrl(flags.templateUrl);
    if (!parsed.valid || !parsed.parsed) {
      const [what = 'Invalid --template-url', ...rest] = (parsed.error ?? '').split('\n');
      throw new UsageError(what || 'Invalid --template-url', {
        reason: rest.map(line => line.trim()).join('\n') || undefined,
        fix: '--template-url https://github.com/<owner>/<repo>',
      });
    }
    const ignored = [
      given.auth === 'jwt' && '--auth jwt',
      explicitAgents && explicitAgents.length > 0 && '--agents',
      flags.docker === false && '--no-docker',
      flags.eslint === false && '--no-eslint',
      flags.prettier === false && '--no-prettier',
    ].filter((v): v is string => Boolean(v));
    if (ignored.length > 0) {
      warn(`${ignored.join(', ')} ${ignored.length === 1 ? 'is' : 'are'} not applied to custom templates (--template-url); ignoring.`);
    }
    const template = createCustomTemplate(parsed.parsed.repoUrl, parsed.parsed.branch, parsed.parsed.subfolder);
    const config = ProjectConfigSchema.parse({
      ...given, name: requireName(), stack: undefined, auth: 'none', agents: [], eslint: true, prettier: true, docker: true, welcome: false,
    });
    return { kind: 'custom', template, config };
  }

  // --template <uuid>: contributed template
  if (flags.template) {
    if (!isValidUUID(flags.template)) {
      throw new UsageError('--template needs a contributed template UUID', { fix: 'create-fs-app list --contributed' });
    }
    const match = getContributedByUUID(flags.template);
    if (!match) {
      throw new UsageError(`No contributed template has UUID "${flags.template}"`, { fix: 'create-fs-app list --contributed' });
    }
    if (given.auth === 'jwt' && !templateSupportsAuth(match.metadata)) {
      throw new UsageError(`--auth jwt is not available for ${match.key}`, {
        reason: 'it is not composed from parts (source: parts)',
        fix: '--auth none',
      });
    }
    const config = ProjectConfigSchema.parse({ ...given, name: requireName(), stack: match.metadata.stack });
    return { kind: 'contributed', template: match.metadata, config };
  }

  // Official template from stack flags / preset / defaults
  const templates = getOfficialTemplates();
  const useDefaults = flags.yes === true;
  // Preset stack values are soft: one that no longer fits the flags is dropped
  const { stack, missing } = resolveStack({
    monorepo: flags.monorepo,
    frontend: flags.frontend,
    backend:  flags.backend,
    database: flags.database,
    orm:      flags.orm,
  }, templates, useDefaults, base.stack ?? {});

  if (stack.backend !== undefined) checkAuth(stack.backend);

  const canAsk = ctx.interactive && !useDefaults;
  if ((missing.length > 0 || !name) && canAsk) {
    return { kind: 'official', wizard: { name, stack, given } };
  }
  const projectName = requireName();
  if (missing.length > 0) {
    throw missingOptionsError(missing, templates, stack);
  }

  const config = ProjectConfigSchema.parse({ ...given, name: projectName, stack: stack as Stack });
  return { kind: 'official', config };
}
