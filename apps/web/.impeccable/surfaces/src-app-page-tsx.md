---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/app/builder/page.tsx","src/app/templates/page.tsx","src/app/docs/page.tsx"]
---

# Surface brief: home (/)

Scope: the homepage of create-fs-app.vercel.app. Mode: Persuade. The visual world chosen here is site-wide; /builder, /templates and /docs extend it (Operate and Read registers of the same world).

Audience and job: a developer arriving from npm, GitHub or search, deciding within a minute whether to trust the CLI with a real project. Action: copy the working command for a stack that exists. Proof: the real generated layout (paths, versions, ports) read from `templates/registry.json`, and npm download counts from the npm API with the period stated. Constraints: PRODUCT.md; server-rendered text for SEO; only stacks that exist.

User steer recorded with the choice: keep the geology in the visuals only. Copy and labels use plain developer words: "Template", not "borehole"; the eyebrow states the template count, not a sample number; every layer label is a file path or package name.

## Direction contract

THESIS: The site shows the repo you get as one drilled core sample: a vertical, logged column of real layers. It refuses the category default of a dark terminal box with a typing animation and a feature-card grid.

OWN-WORLD: Limestone-paper ground (#ECE6D6 family), shale-ink text and rules (#23262B), the logo's tan, orange and teal as lithology fills, slate hatching for the database bedrock. Lithology hatch patterns (stipple, dash, brick, wave, diagonal) as SVG patterns. 1.5px ink rules, square corners, log-header boxes with small tracked labels. Condensed bold display, a serif for reading copy, monospace for paths and commands. Selected chips are solid ink; unselected are ink outlines.

STORY: The visitor sees a frontend, a backend and a database split into one repo, believes it because every layer names a real path, version and port, picks a stack with chips, and copies a command that matches.

FIRST VIEWPORT: Two columns split by a full-height ink rule. Left: eyebrow with template count, condensed display headline of about 68px, one serif paragraph, then the command bar in solid ink at about 38px mono, breaking past the column rule (the one off-grid element), with Copy. Under it, chip rows: Frontend, Backend, Data, offering only combinations that exist. Right: a log header (template key, layers, Node, package manager) over a depth scale and a hatched core column with each layer's path, version and port beside it. Signature interaction: changing a chip re-drills the core: layers slide up out of the column and the new core drops in, the header and command update together, honoring reduced motion.

FORM: Drill Core Log (geological borehole logs and core-box trays), position 7 on the ordered grounded list, assigned by the roll. seed:89c04d628ff7418c. Chosen sketch: .impeccable/decision/assigned.html. Raises: the command breaks the grid at display scale (from Raygun Layout Desk); every template card carries the same log header (from Sneaker Box Wall); the depth scale scales instead of wrapping on phones (from Step Row); every layer states version and port in text, never colour alone (from Brine Calendar).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Which npm download figure and period to show (computed at build time from the npm range API).
- Below-the-fold sequence for the homepage (to be designed in the build).
