/**
 * Environment Health Check
 * Verifies that the required tools are installed and at the right version.
 */

import { detectTheme } from '../utils/theme.js';
import { run } from '../utils/exec.js';

export interface HealthCheckResult {
  passed: boolean;
  checks: Array<{
    name: string;
    passed: boolean;
    message: string;
    suggestion?: string;
    /** Optional tools do not fail the check. */
    optional?: boolean;
  }>;
}

export async function runHealthCheck(): Promise<HealthCheckResult> {
  const checks: HealthCheckResult['checks'] = [];

  console.log(`\n${detectTheme(process.stdout).bold('Environment health check')}\n`);

  checks.push(await checkNode());
  checks.push(await checkGit());
  checks.push(await checkDocker());
  checks.push(await checkNpm());
  checks.push(await checkPnpm());
  checks.push(await checkYarn());

  const passed = checks.every(c => c.passed || c.optional);
  return { passed, checks };
}

export function displayHealthCheckResults(result: HealthCheckResult): void {
  const theme = detectTheme(process.stdout);
  const { glyphs } = theme;
  console.log();
  result.checks.forEach(check => {
    const icon = check.passed
      ? theme.success(glyphs.check)
      : check.optional ? theme.warn(glyphs.optional) : theme.error(glyphs.cross);
    console.log(`${icon} ${theme.bold(check.name)}${check.optional ? theme.dim(' (optional)') : ''}`);
    console.log(theme.dim(`  ${check.message}`));
    if (!check.passed && check.suggestion) {
      console.log(`  ${theme.dim('Try:')} ${theme.accent(check.suggestion)}`);
    }
    console.log();
  });

  const passedCount = result.checks.filter(c => c.passed).length;
  const totalCount  = result.checks.length;
  console.log(theme.bold(`Results: ${passedCount}/${totalCount} checks passed\n`));

  if (result.passed) {
    console.log(theme.success(theme.bold('Environment is ready.\n')));
  } else {
    console.log(theme.error(theme.bold('Required tools are missing. See suggestions above.\n')));
  }
}

// ── Individual checks ─────────────────────────────────────────────────────────

/** Same rule as the guard in src/index.ts and engines.node: ^20.19.0 || ^22.12.0 || >=24.0.0. */
export function isSupportedNode(version: string): boolean {
  const [major = 0, minor = 0] = version.replace(/^v/, '').split('.').map(Number);
  return (major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 24;
}
/** The Node.js running the CLI is the one that matters. */
async function checkNode() {
  const raw = process.version;                      // e.g. "v20.19.0"
  const ok = isSupportedNode(raw);
  return {
    name:       'Node.js',
    passed:     ok,
    message:    `${raw} detected${ok ? '' : ' (v20.19+, v22.12+ or v24+ required)'}`,
    suggestion: ok ? undefined : 'Download from https://nodejs.org (LTS recommended)',
  };
}

async function checkGit() {
  try {
    const result = await run('git', ['--version']);
    return {
      name:     'Git',
      passed:   true,
      optional: true,
      message:  `${result.stdout.trim()} (only needed for git init)`,
    };
  } catch {
    return {
      name:       'Git',
      passed:     false,
      optional:   true,
      message:    'Not found in PATH (only needed for git init; use --no-git without it)',
      suggestion: 'Install from https://git-scm.com/downloads',
    };
  }
}

async function checkDocker() {
  try {
    const result = await run('docker', ['--version']);
    // Check if daemon is running
    try {
      await run('docker', ['info'], { timeout: 4000 });
      return {
        name:    'Docker',
        optional: true,
        passed:  true,
        message: result.stdout.trim() + ' — daemon running',
      };
    } catch {
      return {
        name:       'Docker',
        optional:   true,
        passed:     false,
        message:    result.stdout.trim() + ' — daemon not running',
        suggestion: 'Start Docker Desktop or run: sudo systemctl start docker',
      };
    }
  } catch {
    return {
      name:       'Docker',
        optional:   true,
      passed:     false,
      message:    'Not found in PATH',
      suggestion: 'Install from https://docs.docker.com/get-docker/',
    };
  }
}

async function checkNpm() {
  try {
    const result = await run('npm', ['--version']);
    return { name: 'npm', passed: true, message: `v${result.stdout.trim()}` };
  } catch {
    return { name: 'npm', passed: false, message: 'Not found in PATH', suggestion: 'Comes bundled with Node.js' };
  }
}

async function checkPnpm() {
  try {
    const result = await run('pnpm', ['--version']);
    return { name: 'pnpm', optional: true, passed: true, message: `v${result.stdout.trim()}` };
  } catch {
    return { name: 'pnpm', optional: true, passed: false, message: 'Not installed', suggestion: 'npm install -g pnpm' };
  }
}

async function checkYarn() {
  try {
    const result = await run('yarn', ['--version']);
    return { name: 'Yarn', optional: true, passed: true, message: `v${result.stdout.trim()}` };
  } catch {
    return { name: 'Yarn', optional: true, passed: false, message: 'Not installed', suggestion: 'npm install -g yarn' };
  }
}
