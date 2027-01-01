'use client';

/**
 * Home first viewport: the template-count cell, headline, command bar and
 * stack chips on the left; the log header and the drilled core on the right.
 *
 * Chips are native radios, so arrows move within a group and focus skips
 * stacks that have no template. Changing a chip "re-drills" the core: the old
 * layers lift out of the column and the new core drops in, while the header and
 * the command update in the same render. Under prefers-reduced-motion the swap
 * is instant (see HomeDrill.module.css).
 */
import Link from 'next/link';
import { Fragment, useId, useState } from 'react';
import CopyButton from '@/components/CopyButton';
import CoreColumn from '@/components/core/CoreColumn';
import LogHeader from '@/components/core/LogHeader';
import { COMMAND_PREFIX, buildCommand } from '@/lib/command';
import { availableOptions, findTemplate, labelFor, layerRows, nodeRange, resolveStack } from '@/lib/stack';
import type { LayerRow, PartialStack, Stack, Template } from '@/lib/types';
import styles from './HomeDrill.module.css';

export type DrillTemplate = Pick<Template, 'key' | 'stack' | 'supports' | 'node' | 'layers'>;

interface HomeDrillProps {
  templates: DrillTemplate[];
  dataPairs: Array<{ database: string; orm: string }>;
  initial: Stack;
  projectName?: string;
}

interface Outgoing {
  key: string;
  rows: LayerRow[];
}

function rowsOf(template: DrillTemplate): LayerRow[] {
  return layerRows(template);
}

/** "A", "A or B", "A, B or C" */
function orList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

export default function HomeDrill({ templates, dataPairs, initial, projectName = 'my-app' }: HomeDrillProps) {
  const id = useId();
  const [stack, setStack] = useState<Stack>(() => resolveStack(templates, initial));
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null);
  const [drills, setDrills] = useState(0);

  // labelFor reads layer names only, so the slim templates are enough.
  const label = (field: 'frontend' | 'backend' | 'database' | 'orm', value: string) =>
    labelFor(templates as Template[], field, value);
  const pairLabel = (pair: { database: string; orm: string }) =>
    `${label('database', pair.database)} · ${label('orm', pair.orm)}`;

  const template = findTemplate(templates, stack) ?? templates[0];
  const rows = rowsOf(template);
  const command = buildCommand({ name: projectName, stack, supportsDocker: template.supports.docker });
  const flagLines = [command.lines.slice(1, 3), command.lines.slice(3)];
  const baseWords = COMMAND_PREFIX.split(' ');

  const frontends = availableOptions(templates, 'frontend', {});
  const backends = availableOptions(templates, 'backend', {});
  const fittingBackends = availableOptions(templates, 'backend', {
    monorepo: stack.monorepo,
    frontend: stack.frontend,
  });
  const pairFits = (pair: { database: string; orm: string }) =>
    findTemplate(templates, { ...stack, database: pair.database, orm: pair.orm }) !== null;

  function choose(next: PartialStack) {
    const resolved = resolveStack(templates, { ...stack, ...next });
    const nextTemplate = findTemplate(templates, resolved);
    setStack(resolved);
    if (!nextTemplate || nextTemplate.key === template.key) return;
    setOutgoing({ key: template.key, rows });
    setDrills(count => count + 1);
  }

  // One plain line naming what fits, worded like the CLI ("Vue works with Express").
  const hints: string[] = [];
  if (fittingBackends.length < backends.length) {
    hints.push(
      `${label('frontend', stack.frontend)} works with ${orList(fittingBackends.map(b => label('backend', b)))}.`,
    );
  }
  const fittingPairs = dataPairs.filter(pairFits);
  if (fittingPairs.length < dataPairs.length) {
    hints.push(
      `${label('frontend', stack.frontend)} with ${label('backend', stack.backend)} works with ${orList(
        fittingPairs.map(pairLabel),
      )}.`,
    );
  }
  const hintId = `${id}-hint`;

  const radio = (
    group: string,
    value: string,
    text: string,
    checked: boolean,
    disabled: boolean,
    onPick: () => void,
  ) => (
    <label key={value} className={styles.chip}>
      <input
        className={styles.radio}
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
    <section id="drill" className={styles.hero} aria-labelledby={`${id}-title`}>
      <div className={styles.inner}>
        <div className={styles.left} data-thesis>
          <p className={styles.fact}>
            <Link href="/templates" className={styles.factLink}>
              <span className="label">Templates</span>
              <span className={styles.factValue}>{templates.length} official</span>
            </Link>
          </p>
          <h1 id={`${id}-title`} className={styles.title}>
            A frontend, a backend and a database. One command.
          </h1>
          <p className={styles.lede}>
            create-fs-app generates one Turborepo: a frontend app, a backend service and a database, already
            connected. Add JWT login on any of the four backends, and every project gets an AGENTS.md for coding agents and a welcome page that checks the three parts. Pick a stack to see every folder, version and port.
          </p>

          <div className={`${styles.command} on-ink`} role="group" aria-label="Command">
            <code className="visually-hidden">{command.text}</code>
            <span className={styles.cmdBase} aria-hidden="true">
              {baseWords.map(word => (
                <Fragment key={word}>
                  <span className={styles.word}>{word}</span>{' '}
                </Fragment>
              ))}
              <b className={styles.word}>{projectName}</b>
            </span>
            <span className={styles.cmdFlags} aria-hidden="true">
              {flagLines.map(pairs => (
                <span key={pairs.join(' ')}>
                  {pairs.map((pair, i) => (
                    <Fragment key={pair}>
                      {i > 0 ? ' ' : null}
                      <span className={styles.word}>{pair}</span>
                    </Fragment>
                  ))}
                </span>
              ))}
            </span>
            <CopyButton text={command.text} tone="ink" className={styles.copy} />
          </div>

          <div className={styles.chips}>
            <fieldset className={styles.row}>
              <legend className={`label ${styles.legend}`}>Frontend</legend>
              <div className={styles.options}>
                {frontends.map(f =>
                  radio('frontend', f, label('frontend', f), stack.frontend === f, false, () =>
                    choose({ frontend: f }),
                  ),
                )}
              </div>
            </fieldset>
            <fieldset className={styles.row} aria-describedby={hintId}>
              <legend className={`label ${styles.legend}`}>Backend</legend>
              <div className={styles.options}>
                {backends.map(b =>
                  radio('backend', b, label('backend', b), stack.backend === b, !fittingBackends.includes(b), () =>
                    choose({ backend: b }),
                  ),
                )}
              </div>
            </fieldset>
            <fieldset className={styles.row} aria-describedby={hintId}>
              <legend className={`label ${styles.legend}`}>
                Data<span className="visually-hidden"> (database and ORM)</span>
              </legend>
              <div className={styles.options}>
                {dataPairs.map(pair => {
                  const value = `${pair.database}:${pair.orm}`;
                  return radio(
                    'data',
                    value,
                    pairLabel(pair),
                    stack.database === pair.database && stack.orm === pair.orm,
                    !pairFits(pair),
                    () => choose({ database: pair.database, orm: pair.orm }),
                  );
                })}
              </div>
            </fieldset>
            <p id={hintId} className={styles.hint}>
              {hints.length > 0 ? hints.join(' ') : 'Every combination here has a template.'}
            </p>
          </div>
        </div>

        <div className={styles.right}>
          <LogHeader
            className={styles.header}
            cells={[
              { label: 'Template', value: template.key, href: `/templates#${template.key}` },
              { label: 'Layers', value: rows.length },
              { label: 'Node', value: template.node ? nodeRange(template.node) : 'any' },
              { label: 'PM', value: 'npm' },
            ]}
          />
          <div className={styles.drill}>
            <div key={`${template.key}-${drills}`} className={drills > 0 ? styles.incoming : undefined}>
              <CoreColumn rows={rows} size="hero" label={`Layers of ${template.key}`} />
            </div>
            {outgoing ? (
              <div
                key={`out-${outgoing.key}-${drills}`}
                className={styles.outgoing}
                aria-hidden="true"
                inert
                onAnimationEnd={() => setOutgoing(null)}
              >
                <CoreColumn rows={outgoing.rows} size="hero" />
              </div>
            ) : null}
          </div>
          <p className="visually-hidden" role="status" aria-live="polite">
            {drills > 0 ? `Template ${template.key}, ${rows.length} layers` : ''}
          </p>
        </div>
      </div>
    </section>
  );
}
