import { existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

/** The scaffolding tests copy welcome/dist/ into projects; build it when a plain `vitest` runs before `build`. */
export default function setup(): void {
  const built = fileURLToPath(new URL('../welcome/dist/cfa-welcome.js', import.meta.url));
  if (!existsSync(built)) {
    execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/build-welcome.mjs', import.meta.url))], { stdio: 'inherit' });
  }
}
