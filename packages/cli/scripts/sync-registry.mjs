#!/usr/bin/env node
/**
 * Copies templates/registry.v4.json (the source of truth, generated from the parts) to
 * packages/cli/src/core/registry.fallback.json, the registry bundled with the
 * CLI for offline use. Runs as `prebuild`; test/registry.test.ts fails when the
 * two files drift apart.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(cliRoot, '../../templates/registry.v4.json');
const target = path.join(cliRoot, 'src/core/registry.fallback.json');

let raw;
try {
  raw = await fs.readFile(source, 'utf-8');
} catch (error) {
  // Outside the monorepo (e.g. a packed tarball) there is nothing to sync from;
  // keep the committed copy.
  if (error.code === 'ENOENT') {
    console.log(`sync-registry: ${source} not found, keeping the existing fallback`);
    process.exit(0);
  }
  throw error;
}

const registry = JSON.parse(raw);
if (registry.version !== 4) {
  console.error(`sync-registry: expected registry version 4, got ${registry.version}`);
  process.exit(1);
}

const next = raw;
const current = await fs.readFile(target, 'utf-8').catch(() => '');
if (current === next) {
  console.log('sync-registry: registry.fallback.json is up to date');
} else {
  await fs.writeFile(target, next);
  console.log(`sync-registry: wrote ${path.relative(cliRoot, target)} (${Object.keys(registry.official).length} official templates)`);
}
