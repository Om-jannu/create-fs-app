---
version: 1
slug: "design-welcome-index-html"
primary_target: "design/welcome/index.html"
related_targets: ["design/welcome/src/cfa-welcome.ts"]
---

# Surface brief: welcome page of generated projects (`<cfa-welcome>`)
Target: `design/welcome/index.html` at the repo root (harness) and `design/welcome/src/cfa-welcome.ts` (the element). The brief lives in apps/web/.impeccable because that is where PRODUCT.md and DESIGN.md live; the tool keys it as `design/welcome/index.html` relative to apps/web.
Scope: the start page of every project create-fs-app generates (3.2, prototype only, not wired into templates or the CLI). Mode: Operate. A new surface inside the established Drill Core Log world; structure locked by the user on the decision page ("Wired panels", welcome-a), so no concept-seed rerun.
Audience and job: a developer who just ran the CLI and opened localhost:3000. Task: see that frontend, backend and database are connected, and fix the one that is not with one copied command. Then start editing. Frequency: every dev start until they delete it. States: loading, all connected, backend down (database unknown), database down, API docs missing, SQLite (no Docker), `--auth jwt`, timeout, CORS.
Constraints: no outside requests (localhost backend only, offline), no tracking or "seen" state, modest credit line only, light and dark from `prefers-color-scheme`, Shadow DOM custom element under 15 KB gzipped, works in Next.js, React (Vite), Vue (Vite).
## Direction contract
THESIS: The generated repo's three running parts sit side by side as wired panels, so a broken link is a visibly broken wire with its fix beside it. It refuses the category default of a centred logo, a "Get started by editing" line and a grid of link cards.
OWN-WORLD: Light is the Drill Core Log paper: limestone ground #ECE6D6, shale-ink text and 1.5px ink rules, square corners, hatch strips (stipple sand, brick orange, diagonal slate) on each panel, ink command slips. Dark extends it: an ink ground #1C1F23 with limestone text and limestone wires, the same hatch colours, command slips flip to limestone paper on the ink ground. Condensed bold display, serif prose, mono for paths, ports, routes and commands. Signal green and error red only on state.
STORY: The developer reads "<name> is running.", sees which of the three parts answer, copies the one command that fixes a red wire, presses Check again, and goes to the file to edit.
FIRST VIEWPORT: Header bar: brand triangle and project name left, the credit "Made with create-fs-app · Docs · Remove this page" right. Under it, left: display headline about 64px "<name> is running." and one serif line naming the file to edit; right, on the same baseline: state squares, "N of 3 connected" in mono, Check again. Then three bordered panels (frontend 1fr, backend 1.35fr with its routes table and API docs link, database 1fr) joined by double ink wires, a hatch strip on top of each. A down part turns its wire dashed red and its panel shows the fix command on an ink slip with Copy. A "Next" row closes the viewport. Signature interaction: Check again re-runs the wires; each wire marches while its check is pending and settles solid or dashed red as the answer lands, honouring reduced motion.
FORM: Wired panels, the dealt lead of the surface round (THE ROLL card, kind assigned), position 1 of the three dealt structures. seed:efe82a8e7656b6be. Chosen sketch: apps/web/.impeccable/decision/welcome-a.html (copy: welcome-a.chosen.html). Note: surface round, Wired panels, dealt lead. Adaptations from the sketch: the tracked labels that sat above the headline and the panel titles move below them (craft-floor kicker ban); the stack facts move into the header bar.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
## Unresolved
- What the CLI writes at scaffold time (stack JSON file vs attribute) and how `--no-welcome` removes the element and its import.
- Whether 3.2 templates add a `database` field to `/health`; until then the database check probes the first list route.
- DESIGN.md merge of the dark tokens (recorded in design/welcome/DESIGN-NOTES.md; a full DESIGN.md is not needed for this extension).
