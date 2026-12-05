# v3.0.0 terminal transcripts

Recorded on 2026-11-29 from the **published** CLI (`npx -y --prefer-online create-fs-app@latest`, which resolved to `3.0.0`, see `version.plain.txt`) on macOS, Node 24.21.0, in a temp dir under `/tmp` with a temp `HOME`. `record.sh` re-records everything; `wizard.exp` drives the wizard. Nothing was written into the repository except these files.

| File | Command (run in an empty temp dir) |
| --- | --- |
| `list.*` | `create-fs-app list` |
| `info.*` | `create-fs-app info turborepo-nextjs-nestjs-postgresql-prisma` |
| `dry-run.*` | `create-fs-app my-app --frontend next.js --backend nest.js --database postgresql --dry-run` |
| `error.*` | `create-fs-app my-app --frontend vue --backend hono` (exit 1) |
| `success.*` | `create-fs-app my-app --frontend next.js --backend nest.js --database postgresql --no-git` |
| `wizard.*` | `create-fs-app my-app` in a pty, every prompt answered with Enter (defaults), then "Create project" (fresh `HOME`, so the template is downloaded) |
| `tree.txt` | every file the wizard run generated (`.git/` left out) |

`*.plain.txt` are `NO_COLOR=1` with stdin `/dev/null`; `*.color.txt` are pty sessions with `COLORTERM=truecolor` (raw ANSI codes; view with `less -R`). The wizard files are pty sessions in both modes, so both hold cursor-movement codes.

Every line of terminal text in the films and the still is copied from these files. The films use the wizard run's success screen (`◇ Template downloaded 1.0s`, `◇ Project customized 0.2s`, `◇ Git repository initialized 0.2s`, `✓ my-app is ready 1.3s`).
