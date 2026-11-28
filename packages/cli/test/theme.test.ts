import { describe, expect, it } from 'vitest';
import { createTheme, detectTheme, visibleWidth } from '../src/utils/theme.js';

const TTY = { isTTY: true };
const PIPE = { isTTY: false };

describe('detectTheme colour mode', () => {
  it.each([
    { name: 'NO_COLOR', stream: TTY, env: { NO_COLOR: '1' }, color: 'none' },
    { name: 'empty NO_COLOR is ignored', stream: TTY, env: { NO_COLOR: '' }, color: 'ansi16' },
    { name: 'non-TTY', stream: PIPE, env: {}, color: 'none' },
    { name: 'CI', stream: TTY, env: { CI: 'true' }, color: 'none' },
    { name: 'TERM=dumb', stream: TTY, env: { TERM: 'dumb' }, color: 'none' },
    { name: 'COLORTERM=truecolor', stream: TTY, env: { COLORTERM: 'truecolor' }, color: 'truecolor' },
    { name: 'COLORTERM=24bit', stream: TTY, env: { COLORTERM: '24bit' }, color: 'truecolor' },
    { name: 'WT_SESSION', stream: TTY, env: { WT_SESSION: 'abc' }, color: 'truecolor' },
    { name: 'plain TTY', stream: TTY, env: { TERM: 'xterm' }, color: 'ansi16' },
    { name: 'NO_COLOR beats COLORTERM', stream: TTY, env: { NO_COLOR: '1', COLORTERM: 'truecolor' }, color: 'none' },
  ])('$name → $color', ({ stream, env, color }) => {
    expect(detectTheme(stream, env, 'darwin').color).toBe(color);
  });
});

describe('detectTheme glyphs', () => {
  it.each([
    { name: 'macOS', env: {}, platform: 'darwin', unicode: true },
    { name: 'Linux console', env: { TERM: 'linux' }, platform: 'linux', unicode: false },
    { name: 'legacy Windows console', env: {}, platform: 'win32', unicode: false },
    { name: 'Windows Terminal', env: { WT_SESSION: 'abc' }, platform: 'win32', unicode: true },
    { name: 'VS Code on Windows', env: { TERM_PROGRAM: 'vscode' }, platform: 'win32', unicode: true },
    { name: 'Cmder', env: { ConEmuTask: '{cmd::Cmder}' }, platform: 'win32', unicode: true },
  ])('$name → unicode $unicode', ({ env, platform, unicode }) => {
    const theme = detectTheme(TTY, env, platform);
    expect(theme.unicode).toBe(unicode);
    expect(theme.glyphs.tee).toBe(unicode ? '├─' : '|-');
    expect(theme.glyphs.check).toBe(unicode ? '✓' : '+');
  });
});

describe('createTheme', () => {
  it('truecolor uses 24-bit layer colours; none is plain', () => {
    expect(createTheme({ color: 'truecolor', unicode: true }).frontend('x')).toBe('\x1b[38;2;46;196;182mx\x1b[39m');
    expect(createTheme({ color: 'truecolor', unicode: true }).backend('x')).toContain('38;2;255;122;82');
    expect(createTheme({ color: 'truecolor', unicode: true }).data('x')).toContain('38;2;194;161;115');
    expect(createTheme({ color: 'ansi16', unicode: true }).frontend('x')).toBe('\x1b[36mx\x1b[39m');
    const none = createTheme({ color: 'none', unicode: true });
    expect(none.frontend('x') + none.error('y') + none.bold('z')).toBe('xyz');
  });

  it('visibleWidth ignores ANSI codes', () => {
    const theme = createTheme({ color: 'truecolor', unicode: true });
    expect(visibleWidth(theme.bold(theme.frontend('├─ abc')))).toBe(6);
  });
});
