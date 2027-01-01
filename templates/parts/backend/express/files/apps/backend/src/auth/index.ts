import type { Express } from 'express';

// No authentication by default. `--auth jwt` replaces this file with the JWT routes.
export function mountAuth(_app: Express): void {}

/** Called at startup; throws when the auth configuration is incomplete. */
export function assertAuthConfig(): void {}
