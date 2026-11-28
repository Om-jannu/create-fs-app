/**
 * Interactive wizard (clack).
 *
 * Questions: name → stack fields (each list only holds values that still
 * have a template; single options are picked automatically) → package
 * manager → extras → auth (if the backend supports it) → install → summary.
 * The summary lets the user change any answer; changing a stack field
 * re-asks the later fields whose value is no longer available.
 * Values passed as flags are pre-filled and not asked.
 */

import fs from 'fs';
import path from 'path';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import {
  PACKAGE_MANAGERS,
  ProjectConfigSchema,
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
  describeStack,
  findTemplate,
  labelFor,
  type PartialStack,
  type StackField,
} from '../core/stack.js';
import type { RegisteredTemplate } from '../core/template-registry.js';
import { AUTH_SUPPORT, supportsAuth } from '../core/auth/jwt.js';
import { validateProjectName } from '../utils/validation.js';
import { defaultFor, type WizardSeed } from './resolve-config.js';
import { describeExtras, rows, yesNo } from './output.js';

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

type Extra = 'eslint' | 'prettier' | 'docker' | 'ci' | 'git';

const EXTRA_LABELS: Record<Extra, string> = {
  eslint:   'ESLint',
  prettier: 'Prettier',
  docker:   'Docker (docker-compose for the database)',
  ci:       'GitHub Actions CI',
  git:      'Initialize git',
};

interface State {
  name: string;
  stack: PartialStack;
  packageManager: PackageManager;
  extras: Record<Extra, boolean>;
  auth: AuthStrategy;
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
  field: StackField,
  options: string[],
  current: string | undefined,
): Promise<string> {
  return answer(await p.select<string>({
    message: FIELD_LABELS[field],
    options: options.map(value => ({ value, label: labelFor(value) })),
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
      if (current !== single) p.log.info(`${FIELD_LABELS[field]}: ${labelFor(single)} ${pc.dim('(only option)')}`);
      stack[field] = single;
      continue;
    }
    if (current !== undefined && !forced) {
      p.log.warn(`${FIELD_LABELS[field]} ${labelFor(current)} is not available with this stack`);
    }
    stack[field] = await askStackField(field, options, current);
  }
}

function templateFor(templates: readonly RegisteredTemplate[], stack: PartialStack): RegisteredTemplate {
  const template = findTemplate(templates, stack);
  // fillStack only offers values that have a template
  if (!template) throw new Error(`No template for ${JSON.stringify(stack)}`);
  return template;
}

function extrasFor(template: RegisteredTemplate): Extra[] {
  return (['eslint', 'prettier', 'docker', 'ci', 'git'] as const)
    .filter(e => e !== 'docker' || template.supports.docker);
}

async function askPackageManager(current: PackageManager): Promise<PackageManager> {
  return answer(await p.select<PackageManager>({
    message: 'Package manager',
    options: PACKAGE_MANAGERS.map(value => ({ value, label: value })),
    initialValue: current,
  }));
}

async function askExtras(state: State, extras: Extra[]): Promise<void> {
  if (extras.length === 0) return;
  const chosen = answer(await p.multiselect<Extra>({
    message: 'Extras',
    options: extras.map(value => ({ value, label: EXTRA_LABELS[value] })),
    initialValues: extras.filter(e => state.extras[e]),
    required: false,
  }));
  for (const extra of extras) state.extras[extra] = chosen.includes(extra);
}

async function askAuth(current: AuthStrategy): Promise<AuthStrategy> {
  return answer(await p.select<AuthStrategy>({
    message: 'Authentication',
    options: [
      { value: 'none', label: 'None' },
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
    p.log.warn(`JWT auth is available for ${AUTH_SUPPORT.join(', ')} only; auth set to none.`);
  }
}

function summary(state: State, template: RegisteredTemplate): string {
  const docker = state.extras.docker && template.supports.docker;
  return rows([
    ['Name', state.name],
    ['Stack', `${describeStack(template.stack)} ${pc.dim(`(${labelFor(template.stack.monorepo)})`)}`],
    ['Template', template.key],
    ['Package manager', state.packageManager],
    ['Extras', describeExtras({ ...state.extras, docker })],
    ['Auth', supportsAuth(template.stack.backend) ? state.auth : pc.dim('not available for this backend')],
    ['Install deps', yesNo(state.install)],
  ]).join('\n');
}

type Action = 'create' | 'cancel' | 'name' | StackField | 'packageManager' | 'extras' | 'auth' | 'install';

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
      ci:       given.ci       ?? false,
      git:      given.git      ?? true,
    },
    auth:    given.auth    ?? 'none',
    install: given.install ?? false,
  };

  if (given.packageManager === undefined) state.packageManager = await askPackageManager(state.packageManager);
  await askExtras(state, extrasFor(template).filter(e => given[e] === undefined));
  if (given.auth === undefined && supportsAuth(template.stack.backend)) state.auth = await askAuth(state.auth);
  reconcile(state, template);
  if (given.install === undefined) state.install = await askInstall(state.install);

  for (;;) {
    p.note(summary(state, template), 'Summary');

    const changeable = STACK_FIELDS.filter(f => availableOptions(templates, f, stack).length > 1);
    const options: Array<{ value: Action; label: string }> = [
      { value: 'create', label: 'Create project' },
      { value: 'name', label: 'Change name' },
      ...changeable.map(f => ({ value: f as Action, label: `Change ${f === 'orm' ? 'ORM' : FIELD_LABELS[f].toLowerCase()}` })),
      { value: 'packageManager', label: 'Change package manager' },
      { value: 'extras', label: 'Change extras' },
      ...(supportsAuth(template.stack.backend) ? [{ value: 'auth' as Action, label: 'Change auth' }] : []),
      { value: 'install', label: 'Change install' },
      { value: 'cancel', label: 'Cancel' },
    ];

    const action = answer(await p.select<Action>({ message: 'Ready?', options, initialValue: 'create' }));
    switch (action) {
      case 'create':
        return ProjectConfigSchema.parse({
          name: state.name,
          stack: stack as Stack,
          packageManager: state.packageManager,
          ...state.extras,
          docker: state.extras.docker && template.supports.docker,
          auth: supportsAuth(template.stack.backend) ? state.auth : 'none',
          install: state.install,
        });
      case 'cancel':
        throw new WizardCancelled();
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
        await fillStack(templates, stack, action, true);
        template = templateFor(templates, stack);
        reconcile(state, template);
    }
  }
}
