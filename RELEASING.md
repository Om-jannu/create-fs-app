# Releasing create-fs-app

## Before the tag

1. Merge the release branch into `master` through a pull request. All CI jobs must pass. A pull request runs a bounded set of stacks (see below), so the first run on `master` is the first run of all 48: watch it, and use step 3 before you push.
2. Update what people read, in the same pull request:
   - `CHANGELOG.md`: a dated `## [x.y.z]` section. The GitHub release notes are copied from it.
   - `README.md` and `packages/cli/README.md` (they must stay identical; npm shows the second one). Use absolute URLs for links and images.
   - `packages/cli/package.json`: version, description, keywords, `engines`.
   - `.github/repo-metadata.json`: the GitHub About text and topics (at most 20).
3. Run the full CI matrix on GitHub for the release branch and wait until it is green: all 48 stacks on Node 22 and 24, each with the npm that Node ships, plus Docker, pnpm, yarn and Windows. Do not run it locally: it takes hours and slows the machine down. Node 22 ships npm 10.9, and `npm install` crashed there on vitest 4.1 while it passed on npm 12, so both Node versions must be green.
   ```sh
   gh workflow run test.yml --ref <branch>     # a manual run always runs everything
   gh run list --workflow test.yml --branch <branch> --limit 1
   ```
4. Run `pnpm run check:versions`. It lists every dependency, `packageManager`, `engines` pin, GitHub Action, Docker base image and compose database image (templates, CLI, website, root, workflows) that is behind the latest stable version, and exits 1 when something is. Upgrade it, or add a hold with its blocker and a link to `templates/scripts/check-versions.allow.json`. It needs the network, so it is not a required CI job; `check-versions.yml` runs it weekly and on demand, and only logs.
5. Bump `packages/cli/package.json` to the release version.
## What CI runs
`.github/scripts/ci-plan.mjs` picks the jobs and the stacks from the changed files and `templates/registry.v4.json`. No stack is listed in the workflow.
- **Pull request:** only what the change can break. A change in `templates/parts/<frontend|backend|data>/<name>/` runs the stacks that include that part (12 to 16 of the 48). A change in the engine (`packages/cli/src` or `scripts`, root config, the lockfile, the workflow or planner), in `templates/parts/base` or `auth`, or in `registry.json` / `registry.v4.json` runs a pairwise set: 16 stacks in which every pair of parts from two slots appears (12 of them with Docker). Docs, assets and CHANGELOG run no e2e.
- **Push to `master`, the weekly schedule (Monday 04:17 UTC) and a manual run:** all 48 stacks on Node 22 and 24 with the JWT variant (96 e2e jobs, each plain and JWT on all four backends), the Docker check for the 36 stacks with Docker, pnpm, yarn, Windows, Docker with pnpm and yarn, and Docker with `--auth jwt` for one stack per backend. About 145 jobs of the 256 a workflow may have.
- **Always with the registry job:** `build-registry --check`, `validate-registry` (the frozen `registry.json` structurally, and the 48 composed stacks), and the CLI test `registry-frozen.test.ts` (`registry.json` is byte-identical to its frozen content, old CLIs can parse it, and its 12 folders exist at the `v3.3.0` tag), the planner unit tests and `check:readmes` (README.md and AGENTS.md of every stack, 488 projects).

## After the merge
These are GitHub settings, not files. The repo owner runs them once after this branch is merged (with `gh` logged in as the owner, `gh auth login`). Nothing here is done by CI or by a coding agent.
1. **Create the `npm` environment** that `publish.yml` now uses (`environment: npm`). Without it, the first tag run creates an empty environment itself, so creating it first lets you add a rule:
   ```sh
   gh api -X PUT repos/Om-jannu/create-fs-app/environments/npm
   ```
   Optional, in the UI (Settings → Environments → npm): add yourself as a required reviewer so a tag does not publish without a click, and limit deployment branches and tags to `v*`.
2. **npm trusted publisher:** on npmjs.com, package create-fs-app → Settings → Trusted Publisher, set the environment name to `npm` (the field must match, or the OIDC publish is refused).
3. **Ruleset for `master`.** The checks are the job names of `test.yml`. Jobs that a change does not need are skipped and a skipped check counts as passed. The e2e, Docker, pnpm, yarn and Windows jobs have names that depend on the stacks picked, so they are not listed here.
   ```sh
   gh api -X POST repos/Om-jannu/create-fs-app/rulesets --input - <<'JSON'
   {
     "name": "master",
     "target": "branch",
     "enforcement": "active",
     "conditions": { "ref_name": { "include": ["refs/heads/master"], "exclude": [] } },
     "rules": [
       { "type": "deletion" },
       { "type": "non_fast_forward" },
       { "type": "pull_request", "parameters": { "required_approving_review_count": 0, "dismiss_stale_reviews_on_push": false, "require_code_owner_review": false, "require_last_push_approval": false, "required_review_thread_resolution": false } },
       { "type": "required_status_checks", "parameters": { "strict_required_status_checks_policy": false, "required_status_checks": [
         { "context": "What changed" },
         { "context": "CLI (Node 22)" },
         { "context": "CLI (Node 24)" },
         { "context": "Website build" },
         { "context": "Validate template registry" }
       ] } }
     ]
   }
   JSON
   ```
   To let yourself push to `master` in an emergency, add `"bypass_actors": [{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always" }]` (role 5 is Admin).
4. **Ruleset for `v*` tags** (no deleting, moving or re-creating a released tag):
   ```sh
   gh api -X POST repos/Om-jannu/create-fs-app/rulesets --input - <<'JSON'
   {
     "name": "release tags",
     "target": "tag",
     "enforcement": "active",
     "conditions": { "ref_name": { "include": ["refs/tags/v*"], "exclude": [] } },
     "rules": [ { "type": "deletion" }, { "type": "non_fast_forward" }, { "type": "update" } ]
   }
   JSON
   ```
   Creating a new `v*` tag stays allowed. Only changing or deleting an existing one is blocked.
5. **About text and topics** from `.github/repo-metadata.json`, after the release is published:
   ```sh
   gh repo edit Om-jannu/create-fs-app \
     --description "$(node -p "require('./.github/repo-metadata.json').description")" \
     --homepage "$(node -p "require('./.github/repo-metadata.json').homepage")" \
     $(node -p "require('./.github/repo-metadata.json').topics.map(t => '--add-topic ' + t).join(' ')")
   ```
   Topics already on the repo that are no longer in the file stay until removed with `--remove-topic <name>`.
6. **Dependabot** (`.github/dependabot.yml`) starts by itself once the file is on `master`. Security updates and alerts: Settings → Code security.
## Tag

```sh
git tag -a vX.Y.Z -m "Release vX.Y.Z" && git push origin vX.Y.Z
```

`publish.yml` runs lint, typecheck and tests, publishes to npm with provenance, and creates the GitHub release from the CHANGELOG.

## After the tag

Open each place once and look at it:

- https://www.npmjs.com/package/create-fs-app: version, description and README images.
- The GitHub repo page: README images, the About box, topics.
- https://create-fs-app.vercel.app: the version and template versions it shows.
- `npx create-fs-app@latest --version` in an empty folder.

Settings that are not files are changed with `gh repo edit` (About text, topics) and in Settings → General (social preview image). Delete assets that nothing uses any more.
