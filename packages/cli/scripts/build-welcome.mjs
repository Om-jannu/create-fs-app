#!/usr/bin/env node
/**
 * Builds the <cfa-welcome> start page (welcome/src/cfa-welcome.ts) into
 * welcome/dist/: one minified ES module plus the display font and its licence.
 * The CLI copies these files into generated projects (src/core/welcome.ts).
 * Runs as part of `build`; the unit tests build it too when it is missing.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const welcomeDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../welcome');
const dist = path.join(welcomeDir, 'dist');
/** Gzipped size limit of the module; the page must stay light for every generated project. */
const GZIP_BUDGET = 15 * 1024;

await fs.mkdir(dist, { recursive: true });
await build({
  entryPoints: [path.join(welcomeDir, 'src/cfa-welcome.ts')],
  outfile: path.join(dist, 'cfa-welcome.js'),
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2022',
  logLevel: 'warning',
  // The generated projects lint with --max-warnings 0; the minified file must not count.
  banner: {
    js: '/* <cfa-welcome>, the start page made by create-fs-app (https://github.com/Om-jannu/create-fs-app). Generated file. */\n/* eslint-disable */',
  },
});
for (const asset of ['cfa-welcome-display.woff2', 'OFL-BarlowCondensed.txt']) {
  await fs.copyFile(path.join(welcomeDir, 'assets', asset), path.join(dist, asset));
}

const code = await fs.readFile(path.join(dist, 'cfa-welcome.js'));
const gzipped = zlib.gzipSync(code, { level: 9 }).length;
console.log(`build-welcome: welcome/dist/cfa-welcome.js ${code.length} bytes, ${gzipped} bytes gzipped`);
if (gzipped > GZIP_BUDGET) {
  console.error(`build-welcome: over the ${GZIP_BUDGET}-byte gzip budget`);
  process.exit(1);
}
