import cliPackage from '../../../../packages/cli/package.json';

export const SITE_URL = 'https://create-fs-app.vercel.app';
export const SITE_NAME = 'create-fs-app';
export const REPO_URL = 'https://github.com/Om-jannu/create-fs-app';
export const ISSUES_URL = `${REPO_URL}/issues`;
export const LICENSE_URL = `${REPO_URL}/blob/master/LICENSE`;
export const NPM_URL = 'https://www.npmjs.com/package/create-fs-app';
export const TAGLINE = 'Stop configuring. Start building.';
export const DESCRIPTION =
  'An open-source CLI that generates a full-stack TypeScript monorepo: a frontend app, a backend service and a database in one Turborepo, from one command. Optional JWT login on all four backends, and an AGENTS.md for coding agents in every project.';

/** CLI version from packages/cli/package.json, bundled at build time. */
export const CLI_VERSION: string = cliPackage.version;

/** Node range the CLI requires, from packages/cli/package.json engines.node. */
export const CLI_NODE: string = cliPackage.engines.node;
