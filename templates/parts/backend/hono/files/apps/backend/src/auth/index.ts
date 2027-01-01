import type { HttpBindings } from '@hono/node-server';
import { Hono } from 'hono';

// No authentication by default. `--auth jwt` replaces this file with the JWT routes.
export const authRoutes = new Hono<{ Bindings: HttpBindings }>();

/** Called at startup; throws when the auth configuration is incomplete. */
export function assertAuthConfig(): void {}
