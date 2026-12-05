# Releasing create-fs-app

A release is done when every place the public looks shows it correctly, not when the tag is pushed.

## 1. Before the tag

1. Merge the release branch into `master` through a pull request. All CI jobs must pass, including `docker-auth` and `docker-pm`.
2. Update everything people read, in the same pull request:
   - `CHANGELOG.md`: a dated `## [x.y.z]` section. The GitHub release notes are copied from it.
   - `README.md` and `packages/cli/README.md` (they must be identical; npm shows the second one). Use absolute URLs for links and images.
   - `packages/cli/package.json`: version, description, keywords, `engines`.
   - `.github/repo-metadata.json`: the GitHub description and topics that should be shown.
   - Any asset that changed (banner, still, video, brand mark). Every file in `assets/` must be used somewhere, or deleted.
3. Run the template e2e on every Node version CI uses, each with the npm that Node ships, before you push. A machine with a newer npm hides problems: Node 22 ships npm 10.9, and `npm install` crashed there on vitest 4.1 while it passed on npm 12.
   ```sh
   for v in 20 22 24; do nvm exec $v env TMPDIR=/tmp node packages/cli/scripts/e2e-templates.mjs --all --auth; done
   ```
4. Bump `packages/cli/package.json` to the release version.
5. Lint the local files that are about to go public: `node scripts/verify-release.mjs --pre`. A pass here only means the files are right. It does not mean the public sees them yet (they are not merged or published), so never report it as "the README shows the new image".

## 2. Tag

```sh
git tag -a vX.Y.Z -m "Release vX.Y.Z" && git push origin vX.Y.Z
```

`publish.yml` runs lint, typecheck and tests, publishes to npm with provenance, creates the GitHub release from the CHANGELOG, and then runs the verification below.

## 3. Verify what the public sees

Without `--pre` it checks what the public actually sees, not your checkout: the README served by GitHub and the images the repo page renders (compared byte for byte with the files in the repo), the README on npm, the release, the repo settings and the live website. The `verify-public` job runs it automatically and retries for up to 20 minutes while npm and Vercel catch up. Run it yourself at any time:

```sh
node scripts/verify-release.mjs --wait 20
```

It checks:

| Group | What it checks |
|---|---|
| `npm` | `latest` is the new version; description, keywords, homepage, `engines` and `bin` match `package.json`; the README on npm is the README in the repo; the package has provenance; `npx create-fs-app@X --version` and a `--dry-run` scaffold work. |
| `github` | Repo description, homepage and topics match `.github/repo-metadata.json`; license shown; the release is published and contains the CHANGELOG entry; the tag contains the right version; SECURITY, LICENSE, CONTRIBUTING and CODE_OF_CONDUCT are on `master`. |
| `readme` | The two READMEs are identical and match `master`; no relative links (they break on npm); the banner, still and video are shown; no old logo, no "in 60 seconds". |
| `assets` | Images served by GitHub are byte-for-byte the files in the repo; every file in `assets/` is used; the website icon is the brand mark. |
| `website` | All four pages load with title, h1 and canonical in the HTML; the docs show the new CLI version; `/templates` lists every registry template with its current framework versions; sitemap, robots, share image and 404; no mention of the archived repos. |
| `links` | Every link in the README, SECURITY, CONTRIBUTING, CODE_OF_CONDUCT, template docs and issue forms answers; none points into the archived repos. |

If something fails, fix it and run the check again. Things that live in GitHub's settings (not in a file) are fixed with `gh repo edit`; the expected values are in `.github/repo-metadata.json`.

## 4. Things the check cannot do

- npmjs.com blocks scripts, so open https://www.npmjs.com/package/create-fs-app once and look at the page (README images, version, description).
- Look at the website on a phone and a desktop. Look at the GitHub repo page: README images, About box, topics.
- Upload a new social preview image (Settings → General) when the banner changes.
- After 3.1.0 is on npm, delete `assets/logo-no-bg.png` if nothing uses it any more (the check reports unused assets).
