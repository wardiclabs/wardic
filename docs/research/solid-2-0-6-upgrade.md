# Solid `2.0.1` → `2.0.6`: what changed for Wardic

> **Read at:** 2026-12-22 (UTC), on `fix/1163-solid-2-0-6` (installed: `solid-js`, `@solidjs/web`,
> `@solidjs/signals` and `@solidjs/diagnostics` 2.0.6, `@solidjs/babel-plugin` and `@solidjs/compiler` 2.0.5,
> `@solidjs/router` 2.0.1, `@solidjs/vite-plugin` 3.0.1). **Sources, in order of trust:**
> - The binding's suites on 2.0.6 (#320's diagnostics gate on), and on `@solidjs/signals` 2.0.1 to 2.0.6
>   each under `solid-js` 2.0.6: npm-packed copies (into an empty scratch directory) the store's links were
>   pointed at, one version a run.
> - Two dev builds of signals 2.0.6 changed for a run each: one letting a cleanup's write through, one
>   logging where each came from.
> - The GitHub releases of every Solid package from 2.0.2 to 2.0.6 (2026-11-19 to 2026-12-20), and the
>   installed copies' types and `dist`, diffed against 2.0.1's.
>
> Solid paths are the installed `dist/…` unless prefixed `wardic:`.

## Summary

| Change | Reached by | What Wardic does |
|---|---|---|
| **`from()` over a subscribe function** (signals 2.0.4, 21bfd2d) settles a value a microtask on, and merges those told before then into the latest | `when(name)` (wardic:`waiters.ts`, `whenOf`): WN3 lost the second of two moves; a scene ward's landings, heard through an effect over `when("settled")` (wardic:`hooks/scene.ts`): HS2–HS4, HS7, HS8, HS10 took the enter's landing for the exit's | `when` gives `from()` an async iterable of its own, each event held until it's read (`heldInTurn`), which `from()` reads one at a time (`wrapIterable`, since 2.0.1); a scene's ward hears its landings as a page's does, in the landing's own flush (`hearingLandings`, `Lifecycle.landingsHeardBy`) |
| **A cleanup's write is owned again** (signals 2.0.5, a3df43a): decided by the scope the cleanup belongs to, not by where teardown runs it | 55 of the page's 57 failures: a presence handle's `exiting`, written as `<AnimatePresence>` is torn down mid-exit (71 writes), and `followAtom`'s value, written as a `read(key)` Atom's ward is torn down (12) | Both signals `ownedWrite` (wardic:`presence-handle.ts`, `bridge.tsx`), on `solid-reactivity.ts`'s list of internal signals written in an owned scope |
| **A spread's effect is named** (2.0.6): by its tag and `.spread`, where it was `effect` | DG3 (`attribution.browser.test.tsx`), which counted `effect` | The test counts `li.spread`; the item's three re-runs are as they were |
| **`RUN_WITH_ANCESTOR_OWNER`** (signals 2.0.5, a50909b), a new dev diagnostic | No site: every `runWithOwner` in the binding targets `null`, makes only transparent nodes or signals, or targets a root that isn't an ancestor | — |
| Public API | `solid-js` adds `markRaw` and the type `NoFn`; `@solidjs/web`'s `render` mounts into a `ShadowRoot` too | — |

## Bisect

`@solidjs/signals` alone, under `solid-js` 2.0.6:

| signals | `scene-hooks.stage` (10) | `presence`, `presence-inert`, `live-values`, `reorder-batch`, `route-transitions` (169) |
|---|---|---|
| 2.0.1, 2.0.2, 2.0.3 | pass | pass |
| 2.0.4 | 6 fail | pass |
| 2.0.5, 2.0.6 | 6 fail | 28 fail |

With signals 2.0.6's cleanup writes let through, Solid 2's browser project failed 2 of 1,274: WN3 and DG3.

## Read, not reached by a failing test

From the release notes and the `dist` diff; none is tested here.
- **Lanes** (signals 2.0.6, 1b25ba4): installed at the first `latest()` or `isPending()`. Every ward's
  setup calls `latest`, so an app with a ward has them from its first ward. Not measured.
- **`<For>`** (solid-js 2.0.5, signals 2.0.6): builds its map at once, and a row a held update removes
  cleans up at the commit. The binding's source has no `<For>`; an app's ward in such a row is reached.
- **`refresh()` while its answer is out** (signals 2.0.4, 99db9bc): waits for it, then asks again once.
  Reached by an async target's `refresh`.
- **The compiler** (babel-plugin 2.0.2–2.0.5): the binding's and benches' compiled output is
  byte-identical to 2.0.1's; seven test files gain a skipped equal-value write where an attribute or class
  is a template's only dynamic part.
- **Router 2.0.1:** only `query`'s preloaded entry and `x-revalidate` changed; the tests' `createRouter`,
  `memoryHistory`, `useNavigate` and `useParams` didn't. The storefront's `query`s are reached.

## Size

`bun run size` builds both sides with the working tree's Solid, so its gate sees Wardic's own change only.
Solid's is `solid-next`'s code on 2.0.1 (#1153's run) against the same code on 2.0.6, gzip bytes:

| App | Solid 2.0.1 → 2.0.6 | Wardic's fix |
|---|---|---|
| `s2-reorder` | +596 | +138 |
| `s2-hover` | +513 | +130 |
| `s2-slim` | +437 | +115 |
| `t2-features` | +353 | +164 |
| `h2-ward` | +268 | +116 |
| `s2-batch` | +201 | +134 |
| `t2-three` | +155 | 0 |
| `s2-reorder-batch` | +89 | +129 |

Every Solid 2 app grows by Solid 89 to 596 B and by Wardic's fix 91 to 164 B, `when`'s queue most of it
(the first cut, which kept a failure and an end of its own, was 148 to 257). Solid 1's and Foldkit's apps
don't change. The sixteen budgets Solid's growth takes past are raised to their sizes (#1163's Q7).

## Checked

All on 2026-12-22, the branch at its last code commit:
- **Typecheck** (`bun run typecheck`) and **lint**: clean, the same 21 warnings as before.
- **The tests that failed on 2.0.6**, 20 runs each: HS2, WN3, DG3, PX5; their files 10 runs each:
  `scene-hooks.stage`, `when`, `attribution`, `presence-handle`, `live-values`.
- **Node tier** (`bun run test`): 2,937 tests. **Browser tier** (`bun run test:browser`): Solid 2's 1,274,
  Solid 1's 1,333, the hydrate tiers' 287, the rest 922.
- **The size gate:** every app within +1% of its base and within its budget, sixteen raised.
- **`solid2-start`'s production build**, and **the Solid 2 storefront's production smoke**: 99 of 99 routes.

## Not checked

- Lanes' cost (above), and the benches (`bench:solid`, `bench:core`).
- WebKit and Firefox.
- Solid 1's binding and storefront, whose dependencies didn't change.
