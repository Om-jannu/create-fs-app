import { describe, expect, it } from 'vitest';
import { quoteForCmd, run } from '../src/utils/exec.js';

describe('quoteForCmd', () => {
  it('leaves plain arguments unchanged', () => {
    for (const arg of ['install', '--version', '@scope/pkg@1.2.3', 'C:/x/y', 'a=b']) {
      expect(quoteForCmd(arg)).toBe(arg);
    }
  });

  it('wraps arguments with spaces or cmd.exe metacharacters in double quotes', () => {
    for (const arg of ['my app', 'a&b', 'a|b', 'a^b', 'a<b', 'a>b']) {
      expect(quoteForCmd(arg)).toBe(`"${arg}"`);
    }
  });

  it('doubles embedded double quotes', () => {
    expect(quoteForCmd('say "hi"')).toBe('"say ""hi"""');
  });

  it('quotes the empty string', () => {
    expect(quoteForCmd('')).toBe('""');
  });
});

describe('run', () => {
  it('resolves with stdout on exit code 0', async () => {
    const result = await run(process.execPath, ['-e', 'process.stdout.write("ok")']);
    expect(result.stdout).toBe('ok');
    expect(result.code).toBe(0);
  });

  it('rejects on a non-zero exit code', async () => {
    await expect(run(process.execPath, ['-e', 'process.exit(3)'])).rejects.toThrow(/failed with exit code 3/);
  });

  it('rejects when the command does not exist', async () => {
    await expect(run('cfa-command-that-does-not-exist', ['--version'])).rejects.toThrow(/Command not found/);
  });
});
