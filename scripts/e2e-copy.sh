#!/usr/bin/env bash
# Runs the e2e suite from a throwaway copy of the project, so it works while a
# dev server is already running in this folder (Next.js allows one per folder).
# The copy starts its own mock-mode server (empty API key) and removes itself.
set -eu
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$(mktemp -d "${TMPDIR:-/tmp}/verbatim-e2e.XXXXXX")"
trap 'rm -rf "$DEST"' EXIT
rsync -a --exclude .git --exclude .next --exclude node_modules --exclude test-results --exclude docs/screenshots "$SRC/" "$DEST/"
# APFS clone: instant and takes no extra disk until files change. A symlink would put
# node_modules outside the project root, which Turbopack does not accept.
cp -cR "$SRC/node_modules" "$DEST/node_modules"
cd "$DEST"
npx playwright test "$@"
