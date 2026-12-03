# P8: a utility built on a ward with `p.child` (Effect UI 9a74c82, effect 4.1.6)

PROTOTYPE, throwaway (#1038 slice 0). Chromium for the page, Bun for the server render. Citations are relative to `node_modules/@effect/ui/src/`.

**Rerun** (from `.tmp/1038/probes`):
- `node run.mjs p8-child`: Q1, Q2, Q4 and Q5's counters (dev build). Output: `output-browser.txt`, `result.json`.
- `P8_BENCH=1 BENCH_N=1000 BENCH_RUNS=7 node run.mjs p8-child --production --timeout 540000`: the same, then Q5's timing. Output: `output-bench.txt`, `bench.json`.
- `bun p8-child/main.ts`: Q6. Output: `server-stdout.txt`.
- Types:
  - `tsc -p p8-child/tsconfig.json` is clean.
  - `tsc -p p8-child/neg/tsconfig.json` gives the 6 intended errors, each marked `// ERR n`. Output: `output-tsc.txt`.

**Files:**
- `components.ts` (isomorphic) holds:
  - `Rune`, `WardMount`, `makeWard` and `makeWardWith`, `makeCarousel`;
  - `Carousel = makeCarousel("Carousel", { animate: { opacity: 1 } })` and `Card = makeWard("Card")`;
  - the consumer `App`.

  Every view function bumps a counter and logs.
- `page.ts` runs the App with no hash, or the bench with `#bench-own` or `#bench-consumer`. `drive.mjs` drives both.
- `main.ts` is the server render. `types.ts` and `neg/types.ts` hold the type checks.

**Setup:**
- **The ward,** `makeWard(name, ...runes)`, is a headless component:
  - **props:** the rune Schema, `{ animate?: { x?: string, opacity?: number } }`, with `optionalKey` fields;
  - **Model:** `{ hovering }`;
  - **messages:** `Hovered` and `Left`.

  Its `subject` part (any element):
  - writes the merged rune as `style` (`transform:translateX(x);opacity:o`), plus `data-ward`;
  - sends `Hovered`/`Left` on pointerenter/pointerleave;
  - carries `WardMount`, which logs its node and args and reads `changes` in its body.
- **The carousel** uses the design's factory form exactly: `makeCarousel(name, ...runes)` with `const Track = makeWard(name, ...runes)`. Its Model is `{ index }`, its messages `Next`/`Prev`, and its `parts` returns `p.child(Track, { props: { animate: { x: `${-index * 100}%` } }, parts: (track) => ({ ...track, index, subject, next, prev }) })`:
  - `next` and `prev` are `p.part("button", …)`;
  - `subject` is `View.wrapPart(track.subject, (b) => track.subject(keys(b)))`;
  - `keys` is the carousel's own part: `tabindex="0"`, `data-carousel`, keydown ←/→ → Prev/Next, and a mount of its own, `CarouselKeys`.
- **The consumer** renders:
  - `carousel.prev(h.button)`, `carousel.next(h.button)` and `h.span#index`;
  - `carousel.subject(h.div.id("track")).attr("data-hovering", …).children(3 slides)`;
  - beside it, a single `Card` ward: `card.subject(h.div.id("card"))`.
- **The ward takes the carousel's name,** as in the design's `makeWard(name, ...runes)`. The log's ward "Carousel" is the instance at `/App/Carousel[]/Carousel[]`. The shared name caused no error, with the dev build's path checks on.
- **Logs:**
  - `input`: a capture listener on `document`, which runs before Effect UI's capture on `#app`;
  - `raf`: a loop registered first, logging the two frames after each input;
  - `mutation`: a MutationObserver on `#app`.

## Q1. Under `p.child`, does the ward's mount start, and end when the carousel is removed? Yes

**Start,** in the first commit, with the node connected and the first args:
```
64.6 carousel-parts index 0 / 64.8 ward-parts rune {opacity:1,x:"0%"} / 64.8 carousel-child-parts / 64.9 consumer-view
65.8 mount-start CarouselKeys id=track connected=true
66.0 mount-start WardMount   id=track connected=true style="transform:translateX(0%);opacity:1"
66.2 changes n=0 rune {opacity:1,x:"0%"} domIndex "0"
66.5 mutation childList
```
**Removal** (App's `ClickedRemove` drops the Carousel):
```
2131.7 input click remove / 2131.8 update App / 2131.8 app-view shown=false
2132.6 mount-end CarouselKeys connected=true
2132.8 mount-end WardMount   connected=true
2132.9 mutation childList (track gone)
```
- **The ward is an ordinary child instance of the carousel:**
  - `p.child` builds a Child record that the carousel owns (`internal/child.ts:89-106`).
  - The carousel's render returns that record in place of its parts (`Component.ts:2698-2722`; `child.expand` at `internal/child.ts:109-128`).
  - The ward's part attaches its mount the way any part does (`internal/partsRun.ts:52-70`).
- **Removal works as for any element:** the Scopes close with the node still connected, then the node goes (`internal/kernel.ts:1145-1149`, `internal/mountRun.ts:130-139`).

## Q2. Does the new rune from Next reach the ward's `changes` before the next rAF, with the DOM patched? Yes

A click on the carousel's `next` part:
```
1481.7 input click next
1481.7 update Carousel Next
1481.7 carousel-parts index 1
1481.8 ward-parts rune {opacity:1,x:"-100%"}
1481.8 carousel-child-parts index 1
1481.8 consumer-view index 1
1482.1 changes n=1 rune {x:"-100%"} domStyle "transform:translateX(-100%);opacity:1" domIndex "1"
1482.1 mutation characterData, attributes:style
1495.7 raf (frame time 1495.5)
```
- **Everything lands in the click's task,** 13.6 ms before the next frame.
- **The keyboard path is the same:** ArrowRight at 1690.2 → `changes` n=2 at 1690.5 → raf at 1695.7. ArrowLeft too.
- **The order:**
  1. carousel `update`
  2. the carousel's `parts`
  3. the ward's `parts`
  4. the carousel's `parts: (track) => …`
  5. the consumer's closure
  6. the DOM patch
  7. `changes`
  8. MutationObserver
  9. rAF

  That's P0's order, with two parts functions between `update` and the consumer's closure.
- **`changes` publishes only when the args differ** by the args Schema's equivalence (`internal/mountRun.ts:121-129`, `Mount.ts:402-405`).
  - Hovered, Left and ClickedTick each re-rendered the ward with a new rune object.
  - None of them published a `changes` value.

## Q3. Types: does `...track` keep the ward's part types, and does the factory form typecheck? Yes. No errors, and no fix needed

`tsc -p p8-child/tsconfig.json` is clean under the probes' strict settings (`strict`, `exactOptionalPropertyTypes`).

**What `types.ts` asserts:**
- **The parts aren't `any`.** `Component.Headless.Parts<typeof Carousel>`'s keys are exactly `hovering | subject | index | next | prev`, with `index: number` and `hovering: boolean`.
- **`next`** is `View.Part<"button", [], never>`.
- **The literal shape works.** `makeLiteralCarousel` returns `{ ...track, index, next, prev }`, with no wrapper, from inside a `(name, ...runes)` factory. Its `subject` is exactly the ward's `subject` type.
- **The factory form gives the same parts.** `makeCarousel("Made", rune, rune)` has the parts of the module-level Carousel, and `makeCarousel("FromList", ...runes)` compiles with a `ReadonlyArray<Rune>`.
- **The consumer gets its own builder back.** Both of these compile:
  - `carousel.subject(h.div.id("track")).style({…}).children(…)`;
  - `carousel.subject(h.ul).children(h.li…)`.

**The part carries `Scope`.** The ward's `subject` is `View.Part<string, [], Scope>`, not `never`:
- The `Scope` comes from the mount body's `Effect.addFinalizer`.
- An assertion against `Part<string, [], never>` fails.
- The component's requirements are still `never` (asserted): `make` drops `Command.FrameworkService`, which includes `Scope` (`Component.ts:3180-3201`, `Command.ts:349-352`).

**Why the types hold:**
- `p.child` infers `Out` from what `options.parts` returns, and the component's parts are `Composed.Parts<Out>` (`Component.ts:2110-2126`, `3180-3183`). The spread is plain object typing.
- `View.wrapPart` keeps the part's `~R` on the wrapper (`View.ts:1207-1210`). The wrapper's type is `(<B extends View.PartTarget<string>>(b: B) => ReturnType<B["attr"]>) & Pick<Part<string, [], Scope>, "~R">`. The consumer calls it the same way, and no cast was needed.

**Strictness checks** (`neg/types.ts`, the 6 intended errors):
1. `carousel.next(h.div)` gives TS2345: `"div"` isn't `"button"`.
2. `carousel.nope` gives TS2339, and the message lists the parts' real types.
3. `carousel.subject(h.div)("x")` gives TS2349: a part returns the chain type.
4. `props: { count: "3" }` gives TS2322.
5. `animate: { x: cond ? undefined : "-100%" }` gives TS2375 under `exactOptionalPropertyTypes`, because the rune's fields are `optionalKey`. A rune built conditionally must leave the key out, or the Schema must use `optional`.
6. `p.child(Track, { view })` gives TS2322: `view?: never`.

## Q4. Can the carousel add its own part to the ward's element, and do both run? Yes

- **Both owners' attributes are on `#track`:**
  - `tabindex="0" data-carousel="Carousel"` (the carousel's `keys`);
  - `style="transform:translateX(0%);opacity:1" data-ward="Carousel"` (the ward's `subject`).
- **Both mounts got `#track`:** the snapshots have `wardNodeIsTrack:true, keysNodeIsTrack:true`.
- **The carousel's mount started first and ended first** (Q1's lines), because `keys` is applied first, innermost. That's P2's order (`internal/partsRun.ts:52-70`; detaching goes in the same order).
- **Each owner's handler reaches its own `update`, on one element:**
  - pointerenter on `#track` → `update ward Carousel Hovered` (330.5), the ward's;
  - keydown ArrowRight on `#track` → `update Carousel Next` (1690.3), the carousel's.
- **Two ways to offer it:**
  - The carousel wraps the ward's part, as here, so the consumer applies one part.
  - Or it exposes `keys`, and the consumer composes the two.

  Both rest on P2's rule: one mount per owner, with each part's layer its own (`View.ts:1223-1296`).
- **A conflict on `style`** would follow P2d: the last writer replaces the attribute. Here the two parts write different attributes.

## Q5. Re-render scope, and the cost at 1,000 wards

**Which view functions re-run.** These are the counter deltas per message, from the `counts` entries. The dev and production runs gave the same numbers.

| message | App's `view` | carousel's `parts(p, model)` | ward's `parts` | carousel's `parts: (track) => …` | consumer's closure |
|---|---|---|---|---|---|
| the ward's own `Hovered` / `Left`, under the carousel | 0 | 0 | 1 | 1 | 1 (Carousel's) |
| the single Card's own `Hovered` / `Left` | 0 | – | 1 (Card's) | – | 1 (Card's) |
| the carousel's `Next` (click or ArrowRight), `Prev` | 0 | 1 | 1 | 1 | 1 (Carousel's); Card's 0 |
| App's `ClickedTick` | 1 | 1 | 1, and Card's 1 | 1 | 1, and Card's 1 |

**A ward's own message re-runs only its own instance's render.** For a composed ward that's three functions:
- the ward's `parts`;
- the carousel's `parts: (track) => …` callback;
- the consumer's closure.

Neither the carousel's own `parts(p, model)` nor the consumer's `view` runs.

**Why:**
- A message re-runs only the view of the instance it reached (`Renderer.ts:1-15`).
- A headless instance's view is its `parts`, then the closure it was given (`Component.ts:2698-2722`).
- For the composed ward, that closure is the one `expand` built: the carousel's `options.parts`, then the consumer's `view` (`internal/child.ts:109-128`).
- In that run, the carousel's callback reuses the `p` and `index` captured at the carousel's last render. That's safe, because a carousel change always re-renders the carousel first.

**A carousel message re-renders the ward every time.** A headless child given a `view` re-renders on every render of its parent, whether its props changed or not (`internal/kernel.ts:1546`, `if (changed || view.view !== undefined)`). So the ward also ran on every `ClickedTick`, though its args, and so `changes`, stayed the same.

**Timing at 1,000 single wards.** Indicative only, for two reasons:
- **The host:** `wardic-quiet` passed just before the run (0.4% busy), but nothing else was controlled.
- **The timer:** `performance.now()` is coarsened to 0.1 ms on this `file://` page, so the own cell sits at the timer's floor. Read it as "about 0.1 ms or less". The means of the 10 quantized samples are given for that reason.

How it was measured:
- **Build:** production, Chromium headless, 1,000 single wards in an `h.ul`.
- **Runs:** 7, with a fresh page per cell and the cells interleaved.
- **Per run:** 3 warm-ups, then 10 changes, each on a different row.
- **Each change:**
  - timed from `dispatchEvent(new PointerEvent("pointerenter"))` to a `setTimeout(0)`, which runs after Effect UI's microtask flush;
  - checked: `data-hovering="true"` had landed.

| cell | the change | work per change (counters) | median of medians, ms (range) | median of means, ms (range) |
|---|---|---|---|---|
| own | the ward's own `Hovered` | 1 ward `parts` + 1 closure | 0.10 (0.10–0.15) | 0.11 (0.08–0.15) |
| consumer | the consumer's `Hovered { id }`* | App `view` + 1,000 ward `parts` + 1,000 closures | 1.90 (1.80–1.90) | 1.90 (1.86–2.03) |

\* The handler is on the consumer's `h.li`, each closure reads `model.hovered === id`, and the ward has no handler of its own.

- **The same change through the consumer's Model costs about 19 times as much** at 1,000 wards. A ward's own state keeps the work to one row.
- The consumer figure is close to P7's 2.1 ms for one consumer re-render of 1,000 single wards.

## Q6. Does `HtmlServer.renderToHtml` render the carousel built with `p.child`? Yes. The starting attributes are there, and no mount ran

```html
<!--[/App/Carousel[]--><section>…<span id="index">0</span></div>
<div id="track" tabindex="0" data-carousel="Carousel" style="transform:translateX(0%);opacity:1" data-ward="Carousel" data-hovering="false">…slides…</div>
</section><!--]/App/Carousel[]--><div id="card" style="opacity:0.5" data-ward="Card" data-hovering="false">card</div>
```
- **`state`:** `{"/App":…,"/App/Carousel[]":{"index":0},"/App/Carousel[]/Carousel[]":{"hovering":false},"/App/Card[]":{"hovering":false},"~deferred":[]}`. The ward's own Model is encoded at its own path, under the carousel.
- **`failures`** is `[]` and **`warnings`** is `[]`.
- **What ran on the server:** `carousel-parts`, `ward-parts`, `carousel-child-parts`, then the Card's `ward-parts`. The counters show one call of each view function, and `mount entries on the server: 0`.
- **Why no mount ran:** the server host has `runsMounts: false` (`internal/serverHost.ts:28`), and `onMount` never runs during a prerender (`Renderer.ts:928-935`).

## Not verified

- **Hydration of the composed carousel.** The server HTML has markers for `/App/Carousel[]`, but adoption of the ward's node on the client wasn't tested.
- **A ward's own change under a carousel at 1,000 rows.** Only single wards were timed. From the counters, it should cost the single-ward figure plus one run of the carousel's `parts: (track) => …` callback per change.
- **A ward that fails under `p.child`** (`onFailure`, `Component.ts:2057-2060`).
- **Other browsers:** Chromium only.

## Caveats

- **The stand-in ward writes the rune's style on every render.** So the DOM already shows the target (`translateX(-100%)`) when `changes` fires. A real ward would write only a starting value and leave later values to its mount, whose inline writes win per property (P2d).
- **One functional run per build.** The production run's functional section (`output-bench.txt`) shows the same order and the same counts.
