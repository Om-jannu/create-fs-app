/**
 * Terminal theme: colour mode, Unicode or ASCII glyphs, and style functions.
 *
 * detectTheme() decides once per stream (NO_COLOR, non-TTY, CI and TERM=dumb
 * give plain text). Renderers take a Theme argument and stay pure, so tests
 * pass explicit themes. No dependency beyond picocolors (16-colour mode).
 */

import pc from 'picocolors';

export type ColorMode = 'none' | 'ansi16' | 'truecolor';

export type Style = (text: string) => string;

export interface Glyphs {
  tee: string;
  corner: string;
  dot: string;
  ge: string;
  check: string;
  cross: string;
  ellipsis: string;
  arrow: string;
  optional: string;
}

export interface Theme {
  color: ColorMode;
  unicode: boolean;
  glyphs: Glyphs;
  /** Layer colours: frontend teal, backend orange, data (orm, database) tan. */
  frontend: Style;
  backend: Style;
  data: Style;
  success: Style;
  error: Style;
  warn: Style;
  dim: Style;
  bold: Style;
  /** Commands and flags the user can copy. */
  accent: Style;
}

const UNICODE_GLYPHS: Glyphs = {
  tee: '├─', corner: '└─', dot: '·', ge: '≥', check: '✓', cross: '✗', ellipsis: '…', arrow: '→', optional: '○',
};

const ASCII_GLYPHS: Glyphs = {
  tee: '|-', corner: '`-', dot: '-', ge: '>=', check: '+', cross: 'x', ellipsis: '...', arrow: '->', optional: 'o',
};

const identity: Style = (text) => text;

function rgb(hex: string): Style {
  const n = Number.parseInt(hex.slice(1), 16);
  const open = `\x1b[38;2;${(n >> 16) & 255};${(n >> 8) & 255};${n & 255}m`;
  return (text) => `${open}${text}\x1b[39m`;
}

export function createTheme(options: { color: ColorMode; unicode: boolean }): Theme {
  const glyphs = options.unicode ? UNICODE_GLYPHS : ASCII_GLYPHS;
  if (options.color === 'none') {
    return {
      ...options, glyphs,
      frontend: identity, backend: identity, data: identity,
      success: identity, error: identity, warn: identity,
      dim: identity, bold: identity, accent: identity,
    };
  }
  const c = pc.createColors(true);
  const base = {
    ...options, glyphs,
    success: c.green, error: c.red, warn: c.yellow, dim: c.dim, bold: c.bold,
  };
  if (options.color === 'truecolor') {
    const teal = rgb('#2ec4b6');
    return { ...base, frontend: teal, backend: rgb('#ff7a52'), data: rgb('#c2a173'), accent: teal };
  }
  // 16 colours have no tan, and yellow is taken by orange
  return { ...base, frontend: c.cyan, backend: c.yellow, data: c.magenta, accent: c.cyan };
}

type Env = Record<string, string | undefined>;

export function detectColor(stream: { isTTY?: boolean }, env: Env): ColorMode {
  if (env.NO_COLOR) return 'none';
  if (!stream.isTTY) return 'none';
  if (env.CI !== undefined) return 'none';
  if (env.TERM === 'dumb') return 'none';
  if (env.COLORTERM === 'truecolor' || env.COLORTERM === '24bit' || env.WT_SESSION) return 'truecolor';
  return 'ansi16';
}

/** The is-unicode-supported heuristic: legacy Windows consoles get ASCII. */
export function detectUnicode(env: Env, platform: string): boolean {
  if (platform !== 'win32') return env.TERM !== 'linux';
  return Boolean(env.WT_SESSION)
    || env.TERM_PROGRAM === 'vscode'
    || env.TERM === 'xterm-256color'
    || env.TERM === 'alacritty'
    || env.ConEmuTask === '{cmd::Cmder}'
    || env.TERMINAL_EMULATOR === 'JetBrains-JediTerm';
}

const cache = new WeakMap<object, Theme>();

/** Theme for `stream`; cached per stream when env and platform are the process's own. */
export function detectTheme(
  stream: { isTTY?: boolean } = process.stdout,
  env: Env = process.env,
  platform: string = process.platform,
): Theme {
  const cacheable = env === process.env && platform === process.platform;
  const cached = cacheable ? cache.get(stream) : undefined;
  if (cached) return cached;
  const theme = createTheme({ color: detectColor(stream, env), unicode: detectUnicode(env, platform) });
  if (cacheable) cache.set(stream, theme);
  return theme;
}

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, '');
}

/** Columns a string takes in the terminal (ANSI codes stripped; every code point = 1). */
export function visibleWidth(text: string): number {
  return [...stripAnsi(text)].length;
}
