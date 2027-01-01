// create-fs-app 3.0.0 adds "@nestjs/jwt": "^11.0.2" for --auth jwt, and
// @nestjs/jwt 11 only supports NestJS 11. pnpm runs this hook on every install
// and asks for @nestjs/jwt 12 instead, as "overrides" (npm) and "resolutions"
// (yarn) in package.json do. pnpm 11+ no longer reads the "pnpm" field of
// package.json, so the override lives here. Projects created with
// create-fs-app 3.1 or later already depend on ^12.0.5.
//
// The backend tests use @swc/core (decorator metadata), which has an install
// script. pnpm stops on install scripts that are not approved, and the build
// allow-list written by create-fs-app 3.0.0 does not name @swc/core, so this
// hook approves it. Projects created with 3.1 or later already list it.
module.exports = {
  hooks: {
    readPackage(pkg) {
      for (const field of ['dependencies', 'devDependencies']) {
        if (pkg[field]?.['@nestjs/jwt']) pkg[field]['@nestjs/jwt'] = '^12.0.5';
      }
      return pkg;
    },
    updateConfig(config) {
      const name = '@swc/core';
      if (Array.isArray(config.onlyBuiltDependencies) && !config.onlyBuiltDependencies.includes(name)) {
        config.onlyBuiltDependencies.push(name);
      }
      config.allowBuilds = { ...(config.allowBuilds ?? {}), [name]: true };
      return config;
    },
  },
};
