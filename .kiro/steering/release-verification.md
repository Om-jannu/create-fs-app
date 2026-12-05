# Release checks (standing rule)

- Before the user pushes template or dependency changes, run the template e2e on Node 20, 22 and 24 with each Node's own npm (nvm). Node 22 + npm 10.9 is the combination that broke `npm install` on vitest 4.1; this machine's default npm is newer and hides such bugs. Never report a single-Node local run as proof that CI will pass.
- After a release, look at what the public sees (GitHub README and repo page, npm page, the website) and say plainly what you looked at. A check of the local checkout is not a check of what is public.
- Remote changes (GitHub repo settings, release notes, closing PRs, archiving) are done by the user. Give them the exact `gh` commands.
- The process is in RELEASING.md.
