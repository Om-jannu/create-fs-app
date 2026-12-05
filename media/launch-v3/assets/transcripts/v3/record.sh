#!/bin/zsh
# Records the v3 terminal transcripts the launch films read from.
# Every run uses the PUBLISHED CLI (npx create-fs-app@latest, 3.0.0 at recording
# time) in a temp dir outside the repo, with a temp HOME. Nothing is written
# into the repository except the transcript files next to this script.
#
#   zsh media/launch-v3/assets/transcripts/v3/record.sh
#
# Plain: NO_COLOR=1, stdin /dev/null (no colours, no spinner, no prompts).
# Colour: a pty via script(1) with COLORTERM=truecolor, sized 100x40.
# Wizard: expect (wizard.exp) in a pty, answering each prompt with Enter and
# then "Create project", so the wizard's own success screen is recorded too.
set -u
OUT=${0:A:h}
WORK=$(mktemp -d /tmp/cfa-v3-rec.XXXX)
export npm_config_cache=$HOME/.npm
export HOME=$WORK/home
mkdir -p "$HOME"
CFA=(npx -y create-fs-app@latest)

# Warm the npx cache with the latest published version once.
NO_COLOR=1 npx -y --prefer-online create-fs-app@latest --version > "$OUT/version.plain.txt" 2>/dev/null

color() {
  local file=$1; shift
  COLORTERM=truecolor script -q "$OUT/$file.color.txt" sh -c 'stty cols 100 rows 40 2>/dev/null; exec "$@"' sh "$@" < /dev/null > /dev/null
  local code=$?
  perl -pi -e 's/^\^D\x08\x08// if $. == 1' "$OUT/$file.color.txt"
  echo "$file.color exit=$code"
}
plain() { local file=$1; shift; NO_COLOR=1 "$@" < /dev/null > "$OUT/$file.plain.txt" 2>&1; echo "$file.plain exit=$?"; }

for mode in color plain; do
  mkdir -p "$WORK/$mode" && cd "$WORK/$mode"
  $mode list "${CFA[@]}" list
  $mode info "${CFA[@]}" info turborepo-nextjs-nestjs-postgresql-prisma
  $mode dry-run "${CFA[@]}" my-app --frontend next.js --backend nest.js --database postgresql --dry-run
  $mode error "${CFA[@]}" my-app --frontend vue --backend hono
  $mode success "${CFA[@]}" my-app --frontend next.js --backend nest.js --database postgresql --no-git
  test -f "$WORK/$mode/my-app/apps/backend/package.json" && echo "success.$mode scaffolded"
  rm -rf "$WORK/$mode/my-app"
done

# Wizard (pty), plain and colour. Each run gets a fresh HOME, so the template
# is downloaded as on a first run (no "Template from cache" line).
for mode in plain color; do
  mkdir -p "$WORK/wiz-$mode" "$WORK/home-wiz-$mode"
  export HOME=$WORK/home-wiz-$mode
  if [[ $mode == plain ]]; then
    NO_COLOR=1 expect "$OUT/wizard.exp" "$WORK/wiz-$mode" "$OUT/wizard.$mode.txt"
  else
    COLORTERM=truecolor expect "$OUT/wizard.exp" "$WORK/wiz-$mode" "$OUT/wizard.$mode.txt"
  fi
  test -f "$WORK/wiz-$mode/my-app/apps/backend/package.json" && echo "wizard.$mode scaffolded"
done

# The generated file tree of the wizard project (real paths for the films)
(cd "$WORK/wiz-plain/my-app" && find . -path ./.git -prune -o -type f -print | sed 's|^\./||' | LC_ALL=C sort) > "$OUT/tree.txt"

# Strip the npm notice lines npx prints into the transcripts.
for f in "$OUT"/*.txt; do perl -ni -e 'print unless /npm.*notice/' "$f"; done

cd /tmp
rm -rf "$WORK"
