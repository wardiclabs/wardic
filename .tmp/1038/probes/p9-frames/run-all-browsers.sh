#!/usr/bin/env bash
# PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up): every browser, one after another, from .tmp/1038/probes:
#   bash p9-frames/run-all-browsers.sh
# For each of chromium, firefox and webkit: mode=check in development and production, then mode=starts in
# production (200 clicks, 60 moves, 40 press+clicks; warm and idle; five cells). WebKit runs with the flake's
# mesa as its EGL vendor, in software (`nix build --inputs-from <worktree> nixpkgs#mesa`).
set -u
cd "$(dirname "$0")/.."
MESA=$(nix build --no-link --print-out-paths --inputs-from ../../.. nixpkgs#mesa)
for b in chromium firefox webkit; do
  if [ "$b" = webkit ]; then
    export __EGL_VENDOR_LIBRARY_FILENAMES=$MESA/share/glvnd/egl_vendor.d/50_mesa.json LIBGL_ALWAYS_SOFTWARE=1
  fi
  timeout 1200 node p9-frames/run-browsers.mjs "$b" --check > "p9-frames/output-browsers-$b-check-dev.txt" 2>&1
  node p9-frames/report.mjs "checks-$b.json" > "p9-frames/report-check-$b.txt" 2>&1
  timeout 1200 node p9-frames/run-browsers.mjs "$b" --production --check > "p9-frames/output-browsers-$b-check-production.txt" 2>&1
  node p9-frames/report.mjs "checks-$b-production.json" > "p9-frames/report-check-$b-production.txt" 2>&1
  timeout 3600 node p9-frames/run-browsers.mjs "$b" --production --no-build --starts --n 200 --moves 60 --press 40 > "p9-frames/output-browsers-$b-starts-production.txt" 2>&1
  echo "$b done: $(date +%T)"
done
