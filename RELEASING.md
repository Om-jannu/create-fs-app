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
- **Always with the registry job:** `build-registry --check`, `validate-registry` (frozen `registry.json` and its 12 folders, and the 48 composed stacks), the planner unit tests and `check:readmes` (README.md and AGENTS.md of every stack, 488 projects).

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
