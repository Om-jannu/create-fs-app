---
name: create-fs-app
description: "Stop configuring. Start building. The site draws the generated repo as one logged drill core."
colors:
  limestone-ground: "#ece6d6"
  limestone-sunk: "#e3dcc9"
  shale-ink: "#23262b"
  shale-ink-2: "#4a4a44"
  silt-muted: "#5e5c54"
  rule-soft: "#9b9584"
  on-ink: "#ece6d6"
  on-ink-muted: "#b9b2a0"
  logo-tan: "#c2a173"
  logo-orange: "#ff7a52"
  logo-teal: "#2ec4b6"
  logo-outline: "#0c0c0d"
  litho-sand: "#d9c49a"
  litho-sand-dot: "#8a5a2b"
  litho-shale: "#b9b7aa"
  litho-slate: "#3b3f45"
  litho-slate-line: "#8a8f86"
  rust: "#8a5a2b"
  error: "#a33a1c"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(2.75rem, 1.6rem + 3.6vw, 4.25rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "clamp(2rem, 1.5rem + 1.6vw, 2.75rem)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "0em"
  lede:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(1.125rem, 1rem + 0.4vw, 1.25rem)"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  command:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "2.375rem"
    fontWeight: 600
    lineHeight: 1.1
  code:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "0.6875rem"
    fontWeight: 700
    letterSpacing: "0.14em"
  nav:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "0.08em"
  page-title:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.015em"
  page-title-wide:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.015em"
  brand:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1
  field:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "1rem"
    lineHeight: 1.3
  code-compact:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.5
  micro:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, monospace"
    fontSize: "10px"
    lineHeight: 1
rounded:
  none: "0px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
  "9": "96px"
  gutter: "clamp(20px, 4.5vw, 64px)"
  page-max: "1440px"
components:
  command-bar:
    backgroundColor: "{colors.shale-ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.command}"
    rounded: "{rounded.none}"
    padding: "24px 30px"
  button-copy:
    backgroundColor: "transparent"
    textColor: "{colors.shale-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
  button-copy-hover:
    backgroundColor: "{colors.shale-ink}"
    textColor: "{colors.limestone-ground}"
  button-copy-on-ink:
    backgroundColor: "transparent"
    textColor: "{colors.on-ink}"
    rounded: "{rounded.none}"
    padding: "10px 16px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.shale-ink}"
    rounded: "{rounded.none}"
    padding: "6px 12px"
    height: "34px"
  chip-selected:
    backgroundColor: "{colors.shale-ink}"
    textColor: "{colors.on-ink}"
  chip-hover:
    backgroundColor: "{colors.limestone-sunk}"
  chip-disabled:
    backgroundColor: "transparent"
    textColor: "{colors.silt-muted}"
  input-text:
    backgroundColor: "{colors.limestone-ground}"
    textColor: "{colors.shale-ink}"
    rounded: "{rounded.none}"
    padding: "7px 12px"
    height: "40px"
  log-header-cell:
    backgroundColor: "transparent"
    textColor: "{colors.shale-ink}"
    typography: "{typography.code}"
    padding: "8px 12px"
  nav-link:
    backgroundColor: "transparent"
    textColor: "{colors.shale-ink}"
    typography: "{typography.nav}"
    padding: "7px 0"
  nav-link-boxed:
    backgroundColor: "transparent"
    textColor: "{colors.shale-ink}"
    rounded: "{rounded.none}"
    padding: "7px 14px"
---

# Design System: create-fs-app

## Overview

**Creative North Star: "The Drill Core Log"**

The site shows the repo you get as one drilled core sample: a vertical, logged column of real layers drawn like a geologist's borehole log. Limestone paper, shale ink, 1.5px ruled lines and log-header boxes give every page the feel of a measured field record. The logo's tan, orange and teal become the lithology fills, and the database sits at the bottom as slate bedrock.

Geology lives in the drawing only. Every word on the page is plain developer language: "Template", file paths, package names, versions and ports. A layer label is always a path such as `apps/backend` or `apps/backend/prisma`, never a rock name. The world rejects the category default of a dark terminal box with a typing animation over a grid of feature cards.

Density follows the route's job. Home (Persuade) runs the drill at full size with the command bar at display scale. Builder and templates (Operate, catalog) use the compact core and tighter rows. Docs (Read) keeps the ground, rules and type and lets the reading column lead.

**Key Characteristics:**
- Warm limestone ground with shale-ink text, rules and solid ink surfaces; no other surface colours.
- SVG lithology hatching (stipple, dash, brick, wave, diagonal) clipped to each layer band with ink edges.
- 1.5px ink rules, dashed soft rules for dividers, square corners everywhere, no shadows.
- Condensed bold display, a reading serif, and monospace for code, paths, data and labels.
- A depth scale beside every core column; every layer states its path, version and port in text.
- One authored motion: the core re-drills when the stack changes.

## Colors

A paper-and-ink palette, warm and low-chroma, with the logo's three colours reserved for the core.

### Primary
- **Shale Ink** (shale-ink): all text, every rule, the solid command bar, selected chips and the focus ring. It is the system's only "action" colour.

### Secondary
- **Drill Orange** (logo-orange): the backend lithology fill and the one accent in text, used only on ink (the project name inside the command bar) and as the hover colour of underlines. It fails contrast as text on the ground.

### Tertiary
- **Logo Tan** (logo-tan) and **Logo Teal** (logo-teal): the brand triangle; teal is also the ORM (wave) fill. **Lithology Sand** (litho-sand with litho-sand-dot stipple), **Lithology Shale** (litho-shale), **Bedrock Slate** (litho-slate with litho-slate-line diagonals) are the frontend, packages and database fills.

### Neutral
- **Limestone Ground** (limestone-ground): the page field on every route, and the text colour on ink.
- **Limestone Sunk** (limestone-sunk): hover and pressed wells, the session-log sheet, inline-code tint.
- **Shale Ink 2** (shale-ink-2): secondary reading copy and hints (7.2:1 on the ground).
- **Silt Muted** (silt-muted): tracked labels, captions, disabled chip text (5.4:1).
- **Soft Rule** (rule-soft): dashed dividers and disabled chip borders; never text.
- **On-Ink Muted** (on-ink-muted): flag lines and notes inside the command bar (7.2:1 on ink).
- **Rust** (rust) and **Error** (error): the only coloured text on the ground; error marks invalid input.

### Named Rules
**The Core Owns the Colour Rule.** Tan, orange, teal, sand, shale and slate appear inside the core column, its legend swatches, the template strips and the logo. UI chrome is ink on limestone.

**The Orange-On-Ink Rule.** Orange text sits only on the ink command bar (5.9:1). On the ground, orange is a fill or an underline hover, never text.

## Typography

**Display Font:** Barlow Condensed 600/700 (with Arial Narrow)
**Body Font:** Source Serif 4, variable 400–600 and italic (with Georgia)
**Label/Mono Font:** JetBrains Mono, variable 400–700 (with ui-monospace, Menlo)

**Character:** A tall, tight condensed grotesque for headings and navigation, like the stamped headers of a field log, over a calm book serif for reading. Monospace carries everything a terminal or a file system would print.

All three load through `next/font/google` (self-hosted, fallback metrics adjusted, no layout shift).

### Hierarchy
- **Display** (700, 44px to 68px clamp, 0.98): the h1 on home and the closing tagline; three short lines on the home hero.
- **Page Title** (700, 2.25rem, 0.98; **Page Title Wide** 3rem from 1100px): the h1 of builder, templates and docs, a fixed size in place of the display clamp.
- **Headline** (700, 32px to 44px clamp, 1): section h2s in the left column of each split section.
- **Title** (700, 1.5rem, 1.1): h3s such as template card titles, and the section h2s of the docs reading column.
- **Brand** (700 condensed, 1.375rem, 1): the create-fs-app wordmark beside the logo in the nav and the footer.
- **Lede** (400, 18px to 20px clamp, 1.45): the one serif paragraph under a heading.
- **Body** (400, 1.0625rem, 1.55): reading copy; reading columns cap at 68ch.
- **Command** (600 mono, up to 2.375rem, 1.1): the base command on the home command bar; other command blocks use the code size.
- **Code** (500 mono, 0.875rem, 1.5): commands, paths, layer meta, template keys, log-header values (tabular numerals).
- **Code Compact** (500 mono, 12px, 1.5): code on phones: the home session sheet, the home command bar's flag lines and docs code blocks.
- **Field** (mono, 1rem): the project-name input text (600), and the layer-path headings of the home legend on phones (700).
- **Label** (700 mono, 0.6875rem, 0.14em tracking, uppercase): chip-row legends, footer group names.
- **Micro** (mono, 10px): log-header field names (in the tracked uppercase label style), and the depth-scale numbers of the compact core and of the hero core on phones.
- **Nav** (600 condensed, 1.0625rem, 0.08em tracking, uppercase): the main navigation.

### Named Rules
**The Mono Is Data Rule.** Monospace is for code, paths, package names, versions, ports and log-header fields. Prose links and footer lists use the serif.

**The Plain Words Rule.** Labels are developer words: "Template", "Layers", "Node", "PM", "Docker". Geology appears only in the drawing.

## Layout

One page width (1440px max) with a responsive gutter (20px to 64px). From 1100px up, the home hero, every home section, and the builder split into two columns at 4fr / 5fr divided by a full-height 1.5px ink rule that runs down the page. Below 1100px the right column stacks under a top rule.

The home first viewport: left column holds the template-count cell, the three-line display h1, one serif lede, the ink command bar and the chip rows; right column holds the log header over the depth scale and the hero core (520px to 640px tall). The command bar is the one off-grid element: it sizes to its base command and crosses the column rule over the depth scale and the core edge.

Spacing runs on a 4px base (4, 8, 12, 16, 24, 32, 48, 64, 96). Sections take 64px to 96px of vertical space; groups inside them take 8px to 16px; headings get more space above than below. Docs uses a left sidebar (search plus section nav) beside a reading column; on phones the sidebar sits above the content.

### Named Rules
**The Column Rule Rule.** Two-column sections share one 4fr / 5fr grid so the ink rule between them lines up from the hero to the close.

**The Scale, Never Wrap Rule.** On phones the core column and depth scale shrink to fit; layers never wrap into a second column.

## Elevation & Depth

The system is flat. There are no shadows. Depth comes from the drawing itself (layers stacked in a column against a depth scale), from solid ink surfaces set against the limestone, and from the sunk limestone tint for wells and hover. Overlap is used once: the home command bar crosses the column rule above the core.

### Named Rules
**The Flat Paper Rule.** Surfaces are paper or ink. Separation is a 1.5px rule or a dashed soft rule, never a shadow or blur.

## Shapes

Square corners everywhere (0px): boxes, chips, inputs, buttons, the command bar. Borders are the 1.5px ink rule; dividers inside lists and between layer labels are 1.5px dashed soft rules; disabled chips and invalid inputs switch to a dashed border. The only non-rectangular forms are the brand triangle, the hatch motifs and the drawn arrow icon.

## Components

### Buttons (Copy)
- **Shape:** square, 1.5px border in the current foreground.
- **Default:** transparent fill, mono label text, uppercase, tracked, min width 7.5em, 10px 16px padding.
- **Hover / Copied:** fills with the foreground colour and the text flips to the background (ink on paper, paper on ink); the label reads "Copied" for 2s and a polite live region announces it. Failure reads "Select and copy".
- **On ink:** the same button with on-ink colours and a flipped focus ring. Disabled: 55% opacity, not-allowed cursor (builder, while the project name is invalid).

### Chips
- **Style:** native radios or checkboxes laid over square bordered chips in mono 600; 34px minimum height.
- **State:** selected is solid ink with limestone text; unselected is an ink outline; hover is the sunk tint; disabled (no template for that combination) is a dashed soft border with muted text, skipped by arrow keys. Focus draws the 2px ink ring with 3px offset. Checkbox chips show a small square box that fills when on.
- A one-line hint under each narrowable row names what fits, in the CLI's words ("Vue works with Express.").

### Command Bar
- **Style:** solid shale ink, square, on-ink text. Line one is the base command with the project name in orange; flag lines follow in on-ink-muted. Wrapping happens only between words and flag pairs. Copy copies one line.

### Log Header
- **Style:** a bordered mono definition list of cells split by ink rules: tracked label above, value below (tabular). The first cell (template key, a link to its card) takes spare width and gets its own row under 560px. Used above every core column (home hero, builder, each template card) and on docs.

### Core Column (signature)
- **Style:** a depth scale (major and minor ticks with numbers) beside a column of five layer bands filled with the shared SVG hatch patterns, each band edged in ink. Beside each band: the path in mono (22px hero, 14px compact), then name, version, notes and port. Packages and ORM bands are thin, app bands thick (weights 5 / 2 / 5 / 2 / 4).
- **Motion:** changing a chip re-drills the core: the old layers lift out of the clipped column (240ms) and the new core drops in (620ms, ease-out, 170ms delay). Under reduced motion the swap is instant. A visually hidden status announces the new template.

### Inputs / Fields
- **Style:** square 1.5px ink border on the limestone ground, mono 600 text, 40px minimum height, orange caret.
- **Focus:** the 2px ink ring. **Error:** dashed error-red border plus an error line in error colour that names the rule; Copy is disabled until it passes.

### Navigation
- **Style:** condensed uppercase links in a top bar closed by a 1.5px rule; GitHub is boxed. Hover and the current page underline with a 1.5px rule (orange on hover). On phones the brand takes its own row and the links spread across the next.

## Do's and Don'ts

### Do:
- **Do** draw every layer from the registry with its real path, version and port in text beside the hatch.
- **Do** use the shared hatch patterns (stipple frontend, dash packages, brick backend, wave ORM, diagonal slate database) through the one HatchDefs set.
- **Do** keep corners square and borders at 1.5px ink; use the dashed soft rule for dividers and disabled states.
- **Do** keep orange text on ink only.
- **Do** use the drawn arrow icon (the `--icon-arrow` mask) where a link needs an arrow.
- **Do** keep the re-drill as the page's one motion and honour reduced motion.

### Don't:
- **Don't** use geology words in copy or labels ("borehole", "core sample"); say Template, Layers, file paths and package names.
- **Don't** show a dark terminal box with a typing animation, or a grid of icon feature cards.
- **Don't** add shadows, rounded corners, gradients or blur.
- **Don't** set prose or link lists in monospace.
- **Don't** add tracked labels above headings as kickers.
- **Don't** offer a stack the registry has no template for; show it disabled instead of hiding it.
