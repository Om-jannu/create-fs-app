/**
 * Minimal child-process wrapper (replaces execa).
 */

import { spawn, type SpawnOptions } from 'node:child_process';

export interface RunOptions {
  cwd?: string;
  /** 'pipe' (default) captures output; 'inherit' streams it to the terminal. */
  stdio?: 'pipe' | 'inherit';
  /** Kill the process after this many milliseconds. */
  timeout?: number;
  env?: NodeJS.ProcessEnv;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  code: number;
}

/** Package managers that are .cmd shims on Windows and need cmd.exe to run. */
const WINDOWS_SHIMS = new Set(['npm', 'npx', 'pnpm', 'yarn']);

/** Quote an argument for cmd.exe (only package-manager arguments get here). */
export function quoteForCmd(arg: string): string {
  return /^[\w.\-/:=@]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '""')}"`;
}

/**
 * Run a command without a shell (on Windows, the npm/pnpm/yarn shims run
 * through cmd.exe with quoted arguments). Resolves on exit code 0; rejects
 * with a clear message when the command is missing (ENOENT), times out, or
 * exits non-zero.
 */
export function run(cmd: string, args: string[] = [], options: RunOptions = {}): Promise<RunResult> {
  const { cwd, stdio = 'pipe', timeout, env } = options;
  const display = [cmd, ...args].join(' ');

  return new Promise((resolve, reject) => {
    const spawnOptions: SpawnOptions = {
      cwd,
      env,
      stdio: stdio === 'inherit' ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    };
    // A single command string (no args array) avoids Node's DEP0190 warning.
    const child = process.platform === 'win32' && WINDOWS_SHIMS.has(cmd)
      ? spawn([cmd, ...args].map(quoteForCmd).join(' '), { ...spawnOptions, shell: true })
      : spawn(cmd, args, spawnOptions);

    let stdout = '';
    let stderr = '';
    child.stdout?.setEncoding('utf-8').on('data', (chunk: string) => { stdout += chunk; });
    child.stderr?.setEncoding('utf-8').on('data', (chunk: string) => { stderr += chunk; });

    let timedOut = false;
    const timer = timeout
      ? setTimeout(() => { timedOut = true; child.kill(); }, timeout)
      : undefined;

    child.on('error', (error: NodeJS.ErrnoException) => {
      if (timer) clearTimeout(timer);
      reject(new Error(
        error.code === 'ENOENT'
          ? `Command not found: ${cmd}. Make sure it is installed and on your PATH.`
          : `Failed to run "${display}": ${error.message}`,
      ));
    });

    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`"${display}" timed out after ${timeout} ms`));
        return;
      }
      const exitCode = code ?? 1;
      if (exitCode !== 0) {
        const detail = stderr.trim() || stdout.trim();
        reject(new Error(
          `"${display}" failed with ${signal ? `signal ${signal}` : `exit code ${exitCode}`}` +
          (detail ? `:\n${detail}` : ''),
        ));
        return;
      }
      resolve({ stdout, stderr, code: exitCode });
    });
  });
}
