# SPEC: create-fs-app v3 launch films

Three films in one project, built to the same bar so the user can pick (`.workflow/decisions.md`). `index.html` is a review reel that plays them back to back, followed by the README still:

| Host id | Reel time | File |
| --- | --- | --- |
| `a-drilled` | 0–36 s | `compositions/a-drilled.html` |
| `b-monday` | 36–72 s | `compositions/b-monday.html` |
| `c-twelve` | 72–108 s | `compositions/c-twelve.html` |
| `still` | 108–110 s | `compositions/still.html` (source of `assets/command-run.png`) |

Each film's music and effects are `<audio>` clips on the root, offset by the film's reel start. One film renders on its own with `render --start <s> --end <s+36>`.

## Shared

```text
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    36 s x 30 = 1080 frames per film
LOOK:    ground limestone #ECE6D6 with a static fractal-noise grain at 3% opacity (registry grain-overlay texture, animation removed);
         ink shale #23262B; sunk #E3DCC9; muted text silt #5E5C54; dashed rule-soft #9B9584; on-ink #ECE6D6, on-ink-muted #B9B2A0.
         Rules 3 px ink (the site's 1.5 px doubled for video), dividers 3 px dashed rule-soft, corners 0 px,
         no shadows, no blur except motion blur on a fast move (<= 12 px, gone on landing), no glow.
         Hatch fills only inside the core, the strips and the mark (site HatchDefs, tiles scaled x1.2 so the drawn core matches the captured site):
         frontend sand #D9C49A + #8A5A2B dots; packages shale #B9B7AA + ink dash; backend orange #FF7A52 + ink brick;
         ORM teal #2EC4B6 + ink wave; database slate #3B3F45 + #8A8F86 diagonals.
         Orange text only on ink (my-app in the command bar). Logo facets teal #2EC4B6, tan #C2A173, orange #FF7A52, outline #0C0C0D.
TYPE:    display Barlow Condensed 700, -1.5% tracking, titles 160-300 px; mono JetBrains Mono 400/500/600/700 for every
         command, path, version and port, 28-68 px, never under 28 px. No serif (no reading line is needed).
MEDIUM:  a ruled field log on paper. Bands are drilled in (clip-path from the top plus the hatch pushed down 24 px),
         text is printed line by line (clip wipe left to right in 0.12-0.25 s) or stamped (scale 1.25 -> 1 in 0.12 s, no bounce).
         Nothing fades and slides up.
MOTION:  enter expo.out 0.3-0.5 s; camera power2.inOut 0.8-2.1 s; zoom-through power3.in 0.6 s; exit power3.in, 40-50% of the entrance;
         lift-out (the site's re-drill) clip from the bottom up in 0.24 s; per-word title entrance blur 8 px -> 0 in 0.13 s, 0.067 s apart.
         Cursor: the registry agent-cursor arrow path, 64 px tall (6% of 1080), ink with a 3 px limestone edge; a click presses the chip
         2 frames (scale 0.96) and the change happens on the click frame. No click rings.
SOUND:   CC0 music beds from Freesound via Openverse, Pixabay-licence effects bundled with /media-use, CC0 effects via Openverse
         (assets/audio/CREDITS.md). Beds normalised to -16 LUFS, true peak -1.5 dBTP, placed at volume 0.5-0.6; hits at volume 0.6-1.0.
         Each effect starts so its measured peak lands one frame after its picture.
END:     the mark (icon0.svg polygons) 260 px tall, lockup about 27% of the frame width, centred; wordmark create-fs-app Barlow 700 120 px
         wipes in beside it; then the ink command bar npx create-fs-app@latest my-app (mono 600 48 px, my-app orange) and
         create-fs-app.vercel.app (mono 500 36 px) land by 33.5 s and hold 2.5 s.
BANNED:  dark void grounds with floating UI; glow, bloom, particles; gradients and glass; pill chips; rounded corners; shadows;
         a dark terminal box with a typing animation; feature cards; three cards in a row; a title over a dimmed screenshot;
         everything fading and sliding up; titles that drift after landing; breathing or pulsing loops; the logo docked in a corner;
         geology words in copy; invented stats, users or testimonials; any "v2.0.5" text; any terminal line not in assets/transcripts/v3/.
```

## A "Drilled" (`a-drilled`)

GOAL: the viewer thinks "I type one command and get frontend, backend and database, connected."

Bed: "2 Chord Pulse Loop 95BPM" (94.8 bpm, 0.633 s a beat, 19 frames), from the Enter press at 7.7 s to 35.7 s.

World: one take. A camera wrapper (`#a-cam`) holds the world; screen = world x s + t.
- Ground line y 250, 3 px ink. `my-app/` mono 600 44 px above it at x 1010.
- Core column x 1010-1190 (180 px), y 250-1016 (766 px, 42.55 px a weight unit): frontend 5, packages 2, backend 5, prisma 2, database 4. Depth scale ticks at x 960-1000 with numbers 0-5 (28 px).
- Labels at x 1220: path mono 700 34 px, meta (name version · port) mono 500 28 px.
- Camera states: wide `s 1, t 0,0`; descent `s 2, tx -1800, ty -350 -> -1072`; site `s 0.8333` with the captured home page placed at world (-196, 22) x 1.2 so its core sits exactly on the drawn core.

| # | Frames (s) | Hero move | What the viewer reads | Sound | Hand-off |
| --- | --- | --- | --- | --- | --- |
| 1 | 0-75 (0-2.5) | "Stop configuring" already on the paper at frame 0 (the thumbnail), 170 px, two lines, x 120 | Frame 0: paper, ground line, `my-app/`, empty dashed core with five muted paths and the depth scale | silence | title blurs out at 2.35 |
| 2 | 75-180 (2.5-6.0) | the real "Would create" list prints line by line, accelerating (0.32 s -> 0.14 s a line), 28 px, x 120 | `Would create  my-app/` ... `apps/backend/ 20 files` ... `Customizations` | one soft key tick a line, 3 takes rotated, vol 0.35 | the ink bar slides over it |
| 3 | 180-240 (6.0-8.0) | ink command bar slides in from the left (0.5 s expo.out, 12 px horizontal blur), 60 px mono, crossing the column like the site's bar; the pile lifts out under it | `npx create-fs-app@latest my-app`, then `⏎` printed at 7.7 and the bar presses 2 frames | whoosh-short at 6.0; key press at 7.7; bed starts 7.7 | the bar rises to y 150 at 0.6 scale as the wizard header |
| 4 | 240-375 (8.0-12.5) | cursor enters from the lower right; picks Vue (backend chips NestJS, Hono, Fastify turn dashed, hint `Vue works with: express`), then Next.js, NestJS, PostgreSQL; `● ORM: Prisma (only option)` prints | wizard prompt names Frontend / Backend / Database, site chip component at 1.6x (64 px tall, 28 px mono) | click on each of the 4 clicks | rows lift out |
| 5 | 375-444 (12.5-14.8) | the review box draws from the chip area (0.35 s power3.out) and prints its rows; the cursor clicks Create project | `template / turborepo-nextjs-nestjs-postgresql-prisma`, `extras ESLint, Prettier, Docker, git init`, `auth none`, `install no`, `Ready?` | button click at 14.8 | the click starts the camera push on the same frame |
| 6 | 444-678 (14.8-22.6) | camera pushes to x2 (0.8 s) and rides down; each band is drilled in under a 6 px ink cutting edge; its path turns from muted to ink, its meta prints, a ✓ is stamped at the column edge | `apps/frontend  Next.js 16 · :3000`, `packages/*  eslint-config · typescript-config`, `apps/backend  NestJS 11 · :3001`, `apps/backend/prisma  Prisma 7`, `database  PostgreSQL 16 · :5432` at 68 / 56 px on screen | one tick per band (3 takes rotated); riser from 19.2 | the edge hits bedrock |
| 7 | 678-900 (22.6-30.0) | impact jolt (14 px, 0.25 s); pull back to wide (2.1 s) while the success log prints at the left; hold the README frame; the captured home page is printed outward from the core (clip expand, 1.4 s) while the camera pulls to 0.8333; hold the real page; zoom through its command bar (0.6 s power3.in) | `◇ Template downloaded 1.0s`, `◇ Project customized 0.2s`, `◇ Git repository initialized 0.2s`, `✓ my-app is ready 1.3s`, `Next steps`, `cd my-app`, `npm install`, `docker compose up -d`, `npm run dev`; then the live site | impact-bass-1 at 22.6; whoosh-short at 29.7 | the bar's ink becomes the frame |
| 8 | 900-987 (30.0-32.9) | "Start building" lands per word on ink, 220 px, x 160 | the one claim line, held 2.7 s | bed | ink lifts out (0.3 s) |
| 9 | 987-1080 (32.9-36.0) | facets drop in like core segments (0.12 s apart), outline draws, wordmark wipes, command and URL land by 33.5 | `create-fs-app`, `npx create-fs-app@latest my-app`, `create-fs-app.vercel.app` | stamp thump on the mark at 33.4; bed fades 34.1-35.7 | end |

Deviation from the storyline: the Enter is a key press printed on the bar (`⏎`), not a cursor click, because a terminal command has no button. The cursor only clicks the site's chip component and the review step.

QA frames: 0, 1.0, 4.5, 7.8, 10.0, 14.0, 16.5, 19.0, 22.0, 25.8, 28.8, 31.5, 35.0.

## B "Monday, new repo" (`b-monday`)

GOAL: crowded ink turns into one calm sheet of paper; the viewer remembers the wizard did the setup.

Bed: "Melody loop 110 bpm" (110 bpm, 0.545 s a beat) from its bar at 8.75 s, entering on the collapse at 7.0 s, to 36.0 s, volume 0.85 (raised from 0.75 at decision point 2 to reach the -16 LUFS target). No music before 7.0 s.

| # | Frames (s) | Hero move | What the viewer reads | Sound | Hand-off |
| --- | --- | --- | --- | --- | --- |
| 1 | 0-75 (0-2.5) | 3 x 2 full-bleed ink panes under a 150 px paper title strip; cursors blink as timeline steps (0.5 s) | `New project: my-app` (Barlow 700 96 px); pane heads `apps/frontend`, `apps/backend`, `schema.prisma`, `docker-compose.yml`, `turbo.json`, `.env.example` (mono 600 34 px, on-ink) | sparse key clatter | panes split |
| 2 | 75-210 (2.5-7.0) | each pane fills with real generated paths from `tree.txt` line by line, faster and faster; at 4.6 s the grid splits to 4 x 3 | real paths (mono 28 px, on-ink-muted) | key clatter thickening: typing.mp3 layered with rotated key presses | all panes collapse |
| 3 | 210-270 (7.0-9.0) | every pane shrinks into the centre pane (0.45 s power3.in), which floods to paper and grows to the frame (0.5 s power2.inOut); `create-fs-app v3.0.0` lands (Barlow 700 200 px + mono) | the version as the wizard prints it | bed enters at 7.0 | the title rises into the wizard's first line |
| 4 | 270-660 (9.0-22.0) | the real wizard runs at 2x on paper, mono 32 px, one prompt a second: the active prompt shows its options, Enter submits it into `◇ name / │ answer`, the log scrolls up | Frontend Next.js, Backend NestJS, Database PostgreSQL, `ORM: Prisma (only option)`, Package manager npm, Extras, Authentication None, Install No, the Review box, `Ready? ● Create project` | soft key tick on each answer; key press on Create project at 21.5 | riser into the success screen |
| 5 | 660-807 (22.0-26.9) | the success screen prints (✓ lines, layer log, Next steps, `└  Done`); the ports :3000, :3001, :5432 are stamped on ink at 24.3, 24.7, 25.1 | the whole wizard success output | pops on the three ports | screen lifts out |
| 6 | 807-972 (26.9-32.4) | "Stop configuring" (27.1-29.35) then "Start building" (29.6-32.2), one line at a time, 220 px | tagline | bed | lift-out |
| 7 | 972-1080 (32.4-36.0) | end card as shared, command and URL land by 32.9 and hold 3.1 s | mark, wordmark, command, URL | stamp thump on the mark; bed fades | end |

Deviation: the wizard is keyboard-driven, so "Create project" is confirmed with Enter, not a cursor click.

QA frames: 0, 1.2, 5.5, 7.4, 8.6, 12.0, 17.0, 20.5, 24.5, 26.5, 28.0, 30.5, 35.0.

## C "Twelve, all real" (`c-twelve`)

GOAL: fast, confident and a bit funny; the viewer remembers "12 templates, every one real".

Bed: "deep house loop 120" (120 bpm, 0.5 s a beat, 15 frames), from frame 0, beats on 0.0 + 0.5 k.

| # | Frames (s) | Hero move | What the viewer reads | Sound | Hand-off |
| --- | --- | --- | --- | --- | --- |
| 1 | 0-60 (0-2.0) | frame 0: the mark at 648 px (60% of the height) on paper; on the downbeat at 0.5 s the facets snap apart into three chip rows (tan, orange, teal) | Next.js React Vue / NestJS Express Fastify Hono / PostgreSQL MongoDB SQLite (mono 600 40 px chips, 84 px tall) | bed from 0; impact at 0.5 | chips light up |
| 2 | 60-180 (2.0-6.0) | a combination lights on every beat (ink fill), all real templates; at 4.5 Vue + Hono hits the real error, stamped across the frame at -3 degrees | `✗ No template for Vue + Hono`, `Vue works with: express`, `Try: --backend express` | click per combination (3 takes); stamp thump + impact at 4.5 | hard cut |
| 3 | 180-255 (6.0-8.5) | `12 templates` (300 px) on the beat, hard cut to `All real` on a teal-wave field at 7.25 | 12 from `Templates (12 of 12)` | bed | hard cut to the tray |
| 4 | 255-630 (8.5-21.0) | 12 strips of the real `list` output land one per bar-half (1.0 s) in a ruled tray; on the half beat before each, a full-bleed hatch field (sand, brick, wave, slate in turn) hard-cuts in for 5 frames (0.167 s); the counter `Templates (n of 12)` counts | every row of `list`: frontend, backend, data, notes | pop per strip (3 takes rotated) | strip 1 is pulled out |
| 5 | 630-870 (21.0-29.0) | the Next.js + NestJS + PostgreSQL + Prisma strip is pulled out, the others lift away, it turns upright and grows into the full-height core (0.5 s), the labels print, `✓ my-app is ready` prints, the ports are stamped on ink on beats at 24.0-25.0, `Next steps` prints at 26.4 | `✓ my-app is ready 1.3s` and the layer log, `Next steps` | riser into 21.0, impact at 21.0 | lift-out |
| 6 | 870-960 (29.0-32.0) | `Stop configuring` on the beat, hard cut to `Start building` at 30.5 (260 px) | tagline | bed | the chips return |
| 7 | 960-1080 (32.0-36.0) | the three chip rows fold back into the triangle (match cut to frame 0), it shrinks into the lockup, wordmark wipes, command and URL land by 33.5 | mark, wordmark, command, URL | stamp thump; bed fades 34.4-36 | end |

QA frames: 0, 0.7, 3.2, 4.8, 6.4, 7.6, 10.0, 15.5, 20.3, 23.0, 27.5, 30.8, 35.0.

## Still (`still`, the README image)

1920 x 1080 paper. Left: the wizard success log with all six Next steps lines verbatim from `wizard.plain.txt`, including both `cp ….env` lines (mono 26 px, 40 px line, x 110, top 350). Right: the finished drilled core with all five labelled layers, as A's pull-back frame, scaled 0.84 and moved right and down (`#s-core`, `translate(170px, 50px) scale(0.84)` from the scale's top-left) so the 62-character `cp` line ends at x 1077, 50 px clear of the depth scale. Ground line at y 298.5. The reel holds it at 108-111 s; `assets/command-run.png` is a snapshot of reel time 109 s (`snapshot --at 109 --no-end`).

## Banned after the first renders

Added to BANNED from the review: a fixed-start zoom whose last frames still show page text before the cut (the zoom now ends on clean ink 3 frames early); the drawn site plate opening from the core rect (it showed a cut piece of the site's command bar on the core, now a top-down print wipe); full-bleed hatch flashes longer than 5 frames.
