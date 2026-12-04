# P3 on effect main (fcf6af9), with `onPropsChange` (2026-12-04)

PROTOTYPE, throwaway. `../p3-effect-4.2.0`'s page on `Effect-TS/effect` main at `fcf6af9`
(pkg.pr.new), which adds `onPropsChange` to `make` (Effect-TS/effect#11499). The ward's
`onPropsChange` sends `Moved` (its props carry its index), whose `update` logs `props-update` with the
row's own top and the list, and issues `PropsMeasure` (`pcmd-start`, `pcmd-after-yield`).

Run: `npm install` here, then `node ../run.mjs p3-effect-main` from `..`. The log is `result.json`.

**Every other point is as on 4.2.0.** `onPropsChange`:

- **Its `update` runs where `parts` does,** inside the parent's patch, just before that row's `parts`.
  For rotate, reverse and insert it sees the old DOM. For remove c, b, a and e see
  `d@0 b@40 a@80 e@120`, already patched.
- **Its Command starts after the patch:** `pcmd-start` logs the new DOM in every case, after the
  `beforeCommit` mounts.
- **A row whose props are equal gets no message** (`make`'s docs: "Equal props and mounting send
  nothing"). In reverse, b keeps index 2 and gets none. A row with no index in its props gets none when
  a row is inserted above it, though it moves.
