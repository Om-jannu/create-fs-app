# Releasing create-fs-app

## Before the tag

1. Merge the release branch into `master` through a pull request. All CI jobs must pass.
2. Update what people read, in the same pull request:
   - `CHANGELOG.md`: a dated `## [x.y.z]` section. The GitHub release notes are copied from it.
   - `README.md` and `packages/cli/README.md` (they must stay identical; npm shows the second one). Use absolute URLs for links and images.
   - `packages/cli/package.json`: version, description, keywords, `engines`.
   - `.github/repo-metadata.json`: the GitHub About text and topics (at most 20).
3. Run the template e2e on every Node version CI uses, each with the npm that Node ships, before you push. A machine with a newer npm hides problems: Node 22 ships npm 10.9, and `npm install` crashed there on vitest 4.1 while it passed on npm 12.
   ```sh
   for v in 20 22 24; do nvm exec $v env TMPDIR=/tmp node packages/cli/scripts/e2e-templates.mjs --all --auth; done
   ```
4. Bump `packages/cli/package.json` to the release version.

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
