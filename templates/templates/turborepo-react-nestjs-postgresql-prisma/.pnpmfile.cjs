// create-fs-app 3.0.0 adds "@nestjs/jwt": "^11.0.2" for --auth jwt, and
// @nestjs/jwt 11 only supports NestJS 11. pnpm runs this hook on every install
// and asks for @nestjs/jwt 12 instead, as "overrides" (npm) and "resolutions"
// (yarn) in package.json do. pnpm 11+ no longer reads the "pnpm" field of
// package.json, so the override lives here. Projects created with
// create-fs-app 3.1 or later already depend on ^12.0.5.
module.exports = {
  hooks: {
    readPackage(pkg) {
      for (const field of ['dependencies', 'devDependencies']) {
        if (pkg[field]?.['@nestjs/jwt']) pkg[field]['@nestjs/jwt'] = '^12.0.5';
      }
      return pkg;
    },
  },
};
