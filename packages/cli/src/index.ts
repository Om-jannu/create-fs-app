#!/usr/bin/env node
// Keep this file free of imports: it must run on old Node versions to print the error.
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 24)) {
  console.error([
    '✗ create-fs-app needs Node.js 20.19+, 22.12+ or 24+',
    `  You have ${process.versions.node}.`,
    '  Try: install Node.js 22 LTS from https://nodejs.org',
  ].join('\n'));
  process.exit(1);
}
const { main } = await import('./cli/program.js');
await main();
