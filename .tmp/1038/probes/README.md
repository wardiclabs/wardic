# PROTOTYPE, throwaway: Effect UI probes for Wardic's binding (#1038, slice 0)

Pinned to `Effect-TS/ui@9a74c82` (pkg.pr.new snapshot; its `src/` matches the commit's apart
from the publish step's formatting), `effect@4.1.6`. What was read from the source, with
citations: `source-facts.md`. To read the source, clone `Effect-TS/ui` at `9a74c82`. After
`npm install`, the snapshot's `src/` is also under `node_modules/@effect/ui/src/`.
Effect UI's own guide: `node_modules/@effect/ui/AGENTS.md`, examples in `node_modules/@effect/ui/ai-docs/src/10_ui/`.

## Running

- **A browser probe** is a directory with `page.ts` (and optionally `drive.mjs`, exporting
  `async drive(page)` for Playwright interactions). `node run.mjs <dir> [--production] [--timeout ms]`
  bundles it with `bun build`, opens it in Chromium, waits for `window.__done === true`, prints
  each entry of `window.__log`, and writes `<dir>/result.json`.
- **A Node probe** is a `main.ts` run with `bun <dir>/main.ts`.
- **Types:** `/home/bench/dev/wardic/node_modules/.bin/tsc -p <dir>/tsconfig.json`, where the
  probe's tsconfig extends `../tsconfig.json` (strict, `exactOptionalPropertyTypes`) with its own
  `include`.

## Verdicts (2026-12-03): each probe's `FINDINGS.md` has the evidence

| probe | question | verdict |
|---|---|---|
| P1a | does a Model change (from a click, a Command or a Subscription) reach the mount's `changes` before the next rAF, with the DOM already patched? | yes |
| P1b | does a change made in `onAnimationFrame` reach a rAF loop registered *before* Effect UI's in the same frame? | no: one frame later (a loop registered after it sees the change in the same frame) |
| P1c | does a mount start before the first paint? | yes. Read `changes` in the mount's body: a forked reader gets its first value after the first frame |
| P2a | do two headless parts' mounts on one element both run? | yes: innermost first, on the same node, and ended in the same order |
| P2b | does a ward part run beside the consumer's own `onMount`? | yes, with the consumer's starting first |
| P2c | does a ward part work with ui-kit Dialog's popup, in both orders, with `holdExit`? | yes. The popup is held while `holdExit` is on, and released when it's off |
| P2d | what happens to `style` when two writers set it? | the last writer replaces the whole attribute, unless a part merges through `forward`. A mount's inline writes win per property until the mount removes them |
| P2e | can a ward's `subject` take a part that returns `undefined`? | only through `View.wrapPart` taking `undefined`, or a guard in the consumer. A plain `undefined` is a type error and throws |
| P3 | where can a ward measure, without the consumer's help, before the DOM patch? | partly. Its `parts` for a reorder or an insert, and the removed row's finalizer. Not a keyed Subscription, not `beforeCommit`. A consumer's Command and `$.viewTransition` both need the consumer. There's no public hook before the flush |
| P3 rerun (2026-12-04) | does P3 hold after Effect UI moved into `effect` (`effect/ui`)? | yes, point for point, on `effect@4.2.0` (`p3-effect-4.2.0`). On main at `fcf6af9`: `onPropsChange`'s `update` runs where `parts` does, with the same gap after a removal, and its Command starts after the patch (`p3-effect-main`). A host wrapping BrowserHost's, mounted with `Renderer.mount`, does see the old DOM on its first write of each flush and the new one at `commit`, but only the app can install it, it leaves the DOM path, and it can't hydrate (`p3-effect-main-host`). Each has its own `package.json`: `npm install` there first |
| P4b on main (2026-12-04) | does P4b hold on main, and does a body `<style nonce>` survive a nonce-based CSP and hydration? | still no `<style>` head entry, and head links now drop `nonce` and `onload` at run time (#11424). Under `style-src 'nonce-n0nce'` in Chromium, a body `<style nonce>` applies from the server HTML and hydration adopts it untouched; one without a nonce and a `data:` stylesheet link are blocked. Two headless components' head links are written once (`p4b-head-style-main`, its own `package.json`) |
| P4a | is the starting style in the server HTML? | yes, and no mount runs there |
| P4b | can `head` carry a `<style>`? | no. A `<link>` to a stylesheet and `h.el("style")` in the body both work |
| P4c | can one Model field stay out of the encoded state? | a codec that encodes to `null` does it. `Schema.declare` and `Redacted` drop the whole ward and everything under it |
| P4d | does hydration adopt the server's node, keeping the starting style? | yes |
| P5 | must a consumer's `Scene` acknowledge ward mounts? | no, and it can't assert on them. A `Play` sees them |
| P6 | does a Subscription carry a behaviour's `R`, live as long as the ward, and stay off the server? | yes, yes and yes. A headless ward can't take `Component.provide` |
| P7 | what does a ward cost at 1,000 rows? | 1.9 KB a row for single wards and 1.5 KB for a list, against Effect UI's mount alone at 1.1 KB. About 15 ms to mount 1,000. A list makes a consumer re-render about 30% cheaper |
| P8 | can a utility be a headless component built on a ward with `p.child` (#1038 Q31)? | yes: the ward's mount runs and ends under it; the parent's rune reaches `changes` before the next rAF; `...track` keeps the part types under strict settings, factory form included; the utility's own part composes on the ward's element; the server renders it with no mount. A ward's own message re-renders only its own row (about 0.1 ms against 1.9 ms through the consumer at 1,000 wards, indicative) |
| P9 | can core's `RefreshFrameSource` run over Effect UI's `AnimationFrames` with no regression against `DomClock` (#1038 Q40)? | yes, with the plain adapter, in Chromium, Firefox and WebKit: no task-started Cold start drawn later than dom's (0 of 600 per browser, plus press+moves), rules 1 and 2 and the flush gate hold, and 1,000 elements × 2 keys cost the same in Chromium (paired medians +0.4% to +1.7%, p25 below 1, 21 quiet runs). Its one deviation: an ask from an earlier rAF chain in the same frame runs a frame early (rule 3 across chains). The first report's fix, a `document.timeline.currentTime` stamp, is withdrawn: it drew 173 of 600 starts late in Chromium and 296 of 600 in Firefox. A stamp plus a `window.event` check (`eui-ev`) matches dom everywhere, but isn't checked through Effect UI's own dispatch. **Decided:** DomClock in the browser, the plain adapter only as a test layer (`WardicHtml.layerTest`) |

## P0 (smoke): done

A headless `Ward` whose part carries a stream mount, on the consumer's own `h.div`.
`node run.mjs p0-smoke`:

- The mount starts in the first commit, node connected, args `a`.
- **A click's Model change reaches the mount before the next frame, in the click's task:**
  click 318.4 → consumer `update` 318.5 → ward `parts` 319.0 → mount `changes` gets `b` 319.3 →
  MutationObserver sees `b` 319.4 → next rAF 330.5.
- On removal, the mount's Scope closes with its node still connected (550.8), then the node goes.
- **Types:** a part for any element (`p.part((b) => …)`) types its node as `unknown`, so a mount
  annotated `(node: HTMLElement)` is refused (TS2769); `(node: unknown)` narrowed at run time passes.
