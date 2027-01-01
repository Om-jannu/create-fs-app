# Release checks (standing rule)

- Never run the full template e2e or Docker suites on the user's machine: it makes the machine lag (user decision, 2027-01-02). Locally run only fast checks: unit tests, lint, typecheck, the registry, README and AGENTS checkers, the website build, actionlint, check:versions. At most a single-stack smoke when a change cannot be checked otherwise, and never two runs at once.
- The full matrix runs on GitHub CI: PRs run the planner's pairwise set, and before a release run the full matrix with `gh workflow run test.yml --ref <branch>` (all 48 stacks on Node 22 and 24 with each Node's own npm, Docker, pnpm, yarn, Windows). Node 22 + npm 10.9 is the combination that broke `npm install` on vitest 4.1, so a green Node 24-only result is not proof. Check CI with the instant `gh pr checks <n>` / `gh run list`, never with sleep loops.
- After a release, look at what the public sees (GitHub README and repo page, npm page, the website) and say plainly what you looked at. A check of the local checkout is not a check of what is public.
- Remote changes (GitHub repo settings, release notes, closing PRs, archiving) are done by the user. Give them the exact `gh` commands.
- The process is in RELEASING.md.
