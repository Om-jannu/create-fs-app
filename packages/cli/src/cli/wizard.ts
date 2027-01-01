/**
 * Interactive wizard (clack).
 *
 * Questions: name → stack fields (each list only holds values that still
 * have a template; single options are picked automatically) → package
 * manager → extras → auth (if the backend supports it) → install → review.
 * Options carry hints from the registry layer data. The review shows the
 * layer log; "Change an answer" lets the user change any answer, and
 * changing a stack field re-asks the later fields that no longer fit.
 * Values passed as flags are pre-filled and not asked.
 */

import fs from 'fs';
import path from 'path';
import * as p from '@clack/prompts';
import {
  PACKAGE_MANAGERS,
  ProjectConfigSchema,
  type AgentTool,
  type AuthStrategy,
  type PackageManager,
  type ProjectConfig,
  type Stack,
} from '../types/index.js';
import {
  FIELD_LABELS,
  STACK_FIELDS,
  availableOptions,
  autoPick,
  findTemplate,
  labelFor,
  type PartialStack,
  type StackField,
} from '../core/stack.js';
import type { RegisteredTemplate } from '../core/template-registry.js';
import { authBackends, supportsAuth } from '../core/auth/support.js';
import { supportsWelcome } from '../core/welcome.js';
import { validateProjectName } from '../utils/validation.js';
import { defaultFor, type WizardSeed } from './resolve-config.js';
import { describeExtras, rows, yesNo } from './output.js';
import { detectTheme } from '../utils/theme.js';
import { optionHint } from './ui/hints.js';
import { renderLayerLog } from './ui/layer-log.js';

const theme = () => detectTheme(process.stdout);

/** Thrown when the user cancels (Ctrl+C or "Cancel"). */
export class WizardCancelled extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'WizardCancelled';
  }
}

function answer<T>(value: T | symbol): Exclude<T, symbol> {
  if (p.isCancel(value)) throw new WizardCancelled();
  return value as Exclude<T, symbol>;
}

type Extra = 'eslint' | 'prettier' | 'docker' | 'welcome' | 'ci' | 'git';

const EXTRA_LABELS: Record<Extra, string> = {
  eslint:   'ESLint',
  prettier: 'Prettier',
  docker:   'Docker',
  welcome:  'Welcome page',
  ci:       'GitHub Actions CI',
  git:      'Initialize git',
};

const EXTRA_HINTS: Record<Extra, string> = {
  eslint:   'lint scripts + configs',
  prettier: 'format script',
  docker:   'database compose file + app Dockerfiles',
  welcome:  'start page that checks frontend, backend and database',
  ci:       '.github/workflows/ci.yml',
  git:      'git init + first commit',
};

const PM_HINTS: Record<PackageManager, string> = {
  npm:  'bundled with Node.js',
  pnpm: 'fast, strict workspaces',
  yarn: 'yarn workspaces',
};

interface State {
  name: string;
  stack: PartialStack;
  packageManager: PackageManager;
  extras: Record<Extra, boolean>;
  auth: AuthStrategy;
  /** From --agents or the preset; never asked (the flag is enough). */
  agents: AgentTool[];
  install: boolean;
}

/** Package manager that launched us (npm_config_user_agent = "pnpm/9.1.0 npm/? node/..."), else npm. */
export function detectPackageManager(userAgent = process.env.npm_config_user_agent): PackageManager {
  const name = userAgent?.split('/')[0];
  return (PACKAGE_MANAGERS as readonly string[]).includes(name ?? '') ? name as PackageManager : 'npm';
}

function nameError(value: string | undefined): string | undefined {
  const name = (value ?? '').trim();
  const result = validateProjectName(name);
  if (!result.valid) return result.error;
  if (fs.existsSync(path.resolve(name))) return `Directory "${name}" already exists`;
  return undefined;
}

export async function askName(initial?: string): Promise<string> {
  const name = answer(await p.text({
    message: 'Project name',
    placeholder: 'my-app',
    initialValue: initial,
    validate: nameError,
  }));
  return name.trim();
}

async function askStackField(
  templates: readonly RegisteredTemplate[],
  stack: PartialStack,
  field: StackField,
  options: string[],
  current: string | undefined,
): Promise<string> {
  const dot = theme().glyphs.dot;
  return answer(await p.select<string>({
    message: FIELD_LABELS[field],
    options: options.map(value => ({ value, label: labelFor(value), hint: optionHint(templates, field, value, stack, dot) })),
    initialValue: current && options.includes(current) ? current : defaultFor(field, options),
  }));
}

/**
 * Fill stack fields from `from` on: keep values that are still available,
 * pick single options, ask the rest. With `ask`, the field `from` is asked
 * even if it already has a value.
 */
async function fillStack(
  templates: readonly RegisteredTemplate[],
  stack: PartialStack,
  from: StackField = 'monorepo',
  ask = false,
): Promise<void> {
  for (const field of STACK_FIELDS.slice(STACK_FIELDS.indexOf(from))) {
    const options = availableOptions(templates, field, stack);
    const current = stack[field];
    const forced = ask && field === from;
    if (!forced && current !== undefined && options.includes(current)) continue;

    const single = autoPick(options);
    if (single) {
      if (current !== single) p.log.info(`${FIELD_LABELS[field]}: ${labelFor(single)} ${theme().dim('(only option)')}`);
      stack[field] = single;
      continue;
    }
    if (current !== undefined && !forced) {
      p.log.warn(`${FIELD_LABELS[field]} ${labelFor(current)} is not available with this stack`);
    }
    stack[field] = await askStackField(templates, stack, field, options, current);
  }
}

function templateFor(templates: readonly RegisteredTemplate[], stack: PartialStack): RegisteredTemplate {
  const template = findTemplate(templates, stack);
  // fillStack only offers values that have a template
  if (!template) throw new Error(`No template for ${JSON.stringify(stack)}`);
  return template;
}

function extrasFor(template: RegisteredTemplate): Extra[] {
  return (['eslint', 'prettier', 'docker', 'welcome', 'ci', 'git'] as const)
    .filter(e => e !== 'docker' || template.supports.docker)
    .filter(e => e !== 'welcome' || supportsWelcome(template));
}

async function askPackageManager(current: PackageManager): Promise<PackageManager> {
  return answer(await p.select<PackageManager>({
    message: 'Package manager',
    options: PACKAGE_MANAGERS.map(value => ({
      value,
      label: value,
      hint: value === detectPackageManager() ? `${PM_HINTS[value]}, detected` : PM_HINTS[value],
    })),
    initialValue: current,
  }));
}

async function askExtras(state: State, extras: Extra[]): Promise<void> {
  if (extras.length === 0) return;
  const chosen = answer(await p.multiselect<Extra>({
    message: 'Extras',
    options: extras.map(value => ({ value, label: EXTRA_LABELS[value], hint: EXTRA_HINTS[value] })),
    initialValues: extras.filter(e => state.extras[e]),
    required: false,
  }));
  for (const extra of extras) state.extras[extra] = chosen.includes(extra);
}

async function askAuth(current: AuthStrategy): Promise<AuthStrategy> {
  return answer(await p.select<AuthStrategy>({
    message: 'Authentication',
    options: [
      { value: 'none', label: 'None', hint: 'no auth code' },
      { value: 'jwt', label: 'JWT', hint: 'login + protected route, credentials from .env' },
    ],
    initialValue: current,
  }));
}

async function askInstall(current: boolean): Promise<boolean> {
  return answer(await p.confirm({ message: 'Install dependencies now?', initialValue: current }));
}

/** Drop answers the new stack no longer allows. */
function reconcile(state: State, template: RegisteredTemplate): void {
  if (state.auth === 'jwt' && !supportsAuth(template.stack.backend)) {
    state.auth = 'none';
    p.log.warn(`JWT auth is available for ${authBackends().join(', ')} only; auth set to none.`);
  }
}

/** Review text: the layer log (74 columns, inside the clack note) plus extras, auth and install. */
function reviewText(state: State, template: RegisteredTemplate): string {
  const t = theme();
  const docker = state.extras.docker && template.supports.docker;
  const auth = supportsAuth(template.stack.backend) ? state.auth : 'none';
  const log = renderLayerLog({
    title: state.name, template, packageManager: state.packageManager, docker, auth,
  }, t, 74);
  const details = rows([
    ['template', template.key],
    ['extras', describeExtras({ ...state.extras, docker, welcome: state.extras.welcome && supportsWelcome(template) })],
    ['auth', supportsAuth(template.stack.backend) ? state.auth : t.dim(`not available for ${labelFor(template.stack.backend)}`)],
    ...(state.agents.length > 0 ? [['agents', `AGENTS.md + ${state.agents.join(', ')}`] as [string, string]] : []),
    ['install', yesNo(state.install)],
  ]).map(line => `  ${line}`);
  return [log, '', ...details].join('\n');
}

type Action = 'create' | 'change' | 'cancel';
type Change = 'back' | 'name' | StackField | 'packageManager' | 'extras' | 'auth' | 'install';

/**
 * Run the wizard. Returns the final config; throws WizardCancelled.
 */
export async function runWizard(seed: WizardSeed, templates: readonly RegisteredTemplate[]): Promise<ProjectConfig> {
  const given = seed.given;
  const name = seed.name ?? await askName();
  const stack: PartialStack = { ...seed.stack };
  await fillStack(templates, stack);
  let template = templateFor(templates, stack);

  const state: State = {
    name,
    stack,
    packageManager: given.packageManager ?? detectPackageManager(),
    extras: {
      eslint:   given.eslint   ?? true,
      prettier: given.prettier ?? true,
      docker:   given.docker   ?? true,
      welcome:  given.welcome  ?? true,
      ci:       given.ci       ?? false,
      git:      given.git      ?? true,
    },
    auth:    given.auth    ?? 'none',
    agents:  given.agents  ?? [],
    install: given.install ?? false,
  };

  if (given.packageManager === undefined) state.packageManager = await askPackageManager(state.packageManager);
  await askExtras(state, extrasFor(template).filter(e => given[e] === undefined));
  if (given.auth === undefined && supportsAuth(template.stack.backend)) state.auth = await askAuth(state.auth);
  reconcile(state, template);
  if (given.install === undefined) state.install = await askInstall(state.install);

  for (;;) {
    p.note(reviewText(state, template), 'Review');

    const action = answer(await p.select<Action>({
      message: 'Ready?',
      options: [
        { value: 'create', label: 'Create project' },
        { value: 'change', label: 'Change an answer' },
        { value: 'cancel', label: 'Cancel' },
      ],
      initialValue: 'create',
    }));
    if (action === 'cancel') throw new WizardCancelled();
    if (action === 'create') {
      return ProjectConfigSchema.parse({
        name: state.name,
        stack: stack as Stack,
        packageManager: state.packageManager,
        ...state.extras,
        docker: state.extras.docker && template.supports.docker,
        welcome: state.extras.welcome && supportsWelcome(template),
        auth: supportsAuth(template.stack.backend) ? state.auth : 'none',
        agents: state.agents,
        install: state.install,
      });
    }

    const changeable = STACK_FIELDS.filter(f => availableOptions(templates, f, stack).length > 1);
    const change = answer(await p.select<Change>({
      message: 'Change which answer?',
      options: [
        { value: 'name', label: 'Name', hint: state.name },
        ...changeable.map(f => ({ value: f as Change, label: FIELD_LABELS[f], hint: labelFor(stack[f] ?? '') })),
        { value: 'packageManager', label: 'Package manager', hint: state.packageManager },
        { value: 'extras', label: 'Extras' },
        ...(supportsAuth(template.stack.backend) ? [{ value: 'auth' as Change, label: 'Auth', hint: state.auth }] : []),
        { value: 'install', label: 'Install', hint: yesNo(state.install) },
        { value: 'back', label: 'Back' },
      ],
      initialValue: 'name',
    }));
    switch (change) {
      case 'back':
        break;
      case 'name':
        state.name = await askName(state.name);
        break;
      case 'packageManager':
        state.packageManager = await askPackageManager(state.packageManager);
        break;
      case 'extras':
        await askExtras(state, extrasFor(template));
        break;
      case 'auth':
        state.auth = await askAuth(state.auth);
        break;
      case 'install':
        state.install = await askInstall(state.install);
        break;
      default:
        await fillStack(templates, stack, change, true);
        template = templateFor(templates, stack);
        reconcile(state, template);
    }
  }
}
