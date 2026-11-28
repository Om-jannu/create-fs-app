import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const TEMPLATES_DIR = path.join(REPO_ROOT, 'templates');
export const REGISTRY_FILE = path.join(TEMPLATES_DIR, 'registry.json');

export function readRealRegistry(): unknown {
  return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf-8'));
}

export function makeTempDir(prefix = 'cfa-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** Point os.homedir() at a temp dir for the duration of a test. Returns a restore function. */
export function useTempHome(): { home: string; restore: () => void } {
  const previous = process.env.HOME;
  const home = makeTempDir('cfa-home-');
  process.env.HOME = home;
  return {
    home,
    restore: () => {
      process.env.HOME = previous;
      fs.rmSync(home, { recursive: true, force: true });
    },
  };
}
