#!/usr/bin/env node
// Keep this file free of imports: it must run on old Node versions to print the error.
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 12)) {
  console.error(`create-fs-app needs Node.js 20.12 or newer (you have ${process.versions.node}). Download it from https://nodejs.org`);
  process.exit(1);
}
await import('./cli/program.js');
