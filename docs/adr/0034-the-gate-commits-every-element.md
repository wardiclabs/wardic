# The flush gate commits every element, and `style` is the fallback

#79 profiled the gate's flush at 1,000 elements. Most of it was not the gate: 82–87% was Solid re-running each `wardic.div`'s spread effect, because the gate's signal sink handed every frame to a Solid signal. The grill moves `useWardic`, and so `wardic.*`, onto the commit path that component wraps, `use:ward` and Reorder items already took. The gate commits every element itself, so the signal sink goes. `Renderer.commit` becomes a plain call, and the commit and `project` allocate nothing per element. A binding element's `style` carries Wardic's values only until its first commit. From then on it's the fallback: the user's style, without the keys the gate holds on the element. So while Wardic drives a key its value wins, as it did on `wardic.div` and as Motion's does. At 1,000 elements the flush falls by 72–83%, and the Clock's whole callback, the tick included, by 59–64%. This reverses ADR-0002's "Solid renders reactively" for frames, and amends ADR-0002, ADR-0006, ADR-0021, ADR-0022 and ADR-0031.

## Why

- **The profile** (`.tmp/79-flush/`: N = 1,000 `wardic.div`s on solid's real provider over `DomLive`, Solid's production build, Chromium 147 on the bench server, V8's sampling profiler at 25 µs). Shares of the flush, by workload:
  - Solid's `assign`, the spread's render effect: 82–87% inclusive.
  - The props proxy's traps (`ownKeys`, `getOwnPropertyDescriptor`): 20–25%.
  - `setProperty`: 9–28%. It reaches 28% on the `styled` workload: Solid's `style()` sets every key again on each change, the user's static ones included.
  - The gate's own loop (`project` and the signal set): 8–12%.
- **Why the spread is expensive:**
  - `<Dynamic component={tag} {...rest} {...ward(userProps)} />` compiles to `mergeProps({ component }, rest, () => ward(userProps))`.
  - A function source puts `mergeProps` in Proxy mode, so every frame, each element's one spread effect walks every prop through the proxy's traps, which allocate on each walk.
  - Solid's `style(node, value, prev)` (solid-js 1.9.13 `web.js:281-301`) deletes every previous key, then sets every key again: there's no diff.
- **The options, prototyped and timed** (the same page, 7 paired reps, a fresh cross-origin isolated page each, 5 µs timers; ms of flush per Refresh frame mid-flight; A/A within ±1.7% and ±3%):

  | Workload | main | C: hoist `ward()` | B: `style` on its own effect | A2: commit sink | A3: + a plain commit | A4: + a per-key diff |
  |---|---|---|---|---|---|---|
  | `transform` (`x`, `y`, `scale`) | 4.35 | −48% | −58% | −63% | −71% | −65% |
  | `mixed` (`x`, `opacity`, a colour) | 3.39 | −50% | −57% | −56% | −65% | −59% |
  | `flip` (layout FLIPs) | 3.89 | −53% | −63% | −69% | −79% | −72% |
  | `styled` (a 4-key user style) | 5.06 | −38% | −45% | −67% | −74% | −69% |
  | `partial` (2 of 3 keys still) | 4.41 | | | −64% | −72% | −78.5% |

  - **C** changes no behaviour: every prop still goes through Solid each frame.
  - **B** keeps the signal sink with `style` on its own render effect: Solid still runs one effect per element per frame and sets every key again.
  - **A2** is the commit sink as component wraps had it. Its `runtime.runSync(commit(…))` is one fiber per element per frame: about 20% of the flush (the profile), 0.3–0.4 ms at N = 1,000.
  - **A4**'s diff costs 0.2–0.3 ms when every key changes, and saves 0.3 ms only when most keys stand still.
- **What's left after A3** (profiled): the browser's own `setProperty` (44–56%), `project` (15–32%), `dashCase`'s regex per key per frame (3–11%), and `splitPatch`'s two objects per element (3–6%). Two allocation-free variants, timed against A3 with an A/A copy (A/A within ±2.5%):
  - **A5**, the commit with no routing objects for an HTML element and each key's dash-cased name cached: −5.8% to −16.5%;
  - **A6**, A5 plus a `transform` built by concatenation, not an array joined: −11.6% to −20.1%.
- **Motion renders this way** (`.reference/motion` at `16c6122`, `packages/motion-dom/src/`). A motion value's change stores the value and schedules one render for the frame (`render/VisualElement.ts:575-586`, `:681-687`). That render builds the style from all the element's values and writes `element.style` directly (`render/html/utils/render.ts`). React never re-renders. #130's live values in `style` would take the same path here.

## Decisions (grilled 2026-10-12)

1. **`useWardic` commits through the gate, and the signal sink goes.**
   - `useWardic`, and so `wardic.*`, registers the element itself as its sink, as `wardic.create(Component)`, `use:ward` and `use:reorderItem` did. The gate has one sink shape: `{ target, beforeFirstCommit?, onHeld? }`.
   - Its `style` carries the Starting style until the first commit, through the same switch a component wrap had (ADR-0021 decision 6, run by `beforeFirstCommit`).
   - No frame goes through Solid: an element's `style` re-runs at its first commit and when a key the user's style sets is taken or let go of, never per frame.
   - Motion values (#130), whichever order they take against the Override stack, are written upstream of the gate, so they take this path too.
   - **Rejected:** C, B and A2 (*Why*), and keeping the signal sink beside the commit sink, whose only producer was `useWardic`.
2. **`Renderer.commit` is a plain call: `(target, patch) => void`, like `project`.**
   - The repo's rules decide it: no Effect round trip per frame (docs/agents/effect-first.md), and nothing on the per-frame path is an Effect (docs/agents/pipeable.md). The gate's `runSync` per element broke both, as did the Measure pass's per node.
   - `applyTo` wraps the call in `Effect.sync`, once per Frame.
   - Core is unpublished, so the old signature is gone with no alias (pipeable.md).
3. **Wardic's value wins a key while it drives it, and `style` is the fallback** (#79's grill, CONTEXT.md's **Base value**).
   - **What it fixes:** after the first commit, Solid applies the element's `style` itself, and its `style()` sets every key again on any change. A user's reactive `style` that sets a key Wardic animates would overwrite it, even when only another key changed. Mid-animation the next frame would cover it before paint, but once the animation settles nothing commits again, so the user's value would stay. A `style` given as CSS text is written as `cssText`, which wipes every inline key Wardic wrote. Component wraps had both problems already.
   - **The mechanism:** the gate tells the sink every key it holds on the element whenever that set changes (`onHeld`). It does that before the commit that first writes a key, and after restoring a key that dropped out. The binding's `style` from then on is `fallbackStyle(user, held, defaults, base)`: the user's style over the drag defaults and the base style, without the held keys. A CSS-text style is parsed first. A held-keys change re-runs `style` only when it touches a key the element's own style sets (`heldTouches`).
   - **The order:**
     - A frame's Starting-style switches run first, all in one call to the binding's `batch`.
     - `onHeld` runs outside any `batch`: the gate never flushes inside the binding's own update, so Solid applies the element's `style` before the call returns. Solid removes a newly held key, then the commit writes it, with no paint in between.
     - The binding's `batch` wraps nothing else.
   - **The same rule as Motion's:** Motion ignores a changed `style` value for a key that has animated (`render/utils/motion-values.ts:42`).
   - **The hand-back is unchanged** (ADR-0022): a key back at its `style` value is released, the gate writes the user's current value, and the key returns to the element's `style`.
   - **Where it doesn't reach:** `use:ward` and `use:reorderItem` don't own the element's `style` prop. There, a key both write goes to whichever wrote last, as before, and the directive's doc says so.
   - **Rejected:** last writer wins on every surface, as component wraps had it. That would make both problems `wardic.div` bugs too.
4. **The commit and `project` allocate nothing per element** (A5 and A6).
   - An HTML element's patch is written as it is; an svg-inner element's is still routed (ADR-0014).
   - `dashCase` caches each key's name: keys come from animation configs, so the set stays small.
   - `project` builds `transform` by concatenation.
5. **No per-key diff** (A4). It costs time when every key changes, which is the common frame. It would also skip a key that something else wrote since: the Measure pass's commit, a release's restore, devtools.
6. **`ward()` isn't hoisted out of the spread** (C): with no frame going through Solid, the spread re-runs only for a prop change, so hoisting saves nothing per frame.

## Considered Options

- **C, B, A2 and A4** (*Why*, decisions 1 and 5).
- **A signal sink that writes the element itself, with a per-key diff** (prototype A, −62% to −70%): a commit sink in all but name, which would keep two sink shapes.
- **Keep the Effect `commit` and run one fiber per flush** (`Effect.forEach` over the dirty elements): still an Effect object and a run-loop step per element per frame, against the per-frame rules. Not prototyped.
- **The binding applies the user's style itself** (with a diff, skipping held keys) instead of handing it to Solid: it would move a component wrap's user style from wherever the component puts it to the element the ref reaches.

## Consequences

- **Declared behaviour changes:**
  - **`ward().style` stops carrying animated values** after the first commit: a read of it sees the fallback. Read the element for its current values.
  - **A `useWardic` spread onto a component** animates the element its ref reaches, not wherever the component puts `style` (ADR-0021's table, *Amendment (#79)*).
  - **On `wardic.create(Component)`,** a reactive user `style` no longer overwrites a key Wardic holds, and a CSS-text `style` no longer wipes Wardic's keys.
  - **Solid's `batch()`** wraps only a frame's Starting-style switches. Before, it wrapped every flush.
- **Breaking, for Environment and binding authors:**
  - `Renderer.commit` returns `void`, not an `Effect`.
  - `FlushSink` has no `kind` and no `set`.
  - `FlushGateOptions.batch` runs the switches, not the flush.
  - Core is unpublished, so nothing is aliased.
- **Unchanged:** the server render, the Hydration hold, what ends up on the element, `flushPass`, `release` and the restore of a key that drops out.
- **Glossary:** **Reactive path** goes; **Imperative path** means `applyTo` alone, outside a binding. **Starting style**, **Flush gate** and **Base value** say what this ADR decides.
- **#130** (live values in `style`) is filed with the two orders it could take. Either sits upstream of the gate.

## Implementation in #79's PR

- **core:** `Renderer.commit`'s type, and `applyTo`'s `Effect.sync`.
- **test:** the recording Renderer's `commit`.
- **dom:**
  - `makeFlushGate` (`FlushGate.make` since #132, ADR-0041): one sink shape, a plain `commit`, `onHeld`, and the switches in `batch`.
  - `renderer.ts`: the allocation-free commit and `transform`.
  - `svg.ts`: `dashCase`'s cache.
  - `starting-style.ts`: `fallbackStyle` and `heldTouches`.
  - `projection.ts`: the leaving node's plain `commit`.
- **solid:**
  - `element-style.ts`: `createElementStyle`, the switch and the fallback for `useWardic` and `wardic.create(Component)`.
  - `use-wardic.tsx`: the element as its sink, and the spine's `defaultsInProps`.
  - `wardic.tsx`'s component wrap, `presence.tsx`'s plain `commit`, and the docs.
- **The layout lab:** s8's driver mounts per Run, so its effect fires at the driver's first-commit switch, the one `style` change the gate makes inside its flush.
- **Docs:** the README's `ward()`, and the plans' notes on the reactive bridge (`upgrade-targets.md`, `v0.1.md`).
- **The node guard** (`packages/dom/test/gate.node.test.ts`):
  - every sink's target hears its commits (`gate-harness.ts`'s `sinkOf`, `HEARD`, `HEARD_DOM`);
  - the switches run in one `batch` before any commit, and a pass switches nothing;
  - GH1–GH3: the keys held are heard before the commit that first writes one, after a dropped key's restore, and in a pass;
  - G4: a write from an effect a hook ran waits for the next frame;
  - GK3 and GR1: the restore, then the patch.
- **`starting-style.node.test.ts`:** FS1–FS6, `fallbackStyle` and `heldTouches`.
- **solid's browser tier:**
  - `style-fallback.browser.test.tsx`:
    - F1–F4: a reactive or CSS-text `style` keeps the keys Wardic holds, on `wardic.div` and on a component wrap;
    - F5: a spread's `style` re-runs once, at the first commit;
    - F6–F8: a spread onto a component animates its ref's element, whether the component puts `style` on an inner element, takes no `style`, or reads it once.
    - With the held keys left in `fallbackStyle`, F1 and F3 fail.
  - `gate.browser.test.tsx`: the switches in Solid's `batch()`, and a held-keys signal applied before the commit.
  - `use-wardic.browser.test.tsx`: reads frames off the element, not `ward().style`.
  - `measure-pass-timing`'s two in-flush effects: one from a first commit's switch, one from a held-keys hook.

## Measured on the final code

On the bench server, with `wardic-quiet` and Chromium 147 headless.

- **The flush, per Refresh frame mid-flight** (`.tmp/79-flush/`, the *Why* page, built by `build-flush.ts`, which times the gate's own `flush` on both sides. Main's includes Solid's effect drain, inside its `batch`. Main, an A/A copy of main, and this branch, 7 paired reps of 4 rounds, a fresh cross-origin isolated page each; median [p25–p75]):

  | Workload | main | here | here / main | A/A | Clock's callback, here / main |
  |---|---|---|---|---|---|
  | `transform` | 4.35 ms | 1.08 ms | −74.9% [−75.4, −74.5] | +0.5% [−0.2, +1.7] | −58.6% [−61.6, −57.9] |
  | `mixed` | 3.44 | 0.99 | −71.5% [−72.2, −71.4] | −1.5% [−2.8, −1.3] | −61.2% [−61.9, −60.9] |
  | `flip` | 3.85 | 0.68 | −82.6% [−83.0, −82.3] | −1.9% [−8.2, +0.4] | −64.1% [−65.1, −64.0] |
  | `styled` | 5.12 | 1.11 | −78.4% [−78.8, −78.1] | +0.3% [+0.0, +0.8] | −63.3% [−64.5, −62.9] |
  | `partial` | 4.40 | 0.96 | −77.9% [−78.4, −77.7] | −0.2% [−1.0, +0.7] | −59.1% [−59.9, −58.6] |

  - The sampled mid-flight style has the same keys on both sides, and the same values within the frame timing's jitter between pages (8.444 px here against 8.44413 px; main against its own copy, 8.44427 px against 8.44413 px).
  - A first run read the same effect (−72% to −81%), but a test file ran on the box during its first reps and its A/A spread out to −16% and +21%. The table is the rerun on an idle box.
- **`bun run bench:core --base main`** (11 paired reps, N = 1,000): every workload passes in Bun, Node and Chromium. The noise controls read +1.0%, +0.2% and +0.5%, and Node's bytes per frame are unchanged. Core's per-frame path doesn't change: only `applyTo`'s `Effect.sync`.
- **The layout lab** (`.tmp/73-proto/drive.ts`: scenarios 1–10 and the drags 11–14, cold and warm, 5 runs each), against #73's final run, which is main. Every scenario holds the same frames: 0 from a task (s1, s6, s7, s9, s10), 1 after the frame's tick (s2–s5, s8). First steps agree within 0.2 px, every run is clean, and `framesToMeasure` is 0 wherever a scenario measures. The drags read 0 frames behind and 0 release held. s8 now triggers at a new driver's first-commit switch (its scenario, changed).
- **Gates:** `bun run typecheck` (and the layout lab's), `bun run lint`, `bun run test` (66 files, 713 tests) and `bun run test:browser` (65 files, 648 tests; no "optimized dependencies changed" in the log).

## Note (#130, 2026-10-18): the gate's live outputs

ADR-0043 decision 5: `FlushGate.valueOf(id, key)` is an Atom of the element's value for the key, set as each write that changes it lands (from #130's PR 2; PR 1 set it at the commit, which left a value derived from it a frame behind). An element with no output pays one `undefined` check per write. Live values themselves are written upstream of the gate, as this ADR's notes for #130 expected: from PR 2 the binding writes a Live value and a transform key in `style` through the gate, and its `style` prop never carries them.

## Amendment (#209, 2026-10-20): the keys held are told in the binding's batch

Found building the Solid 2 binding (ADR-0045). The gate told an element's sink the keys it holds (`onHeld`) just before that element's commit, outside the binding's `batch`. That relied on the binding applying the change at once, as Solid 1 does. Solid 2 applies it at its flush, after the commit: the element's `style` dropped a key the user's style sets after the gate had written it, so Solid removed Wardic's value. For one frame mid-animation, and for good after a one-frame Snap.

- **A flush, now:**
  1. the Starting-style switches, in the binding's `batch` (before anything is read off the elements: an element's own inline value is saved once its Starting style is gone);
  2. every dirty element prepared: its patch projected, the keys it dropped restored, and a change of the keys it holds noted;
  3. every noted element's `onHeld`, in one `batch`, when there's one;
  4. every prepared patch committed, then the `onCommit`s.
- **A Measure pass's `flushPass`** prepares, tells and commits its own entries the same way, with lists of its own.
- **For Solid 1 nothing changes but the grouping:** its effects ran at each `onHeld`'s write, before that element's commit, and now run at the end of one `batch` before every commit. The per-frame path allocates nothing new: the frame flush reuses its two lists.
- **Tests:** dom's `gate.node.test.ts` GH4 (every element's keys held heard in one batch, after the restores and before any commit; a frame that keeps its keys runs none); solid's v2 `gate.browser.test.tsx` G3 and `style-fallback.browser.test.tsx` F9, which fail with `onHeld` outside the `batch`.

## Amendment (#665, 2026-11-10): a Batch writes its members itself

A Batch (ADR-0069, decisions 10–18) writes each moving member in its own step on the Frame loop's tick, through its writer, and not through the gate. A gate entry is a value record per element, merged by key: the per-element cost a Batch exists to remove (the probe's 1,000 elements retargeted in 0.1 ms against 12.2 ms, `.tmp/564-canvas/dom/`).

- **No key is written twice.** The gate never holds a member's batch keys: the latest driver takes a key (ADR-0069, decision 17), so a Wardic element's own `animate` that takes a member's `x` makes the gate hold its `transform` (the transform keys move together) and the Batch skip that member.
- **Both write in the tick,** before the Refresh frame's paint: the Batch as it steps, the gate at the tick's end. A Batch member has no layout node, so a Measure pass reads none of what the Batch writes.
- Rejected: a gate entry per moving member; a gate hook that runs a Batch's writes at the flush, which puts every DOM write in one place at the cost of a second pass over the moving members.
- **The handover** (PR 4): a Wardic element that takes a member's `transform` writes every transform key the Batch has into its gate entry, seeded at the member's values, so the gate's `transform` keeps them. Giving it back, its spine releases the keys with `keep: ["transform"]` (`["opacity"]` for `opacity`), a new argument: the property drops out of the gate's saved values, so the gate's flush writes nothing over what the Batch draws from its next step.

## Amendment (#1030, 2026-11-30): each element's own projector, and each transform function's text made once

**What happened.** #895's attribution left dom's own per-frame cost, two sites decision 4 had called allocation-free. `project` made a patch object per element per frame, and built `transform` through template literals, a chain of strings per function. `commit` made each number's text. #1030's probe agent measured each piece per call, in Node and in Chromium (`.tmp/1030-probe/`, 1,000 elements, a fresh double per key per frame):

| Per call, B (Node \| Chromium) | `opacity` | `opacity`, `x`, `y` | `x`, `y`, `rotate`, `scale` |
|---|---|---|---|
| all of it | 145 \| 98 | 544 \| 367 | 952 \| 633 |
| the patch object | 56 \| 29 | 56 \| 29 | 56 \| 29 |
| the transform's intermediate strings | | 256 \| 165 | 577 \| 367 |

- **Each number** cost its box (16 \| 12 B) and its text (40 \| 32).
- **`setProperty`** allocates nothing on the JS heap.
- **A layout projection's transform** (`buildProjectionTransform`) cost 887 \| 612 B with no tree scale, and 1,177 \| 829 with a moving one: its array, its `join`, and each term's chain of strings.

**Decided** (#1030's grill, 2026-11-30, Q1–Q15, and the placement at implementation):
1. **Scope** (Q1): the DOM's own patch and strings. The floor is one string per property written, which `setProperty` needs. Anything else is named and decided apart.
2. **Each element gets a projector of its own** (Q2, (c)):
   - **What:** a `project` for one element, whose patch it keeps in its closure and rewrites at its next call, as a machine's `start()` keeps its run's Frame (ADR-0030, decision 11). The Flush gate makes one for each element it registers, and commits each patch before the next call. `project` stays pure: the Starting style, a server render and `applyTo` call it.
   - **Rejected at Q2:**
     - `project(values, into)`: an out-parameter on a pure function, for one Environment.
     - A `WeakMap` by element inside dom: state no caller can see.
3. **The projector rides on the Renderer's value** (the placement, chosen at implementation):
   - **How:** core's `unstable/Projector` puts it there (`attach`) under a key of its own, and the gate reads it (`makerOf`, an `Option`) once, from the Renderer it resolves. `DomRenderer.layer`'s Renderer carries the DOM's.
   - **Why:**
     - A Renderer provided in place of the DOM's has none, so the gate projects with that Renderer's own `project`.
     - The stable `Renderer` keeps its shape, so the release is a patch (#957's rule).
   - **Two placements the grill agreed were found wrong in the code:**
     - **A `Context.Reference` that `DomLive` provides** (Q5) would stay the DOM's under a Renderer provided over `DomLive`'s. Solid 1's `server-render.hydrate.browser.test.tsx` does exactly that, with a Renderer that adds `--custom`.
     - **The gate's DOM edges, `DOM_GATE`** (Q13), go with whichever Environment Solid's `WardicProvider` builds dom's gate on, `TestLive` included, so a headless test's patches would have been the DOM's.
4. **The projector's patch holds text** (Q7): each number as the text `commit` would write anyway, so its box goes. `project`'s output keeps its numbers: its documented `opacity: 0.5`, and what the Starting style reads.
5. **A key set that changes gets a new patch** (Q8):
   - **How:** the projector compares the keys it writes, in order, with its last draw's. When they differ, a new patch holds them, so a key that went is never written again, and the gate gives the element its own value back. Keys only added, or the same keys in another order, get a new patch too, so its keys stay in `project`'s order.
   - **Rejected:**
     - `delete`: it takes the patch to dictionary mode, and the agent measured that at more than today's cost.
     - An `undefined` key: it would change what a patch key means to the gate's restore and to `commit`.
6. **The transform is built from each function's text, made once** (Q6, (b)):
   - **How:** `TRANSFORM_FUNCS` carries each function's `open`, `openAfter` (` translateX(`) and `close` (`px)`), and the loop joins them around each value. The Batch writer and a Timeline value's keyframe (`transformFunctionOf`) read the same table.
   - **Rejected:**
     - A parts array joined, (e), which needs a projector's state for `project`'s path too.
     - One expression per key set, (a+b): a few bytes less, but it covers only the key sets written out, unless the code is generated (`new Function`, which a page's CSP can block).
7. **The projection's transform is built term by term** (Q10), in the same order, with no array and no `unshift`.
8. **Unchanged writes aren't skipped** (Q9): Blink already skips the style recalc for an unchanged value (`RecalcStyleCount` Δ0). A check of our own would save about 0.05 µs a call (0.37 against 0.42).
9. **Out** (Q14):
   - **Two direct callers keep `project`:** a leaving node's commit (`projection.ts`, its gate registration gone) and `Renderer.applyTo`. Each still makes a patch a frame, with the new builder's strings.
   - **An SVG-inner element's `splitPatch`** keeps its routing objects (not measured).
   - **Firefox and WebKit** (not measured).

**Measured:** FB's probe (`packages/dom/test/frame-bytes.run.ts`: 1,000 stand-in elements on dom's gate and Renderer, a fresh double per key per frame), B per element per frame. Node 22.22.3 and 24.22.3 read alike.

| Moving | `main` | the new builders alone | #1030 |
|---|---|---|---|
| `opacity` | 136.3 | 136.3 | **48.3** |
| `opacity`, `x`, `y` | 584.5 | 424.4 | **321.0** |
| a layout projection (delta moving, no tree scale) | 900.4 | 593.7 | **537.7** |

- **The builders** (decisions 6 and 7, the gate projecting with `project`) take 160 B off the plain transform and 307 B off the projection's: the intermediate strings, the array and its `join`.
- **The projector** (decisions 2–5) takes 56–103 B more off every element: its patch object, and the boxes its numbers took on their way to `commit`.

- **What's left is what a style write needs:**
  - each new number's text and its box;
  - the `transform` string;
  - the joins that build it: each term's opening, its values and its close.
- **`main`'s and #1030's `project` drew the same patch on 200,000 seeded values** (a throwaway check against a copy of `main`'s renderer), 92,896 of them projected, odd values (`-0`, `NaN`, `1e21`, `true`, `null`) included.

**Tests:**
- **FB1–FB3** (`packages/dom/test/frame-bytes.node.test.ts`): at most 72, 344 and 560 B per element per frame, red on `main`.
  - Each bound allows a JIT mode that boxes once more (+16 B).
  - Each still fails if one of #1030's sites comes back, the smallest of them the patch object's 56 B.
- **PJ1** (`packages/dom/test/projector.node.test.ts`): over seeded frames whose keys come and go, a projector's patch writes what `project`'s does, key for key, in order, as text. The frames cover transform keys at and off their identity, in their units and others, style keys, a Transform template and a layout projection.
- **PJ2:** a projector hands back the same patch while the keys stay the same, and a new one without the keys that went.

**Mutations:** 5 of 5 caught, each run alone from a copy.
- **FB1–FB3 caught** the gate ignoring the projector.
- **PJ2 and FB1–FB3 caught** a patch made per call.
- **FB2 caught** each function's text made per call.
- **PJ1 and PJ2 caught** a key that went, kept.
- **FB3 caught** the projection's builder back to its array and `join`.

**Cost,** on the bench box, `--base main`, 11 paired reps:
- **`bench:solid`:** passed both runs (the second on the reviewed code, whose per-frame path is the first's).
  - **Bytes per element per round:** Solid 1 −5.0% and −4.4% (80.3 → 76.5 KB, 79.9 → 76.4); Solid 2 −4.5% and −4.7% (79.7 → 76.1, 79.9 → 75.8).
  - **The layout scenes' KB per frame:** −4.6% and −5.6% on Solid 1, −4.8% and −3.7% on Solid 2.
  - **Warm tasks:** every one within ±4%, the control at +0.1%.
  - **The layout scenes' frame times:** the page and list frames swung both ways between runs (page +4.8% then +10.0% on Solid 1, its quartiles −15.5% to +24.8%; +6.3% then −6.5% on Solid 2), so they read as noise.
  - **The scaled scene's frame leaned up in all four readings,** under the gate: +3.6% and +4.5% on Solid 1, +3.4% and +2.6% on Solid 2.
    - **Not the renderer:** timed alone in Chromium, `main`'s `project` + `commit` against #1030's projector + `commit`, on 1,331 elements in 41 alternating blocks (a throwaway page), #1030's read −2.6% to −3.5% with the scene's keys (a projection with a tree scale, a corrected radius and shadow). It also read −5% to −8% with a projection alone, and −2% with plain keys.
    - **Not found:** where the scaled frame's lean comes from.
- **`bench:three`:** every row passed on Node, and every row on Bun but one.
  - **Node:** `meshes/each x10` −0.7%, its bytes a frame equal (0.48 MB).
  - **Bun failed `meshes/each x10` in both runs, twice:** +28.6% and +30.1%, then +31.6% and +33.7%, from 7.8 to 10.5 ms a frame. The row runs none of the DOM's code, and the cause is Bun's minifier, not the code (#1033):
    - built from the same two trees with `--minify-syntax` alone, the row read 8.54 against 8.54 ms;
    - adding `--minify-identifiers` gave 8.92 against 11.59;
    - esbuild's minifier, which a Vite app ships with, gave 8.54 against 8.29.
  - **In the renamed bundle every hot function is slower** (the tween step, the Blend sink, `keepFrame`), with code identical but for its names. GC counts are equal, and the gap holds with JavaScriptCore's FTL tier off, and with its DFG tier off. Over the full workload sequence, esbuild's build still leaned +9.3% (25th percentile −2.6%) and the syntax-only build +4.0% (−0.8%), neither past the gate.
- **`bun run size`** (Q15): every app grew 71–431 B gzip. Four budgets were raised by what they measured: `s1-slim` to 97.7, `s2-slim` to 120.4, `f-slim` to 200.8 and `t2-features` to 255.0. `t2-stage`'s 71 B stayed within 247.2.

