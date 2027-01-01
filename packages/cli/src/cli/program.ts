/**
 * Commander wiring for every command. Registry loading happens inside the
 * commands that need it (create, list, info, preset save), not at startup,
 * so --help never loads it. index.ts calls main().
 */

import { readFileSync } from 'fs';
import { Command, Help, Option } from 'commander';
import * as p from '@clack/prompts';
import { ProjectConfigSchema, type ProjectOptions, type Stack } from '../types/index.js';
import {
  planScaffold,
  scaffoldProject,
  validateProjectDirectory,
  type ScaffoldPlan,
  type ScaffoldStep,
} from '../core/scaffold.js';
import {
  getContributedByName,
  getOfficialByName,
  listTemplates,
} from '../core/template-list.js';
import {
  savePreset,
  listPresets,
  deletePreset,
  isBuiltinPresetName,
  userPresetExists,
  BUILTIN_PRESETS,
} from '../core/presets.js';
import { runHealthCheck, displayHealthCheckResults } from '../core/health-check.js';
import { clearCache, getCacheStats } from '../core/template-cache.js';
import {
  FALLBACK_REGISTRY,
  getOfficialTemplates,
  setActiveRegistry,
  toTemplates,
} from '../core/template-registry.js';
import { loadRegistry, clearRegistryCache } from '../core/registry-fetch.js';
import { STACK_FIELDS, availableOptions, describeStack } from '../core/stack.js';
import { authBackends } from '../core/auth/support.js';
import { assertValidProjectName } from '../utils/validation.js';
import { Logger } from '../utils/logger.js';
import {
  assertAuthSupported,
  isInteractive,
  parseAgents,
  parseAuth,
  parsePackageManager,
  resolveCreate,
  resolveStack,
  warnRemovedFlags,
  type CreateFlags,
} from './resolve-config.js';
import { askName, runWizard, WizardCancelled } from './wizard.js';
import { UsageError, fail, printDryRun, renderSuccess, stepLine, stepText, seconds, warn } from './output.js';
import { detectTheme, type Theme } from '../utils/theme.js';
import { COMMANDS_GROUP, formatRootHelp } from './ui/help.js';
import { renderTemplateInfo, renderTemplateList } from './ui/list.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string };

function valuesHelp(field: (typeof STACK_FIELDS)[number]): string {
  return availableOptions(toTemplates(FALLBACK_REGISTRY).official, field, {}).join(', ');
}

function opt(flags: string, description: string, group: string): Option {
  return new Option(flags, description).helpGroup(group);
}

/** Stack and project options shared by the create command and `preset save`. */
function addStackOptions(cmd: Command): Command {
  return cmd
    .addOption(opt('--monorepo <tool>', `Monorepo tool (${valuesHelp('monorepo')})`, 'Stack'))
    .addOption(opt('--frontend <framework>', `Frontend framework (${valuesHelp('frontend')})`, 'Stack'))
    .addOption(opt('--backend <framework>', `Backend framework (${valuesHelp('backend')})`, 'Stack'))
    .addOption(opt('--database <db>', `Database (${valuesHelp('database')})`, 'Stack'))
    .addOption(opt('--orm <orm>', `ORM (${valuesHelp('orm')})`, 'Stack'))
    .addOption(opt('--auth <strategy>', `Auth scaffolding: none | jwt (jwt: ${authBackends().join(', ')})`, 'Stack'))
    .addOption(opt('--agents <list>', 'Add pointer files to AGENTS.md: claude, cursor, copilot, kiro, all, none', 'Output'))
    .addOption(opt('--package-manager <pm>', 'Package manager (npm, pnpm, yarn)', 'Stack'))
    .addOption(opt('--eslint', 'Keep ESLint (default)', 'Output'))
    .addOption(opt('--no-eslint', 'Remove ESLint configs and lint scripts', 'Output'))
    .addOption(opt('--prettier', 'Keep Prettier (default)', 'Output'))
    .addOption(opt('--no-prettier', 'Remove Prettier and the format script', 'Output'))
    .addOption(opt('--docker', 'Keep Docker files (default)', 'Output'))
    .addOption(opt('--no-docker', 'Remove Docker files', 'Output'))
    .addOption(opt('--welcome', 'Welcome start page with live checks (default)', 'Output'))
    .addOption(opt('--no-welcome', "Keep the template's plain start page", 'Output'))
    .addOption(opt('--ci', 'Add a GitHub Actions CI workflow', 'Output'))
    .addOption(opt('--no-ci', 'Skip GitHub Actions CI (default)', 'Output'));
}

async function hydrateRegistry(): Promise<void> {
  const loaded = await loadRegistry();
  setActiveRegistry(loaded.registry);
  Logger.debug(`Registry source: ${loaded.source}`);
}

const STEP_MESSAGES: Record<ScaffoldStep, string> = {
  copy:      'Copying template',
  customize: 'Customizing project',
  git:       'Initializing git',
  install:   'Installing dependencies',
};

/**
 * Run the plan. TTY: a clack spinner per step, stopped with the completion
 * line (install inherits stdio, so it runs without a spinner). Otherwise just
 * the completion lines.
 */
async function execute(plan: ScaffoldPlan, interactive: boolean, theme: Theme): Promise<void> {
  if (!interactive) {
    await scaffoldProject(plan, { onStepDone: (step, info) => console.log(stepLine(step, info, plan, theme)) });
    return;
  }

  const s = p.spinner();
  let spinning = false;
  try {
    await scaffoldProject(plan, {
      onStep: (step) => {
        if (step === 'install') {
          p.log.step(`${STEP_MESSAGES.install} (${plan.config.packageManager})`);
          return;
        }
        s.start(step === 'copy' && plan.source.type === 'download' ? 'Downloading template' : STEP_MESSAGES[step]);
        spinning = true;
      },
      onStepDone: (step, info) => {
        const line = `${stepText(step, info, plan)}  ${theme.dim(seconds(info.ms))}`;
        if (spinning) s.stop(line);
        else p.log.success(line);
        spinning = false;
      },
    });
  } catch (error) {
    if (spinning) s.error('Failed');
    throw error;
  }
}

async function createAction(nameArg: string | undefined, flags: CreateFlags, cmd: Command, theme: Theme): Promise<void> {
  warnRemovedFlags(flags);
  const interactive = isInteractive();

  let localDir = flags.localTemplates;
  if (flags.templateUrl && localDir) {
    warn('--local-templates is ignored with --template-url.');
    localDir = undefined;
  }

  let name = nameArg?.trim() || undefined;
  if (name) {
    assertValidProjectName(name);
    await validateProjectDirectory(name);
  }

  const loaded = await loadRegistry({ localDir, noCacheWrite: flags.dryRun === true });
  setActiveRegistry(loaded.registry, { localDir: loaded.localDir });
  Logger.debug(`Registry source: ${loaded.source}`);

  // clack UI (intro/wizard/outro) only when we ask something
  let usesWizard = false;
  const startWizard = () => {
    if (!usesWizard) p.intro(`${theme.bold('create-fs-app')} ${theme.dim(`v${pkg.version}`)}`);
    usesWizard = true;
  };

  if (!name && interactive && !flags.yes && (flags.templateUrl || flags.template)) {
    startWizard();
    name = await askName();
  }

  const resolved = await resolveCreate(name, flags, {
    interactive,
    gitGiven:     cmd.getOptionValueSource('git') === 'cli',
    installGiven: cmd.getOptionValueSource('install') === 'cli',
  });

  let config = resolved.config;
  if (resolved.wizard) {
    startWizard();
    config = await runWizard(resolved.wizard, getOfficialTemplates());
  }
  if (!config) throw new Error('No configuration resolved');

  const plan = await planScaffold(config, { template: resolved.template, kind: resolved.kind, noCache: flags.cache === false });
  if (flags.docker === true && !plan.template.supports.docker) {
    warn(`--docker: ${plan.templateLabel} has no Docker files; ignoring it.`);
  }

  if (plan.config.agents.length > 0 && plan.kind === 'contributed' && !plan.template.parts) {
    warn(`--agents: ${plan.templateLabel} is not composed from parts and has no AGENTS.md; no pointer files are written.`);
  }
  if (!usesWizard) {
    console.log(`${theme.dim(`create-fs-app v${pkg.version}`)}  ${flags.dryRun ? 'Planning' : 'Creating'} ${theme.bold(plan.config.name)}`);
  }

  if (flags.dryRun) {
    printDryRun(plan, theme);
    if (usesWizard) p.outro('Dry run finished');
    else console.log();
    return;
  }

  const started = performance.now();
  await execute(plan, interactive, theme);

  console.log();
  console.log(renderSuccess(plan, performance.now() - started, theme));
  if (usesWizard) p.outro('Done');
  else console.log();
}

/** Errors in an action: Ctrl+C / Cancel exits 0, everything else exits 1. */
function handleActionError(error: unknown): never {
  if (error instanceof WizardCancelled) {
    p.cancel('Cancelled');
    process.exit(0);
  }
  fail(error);
}

export interface BuildProgramOptions {
  /** Theme for help and command output; default: detected for stdout. */
  theme?: Theme;
}

export function buildProgram(options: BuildProgramOptions = {}): Command {
  const theme = options.theme ?? detectTheme(process.stdout);
  const program = new Command();

  program
    .name('create-fs-app')
    .description('Create a full-stack monorepo application')
    .version(pkg.version, '-V, --version', 'output the version number')
    // `preset save` defines the same stack options as the root command; without
    // this, commander gives options after the subcommand to the root command
    .enablePositionalOptions()
    // Inherited by the subcommands created below
    .configureOutput({ getOutHasColors: () => theme.color !== 'none', getErrHasColors: () => theme.color !== 'none' })
    .configureHelp({
      styleTitle: (title: string) => theme.bold(title),
      formatHelp: (cmd: Command, helper: Help) => (cmd.parent
        ? Help.prototype.formatHelp.call(helper, cmd, helper)
        : formatRootHelp(cmd, helper, theme, Math.min(80, helper.helpWidth || 80))),
    });
  program.options.find(o => o.long === '--version')?.helpGroup(COMMANDS_GROUP);

  addStackOptions(
    program
      .argument('[name]', 'The name of your application'),
  )
    .addOption(opt('--preset <name>', 'Use a configuration preset', 'Stack'))
    .addOption(opt('--no-git', 'Skip git initialization', 'Output'))
    .addOption(opt('--install', 'Install dependencies after scaffolding (default: false)', 'Output'))
    .addOption(opt('--dry-run', 'Show what would be created without writing anything', 'Output'))
    .addOption(opt('-y, --yes', 'Use defaults for missing options (no prompts)', 'Output'))
    .addOption(opt('-t, --template <uuid>', 'Use a contributed template by UUID', 'Templates'))
    .addOption(opt('--template-url <url>', 'Use a custom template from a GitHub URL', 'Templates'))
    .addOption(opt('--local-templates <dir>', 'Use templates from a local directory that contains registry.v4.json', 'Templates'))
    .addOption(opt('--no-cache', 'Skip the template cache', 'Templates'))
    // Removed in v3: accepted with a warning so old commands keep working
    .addOption(new Option('--styling <styling>').hideHelp())
    .addOption(new Option('--api-style <style>').hideHelp())
    .addOption(new Option('--turbopack').hideHelp())
    .addOption(new Option('--no-turbopack').hideHelp())
    .action(async (name: string | undefined, flags: CreateFlags, cmd: Command) => {
      try {
        await createAction(name, flags, cmd, theme);
      } catch (error) {
        handleActionError(error);
      }
    });

  program
    .command('list [search]')
    .alias('ls')
    .description('List templates. Default: official only. Use --contributed or --all to see community templates.')
    .option('--contributed', 'Show only contributed (community) templates')
    .option('--all', 'Show official and contributed templates')
    .action(async (searchArg: string | undefined, cmdOpts: { contributed?: boolean; all?: boolean }) => {
      try {
        await hydrateRegistry();
        const search = searchArg?.trim() || undefined;
        const found = listTemplates({ search, contributed: cmdOpts.contributed, all: cmdOpts.all });
        console.log();
        console.log(renderTemplateList({ ...found, search, contributedOnly: cmdOpts.contributed && !cmdOpts.all }, theme));
        console.log();
      } catch (error) {
        fail(error);
      }
    });

  program
    .command('info <template>')
    .description('Show detailed information about a template (key, part of a key, or UUID)')
    .action(async (templateName: string) => {
      try {
        await hydrateRegistry();
        const officialRes    = getOfficialByName(templateName);
        const contributedRes = getContributedByName(templateName);
        const found = officialRes.match ?? contributedRes.match;
        if (!found) {
          const ambiguous = [...(officialRes.ambiguous ?? []), ...(contributedRes.ambiguous ?? [])];
          throw ambiguous.length > 0
            ? new UsageError(`"${templateName}" matches several templates`, {
              reason: ambiguous.map(t => t.key).join('\n'),
              fix: `create-fs-app info ${ambiguous[0]!.key}`,
            })
            : new UsageError(`"${templateName}" doesn't match any template`, { fix: 'create-fs-app list --all' });
        }
        console.log();
        console.log(renderTemplateInfo(found, theme));
        console.log();
      } catch (error) {
        fail(error);
      }
    });

  program
    .command('health')
    .description('Check the tools create-fs-app and the templates use')
    .action(async () => {
      try {
        const result = await runHealthCheck();
        displayHealthCheckResults(result);
        process.exit(result.passed ? 0 : 1);
      } catch (error) {
        fail(error);
      }
    });

  const presetCmd = program.command('preset').description('Manage configuration presets');

  addStackOptions(
    presetCmd
      .command('save <name>')
      .description('Save a stack configuration as a reusable preset (unspecified stack fields use --yes defaults)')
      .option('-d, --description <desc>', 'Preset description')
      .option('-f, --force', 'Overwrite an existing preset'),
  ).action(async (presetName: string, cmdOptions: CreateFlags & { description?: string; force?: boolean }) => {
    try {
      if (isBuiltinPresetName(presetName)) {
        throw new UsageError(`"${presetName}" is a built-in preset and cannot be overwritten`, {
          reason: `Built-in presets: ${Object.keys(BUILTIN_PRESETS).join(', ')}`,
          fix: `create-fs-app preset save ${presetName}-custom`,
        });
      }
      if ((await userPresetExists(presetName)) && !cmdOptions.force) {
        throw new UsageError(`Preset "${presetName}" already exists`, { fix: '--force' });
      }
      await hydrateRegistry();
      const { stack } = resolveStack({
        monorepo: cmdOptions.monorepo, frontend: cmdOptions.frontend, backend: cmdOptions.backend,
        database: cmdOptions.database, orm: cmdOptions.orm,
      }, getOfficialTemplates(), true);
      const auth = parseAuth(cmdOptions.auth);
      assertAuthSupported(auth, stack.backend);
      const config = ProjectConfigSchema.parse({
        name: 'preset',
        stack: stack as Stack,
        packageManager: parsePackageManager(cmdOptions.packageManager),
        eslint: cmdOptions.eslint, prettier: cmdOptions.prettier, docker: cmdOptions.docker,
        ci: cmdOptions.ci, welcome: cmdOptions.welcome, auth,
        agents: parseAgents(cmdOptions.agents),
      });
      await savePreset(presetName, config, cmdOptions.description);
      console.log(theme.dim(`  ${describeStack(stack as Stack)} ${theme.glyphs.dot} ${config.packageManager}`));
      console.log(`${theme.dim('Use it:')} ${theme.accent(`create-fs-app my-app --preset ${presetName}`)}`);
    } catch (error) {
      fail(error);
    }
  });

  presetCmd
    .command('list')
    .description('List all saved presets')
    .action(async () => {
      try {
        const stackOf = (cfg: ProjectOptions) => (cfg.stack ? describeStack(cfg.stack) : 'no stack');
        console.log();
        console.log(theme.bold('Built-in presets'));
        for (const [key, preset] of Object.entries(BUILTIN_PRESETS)) {
          console.log(`  ${key}  ${theme.dim(stackOf(preset.config))}`);
          if (preset.description) console.log(theme.dim(`    ${preset.description}`));
        }
        const userPresets = (await listPresets()).filter(preset => !isBuiltinPresetName(preset.name));
        if (userPresets.length > 0) {
          console.log();
          console.log(theme.bold('Your presets'));
          for (const preset of userPresets) {
            console.log(`  ${preset.name}  ${theme.dim(stackOf(preset.config))}`);
            if (preset.description) console.log(theme.dim(`    ${preset.description}`));
          }
        }
        console.log();
        console.log(`${theme.dim('Use:')} ${theme.accent('create-fs-app my-app --preset <name>')}`);
        console.log();
      } catch (error) {
        fail(error);
      }
    });

  presetCmd
    .command('delete <name>')
    .description('Delete a saved preset')
    .action(async (presetName: string) => {
      try {
        if (!(await deletePreset(presetName))) {
          throw new UsageError(isBuiltinPresetName(presetName)
            ? `"${presetName}" is a built-in preset and cannot be deleted`
            : `Preset "${presetName}" not found`, { fix: 'create-fs-app preset list' });
        }
      } catch (error) {
        fail(error);
      }
    });

  const cacheCmd = program.command('cache').description('Manage template cache');

  cacheCmd
    .command('clear')
    .description('Clear template cache and registry cache')
    .action(async () => {
      try {
        await clearCache();
        await clearRegistryCache();
        console.log(theme.success(`${theme.glyphs.check} Template cache and registry cache cleared`));
      } catch (error) {
        fail(error);
      }
    });

  cacheCmd
    .command('stats')
    .description('Show cache statistics')
    .action(async () => {
      try {
        const stats = await getCacheStats();
        console.log();
        console.log(theme.bold('Cache'));
        console.log(`  Templates: ${stats.totalTemplates}`);
        console.log(`  Size:      ${stats.cacheSize}`);
        for (const t of stats.templates) {
          console.log(theme.dim(`  ${t.key}  (cached ${new Date(t.cachedAt).toLocaleString()})`));
        }
        console.log();
      } catch (error) {
        fail(error);
      }
    });

  // After the subcommands: they copy the root's help option when created, and
  // their own help keeps -h in the default "Options" group
  program.addHelpOption(new Option('-h, --help', 'display help for command').helpGroup(COMMANDS_GROUP));

  return program;
}

export async function main(argv: string[] = process.argv): Promise<void> {
  try {
    await buildProgram().parseAsync(argv);
  } catch (error) {
    fail(error);
  }
}
