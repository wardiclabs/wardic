# P9: Wardic's Refresh frames from Effect UI's AnimationFrames (Q40) (Effect UI 9a74c82, effect 4.1.6)

PROTOTYPE, throwaway (#1038 slice 0). Runs in headless Chromium (Playwright 1.59.1's). **The follow-up (the last section) ran it in Firefox and WebKit as well, and withdrew this report's fix for rule 3.** Read it first. Wardic's `core` and `dom` are bundled from this worktree's source. Wardic citations are relative to the worktree. Effect UI citations are relative to `node_modules/@effect/ui/src/`.

## Verdicts

1. **Cold start:** no regression. The first step is drawn in the first Refresh frame after the call, with the nominal dt, in every cell. The same holds for a warm Retarget, with a measured dt.
2. **The source's three rules:**
   - **Rules 1 and 2:** no regression.
   - **Rule 3:** regression with the plain adapter. An ask made in another rAF callback earlier in the same frame, while the adapter is listening, runs in that frame instead of the next. A Cold start made there draws its first step one frame early.
   - **The fix:** `frameTime: () => document.timeline.currentTime` makes it match dom in every scenario here. **Withdrawn by the follow-up:** on an idle page, and in Firefox, it draws task-started Cold starts a frame late.
   - **The flush gate:** a write made outside a tick is drawn in the next frame, in every cell. That includes real rAF-aligned pointer moves.
3. **Cost at 1,000 elements × (`x`, `opacity`):** no regression we can measure.
   - Paired medians over 21 runs: +0.4% to +1.7%, each with its 25th percentile below 1.
   - No late or dropped frames in any cell.
   - The adapter's own work is about 85 ns a frame. That's less than the native rAF request and cancel (about 117 ns) that dom's gate makes each frame and the adapter doesn't.

~~**For Q40:** accept, with `frameTime` on BrowserHost. Firefox is the open risk (see Not verified).~~ **Superseded by the follow-up:** accept with the plain adapter (never later than dom in any browser), or with eui-ev if rule 3 across chains is wanted. No fallback to DomClock is needed.

**Decided (2026-12-03, Q40 revised):** **DomClock in the browser,** exact by construction, and nothing new on the per-frame path. **The plain adapter as a test layer only** (`WardicHtml.layerTest`), running Wardic's frames from `TestAnimationFrames`, where test frames are synthetic and its early-frame edge doesn't matter. Reduced motion from `MediaQueries` either way.

## Rerun

From `.tmp/1038/probes`. The worktree has no `node_modules`, so `drive.mjs` builds the probe itself with `p9-frames/build.ts` instead of `run.mjs`'s `bun build`.

- **Checks:** `P9_MODE=check node run.mjs p9-frames [--production] --timeout 240000`.
  - Writes `checks.json` or `checks-production.json`.
  - `node p9-frames/report.mjs checks-production.json` prints them per frame (`report-check-*.txt`).
- **Bench:** `wardic-quiet && P9_MODE=bench P9_RUNS=21 timeout 1800 node run.mjs p9-frames --production --timeout 1700000`.
  - Writes `bench.json` and `output-bench.txt`.
  - The driver also runs `wardic-quiet` before each run.
  - The first 9-run bench is kept as `bench-9runs.json` and `output-bench-9runs.txt`.
- **Micro:** `P9_MODE=micro node run.mjs p9-frames --production --timeout 240000` writes `micro.json`.
- **Types:** `/home/bench/dev/wardic/node_modules/.bin/tsc -p p9-frames/tsconfig.json` is clean (`output-tsc.txt`). It maps `@wardic/*` to the source, `effect` to the probes' copy, and `csstype` and `bezier-easing` to the main checkout's.

**Files:**
- `adapter.ts`: the adapter.
- `instruments.ts`: the sentinel, the early loop and the rAF wrapper.
- `app.ts`: the Effect UI app, the cells and the modes.
- `drive.mjs`: the driver.
- `build.ts`: the bundler.
- `report.mjs`: the summarizer.
- `page.ts`: the harness's landing page, which does nothing.

## Setup

- **The build (`build.ts`):** `Bun.build` with a resolver plugin.
  - `@wardic/<pkg>/<mod>` → `packages/<pkg>/src/<mod>.ts`.
  - `effect` → the probes' 4.1.6. One copy is shared by Effect UI and Wardic, as an app would dedupe it (Wardic asks `^4.1.4`).
  - `culori` and `bezier-easing` → the main checkout's installed copies, read only.
  - `--production` gives the `production` condition, `NODE_ENV` and minify, as `bun build --production` does.
- **The pages:** served on 127.0.0.1 with COOP/COEP. All 63 bench pages were `crossOriginIsolated`, so timers are at 5 µs.
- **One page per cell and mode,** every page fresh. Each mounts the same Effect UI app with `BrowserHost.mount`.
  - The app is a `#root` div with a Mount, `Grab`, that does `yield* HtmlSubscription.AnimationFrames` (`app.ts:59`). That's BrowserHost's real `framesOf` (`html/internal/documentServices.ts:93-108`, put in context at `:140`).
  - Its children are the elements Wardic animates: 3 for the checks, 1,000 for the bench.
- **The Wardic Environment:** `DomLive`'s composition (`packages/dom/src/index.ts:115-133`) with only the Clock layer swapped (`app.ts:115`). Late frames are `{ ranAfter: 25 }`, as `internal/clock.ts:76`.
  - **`dom`:** `DomClock.layer`, which is rAF itself (`packages/dom/src/internal/clock.ts:25-48`).
  - **`eui`:** `Clock.layer` over `RefreshFrameSource.layer(fromAnimationFrames(frames))`.
  - **`eui-tl`:** the same, with `{ frameTime: () => document.timeline.currentTime }`.
- **The provider:** built as Foldkit's (`packages/foldkit/src/internal/services.ts:368-380`): `FlushGate.layer` over the env, `WardicServices.makeRunner`.
  - It's built the same way in every cell, on a plain `Effect.runPromise` fiber.
  - Animation uses dom's imperative `scopedAnimate` (`packages/dom/src/unstable/Imperative.ts`).
- **Instruments (`instruments.ts`),** imported before anything reads rAF:
  - **The sentinel:** a native rAF loop that is the first callback of every frame. It numbers the frames, and a MessageChannel post marks when each frame has painted.
  - **The early loop:** the second callback of every frame. It stands in for "another rAF chain earlier in the frame".
  - **The wrapper** on `window.requestAnimationFrame` and `cancelAnimationFrame`: it counts requests and cancels, and times each callback plus its microtasks into its frame.
  - In `mode=cold`, every source is wrapped by the same tracer, which logs each ask, run and cancel, labelled `gate` (the gate's `flush`) or `clock`. A MutationObserver logs every style write and whether that frame had painted yet ("this frame") or not.

**The adapter** (`adapter.ts`, abridged):
```ts
export const fromAnimationFrames = (frames: AnimationFrames, options: { frameTime?: () => number } = {}): RefreshFrameSource.Shape => {
  // `asked`: asks for the next frame; `due`: the frame's own while it runs. Parallel arrays
  // (callback, id, askedAt), swapped each frame: no allocation per frame. Handles are numbers.
  let off: (() => void) | undefined                  // ONE listen while any ask waits
  const onFrame = (time) => {
    if (opening) return                              // rule 1 for a source that calls back inside listen (frames.ts:22)
    swap(asked, due); live = 0
    if (frameTime) for (ask of due) if (ask.at >= time) carry it to `asked`, in order   // rule 3 across rAF chains
    running = true
    for (ask of due) if (live ask) try { ask.cb(time) } catch (e) { reportError(e) }    // rule 2: in order
    clear(due); running = false
    if (live === 0) close()                          // idle: off() cancels the rAF framesOf already asked for
  }
  return {
    requestFrame: (cb) => { push(cb, ++lastId, frameTime?.() ?? 0); live++
      if (off === undefined) off = frames.listen(onFrame); return lastId },
    cancelFrame: (handle) => { if (typeof handle !== "number") return
      if (withdraw(asked, handle)) { if (--live === 0 && !running) close() }   // last ask between frames: close now
      else if (running) withdraw(due, handle) },     // a frame's own, not yet run: rAF's rule
    now: frames.now,
  }
}
```
Mechanism lines in `adapter.ts`:
- `:49` `onFrame`; `:51` the guard against a call back inside `listen`; `:55` the swap; `:66` the carry; `:83` `reportError`; `:90` the close.
- `:101` `requestFrame`; `:110` the `listen`.
- `:119` `cancelFrame` (`unknown` handles narrowed, as dom's source narrows rAF's, `packages/dom/src/internal/clock.ts:31-33`); `:124` the close between frames; `:131` the in-frame withdraw.

**What it costs per frame:**

| | rAF requests / frame | rAF cancels / frame | other |
|---|---|---|---|
| dom (bench, 300 frames × 21 runs) | 2.007 | 1.003 | the Clock's request, plus the gate's request withdrawn at the tick's end (ADR-0033 l.28) |
| eui, eui-tl | 1.003 | 0 | framesOf's re-request; two `push`es, one `indexOf` withdraw, one dispatch |

- **Per burst:** opening is 1 `listen` (one rAF request and the two closures framesOf makes). Going idle is 1 rAF cancel, because framesOf has already asked for the next frame (`documentServices.ts:100-101`).
- **R7, 30 Clock-like frames:** dom made 59 requests and 29 cancels. The adapter made 31 requests, 1 cancel, 1 listen and 1 off.
- **The cold page as a whole:** dom made 232 requests and 105 cancels. eui made 133 requests, 14 cancels and 14 listens/offs.

## 1. Cold start: no regression

**What's promised:** an animation started from idle draws its first step in the first Refresh frame after the call, with `NOMINAL_DT`. A Retarget keeps the Clock warm, with a measured dt.
- ADR-0017 l.79-81, as amended by #73; ADR-0033 decision 2.
- `packages/core/src/Clock.ts:23-30, 96`.
- The loop waits for `Microtask.next` (`Clock.ts:248-265`), then asks the source inside an `Effect.callback` that cancels on interrupt (`:225-228`).

**The first drawn step,** from the final production check (`report-check-production.txt`). The dev run and three earlier production runs give the same offsets.
- "call frame" is the sentinel's number when the call ran: in a task after that frame, or for S5, inside its early rAF callback.
- Every draw was "this frame": written before that frame's paint.

| scenario | dom | eui | eui-tl |
|---|---|---|---|
| S1: Cold start from a task, `x: [0, 600]`, 2 s linear | call 13 → frame 14 (+1), x 0 → **5.000** | 13 → 14 (+1), **5.000** | 13 → 14 (+1), **5.000** |
| S2: warm Retarget from a task, `x: 0` replacing the run | 25 → 26 (+1), 59.998 → **59.497** | 25 → 26 (+1), 59.999 → 59.499 | 25 → 26 (+1), 59.998 → 59.498 |
| S4: a gate write, then a Cold start, in one task | 40 → 41 (+1), x 0 → 6.667 | 40 → 41 (+1), 6.667 | 40 → 41 (+1), 6.667 |
| S5a: Cold start inside an earlier rAF callback, nothing asked | 63 → 64 (+1), 100 → 93.333 | 63 → 64 (+1) | 63 → 64 (+1) |
| S5b: the same, with a gate write asked before the frame | 86 → **87 (+1)** | 86 → **86 (+0)** | 86 → **87 (+1)** |

- **5.000 is the nominal dt:** 600 px × (1/60 s) / 2 s.
- **S2's step is a measured dt:** 0.501 is 59.998 × 16.67 ms / 2 s. There's no held frame and no doubled step.
- **The frame timestamps** of each first step are the first frame after the call, e.g. dom S1 at t=264.3, eui at 269.3. Every cell is a different page, so the absolute times differ.

**S1, frame by frame:**
```
dom    +0: CALL animate(a) | ask gate | ask clock
       +1: run gate | DRAW a none | run clock | ask gate | cancel gate | ask clock | DRAW a x=5.000
eui    +0: CALL animate(a) | ask gate | ask clock
       +1: run gate | run clock | ask gate | cancel gate | ask clock | DRAW a x=5.000 | DRAW a x=5.000
```
- **The same asks, in the same order, in the same frame.** On eui, both callbacks run inside the one framesOf callback, so the MutationObserver reads both records after it.

**S2:**
```
dom    +0: run clock | … | DRAW a x=59.998 | CALL animate(a, { x: 0 }) | ask gate
       +1: run clock | cancel gate | ask clock | DRAW a x=59.497
eui    the same, 59.999 → 59.499
```

**S5b** is check 2's rule 3, and the one difference.

## 2. The source's rules and the flush gate

**Rules 1 and 2: no regression.** Driven directly, with no Clock (`mode=rules`). All three cells give the same output:
```
R1  asked r1 {calledInsideRequestFrame: false}  →  +1: run r1
R2-R4  task: ask a b c d f, cancel b
    +1: run a | a: asked e, cancelled c | run d (throws) | run f      (same t; b and c never run)
    +2: run e (asked inside a)
```
- **A throw:** `d`'s throw is reported (a page error in every cell) and `f` still runs. The adapter uses `reportError`, as rAF does.
- **R1 under BrowserHost:** `framesOf.listen` only calls `requestAnimationFrame`, so it never calls back inside `requestFrame`. The `opening` guard covers a source that does, which `frames.ts:22` allows. BrowserHost's never does, so that guard isn't exercised.

**Rule 3: no regression inside the adapter's own callbacks** (R2's `e`). **Regression across rAF chains, fixed by `frameTime`.**
```
R6a  an ask from the early rAF callback, the source idle:       all cells +1: run i
R6b  ask h in a task, then an ask j from the early rAF callback in the next frame:
dom     +1: early: asked j | run h        +2: run j
eui     +1: early: asked j | run h | run j          ← j runs in the frame it was asked in
eui-tl  +1: early: asked j | run h        +2: run j
```
- **Why:** a native rAF callback asked during a frame waits for the next frame (ADR-0031 decision 4, l.53-54). The plain adapter takes every ask made before its own callback runs. When it's already listening (here because of `h`), an ask from a chain that runs earlier in the frame lands in that frame.
- **Through Wardic, this is S5b:**
  ```
  dom    +1: CALL-IN-EARLY-RAF animate(c) | ask clock | run gate | DRAW b x=40     +2: run clock | … | DRAW c x=6.667
  eui    +1: CALL-IN-EARLY-RAF animate(c) | ask clock | run gate | run clock | … | DRAW b x=40 | DRAW c x=6.667
  eui-tl the same as dom
  ```
  The Cold start moves in its own frame, as a warm one would. ADR-0017 l.81 says a cold one started in an earlier rAF callback "also moves on the next". It isn't a frame late, and the dt sequence stays nominal, then measured. It's a frame early, and it happens only while the adapter is listening.
- **When it matters on Effect UI:** when Wardic is called from Effect UI's own `onAnimationFrame` chain, which is a separate `listen` with its own rAF chain (`documentServices.ts:93-108`), while Wardic's adapter is listening.
- **How the fix works:** each ask records `document.timeline.currentTime`. In `onFrame(time)`, an ask with `askedAt >= time` was made while this frame was being drawn, before the adapter's callback, so it's carried to the next frame, in order (`adapter.ts:62-72`).
  - The timeline equalled the frame's timestamp `t` in every run callback of every rules page (`timelineEqualsT`).

**Order across chains (R5, not a rule violation):** in one task, ask `p`, then a native rAF `x`, then ask `q`.
- dom runs `p x q`.
- eui and eui-tl run `p q x`: the adapter runs all its asks at its chain's place in the frame.
- Rule 2 covers one source's own callbacks, which keep their order.

**The flush gate: no regression.**
- **How it asks:** every write asks the source for a frame unless one is pending (`packages/core/src/unstable/FlushGate.ts:664-668, 743-750`). The tick's end hook withdraws that request and flushes (`:657-662`, registered at `:867`). ADR-0033 l.59-60 is the rule.

| scenario | all three cells |
|---|---|
| S0: gate write from a task, Clock idle | `+0: ask gate` → `+1: run gate \| DRAW b x=10` |
| S3: gate write from a task, Clock ticking | `+0: … ask clock … CALL gate.write \| ask gate` → `+1: run clock \| cancel gate \| ask clock \| DRAW b x=20 \| DRAW a …` |
| S4: gate write, then a Cold start, one task | `+1: run gate` before `run clock`, both drawn in +1 |
| S6a / S6b: 8 real pointer moves each (Playwright mouse), handler → `gate.write`; Clock idle / ticking | every move drawn in the next frame: `+1 +1 +1 +1 +1 +1 +1 +1` |

- **The S6 moves were rAF-aligned.** For example (dom): `1856.1 f108 pointermove | ask gate#151 | 1856.2 f109 run gate#151 t=1855.2`.
  - The handler ran after frame 109's timestamp, 0.1 ms before its first callback.
  - `document.timeline.currentTime` still read frame 108's time (`timelineAdvanced: false` on all 16 moves in each cell), so eui-tl runs the write in 109, as dom does.
- **A `performance.now()` test would have failed here:** an `askedAt > t` check would have pushed every one of these moves a frame late.

## 3. Cost at 1,000 elements: no regression

**The workload:** `animate(boxes, { x: [0, 300], opacity: [0.2, 1] }, { duration: 15, ease: "linear" })`: 1,000 elements, 2,000 legs, production build.
- **Per page:** 30 frames of warm-up, then 300 frames sampled. All 300 moved in every page.
- **CDP `Performance.getMetrics`** is read before and after, divided by the frames the sentinel counted.
- **The page's own records:**
  - JS in rAF callbacks: the wrapper, including each callback's microtasks.
  - Frame work: from the sentinel's start to after paint.
  - Intervals, and start delays.
- **21 runs.** Each run is a fresh page per cell, the order rotating (dom/eui/eui-tl, eui/eui-tl/dom, …).
- **The host was quiet.** `wardic-quiet` before the bench: busy 0.3%, load 0.06, quiet. Before each of the 21 runs: busy 0.0–0.6%, all quiet. The CPU is a Ryzen 7 9700X, bare metal, performance governor. No page errors.

**Median (range) over 21 runs, ms per frame:**

| | dom | eui | eui-tl |
|---|---|---|---|
| CDP ScriptDuration / frame | 1.206 (1.071–1.395) | 1.206 (1.111–1.345) | 1.210 (1.134–1.369) |
| CDP TaskDuration / frame | 3.113 (2.814–3.482) | 3.060 (2.822–3.475) | 3.124 (2.892–3.546) |
| CDP RecalcStyle / frame | 0.881 (0.800–0.984) | 0.884 (0.797–0.990) | 0.894 (0.826–1.018) |
| rAF JS, frame median | 1.065 (1.010–1.543) | 1.070 (1.030–1.470) | 1.070 (1.028–1.523) |
| rAF JS, frame p95 | 1.605 (1.470–1.690) | 1.560 (1.495–1.650) | 1.585 (1.490–1.660) |
| rAF JS, frame mean | 1.169 (1.042–1.355) | 1.174 (1.081–1.303) | 1.177 (1.103–1.328) |
| frame work (first rAF → after paint), median | 2.580 (2.475–3.693) | 2.572 (2.510–3.573) | 2.580 (2.515–3.650) |
| frame work p95 | 4.390 (3.665–4.660) | 4.395 (3.745–4.645) | 4.415 (3.795–4.655) |
| frame interval median / max | 16.665 / 16.67 | 16.665 / 16.67 | 16.665 / 16.67 |
| late frames (> 1.5 intervals) / dropped / callbacks > 25 ms late | 0 / 0 / 0 in every run | 0 / 0 / 0 | 0 / 0 / 0 |

**Paired by run, over dom:** median (range), 25th percentile, and how many of 21 runs were above 1.

| | eui | eui-tl |
|---|---|---|
| ScriptDuration | 1.015 (0.796–1.091), p25 0.960, 13/21 | 1.016 (0.847–1.118), p25 0.985, 13/21 |
| TaskDuration | 1.004 (0.810–1.076), p25 0.960, 14/21 | 1.009 (0.850–1.118), p25 0.978, 13/21 |
| rAF JS mean | 1.017 (0.797–1.091), p25 0.961, 13/21 | 1.017 (0.847–1.117), p25 0.984, 14/21 |
| rAF JS frame median | 1.012 (0.677–1.293), p25 0.972, 12/21 | 1.005 (0.690–1.376), p25 0.986, 12/21 |
| frame work median | 1.007 (0.681–1.332), p25 0.951, 13/21 | 1.005 (0.695–1.381), p25 0.979, 11/21 |

**Against `bench:solid`'s gate** (fail at a median above +5% with the 25th percentile above 1), every row passes.

**The first, 9-run bench** (`bench-9runs.json`, all runs quiet at 0.0–0.7%) flagged one row:
- eui's **frame median** was 1.068 (0.905–1.291), p25 1.042, 8 of 9 above 1. That would fail the gate.
- Its mean-based rows were within the noise: ScriptDuration 1.014 (p25 0.990), rAF JS mean 1.015 (p25 0.991).
- It didn't reproduce over 21 runs (1.012, p25 0.972).

**Why the frame median wanders:** it's bimodal per page in every cell. A page's frames sit at about 1.05 ms or about 1.4 ms, with a tight p95. So a few pages decide a 9-run median. The adapter's own work, below, is 0.1 µs, about 0.01% of a frame. It can't move a frame by 70 µs.

**The adapter's own cost** (`micro.json`, production, V8, 9 reps of 200,000 frames over a fake AnimationFrames). Each frame does Wardic's steady state (the cold traces): the Clock's callback asks for the next frame with a new closure, and the gate asks and cancels.

| ns per frame | median (range) |
|---|---|
| baseline: the same callbacks and closures, no source | 20.4 (13.5–23.8) |
| adapter | 105.3 (87.4–107.8) |
| adapter with `frameTime` | 107.9 (101.7–111.1) |
| burst: ask from idle, its frame, close (fake listen) | 86.9 (82.9–93.3) |
| native `cancelAnimationFrame(requestAnimationFrame(cb))`: what dom's gate pays each frame and the adapter doesn't | 116.8 (101.2–132.9) |

So the adapter costs about 85 ns a frame over the baseline, slightly less than the native request and cancel pair it removes. Both are far below what the page bench resolves.

## Not verified

- **Firefox and WebKit:** run in the follow-up below. The risk named here was real: `askedAt >= time` drew every start in Firefox's repeated-timestamp frame a frame late.
- **A real input device, or a headed browser.** S6 used Playwright's CDP mouse, which Chromium dispatched rAF-aligned.
- **Effect UI's own `onAnimationFrame` as the earlier chain.** R6b and S5b used a native rAF loop in its place. framesOf also asks at the start of its callback, but this wasn't run.
- **A real `@wardic/effect-ui` provider.**
  - Here the runtime was built on a plain `runPromise` fiber in every cell, not on a Mount fiber under Effect UI's `HtmlScheduler`. The frame path doesn't use the scheduler (`Clock.ts:241-247`, ADR-0017 decision 3), but Wardic's forks would.
  - Teardown wasn't tested either: the adapter closing when the Clock's Scope interrupts its pending ask.
- **Load where frames drop.** At 1,000 × 2 keys no frame was late in any cell, so check 3's "dropped or late" compares 0 with 0. Where the adapter's callback sits among late frames is untested.
- **A hidden tab, and more than one provider** (one adapter, and so one listen chain, each).
- **When the bench ran:** both benches ran before the adapter's `typeof handle` guard was added, which came with the typecheck. The checks (dev and production) and the micro bench were rerun after it, with the same results.
- **Only Chromium,** headless, at a 60 Hz frame clock. (The follow-up adds Firefox and WebKit, headless.)

## Follow-up (2026-12-03): Firefox and WebKit

Playwright 1.59.1's browsers, headless: Chromium 147.0.7727.15, Firefox 148.0.2 and WebKit 26.4 (`$PLAYWRIGHT_BROWSERS_PATH`: chromium-1217, firefox-1511, webkit-2272). WebKit runs in software, with the flake's mesa 26.1.1 as its EGL vendor. Same instruments as above. Timing only: the cost bench wasn't rerun.

### The answer for Q40

**The first report's fix (`eui-tl`: `frameTime` with `askedAt >= time`) doesn't hold. It's withdrawn.**
- **Chromium:** 173 of 600 task-started Cold starts drawn a frame late.
- **Firefox:** 296 of 600, including every start in Firefox's repeated-timestamp frame (31 of 31).
- **WebKit:** 0 of 600 late, but it breaks rule 3 there.
- **Why the first report missed it:** its S6 always had the sentinel's rAF loop running, which hides the idle-page case, and it ran only in Chromium.

**The plain adapter (`eui`, no `frameTime`) was never late against dom:** 0 late starts in every browser. Its one deviation is the cross-chain edge (R6b, S5b), where it runs **a frame early**.

**No rule built only on the timeline holds everywhere.** One that also checks `window.event` (`eui-ev`) matched dom in every check and every start, in all three browsers.

**Recommendation (the agent's):**
- **Accept, with the plain adapter.** It's never later than dom in any browser, and early only across chains.
- **Make it eui-ev** if rule 3 across chains is worth a legacy-API read per ask, after checking it through Effect UI's own event dispatch (Not verified, below).
- **No fallback to DomClock is needed.**

### Rerun (follow-up)

From `.tmp/1038/probes`:
- **`bash p9-frames/run-all-browsers.sh`:** for each browser, `mode=check` in dev and production, then the starts in production. Five cells; about 65 minutes. Writes `checks-<b>[-production].json`, `starts-<b>-production.json`, `output-browsers-*.txt` and `report-check-<b>*.txt`.
- **`bash p9-frames/run-followup.sh`:** Chromium `pressmove`, then eui-ev's `pressmove`, starts and checks. About 35 minutes. Writes `*-pressmove*.json`, `*-ev.json` and `output-followup-*.txt`.
- **The two Firefox runs:**
  - repeated frame: `node p9-frames/run-browsers.mjs firefox --production --starts --warm 0 --triggers pressclick --press 80` (kept as `starts-firefox-repeat-production.json`);
  - press-started Clock: the same with `--triggers downstart` (kept as `starts-firefox-downstart-production.json`).
- **Summaries:** `node p9-frames/report-starts.mjs` → `report-starts.txt`; `node p9-frames/report-rules.mjs <checks files>` → `report-rules*.txt`; `node p9-frames/report.mjs <checks file>`.
- **The simulation:** `bun p9-frames/sim-repeat.ts` → `output-sim-repeat.txt`.
- **WebKit's environment** (the scripts set it): `__EGL_VENDOR_LIBRARY_FILENAMES=$(nix build --no-link --print-out-paths --inputs-from <worktree> nixpkgs#mesa)/share/glvnd/egl_vendor.d/50_mesa.json` and `LIBGL_ALWAYS_SOFTWARE=1`.
- **Types:** `tsc -p p9-frames/tsconfig.json` is clean.
- **Bun 1.3.13 segfaulted three times at the start of a build.** The runner retries now. No result came from a failed build: Chromium's first `pressmove` file was a stale copy, and was deleted and rerun.

### What changed to run outside Chromium, and what can't be measured there

- **`run-browsers.mjs`** launches any of the three (`run.mjs` launches Chromium only). It builds, serves with COOP/COEP, and drives the same pages, the S6 handshake included.
- **CDP** was used only by the cost bench (`Performance.getMetrics`), so the bench stays Chromium-only.
- **`crossOriginIsolated`** was true in all three. performance.now()'s step is 5 µs in Chromium, 20 µs in Firefox and WebKit.
- **WebKit's rAF timestamps are whole milliseconds,** so frame identity there is by frame number, never by comparing clocks.
- **The MessageChannel paint marker works everywhere:** 0 of about 2,480 draws in Firefox and WebKit landed after their frame's paint.
- **New in the probe:**
  - `mode=starts`: N task-started Cold starts, each triggered through Playwright's mouse by a real click, move, press+click, press+move or press-start. Each handler reads `document.timeline.currentTime` first, then asks a native rAF `ref` (the browser's next frame after the handler), then calls `animate(a, { x: [0, 300] }, 0.1 s)`. The offset is the first moved draw's frame against `ref`; 0 is dom's promise.
  - `warm=1` keeps a rAF loop running; `warm=0` stops every loop, for an **idle page**.
- **Can't be measured here:** a headed browser or a real input device (no X server), Firefox on Windows (where #18 was seen), Safari proper (WebKit runs on Linux, in software).

### The cells

| cell | what an ask made while the frame `time` is being drawn does (`adapter.ts`) |
|---|---|
| dom | native rAF |
| eui | never carried |
| eui-tl | carried when its timeline stamp is `>= time` (the first report's fix) |
| eui-tl2 | the same, and only when the stamp is newer than the adapter's reference: its previous frame's time in this listen, or the stamp of the ask that opened the listen (`:91`, `:99`, `:138`) |
| eui-tl3 | eui-tl2's rule, comparing with the timeline read at the adapter's own callback instead of `time` (`:85-87`), for WebKit's whole-ms `time` |
| eui-ev | eui-tl3's rule, and an ask made while `window.event` is set (an input dispatching) is never carried (`:131`) |

### F1. Cold start: no regression for eui, eui-tl3 and eui-ev in any browser. eui-tl regresses in Chromium and Firefox; eui-tl2 in WebKit's S5b

**The cold traces** (`report-check-<b>[-production].txt`, `report-check-<b>-production-ev.txt`):
- **S1 (Cold start), S2 (warm Retarget), S4 (a gate write, then a Cold start) and S5a (a Cold start in an earlier rAF callback):** +1 in every cell, browser and build. S1's first step is 5.000, the nominal dt. S2's is a measured dt (Chromium 59.998 → 59.498; WebKit 58.100 → 57.635).
- **S5b** (an earlier rAF callback while the adapter listens for a pending gate write):

| S5b, first step | Chromium | Firefox | WebKit dev | WebKit prod |
|---|---|---|---|---|
| dom | +1 | +1 | +1 | +1 |
| eui | **+0** | **+0** | **+0** | **+0** |
| eui-tl | +1 | +1 | **+0** | **+0** |
| eui-tl2 | +1 | +1 | +1 | **+0** |
| eui-tl3 | +1 | +1 | +1 | +1 |
| eui-ev (prod) | +1 | +1 | – | +1 |

**Task-started Cold starts,** late against dom's frame (dom: 0 in every row). Production, each setting run warm and idle:

| | eui | eui-tl | eui-tl2 | eui-tl3 | eui-ev |
|---|---|---|---|---|---|
| Chromium: 200 clicks, 60 moves, 40 press+clicks | 0/600 | **173/600** | 0/600 | 0/600 | 0/400* |
| Firefox: the same | 0/600 | **296/600** | 0/600 | 0/600 | 0/400* |
| WebKit: the same | 0/600 | 0/600 | 0/600 | 0/600 | 0/400* |
| Chromium press+move (80 warm, 80 idle; rerun) | 0/160 | **31/160** | 0/160 | 0/160 | 0/160 |
| Firefox press+move | 0/160 | **160/160** | **73/160** | **78/160** | 0/160** |
| WebKit press+move | 0/160 | 0/160 | 0/160 | 0/160 | 0/160** |

\* 100 clicks, 60 moves, 40 press+clicks, beside dom, in `run-followup.sh`.
\*\* In its own run, beside dom and eui: 0/160 each.

**Where eui-tl's late starts come from:**
- **Chromium:** every one is on an idle page, where the handler's timeline already reads the next frame's time (`tl==ref`): idle clicks late 120 of 200 (`tl==ref` 120), idle moves 33 of 60 (`tl==ref` 33). For example, the handler ran at 1188.005 ms with the timeline at 1172.908, which is `refT`. dom drew in that frame (1172.908); eui-tl drew at 1189.57.
- **Firefox:** idle clicks (186 of 200), idle moves (37 of 60), warm moves (60 of 60), and the repeated-timestamp starts.

### F2. The source's rules and the gate: dom parity for eui-tl3 and eui-ev in every browser. eui breaks rule 3 across chains everywhere

From `report-rules.txt` and `report-rules-ev.txt` (dev and production; eui-ev production only):
- **R1** (never called inside `requestFrame`): holds in every cell and browser.
- **R2–R4:** frame order `a d f` (`b` and `c` cancelled), `e` +1, and a throw doesn't stop the frame. Holds in every cell and browser.
- **R6a** (an earlier-chain ask while the adapter is idle): +1 everywhere.
- **R8** (a 25 ms task, then an ask, while the adapter listens): `k` +1 everywhere. The timeline at the task's end was the last frame's time in Chromium and Firefox, and within 0.4 ms of it in WebKit (e.g. 455.6 against 456).
- **R5** (order across chains): dom runs `p x q`; every adapter cell runs `p q x`. Not one of the rules: rule 2 covers one source's own callbacks.
- **R6b, rule 3 across chains:** dom +1. eui **+0** in all three browsers. eui-tl +1 in Chromium and Firefox, **+0** in WebKit dev and production. eui-tl2 **+0** in WebKit production. eui-tl3 and eui-ev +1 everywhere.
- **The gate** (`report-gate-scenarios.txt`): every write from a task is drawn +1, in every browser, build and cell (S0 Clock idle, S3 Clock ticking, S4 a write then a Cold start, S5b's write).
- **S6, real moves written to the gate:** +1 everywhere, except **Firefox S6a under eui-tl: +2, 8 of 8, dev and production.** There the Clock is idle and Firefox's move reads the advanced timeline.

### F3. Firefox's repeated-timestamp frame

**Provoked, in idle press+click: yes.**
- **When:** the press's gate write runs a frame of its own (ADR-0017 *Amendment (#2)*, l.46; ADR-0018 l.9). The click comes 0.34–0.66 ms after that frame ran (p5–p95). Firefox runs the click's frame 0.84–1.52 ms after the previous one (median 0.94), with **the previous frame's timestamp**.
- **How often** (`starts-firefox-repeat-production.json`): 102 of 400 starts across five cells (19, 25, 18, 22, 18); 53 of 200 in the matrix; 21 of 80 in eui-ev's run.
- **The handler's timeline equalled that repeated timestamp** in every repeated start.
- **The first drawn frame:** dom drew the click's start in the repeated frame every time, as did eui, eui-tl2, eui-tl3 and eui-ev (0 late). **eui-tl was late in every repeated start:** 18 of 18 in the repeat run, 13 of 13 in the matrix.

**Not provoked with a rAF loop running:** 0 repeated timestamps in about 36,000 warm Firefox frames. Nor with the press starting the Clock (`downstart`: 0 of 80 per cell, 0 late in every cell). So no run exercised the adapter **listening** across a repeated frame.

**The simulation** (`output-sim-repeat.txt`) covers that case: eui-tl misses it (the Clock's own ask is carried, and the Clock skips the repeated frame); eui-tl2 and eui-tl3 are on time. Their one late case is a task whose timeline already reads past the last frame, followed by a repeated frame. eui-tl3 avoids it if the repeated frame's timeline moves on; Firefox's timeline inside its repeated frame wasn't read.

### F4. `frameTime`'s two facts

**Fact 1** (`document.timeline.currentTime` equals the rAF timestamp inside a frame's callbacks):
- **Chromium:** holds. 0 of 36,364 frames differ. Its 16 repeated timestamps are all the page's second frame at load, 0.5–1.9 ms after the first.
- **Firefox:** holds. 0 of 36,264 frames differ.
- **WebKit:** **fails.** 36,004 of 36,730 frames (98.0%) differ, by −0.50 to +0.56 ms (|d| p50 0.26 ms, 700 samples). WebKit's rAF timestamps are whole milliseconds; its timeline has 20 µs steps.

**Fact 2** (the timeline hasn't advanced when rAF-aligned input is dispatched):

| browser | warm page (a rAF loop running) | idle page |
|---|---|---|
| Chromium | holds: the last frame's time at every click, move and press (1,500/1,500; S6 0/160 advanced; press+move 480/480) | **fails:** already the next frame's time in 885 of 1,500 (clicks 613/1,000, moves 170/300, press+clicks 102/200) |
| Firefox | clicks and presses hold (1,200/1,200). **Moves fail:** the next frame's time in 300/300, S6 160/160, press+move 400/400 | **fails:** clicks 997/1,000, moves 300/300 |
| WebKit | neither: live, between the two frames' times (about 99%), never the next frame's | live, between (1,500/1,500) |

### F5. Firefox press+move, warm: the input inside the frame that `sinceLast` can't catch

- **The sequence:** the press is a discrete event, dispatched in a task where the timeline still reads the last frame's time. Its gate write opens the adapter, and that stamp becomes the reference. Firefox then dispatches the move rAF-aligned, inside the next frame, with the timeline already at that frame's time. The Cold start's ask is newer than the reference and `>=` the frame's time, so it's carried.
- **`sinceLast` catches an input inside the frame only when that input opens the listen** (the idle click: its own stamp is the reference). Here the press opened it.
- **No timeline rule can separate the two:** the move's stamp equals that of an ask from an earlier rAF chain in the same frame (R6b).
- **The split confirms it** (`starts-firefox-pressmove-production.json`): when the press's flush was still pending at the move, eui-tl2 was late 73 of 73 and eui-tl3 78 of 78. When the press had already flushed (the adapter closed and the move reopened it), they were on time 7 of 7 and 2 of 2. eui-tl was late in both cases.

**What holds it:** dom and eui (80 of 80 on time, warm and idle), and **eui-ev**: an ask made while `window.event` is set is never carried. On time 80 of 80 warm and 80 of 80 idle in Firefox, likewise in Chromium and WebKit, and it keeps R6b and S5b (+1) in all three. Inferred from those starts: Firefox exposes `window.event` in the microtask where the Clock asks (`Microtask.next`), which runs at the checkpoint after the listener.

**The proposal, if rule 3 across chains is wanted:** eui-tl3's rule (`adapter.ts:85-99, 138`), plus `inEvent: () => window.event !== undefined` (`:131`), with BrowserHost's `frameTime: () => document.timeline.currentTime`. Measured: 0 late in 1,200 eui-ev starts paired with dom across the three browsers (400 starts each, plus 160 press+moves each); every rule check, cold trace and S6 matches dom (production).

**Otherwise, the plain adapter:** never late in any start in the three browsers, and early only in R6b and S5b.

### Not verified (follow-up)

- **eui-ev through Effect UI's own dispatch.** The probe calls `animate` from a plain DOM listener. If Effect UI's flush, where a ward would start Wardic, runs outside the event's dispatch, `window.event` is unset there: eui-ev then behaves as eui-tl3, and Firefox's press+move is late again. `window.event` is a legacy API, though all three engines have it.
- **eui-ev in a dev build,** and its cost per ask (a `window.event` read, about 2 per frame). The cost bench wasn't rerun.
- **The adapter listening across Firefox's repeated frame** (simulated only), and Firefox's timeline inside that frame.
- **A headed browser or a real device,** Firefox 156 on Windows (where #18 was seen), and Safari proper.
