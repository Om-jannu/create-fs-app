# REPORT: create-fs-app v3 launch film

## Deliverables

| File | What it is | Size |
| --- | --- | --- |
| `assets/create-fs-app.mp4` | Film B "Monday, new repo". H.264 + AAC, 1920x1080, 30 fps, 36.000 s (1080 frames), yuv420p | 5,176,268 bytes (4.9 MB) |
| `assets/command-run.png` | README still: the v3 success screen with the layer log and all six Next steps, beside the drilled core | 931,085 bytes (0.9 MB), 1920x1080 |

- **Loudness of the delivered film** (ffmpeg `ebur128`): -16.3 LUFS integrated, -1.0 dBTP true peak, LRA 19.3 LU. B has no music for its first 7 s, which pulls the integrated figure down. The draft at bed volume 0.75 measured -17.0 LUFS.
- **No vertical cut:** the user chose not to have one.
- **Not delivered:** films A "Drilled" and C "Twelve, all real" were built to the same standard and stay as source in this project. Only B was delivered, as the user chose.

## Chosen storyline

B "Monday, new repo". The film is set in a developer's day and uses split screen collapsing to one shot. Six ink panes wait on the files a new full-stack repo needs and fill faster and faster. They then collapse into one calm paper sheet, where the real v3 wizard runs and prints the success screen. The film ends on the tagline and an end card with the command and the URL. The three storylines and the decisions are in `STORYLINES.md` and `SPEC.md`.

Every terminal line on screen comes from the published `create-fs-app` 3.0.0, recorded fresh into `assets/transcripts/v3/` (`record.sh`, `wizard.exp`).

## Shot list (film B, film time; the reel time is +36 s)

| # | Time | What happens | Sound |
| --- | --- | --- | --- |
| 1 | 0.0–2.5 s | A 3x2 grid of full-bleed ink panes under the title `New project: my-app`. Each pane is headed by a file it waits on: `apps/frontend`, `apps/backend`, `schema.prisma`, `docker-compose.yml`, `turbo.json`, `.env.example`. The cursors blink as timeline steps. | Sparse key clatter, no music |
| 2 | 2.5–7.0 s | The panes fill with real generated paths from `tree.txt`, faster and faster. At 4.6 s each pane splits and a second file head prints. | Key clatter thickening |
| 3 | 7.0–9.0 s | Every pane collapses into the centre one, which floods to paper and fills the frame. `create-fs-app v3.0.0` lands. | Music bed enters |
| 4 | 9.0–22.0 s | The real v3 wizard runs at 2x on paper: Frontend Next.js, Backend NestJS, Database PostgreSQL, `ORM: Prisma (only option)`, package manager, extras, authentication, install, the Review box, then `Ready? ● Create project` | Soft key tick on each answer, key press on Create project |
| 5 | 22.0–26.9 s | The success screen prints the ✓ lines, the layer log, Next steps and `└  Done`. The ports :3000, :3001 and :5432 are stamped on ink one after another. | Riser in, a pop on each port |
| 6 | 26.9–32.4 s | "Stop configuring", then "Start building", one line at a time | Bed |
| 7 | 32.4–36.0 s | End card: the triangle mark, the `create-fs-app` wordmark, `npx create-fs-app@latest my-app` with `my-app` in orange on ink, and `create-fs-app.vercel.app`. They hold for 3.1 s. | Stamp thump on the mark, bed fades |

The README still (`compositions/still.html`) shows the wizard success log on the left, with all six Next steps lines verbatim from `wizard.plain.txt`. On the right is the finished core, with five labelled layers: `apps/frontend`, `packages/*`, `apps/backend`, `apps/backend/prisma` and `database`.

## Music and sound sources, with licences

No paid or HeyGen audio was used. Full table and the ffmpeg processing: `assets/audio/CREDITS.md`.

| File used in B | Source | Licence |
| --- | --- | --- |
| `assets/audio/music/b-monday-bed.mp3` | "Melody loop 110 bpm" by DaveJf, https://freesound.org/people/DaveJf/sounds/615592 | CC0 1.0 |
| `assets/audio/sfx/click.mp3`, `key-press.mp3`, `pop.mp3`, `riser.mp3`, `impact-bass-1.mp3`, `whoosh-short.mp3`, `typing.mp3` | Pixabay, bundled with the `/media-use` skill | Pixabay Content License (https://pixabay.com/service/license-summary/) |
| `assets/audio/sfx/stamp-thump.mp3` | "Thump.mp3" by mpuffenbarger, https://freesound.org/people/mpuffenbarger/sounds/683031 | CC0 1.0 |
| `assets/audio/sfx/button-click.mp3` | "button click" by rydra_wong, https://freesound.org/people/rydra_wong/sounds/622060 | CC0 1.0 |

The beds for the films that were not delivered are also CC0 1.0: A uses "2 Chord Pulse Loop 95BPM.wav" by BaDoink (freesound 540703), and C uses "deep house loop 120.aif" by LogicMoon (freesound 175829).

Fonts: Barlow Condensed and JetBrains Mono, both under the SIL Open Font License (texts in `assets/fonts/`). Logo: the project's own `icon0.svg` and `logo-no-bg.png`.

## Checks

- `npx hyperframes check --json --no-cache`: `ok: true`, 0 errors. These warnings are kept, with reasons in `REVIEW.md`:
  - `line_unread` x17: B's wizard option lists flash before Enter, as in the real CLI.
  - `timeline_track_too_dense` x3: the `data-beat` review markers.
  - `composition_file_too_large` x1: B is one continuous scene.
  - `text_below_floor` x1: the still uses 26 px log text so the full `cp` line fits. It is a README image, not phone video.
  - `text_occluded` x2 (info): in A only.
  - `contrast_aa_failure` x6 at reel 55.5 s, on B's collapsed pane heads. They were measured as paper text on paper. The delivered frame at film 19.5 s shows only the wizard Review box and none of those labels, so these are false readings. The same warning came and went between check runs at the previous step.
- The review is in `REVIEW.md`. Delivery frames (film 1, 15, 19.5, 26 and 35 s) and the still were checked by eye in `snapshots/delivery/`.

## How to edit or re-render

All commands run in `media/launch-v3/`. `npx hyperframes` means `node ~/.kiro/skills/hyperframes/scripts/plugin-cli.mjs` (or the published `hyperframes` CLI, 0.9.106 here).

- **Layout:** `index.html` is a 111 s reel. A runs 0–36 s, B 36–72 s, C 72–108 s and the still 108–111 s. Each film's picture is in `compositions/<id>.html`. Each film's audio clips (`b-bed`, `b-sfx-*`) are in `index.html`. The design numbers and the shot timings are in `SPEC.md`.
- **Editing:** use `npx hyperframes preview` (Studio in the browser) or the HyperFrames desktop app to edit visually. You can also edit the HTML. Copy and colours sit in the composition files. The terminal text comes from `assets/transcripts/v3/`, and `record.sh` re-records it from the published CLI.
- **Checking:** `npx hyperframes check --json`.
- **Film:** `npx hyperframes render --start 36 --end 72 -o renders/b-monday-delivery.mp4`, then copy the file to `../../assets/create-fs-app.mp4`. Default quality is `looks` (CRF 16). If a change makes the file too big, use `--crf` to shrink it.
- **Still:** `npx hyperframes snapshot --at 109 --no-end -o snapshots/delivery/still`, then copy `frame-00-at-109s.png` to `../../assets/command-run.png`. On this machine `snapshot` sometimes exits 1 with "Browser process did not exit" after it has written the PNG, so check that the file exists.
- **Loudness:** `ffmpeg -i <file> -af ebur128=peak=true -f null -` (target -16 to -14 LUFS, true peak at most -1 dBTP).
- **Other films:** use the same `render` with `--start 0 --end 36` for A or `--start 72 --end 108` for C.
- **What stays out of git:** `.gitignore` keeps renders, snapshots, captures, HyperFrames state and caches, downloaded tooling and `.workflow/` out of git.
