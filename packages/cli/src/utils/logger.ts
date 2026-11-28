/**
 * Logging utilities with debug mode support
 */

import pc from 'picocolors';

// Check if debug mode is enabled
const DEBUG = process.env.DEBUG === 'true' || process.env.DEBUG === '1';
const VERBOSE = process.env.VERBOSE === 'true' || process.env.VERBOSE === '1';

export class Logger {
  /**
   * Debug message (only shown when DEBUG=true)
   */
  static debug(message: string, ...args: unknown[]): void {
    if (DEBUG) {
      console.log(pc.gray(`[DEBUG] ${message}`), ...args);
    }
  }

  /**
   * Verbose message (only shown when VERBOSE=true or DEBUG=true)
   */
  static verbose(message: string, ...args: unknown[]): void {
    if (VERBOSE || DEBUG) {
      console.log(pc.blue(`[VERBOSE] ${message}`), ...args);
    }
  }

  /**
   * Info message
   */
  static info(message: string, ...args: unknown[]): void {
    console.log(pc.cyan(message), ...args);
  }

  /**
   * Success message
   */
  static success(message: string, ...args: unknown[]): void {
    console.log(pc.green(message), ...args);
  }

  /**
   * Warning message (stderr, in the same "Warning: ..." format as every CLI warning)
   */
  static warn(message: string, ...args: unknown[]): void {
    console.error(pc.yellow(`Warning: ${message}`), ...args);
  }

  /**
   * Error message
   */
  static error(message: string, ...args: unknown[]): void {
    console.error(pc.red(`❌ ${message}`), ...args);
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
