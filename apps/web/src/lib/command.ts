/**
 * The one place that builds the CLI command the site shows and copies.
 *
 * Format (what CLI v3 accepts without the wizard: a name and all four stack
 * flags):
 *   npx create-fs-app@latest <name> --frontend f --backend b --database d --orm o
 * then, only when they differ from the CLI default and in this order:
 *   --auth jwt, --package-manager pnpm|yarn, --no-eslint, --no-prettier,
 *   --no-docker (only for templates with Docker files), --ci, --no-git,
 *   --install, --dry-run
 *
 * Type-only imports: scripts/verify-commands.mjs runs this file under Node.
 */
import type { BuiltCommand, CommandOptions, PackageManager } from './types';

export const COMMAND_PREFIX = 'npx create-fs-app@latest';

/**
 * Backends with JWT auth scaffolding. The registry does not carry this; keep
 * it in sync with AUTH_SUPPORT in packages/cli/src/core/auth/jwt.ts.
 */
export const AUTH_BACKENDS: readonly string[] = ['nest.js', 'express'];

/** npm is what npx detects, so it is the default and needs no flag. */
export const PACKAGE_MANAGERS: readonly PackageManager[] = ['npm', 'pnpm', 'yarn'];

const RESERVED_NAMES = ['node_modules', 'package.json', 'package-lock.json', 'npm', 'node'];

/** Same rules as packages/cli/src/utils/validation.ts validateProjectName. */
export function validateProjectName(name: string): { valid: boolean; error?: string } {
  if (!name || name.trim() === '') {
    return { valid: false, error: 'Project name cannot be empty' };
  }
  if (!/^[a-z0-9-_]+$/.test(name)) {
    return {
      valid: false,
      error: 'Project name can only contain lowercase letters, numbers, hyphens, and underscores.',
    };
  }
  if (name.length > 214) {
    return { valid: false, error: 'Project name must be less than 214 characters' };
  }
  if (/^[._]/.test(name)) {
    return { valid: false, error: 'Project name cannot start with . or _' };
  }
  if (RESERVED_NAMES.includes(name.toLowerCase())) {
    return { valid: false, error: `"${name}" is a reserved name` };
  }
  return { valid: true };
}

export function supportsAuth(backend: string): boolean {
  return AUTH_BACKENDS.includes(backend);
}

export function buildCommand(opts: CommandOptions): BuiltCommand {
  const { stack } = opts;
  const flags: string[][] = [
    ['--frontend', stack.frontend],
    ['--backend', stack.backend],
    ['--database', stack.database],
    ['--orm', stack.orm],
  ];
  if (opts.auth === 'jwt' && supportsAuth(stack.backend)) flags.push(['--auth', 'jwt']);
  if (opts.packageManager && opts.packageManager !== 'npm') {
    flags.push(['--package-manager', opts.packageManager]);
  }
  if (opts.eslint === false) flags.push(['--no-eslint']);
  if (opts.prettier === false) flags.push(['--no-prettier']);
  if (opts.docker === false && opts.supportsDocker) flags.push(['--no-docker']);
  if (opts.ci === true) flags.push(['--ci']);
  if (opts.git === false) flags.push(['--no-git']);
  if (opts.install === true) flags.push(['--install']);
  if (opts.dryRun === true) flags.push(['--dry-run']);

  const args = [opts.name, ...flags.flat()];
  return {
    args,
    text: `${COMMAND_PREFIX} ${args.join(' ')}`,
    lines: [`${COMMAND_PREFIX} ${opts.name}`, ...flags.map(f => f.join(' '))],
  };
}
