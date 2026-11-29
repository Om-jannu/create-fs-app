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

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

/**
 * Point os.homedir() at a temp dir for the duration of a test (HOME, and
 * USERPROFILE for Windows). Returns a restore function.
 */
export function useTempHome(): { home: string; restore: () => void } {
  const previous = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  const home = makeTempDir('cfa-home-');
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  return {
    home,
    restore: () => {
      setEnv('HOME', previous.HOME);
      setEnv('USERPROFILE', previous.USERPROFILE);
      fs.rmSync(home, { recursive: true, force: true });
    },
  };
}
