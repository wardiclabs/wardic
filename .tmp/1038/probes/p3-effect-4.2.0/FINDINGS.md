# P3 on effect@4.2.0: measuring before the flush (2026-12-04)

PROTOTYPE, throwaway. P3 (`../p3-measure-before-flush`) ran on `Effect-TS/ui@9a74c82`, before Effect UI
moved into the Effect monorepo. This is the same page on the published `effect@4.2.0`, whose
`effect/ui` is Effect UI after the move. Only the imports change (`@effect/ui` → `effect/ui`).

Run: `npm install` here, then `node ../run.mjs p3-effect-4.2.0` from `..`. The log is `result.json`.

**Same as P3, point for point:**

| point | sees the DOM before the flush patches it? |
|---|---|
| `cap-click` / `cap-keydown` (capture listener) | yes |
| `update` (the consumer's), `log-Update` (MessageLog) | yes |
| `cmd-start` (the consumer's Command, before its first yield) | yes |
| `slow-update`, the first `slow-view` (slowPhases, budget 0) | yes, but only for a phase over its budget |
| `parts` (the ward's) | for rotate, reverse and insert, yes. For remove c, the rows after c are already patched: `d@0 b@40 a@80 e@120` while `parts` runs for b, a and e |
| `track-end` (the removed row's mount finalizer) | yes, for that row only |
| `early-changes` (a `beforeCommit: true` mount) | no: the DOM is new |
| `track-changes`, `cmd-after-yield` | no |
| `sub-final` / `sub-build` (a Subscription keyed on `[id, index]`) | no: after the flush and the next frame |
