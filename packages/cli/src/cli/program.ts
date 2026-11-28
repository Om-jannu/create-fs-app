/**
 * Commander wiring for every command. Registry loading happens inside the
 * commands that need it (create, list, info, preset save), not at startup.
 */

import { readFileSync } from 'fs';
import { Command, Option } from 'commander';
import * as p from '@clack/prompts';
import pc from 'picocolors';
import { ProjectConfigSchema, type ProjectOptions, type Stack } from '../types/index.js';
import {
  InstallError,
  planScaffold,
  scaffoldProject,
  validateProjectDirectory,
  type ScaffoldPlan,
  type ScaffoldStep,
} from '../core/scaffold.js';
import {
  displayAvailableTemplates,
  displayTemplateInfo,
  getContributedByName,
  getOfficialByName,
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
import { AUTH_SUPPORT } from '../core/auth/jwt.js';
import { assertValidProjectName } from '../utils/validation.js';
import { Logger } from '../utils/logger.js';
import {
  assertAuthSupported,
  isInteractive,
  parseAuth,
  parsePackageManager,
  resolveCreate,
  resolveStack,
  warnRemovedFlags,
  type CreateFlags,
} from './resolve-config.js';
import { askName, runWizard, WizardCancelled } from './wizard.js';
import { UsageError, fail, nextSteps, printDryRun, warn } from './output.js';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf-8')) as { version: string };

function valuesHelp(field: (typeof STACK_FIELDS)[number]): string {
  return availableOptions(toTemplates(FALLBACK_REGISTRY).official, field, {}).join(', ');
}

/** Stack and project options shared by the create command and `preset save`. */
function addStackOptions(cmd: Command): Command {
  return cmd
    .option('--monorepo <tool>', `Monorepo tool (${valuesHelp('monorepo')})`)
    .option('--frontend <framework>', `Frontend framework (${valuesHelp('frontend')})`)
    .option('--backend <framework>', `Backend framework (${valuesHelp('backend')})`)
    .option('--database <db>', `Database (${valuesHelp('database')})`)
    .option('--orm <orm>', `ORM (${valuesHelp('orm')})`)
    .option('--package-manager <pm>', 'Package manager (npm, pnpm, yarn)')
    .option('--eslint', 'Keep ESLint (default)')
    .option('--no-eslint', 'Remove ESLint configs and lint scripts')
    .option('--prettier', 'Keep Prettier (default)')
    .option('--no-prettier', 'Remove Prettier and the format script')
    .option('--docker', 'Keep Docker files (default)')
    .option('--no-docker', 'Remove Docker files')
    .option('--ci', 'Add a GitHub Actions CI workflow')
    .option('--no-ci', 'Skip GitHub Actions CI (default)')
    .option('--auth <strategy>', `Auth scaffolding: none | jwt (jwt: ${AUTH_SUPPORT.join(', ')})`);
}

async function hydrateRegistry(): Promise<void> {
  const loaded = await loadRegistry();
  setActiveRegistry(loaded.registry);
  Logger.debug(`Registry source: ${loaded.source}`);
}

const STEP_MESSAGES: Record<Exclude<ScaffoldStep, 'install'>, string> = {
  copy:      'Copying template',
  customize: 'Customizing project',
  git:       'Initializing git',
};

/** Run the plan; with a TTY behind a clack spinner (stopped before install, which inherits stdio). */
async function execute(plan: ScaffoldPlan, interactive: boolean): Promise<void> {
  if (!interactive) {
    await scaffoldProject(plan);
    return;
  }

  const s = p.spinner();
  let spinning = false;
  try {
    await scaffoldProject(plan, {
      onStep: (step) => {
        if (step === 'install') {
          if (spinning) s.stop('Project files ready');
          spinning = false;
          return;
        }
        const message = step === 'copy' && plan.source.type === 'download' ? 'Downloading template' : STEP_MESSAGES[step];
        if (spinning) s.message(message);
        else s.start(message);
        spinning = true;
      },
    });
    if (spinning) s.stop('Project files ready');
  } catch (error) {
    if (spinning) s.error('Failed');
    throw error;
  }
}

async function createAction(nameArg: string | undefined, flags: CreateFlags, cmd: Command): Promise<void> {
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
    if (!usesWizard) p.intro(`${pc.bgCyan(pc.black(' create-fs-app '))} ${pc.dim(`v${pkg.version}`)}`);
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

  if (!usesWizard) {
    const stack = plan.config.stack ? ` (${describeStack(plan.config.stack)})` : '';
    console.log(`${pc.dim(`create-fs-app v${pkg.version}`)}  ${flags.dryRun ? 'Planning' : 'Creating'} ${pc.bold(plan.config.name)}${stack}`);
  }

  if (flags.dryRun) {
    printDryRun(plan);
    if (usesWizard) p.outro('Dry run finished');
    return;
  }

  await execute(plan, interactive);

  const steps = nextSteps(plan);
  if (usesWizard) {
    p.note(steps.join('\n'), 'Next steps');
    p.outro(pc.green(`${plan.config.name} is ready`));
  } else {
    console.log();
    console.log(pc.green(`✓ ${plan.config.name} is ready`));
    console.log(pc.dim('Next steps:'));
    for (const step of steps) console.log(`  ${step}`);
    console.log();
  }
}

/** Errors in an action: Ctrl+C / Cancel exits 0, everything else exits 1. */
function handleActionError(error: unknown): never {
  if (error instanceof WizardCancelled) {
    p.cancel('Cancelled');
    process.exit(0);
  }
  if (error instanceof InstallError) {
    console.error(pc.red(`Error: ${error.message}`));
    process.exit(1);
  }
  fail(error);
}

export function buildProgram(): Command {
  const program = new Command();

  program
    .name('create-fs-app')
    .description('Create a full-stack monorepo application')
    .version(pkg.version)
    // `preset save` defines the same stack options as the root command; without
    // this, commander gives options after the subcommand to the root command
    .enablePositionalOptions();

  addStackOptions(
    program
      .argument('[name]', 'The name of your application')
      .option('-t, --template <uuid>', 'Use a contributed template by UUID')
      .option('--template-url <url>', 'Use a custom template from a GitHub URL')
      .option('--preset <name>', 'Use a configuration preset'),
  )
    .option('--no-git', 'Skip git initialization')
    .option('--install', 'Install dependencies after scaffolding (default: false)')
    .option('--no-cache', 'Skip the template cache')
    .option('--local-templates <dir>', 'Use templates from a local directory that contains registry.json')
    .option('--dry-run', 'Show what would be created without writing anything')
    .option('-y, --yes', 'Use defaults for missing options (no prompts)')
    // Removed in v3: accepted with a warning so old commands keep working
    .addOption(new Option('--styling <styling>').hideHelp())
    .addOption(new Option('--api-style <style>').hideHelp())
    .addOption(new Option('--turbopack').hideHelp())
    .addOption(new Option('--no-turbopack').hideHelp())
    .action(async (name: string | undefined, options: CreateFlags, cmd: Command) => {
      try {
        await createAction(name, options, cmd);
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
    .action(async (search: string | undefined, cmdOpts: { contributed?: boolean; all?: boolean }) => {
      try {
        await hydrateRegistry();
        displayAvailableTemplates({ search: search?.trim() || undefined, contributed: cmdOpts.contributed, all: cmdOpts.all });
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
          throw new UsageError(ambiguous.length > 0
            ? `"${templateName}" matches several templates:\n${ambiguous.map(t => `  ${t.key}`).join('\n')}`
            : `"${templateName}" doesn't match any template. Run create-fs-app list --all.`);
        }
        displayTemplateInfo(found);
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
        throw new UsageError(`"${presetName}" is a built-in preset and cannot be overwritten. Built-in presets: ${Object.keys(BUILTIN_PRESETS).join(', ')}`);
      }
      if ((await userPresetExists(presetName)) && !cmdOptions.force) {
        throw new UsageError(`Preset "${presetName}" already exists. Use --force to overwrite.`);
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
        ci: cmdOptions.ci, auth,
      });
      await savePreset(presetName, config, cmdOptions.description);
      console.log(pc.dim(`  ${describeStack(stack as Stack)} · ${config.packageManager}`));
      console.log(pc.cyan(`Use it: create-fs-app my-app --preset ${presetName}`));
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
        console.log(pc.bold('\nBuilt-in presets'));
        for (const [key, preset] of Object.entries(BUILTIN_PRESETS)) {
          console.log(`  ${key}  ${pc.dim(stackOf(preset.config))}`);
          if (preset.description) console.log(pc.dim(`    ${preset.description}`));
        }
        const userPresets = (await listPresets()).filter(preset => !isBuiltinPresetName(preset.name));
        if (userPresets.length > 0) {
          console.log(pc.bold('\nYour presets'));
          for (const preset of userPresets) {
            console.log(`  ${preset.name}  ${pc.dim(stackOf(preset.config))}`);
            if (preset.description) console.log(pc.dim(`    ${preset.description}`));
          }
        }
        console.log(pc.cyan('\nUse: create-fs-app my-app --preset <name>\n'));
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
            ? `"${presetName}" is a built-in preset and cannot be deleted.`
            : `Preset "${presetName}" not found. Run create-fs-app preset list.`);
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
        console.log(pc.green('✓ Template cache and registry cache cleared'));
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
        console.log(pc.bold('\nCache'));
        console.log(`  Templates: ${stats.totalTemplates}`);
        console.log(`  Size:      ${stats.cacheSize}`);
        for (const t of stats.templates) {
          console.log(pc.dim(`  ${t.key}  (cached ${new Date(t.cachedAt).toLocaleString()})`));
        }
        console.log();
      } catch (error) {
        fail(error);
      }
    });

  return program;
}

buildProgram().parseAsync().catch(fail);
