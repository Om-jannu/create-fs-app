/**
 * An error meant for the user: what failed (the message), why (`reason`) and
 * what to run instead (`fix`). The CLI prints it without a stack trace.
 * Core modules throw it too, so it lives outside src/cli/.
 */
export class CliError extends Error {
  reason?: string;
  fix?: string;

  constructor(message: string, details: { reason?: string; fix?: string } = {}) {
    super(message);
    this.name = 'CliError';
    this.reason = details.reason;
    this.fix = details.fix;
  }
}
