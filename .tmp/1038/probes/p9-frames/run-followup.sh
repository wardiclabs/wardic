#!/usr/bin/env bash
# PROTOTYPE, throwaway (#1038 slice 0, P9 follow-up 2): from .tmp/1038/probes, `bash p9-frames/run-followup.sh`.
# Chromium's pressmove (its first run never ran: a Bun segfault in the build), pressmove for eui-ev in Firefox
# and WebKit, eui-ev's starts beside dom's in all three, and eui-ev's checks. Every run --tag'd, so the
# matrix files stay as they are.
set -u
cd "$(dirname "$0")/.."
MESA=$(nix build --no-link --print-out-paths --inputs-from ../../.. nixpkgs#mesa)
run() {
  local b=$1; shift
  if [ "$b" = webkit ]; then
    __EGL_VENDOR_LIBRARY_FILENAMES=$MESA/share/glvnd/egl_vendor.d/50_mesa.json LIBGL_ALWAYS_SOFTWARE=1 timeout 2400 node p9-frames/run-browsers.mjs "$b" "$@"
  else
    timeout 2400 node p9-frames/run-browsers.mjs "$b" "$@"
  fi
}
run chromium --production --starts --triggers pressmove --press 80 --cells dom,eui,eui-tl,eui-tl2,eui-tl3,eui-ev --tag pressmove > p9-frames/output-followup-chromium-pressmove.txt 2>&1
for b in firefox webkit; do
  run "$b" --production --starts --triggers pressmove --press 80 --cells dom,eui,eui-ev --tag pressmove-ev > "p9-frames/output-followup-$b-pressmove-ev.txt" 2>&1
done
for b in chromium firefox webkit; do
  run "$b" --production --starts --triggers click,move,pressclick --n 100 --moves 60 --press 40 --cells dom,eui-ev --tag ev > "p9-frames/output-followup-$b-starts-ev.txt" 2>&1
  run "$b" --production --check --cells dom,eui-ev --tag ev > "p9-frames/output-followup-$b-check-ev.txt" 2>&1
  echo "$b done $(date +%T)"
done
