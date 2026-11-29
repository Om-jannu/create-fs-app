/**
 * Logging utilities with debug mode support
 */

import { detectTheme } from './theme.js';

const out = () => detectTheme(process.stdout);
const err = () => detectTheme(process.stderr);

// Check if debug mode is enabled
const DEBUG = process.env.DEBUG === 'true' || process.env.DEBUG === '1';
const VERBOSE = process.env.VERBOSE === 'true' || process.env.VERBOSE === '1';

export class Logger {
  /**
   * Debug message (only shown when DEBUG=true)
   */
  static debug(message: string, ...args: unknown[]): void {
    if (DEBUG) {
      console.log(out().dim(`[DEBUG] ${message}`), ...args);
    }
  }

  /**
   * Verbose message (only shown when VERBOSE=true or DEBUG=true)
   */
  static verbose(message: string, ...args: unknown[]): void {
    if (VERBOSE || DEBUG) {
      console.log(out().dim(`[VERBOSE] ${message}`), ...args);
    }
  }

  /**
   * Info message
   */
  static info(message: string, ...args: unknown[]): void {
    console.log(out().accent(message), ...args);
  }

  /**
   * Success message
   */
  static success(message: string, ...args: unknown[]): void {
    console.log(out().success(message), ...args);
  }

  /**
   * Warning message (stderr, in the same "Warning: ..." format as every CLI warning)
   */
  static warn(message: string, ...args: unknown[]): void {
    console.error(err().warn(`Warning: ${message}`), ...args);
  }

  /**
   * Error message
   */
  static error(message: string, ...args: unknown[]): void {
    console.error(err().error(`${err().glyphs.cross} ${message}`), ...args);
  }

  /**
   * Check if debug mode is enabled
   */
  static isDebug(): boolean {
    return DEBUG;
  }

  /**
   * Check if verbose mode is enabled
   */
  static isVerbose(): boolean {
    return VERBOSE || DEBUG;
  }
}
