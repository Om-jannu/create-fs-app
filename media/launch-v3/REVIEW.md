# REVIEW: create-fs-app v3 launch films (build pass 1)

Three films are built in one project, as the user asked: `a-drilled` (A "Drilled", recommended), `b-monday` (B "Monday, new repo") and `c-twelve` (C "Twelve, all real"), each about 36 s at 1920 x 1080 and 30 fps, plus the README still (`still`). `index.html` plays them back to back as a review reel: A 0-36 s, B 36-72 s, C 72-108 s, still 108-111 s. One film renders alone with `render --start <s> --end <s+36>`. No storyline was dropped; nothing is delivered yet (decision point 2 picks).

## What was measured

| Check | Result |
| --- | --- |
| `npx hyperframes check --json --no-cache` (whole reel) | `ok: true`. 0 errors. Lint, runtime, layout, contrast and audio clean. Warnings kept on purpose are listed below. |
| `snapshot --review --composition <id>` for each film | beat sheets, seam strips and phone sheets in `snapshots/{a,b,c}-review/` (gitignored); read for every film |
| Targeted snapshots after each fix | `snapshots/fix1..3`, `snapshots/still` |
| Draft renders (`--quality draft`, by range) | `renders/a-drilled-draft.mp4` 9.9 MB, `renders/b-monday-draft.mp4` 3.8 MB, `renders/c-twelve-draft.mp4` 7.9 MB; each 36.000 s, 1920 x 1080, 30 fps, with AAC audio |
| `npx hyperframes audio` + ffmpeg `ebur128` on the drafts | A -16.1 LUFS, true peak -1.2 dBTP; B -17.0 LUFS, -1.0 dBTP; C -14.4 LUFS, -1.0 dBTP; no clipping; A is silent 0-2.5 s by design (the "near silence" hook) |

The sound was measured, not heard. Nobody has listened to the three CC0 beds or the effect placement. The beds were picked by measured tempo, loudness and low/high band energy, not by ear.

## Creative calls

- **All three films share one world:** limestone paper, shale ink, 3 px rules (the site's 1.5 px doubled for video), the site's own hatch patterns, Barlow Condensed and JetBrains Mono from the repo's OFL files, and the same end card. Source Serif 4 is not used, because no film has a reading line.
- **Every terminal line was re-recorded from the published v3.0.0 CLI** (`assets/transcripts/v3/`). "v2.0.5" appears nowhere. The films use the wizard run's success screen (`Template downloaded 1.0s`, `Project customized 0.2s`, `Git repository initialized 0.2s`, `my-app is ready 1.3s`), so that run was recorded with a fresh `HOME` to get the first-run "downloaded" line rather than "from cache".
- **A:** the Enter is a key press printed on the command bar (`⏎`), not a cursor click, because a terminal command has no button. The cursor only clicks the site's chip component and the review step. The ✓ per band is the CLI's ✓ glyph stamped beside each layer label. The success log on the left shows the four main Next steps lines; the two `cp ... .env` lines are left out there because they do not fit beside the core at 30 px. B shows the full Next steps verbatim.
- **A, site:** the live home page (`npx hyperframes capture`, `assets/site/home-1920.png`) is placed in the world at x1.2, so its core sits exactly on the drawn core. It prints down over the drawing, the camera pulls to 0.8333, and the camera then zooms through the page's own command bar into the ink of the claim.
- **B:** "Create project" is confirmed with Enter, because the wizard is keyboard-driven. The pane file names and the paths inside the panes all come from `tree.txt` (the generated project).
- **B timing:** the beats moved from the storyline's sheet. The success screen runs 22.0-26.9 s, the claim 26.9-32.4 s and the end card from 32.4 s. This avoids a 4 s dead hold on the end card. SPEC.md is updated.
- **C:** every lit combination on the beat is a real template (Next.js+NestJS+PostgreSQL, React+Express+MongoDB, Next.js+Hono+PostgreSQL, Vue+Express+PostgreSQL, Next.js+Express+SQLite), and then Vue + Hono hits the CLI's real error. The tray rows are the 12 rows of `list`, verbatim. The counter counts `Templates (n of 12)` up to the CLI's own `Templates (12 of 12)`.
- **Registry:** `grain-overlay` was installed and its fractal-noise texture was used static at 3%, because the animated version would be a breathing loop. The `agent-cursor` arrow path is used for A's cursor. Both registry files were removed after their parts were copied in, since neither is mounted.

## Notes found in review and what was done

- P0 · t=25.8 s (A) · the review box and the command bar were still on screen under the success log in the pull-back → hidden once they leave the frame (15.7 s) · fixed.
- P0 · t=29.9 s (A) · the zoom-through still showed giant page text and a strip of the page before the cut → the zoom is anchored on a text-free ink point, scales geometrically to world x14 and ends at 29.9 s, so the last 3 frames are clean ink · fixed.
- P1 · t=27.1 s (A) · the site plate opened from the core rect, which showed a cut piece of the site's command bar on the drawn backend band → replaced by a 1.2 s top-down print wipe · fixed.
- P1 · t=0 (A) · frame 0 had an empty left half → "Stop configuring" is on the paper from frame 0 (the thumbnail) · fixed.
- P1 · t=104 s (C end) · the big mark never moved into the lockup (an SVG has no `offsetLeft`) → measured from the wordmark · fixed.
- P1 · C tray · the full-bleed hatch flashes covered the tray 25% of the time → cut to 5 frames each · fixed.
- P1 · B · contrast audit read the collapsed ink panes behind the wizard → the panes and the flooded pane are hidden once the paper takes over · fixed (contrast now clean).
- P2 · C tray notes column clipped "JWT available" → columns moved left · fixed.

## Weakest shots and what I would change with more time

- **A, beats 2-5 (2.5-14.8 s):** the pile, the chips and the review box are at 28-32 px in the wide shot. On the 360 px phone sheet they are hard to read. The descent (68 / 56 px on screen) reads well. With more time, push the camera to about x1.3 on the left column for the chip picks.
- **B, the wizard (9-21 s):** the text is the real wizard at 32 px, which is honest but small on a phone. Each prompt's option list is on screen for about 0.7 s before Enter collapses it, as in the real CLI.
- **C, the tray (8.5-21 s):** 12 rows at 30 px, one a second, is the longest single treatment (12.5 s). The hatch flashes and the counter carry it, but it is the place a viewer could drift.
- **Draft size:** A's draft is 9.9 MB at draft quality. The captured page and the 3% grain cost bitrate. The delivery render needs its size checked against the 10 MB aim, and may need a higher CRF or less grain.

## Warnings kept on purpose

- `line_unread` x17 (B 45-52 s, 55.9 s): the wizard's option lists and key hints flash for 0.6-1.1 s before Enter replaces them with the answer, exactly as the real wizard does. The answers stay on screen. Holding every prompt for 1.3-1.7 s would push the review and the success screen past the film's length.
- `timeline_track_too_dense` x3 and `composition_file_too_large` (B): each film is one continuous scene by design (A is a single take; B and C hand objects across beats: panes into the sheet, the strip into the core, the chips back into the mark). The timed elements that trigger the density warning are the `data-beat` markers that drive `snapshot --review` and show the beats as Studio lanes.
- `text_occluded` (info, A 6.17 s): the command bar crosses the column and covers two ghost labels, as the site's own command bar does.
- B is at -17.0 LUFS in the draft, 1 dB under the -16 to -14 target. `b-bed` `data-volume` is now 0.85 (decision point 2); re-measure on the delivery render.

## Decision point 2 changes (B picked)
The user picked film B "Monday, new repo" for delivery. A and C stay as source and are not delivered.
| Change | Evidence |
| --- | --- |
| `b-bed` `data-volume` 0.75 -> 0.85 in `index.html` | loudness to be re-measured on the delivery render (draft was -17.0 LUFS) |
| `still`: six Next steps lines, with both `cp ….env` lines verbatim from `wizard.plain.txt`; log at 26 px; core group scaled 0.84 and moved right/down | `snapshots/dp2/still-v2/frame-00-at-109s.png`, read: no overlap, longest line ends 50 px left of the depth scale, everything inside the action-safe box |
| `npx hyperframes check --json --no-cache` after the edits | `ok: true`, 0 errors (`.hyperframes/artifacts/checks/7472fde6-ef96-46a9-ab00-329775713303.json`). Contrast clean. A first run reported 19 contrast warnings at 55.5 s in B against an ink background; B was not edited, the frame at 55.5 s shows paper, and the rerun was clean, so it was a sampler misread. |
New warning kept on purpose:
- `text_below_floor` (craft, still at 108 s): the still's layer meta lines are 28 px x 0.84 = 23.5 px and the log is 26 px, under the 28 px phone floor. The still is a README image, not a phone video frame, and fitting the full 62-character `cp` line beside the core needs this size. The meta lines were already under the floor in film A's wide shot.
