'use client';

/**
 * The builder: every option the CLI accepts, as native form controls, and the
 * command they produce. Stack rows only enable values that have a template
 * with the answers above them (the CLI wizard's rule); changing an upstream
 * answer keeps later answers that still fit and picks the first fitting value
 * otherwise. The command comes from buildCommand, the same function that
 * scripts/verify-commands.mjs dry-runs against the CLI.
 *
 * Below 1100px the output stacks under the form, so a compact command bar
 * pinned to the bottom of the viewport carries the command and Copy instead
 * of the output's command block; it settles in place after the last option.
 */

import { Fragment, useId, useState } from 'react';
import CopyButton from '@/components/CopyButton';
import CoreColumn from '@/components/core/CoreColumn';
import LogHeader from '@/components/core/LogHeader';
import { COMMAND_PREFIX, PACKAGE_MANAGERS, authBackends, buildCommand, templateSupportsAuth, validateProjectName } from '@/lib/command';
import { availableOptions, findTemplate, labelFor, layerRows, nodeRange, resolveStack } from '@/lib/stack';
import type { AuthStrategy, PackageManager, PartialStack, Stack, StackField, Template } from '@/lib/types';
import styles from './Builder.module.css';

export type BuilderTemplate = Pick<
  Template,
  'key' | 'description' | 'features' | 'stack' | 'supports' | 'auth' | 'node' | 'layers'
> & { sourceUrl: string };

interface BuilderProps {
  templates: BuilderTemplate[];
  initial: Stack;
}

type ChoiceField = Exclude<StackField, 'monorepo'>;

const STACK_ROWS: Array<{ field: ChoiceField; legend: string }> = [
  { field: 'frontend', legend: 'Frontend' },
  { field: 'backend', legend: 'Backend' },
  { field: 'database', legend: 'Database' },
  { field: 'orm', legend: 'ORM' },
];

interface Extras {
  eslint: boolean;
  prettier: boolean;
  docker: boolean;
  ci: boolean;
  git: boolean;
  install: boolean;
  dryRun: boolean;
}

/** The CLI defaults (what --yes picks). */
const DEFAULT_EXTRAS: Extras = {
  eslint: true,
  prettier: true,
  docker: true,
  ci: false,
  git: true,
  install: false,
  dryRun: false,
};

const EXTRA_LABELS: Array<{ key: keyof Extras; label: string }> = [
  { key: 'eslint', label: 'ESLint' },
  { key: 'prettier', label: 'Prettier' },
  { key: 'docker', label: 'Docker' },
  { key: 'ci', label: 'GitHub Actions CI' },
  { key: 'git', label: 'Initialize git' },
  { key: 'install', label: 'Install dependencies' },
  { key: 'dryRun', label: 'Dry run' },
];

const PREFIX_WORDS = COMMAND_PREFIX.split(' ');

/** "A", "A or B", "A, B or C" */
function orList(items: string[], last = 'or'): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}`;
}

export default function Builder({ templates, initial }: BuilderProps) {
  const id = useId();
  const [name, setName] = useState('my-app');
  const [stack, setStack] = useState<Stack>(() => resolveStack(templates, initial));
  const [packageManager, setPackageManager] = useState<PackageManager>('npm');
  const [auth, setAuth] = useState<AuthStrategy>('none');
  const [extras, setExtras] = useState<Extras>(DEFAULT_EXTRAS);

  // labelFor reads layer names only, so the builder's templates are enough.
  const label = (field: StackField, value: string) => labelFor(templates, field, value);

  const template = findTemplate(templates, stack) ?? templates[0];
  const authOk = templateSupportsAuth(template);
  const effectiveAuth: AuthStrategy = authOk ? auth : 'none';
  const dockerOk = template.supports.docker;
  const effectiveDocker = dockerOk && extras.docker;
  const nameCheck = validateProjectName(name);

  const rows = layerRows(template, { auth: effectiveAuth, docker: effectiveDocker });
  const command = buildCommand({
    name,
    stack,
    supportsDocker: dockerOk,
    supportsAuth: authOk,
    auth: effectiveAuth,
    packageManager,
    eslint: extras.eslint,
    prettier: extras.prettier,
    docker: effectiveDocker,
    ci: extras.ci,
    git: extras.git,
    install: extras.install,
    dryRun: extras.dryRun,
  });

  function choose(next: PartialStack) {
    setStack(resolveStack(templates, { ...stack, ...next }));
  }

  /** Answers to the fields before `field`, which decide what it can offer. */
  function earlier(field: ChoiceField): PartialStack {
    const order: StackField[] = ['monorepo', 'frontend', 'backend', 'database', 'orm'];
    const out: PartialStack = {};
    for (const f of order) {
      if (f === field) break;
      out[f] = stack[f];
    }
    return out;
  }

  /** One plain line naming what fits, worded like the CLI ("Vue works with Express."). */
  function stackHint(field: ChoiceField, fitting: string[], all: string[]): string {
    const index = STACK_ROWS.findIndex(r => r.field === field);
    if (index === 0) return '';
    const subject = STACK_ROWS.slice(0, index)
      .map(r => label(r.field, stack[r.field]))
      .join(' + ');
    // When nothing is ruled out, say so, so the reserved hint line is never blank.
    if (fitting.length === all.length) return `${subject} works with every ${field === 'orm' ? 'ORM' : field} here.`;
    return `${subject} works with ${orList(fitting.map(v => label(field, v)))}.`;
  }

  const nameId = `${id}-name`;
  const nameNoteId = `${id}-name-note`;
  const authHintId = `${id}-auth-hint`;
  const pmHintId = `${id}-pm-hint`;
  const extrasHintId = `${id}-extras-hint`;
  const authLabels = orList(authBackends(templates).map(b => label('backend', b)), 'and');

  const chip = (
    group: string,
    value: string,
    text: string,
    checked: boolean,
    disabled: boolean,
    onPick: () => void,
  ) => (
    <label key={value} className={styles.chip}>
      <input
        className={styles.control}
        type="radio"
        name={`${id}-${group}`}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onPick}
      />
      <span>{text}</span>
    </label>
  );

  return (
    <div className={styles.work}>
      <form className={styles.form} aria-label="Project options" onSubmit={e => e.preventDefault()}>
        <div className={styles.group}>
          <label className={`label ${styles.legend}`} htmlFor={nameId}>
            Project name
          </label>
          <div className={styles.field}>
            <input
              id={nameId}
              className={styles.input}
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              aria-invalid={!nameCheck.valid}
              aria-describedby={nameNoteId}
            />
            <p id={nameNoteId} className={nameCheck.valid ? styles.hint : styles.error} aria-live="polite">
              {nameCheck.valid
                ? 'The folder the CLI creates. Lowercase letters, numbers, hyphens and underscores.'
                : nameCheck.error}
            </p>
          </div>
        </div>

        {STACK_ROWS.map(({ field, legend }) => {
          const all = availableOptions(templates, field, {});
          const fitting = availableOptions(templates, field, earlier(field));
          const hint = stackHint(field, fitting, all);
          // Only rows that some earlier answer can narrow keep a hint line.
          const canNarrow = field !== STACK_ROWS[0].field;
          const hintId = `${id}-${field}-hint`;
          return (
            <fieldset key={field} className={styles.group} aria-describedby={hint ? hintId : undefined}>
              <legend className={`label ${styles.legend}`}>{legend}</legend>
              <div className={styles.field}>
                <div className={styles.options}>
                  {all.map(value =>
                    chip(field, value, label(field, value), stack[field] === value, !fitting.includes(value), () =>
                      choose({ [field]: value }),
                    ),
                  )}
                </div>
                {canNarrow ? (
                  <p id={hintId} className={styles.hint}>
                    {hint}
                  </p>
                ) : null}
              </div>
            </fieldset>
          );
        })}

        <fieldset className={styles.group} aria-describedby={pmHintId}>
          <legend className={`label ${styles.legend}`}>Package manager</legend>
          <div className={styles.field}>
            <div className={styles.options}>
              {PACKAGE_MANAGERS.map(pm =>
                chip('pm', pm, pm, packageManager === pm, false, () => setPackageManager(pm)),
              )}
            </div>
            <p id={pmHintId} className={styles.hint}>
              npx runs the CLI with npm, so npm needs no flag.
            </p>
          </div>
        </fieldset>

        <fieldset className={styles.group} aria-describedby={authHintId}>
          <legend className={`label ${styles.legend}`}>Auth</legend>
          <div className={styles.field}>
            <div className={styles.options}>
              {chip('auth', 'none', 'None', effectiveAuth === 'none', false, () => setAuth('none'))}
              {chip('auth', 'jwt', 'JWT', effectiveAuth === 'jwt', !authOk, () => setAuth('jwt'))}
            </div>
            <p id={authHintId} className={styles.hint}>
              {authOk
                ? 'JWT adds POST /auth/login and GET /auth/me to the backend.'
                : `JWT works with ${authLabels}.`}
            </p>
          </div>
        </fieldset>

        <fieldset className={styles.group} aria-describedby={extrasHintId}>
          <legend className={`label ${styles.legend}`}>Extras</legend>
          <div className={styles.field}>
            <div className={styles.options}>
              {EXTRA_LABELS.map(({ key, label: text }) => {
                const disabled = key === 'docker' && !dockerOk;
                const checked = key === 'docker' ? effectiveDocker : extras[key];
                return (
                  <label key={key} className={`${styles.chip} ${styles.check}`}>
                    <input
                      className={styles.control}
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={e => setExtras(prev => ({ ...prev, [key]: e.target.checked }))}
                    />
                    <span className={styles.box} aria-hidden="true" />
                    <span>{text}</span>
                  </label>
                );
              })}
            </div>
            <p id={extrasHintId} className={styles.hint}>
              {dockerOk
                ? 'Docker keeps the database compose file and the app Dockerfiles. Dry run writes nothing.'
                : 'This template has no Docker files. Dry run writes nothing.'}
            </p>
          </div>
        </fieldset>
      </form>

      <div className={`${styles.bar} on-ink`} role="group" aria-label="Command">
        {/* Wraps only between words and flag pairs, like the home close. */}
        <code className={styles.barText}>
          {[...PREFIX_WORDS, name, ...command.lines.slice(1)].map((part, i) => (
            <Fragment key={i}>
              {i > 0 ? ' ' : null}
              <span
                className={
                  i < PREFIX_WORDS.length ? styles.barBase : i === PREFIX_WORDS.length ? styles.barName : styles.barFlag
                }
              >
                {part}
              </span>
            </Fragment>
          ))}
        </code>
        <CopyButton text={command.text} tone="ink" disabled={!nameCheck.valid} />
        {nameCheck.valid ? null : <p className={styles.barNote}>Fix the project name to copy the command.</p>}
      </div>

      <div className={styles.right}>
      <section className={styles.output} aria-labelledby={`${id}-out`}>
        <h2 id={`${id}-out`} className="visually-hidden">
          Command and template
        </h2>
        <LogHeader
          cells={[
            { label: 'Template', value: template.key, href: `/templates#${template.key}` },
            { label: 'Layers', value: rows.length },
            { label: 'Node', value: template.node ? nodeRange(template.node) : 'any' },
            { label: 'PM', value: packageManager },
            { label: 'Docker', value: effectiveDocker ? 'yes' : 'no' },
          ]}
        />

        <div className={`${styles.command} on-ink`} role="group" aria-label="Command">
          <code className="visually-hidden">{command.text}</code>
          <code className={styles.lines} aria-hidden="true">
            {command.lines.map((line, i) => (
              <span key={line} className={i === 0 ? styles.first : undefined}>
                {i === 0 ? (
                  <>
                    {COMMAND_PREFIX} <b>{name}</b>
                  </>
                ) : (
                  line
                )}
                {i < command.lines.length - 1 ? <span className={styles.cont}> \</span> : null}
              </span>
            ))}
          </code>
          <div className={styles.copyRow}>
            <CopyButton text={command.text} tone="ink" disabled={!nameCheck.valid} />
            <p className={styles.copyNote}>
              {nameCheck.valid ? 'Copies one line.' : 'Fix the project name to copy the command.'}
            </p>
          </div>
        </div>

        <CoreColumn rows={rows} size="compact" label={`Layers of ${template.key}`} className={styles.core} />

        <div className={styles.about}>
          <p className={styles.description}>{template.description}</p>
          <ul className={styles.features} role="list">
            {template.features.map(feature => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <p className={styles.source}>
            <a href={template.sourceUrl}>Template source on GitHub</a>
          </p>
        </div>

        <p className="visually-hidden" role="status" aria-live="polite">
          {`Template ${template.key}`}
        </p>
      </section>
      </div>
    </div>
  );
}
