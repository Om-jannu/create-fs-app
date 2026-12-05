# Release verification (standing rule)

The user wants every new publish of create-fs-app checked on every public-facing surface, and the latest assets used everywhere.

- After any release (a `v*` tag, a merge to `master` that changes public text, or a website deploy), run `node scripts/verify-release.mjs --wait 20` and report the result. Also look at the pages the script cannot (npmjs.com blocks scripts) and tell the user what to open.
- Two modes. `--pre` lints the local files and proves nothing about what the public sees. Without `--pre` the script reads what GitHub and npm actually serve. After a release, only the second counts, and a local-checkout result must never be reported as "the README shows X". Say plainly which mode a result comes from.
- Before a release, run `node scripts/verify-release.mjs --pre` and check that README.md and packages/cli/README.md are identical, use absolute URLs, and show the latest banner, still and video; that `.github/repo-metadata.json` is current; and that no file in `assets/` is unused.
- Remote changes (GitHub repo settings, release notes, closing PRs, archiving) are done by the user. Give them the exact `gh` commands.
- The full process is in RELEASING.md.
- Never trust a single-Node local run. Before the user pushes template or dependency changes, run the template e2e on Node 20, 22 and 24 with each Node's own npm (nvm). Node 22 + npm 10.9 is the combination that broke `npm install` on vitest 4.1; this machine's default npm is newer and hides such bugs.
