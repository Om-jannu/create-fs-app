import type { FastifyPluginAsync } from 'fastify';

// No authentication by default. `--auth jwt` replaces this file with the JWT routes.
export const authPlugin: FastifyPluginAsync = async () => {};

/** Called at startup; throws when the auth configuration is incomplete. */
export function assertAuthConfig(): void {}
