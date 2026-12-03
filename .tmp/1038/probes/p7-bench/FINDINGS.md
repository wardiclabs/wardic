# P7: what a ward costs as a headless component, at 1,000 rows (Effect UI 9a74c82, effect 4.1.6)

PROTOTYPE, throwaway (#1038 slice 0).

**Rerun:** `BENCH_N=1000 BENCH_RUNS=7 node run.mjs p7-bench --production --timeout 840000`. Results are in `bench.json`.

**Conditions:** 2026-12-03, on the bench host with `wardic-quiet` passing (0.3% busy). Production build (`bun build --production`). Chromium 1217, headless. Seven runs, with the cells interleaved and a fresh page for each.

## The cells

| cell | what's mounted |
|---|---|
| plain | 1,000 `h.li` rows, no ward (the baseline) |
| mount | 1,000 `h.li` rows, each with the same mount as a ward's part, and no headless component |
| single | 1,000 single wards: 1,000 headless instances, each `Ward(h, { key, view: (w) => w.subject(h.li) })` |
| list | one headless list ward, whose 1,000 rows are its parts: `list.row(h.li, id)` |

**The mount is shaped like Wardic's:** it registers its node in a Map and ends with `Component.noop`, and its finalizer removes the node. No fiber stays parked.

**What's measured:**
- **mount:** from the launch to the later of two moments, all 1,000 `li`s in the DOM (seen by a MutationObserver) and all 1,000 mounts registered;
- **heap:** `Runtime.getHeapUsage().usedSize` after mounting, minus the same reading before, each after two forced GCs. This is the JS heap only, not the DOM;
- **re-render:** one consumer re-render that changes nothing the wards read, timed from the click to a `setTimeout(0)` that runs after Effect UI's microtask flush. The median of 10.

## Results (medians of 7, with the range across runs)

| cell | mount (ms) | heap (KB) | re-render (ms) |
|---|---|---|---|
| plain | 4.8 (4.6–7.8) | 536.4 | 0.5 (0.4–0.5) |
| mount | 11.1 (10.9–14.1) | 1,607.9 | 0.7 (0.6–0.7) |
| single | 14.8 (14.6–18.5) | 2,421.5 (2,421.2–2,424.4) | 2.1 (2.0–2.2) |
| list | 15.5 (12.5–15.7) | 2,074.1 | 1.5 (1.5–1.5) |

**Per row, over plain:**

| cell | mount (µs/row) | heap (KB/row) |
|---|---|---|
| mount | 6.3 | 1.07 |
| single | 10.0 | 1.89 |
| list | 10.7 | 1.54 |

## Verdict

- **A headless ward is affordable at 1,000 rows.** It costs under 2 KB of JS heap per row and about 15 ms to mount 1,000. **Effect UI's own mount accounts for more than half of that:** 1.07 KB and 6.3 µs per row, with no headless component at all.
- **On top of its mount,** a single ward's headless instance adds about 0.8 KB per row, and the list's parts about 0.5 KB.
- **One `Ward.list` against 1,000 single wards:**
  - about 19% less heap per row (1.54 KB against 1.89 KB);
  - a consumer re-render about 30% cheaper (1.5 ms against 2.1 ms at 1,000 rows), since every headless child's closure re-runs when its consumer renders;
  - **no faster to mount:** the ranges overlap.

## Caveats

- **The mount here only registers its node.** Wardic's own per-element work (the spine, its recognizers) comes on top, the same in every cell.
- **Chromium only, and the JS heap only:** DOM nodes aren't counted.
- **1,000 rows only.** Other sizes weren't run.
