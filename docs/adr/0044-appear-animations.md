# Appear animations: a server-rendered mount animation plays from first paint, and the engine takes it over at mount

#48 gives Wardic an **Appear animation**: an element's mount animation, which the server's markup starts in CSS from first paint, and which the engine takes over at mount, the **Handoff** (CONTEXT.md). Until now, a server-rendered mount animation stood still until hydration.

It lands in three PRs:
1. core's `Machine.startAt`, and dom's `@wardic/dom/Appear`;
2. the Solid spine's mount legs pulled into one builder, with no change in behaviour;
3. the Solid binding's server and client halves.

This amends ADR-0003 and ADR-0021.

## Why

- **A server-rendered mount animation stood still until hydration.**
  - The server renders the **Starting style**, `project(resolveInitial(config))` (ADR-0003), and a hydrating client keeps it until the element mounts (ADR-0021's **Hydration hold**).
  - So `initial={{ opacity: 0 }}` showed nothing from first paint until the JS had loaded and run, and nothing at all with JS off.
- **#48 was filed as a direction, *server-live resume*:** a long-lived engine on a server whose running animations a client hydrates mid-flight. Its "hard parts" named this gap. Grilled, the gap turned out to be the problem: an app's own data already carries server-owned state into `initial` and `animate`.
- **Motion's nearest equivalent is its *optimised appear*,** which in practice only Framer uses (framer-motion 13.4.0, `animation/optimized-appear/`):
  - An inline script starts WAAPI animations on elements marked `data-framer-appear-id`.
  - At mount, `visual-element-target.mjs` asks `window.MotionHandoffAnimation(id, key)` for that animation's start time and starts its own animation from it.
  - Motion cancels the WAAPI animation two frames later (`MotionCancelOptimisedAnimation`).

## Decisions (grilled 2026-10-19, Q1–Q10 all A)

1. **The problem is the gap before hydration, not a server engine (Q1).** Wardic still builds no runtime on a server (ADR-0021, decision 1).
   - Rejected:
     - a long-lived server engine with per-element snapshots: a second Environment, a snapshot format and clock skew, for state the app's data already carries;
     - wall-clock animations alone: one case of decision 2's, an animation that's a pure function of time;
     - parking it.
2. **A CSS `@keyframes` rule sampled from Wardic's own machines (Q2).**
   - The server steps the mount animation through core's machines and the DOM's `project`, and writes it as one `@keyframes` rule. The element's inline style gets `animation: … linear forwards`.
   - What paints before hydration is what Wardic would have painted. The composed `transform` is sampled whole, so `x` on a spring and `opacity` on a tween animate together exactly.
   - With JS off or failed, it plays through and holds its target. No script is needed: the `<style>` falls under the same `style-src` policy the Starting style's inline styles already need.
   - Rejected:
     - WAAPI from an inline script, as Framer does: it needs a `script-src` allowance, and does nothing without JS;
     - native CSS timing per property (`cubic-bezier`, `linear()`): Wardic composes the transform keys into one `transform`, so keys on different transitions can't share it.
3. **One `<style>` in the `<head>` (Q3),** through the binding's head channel: Solid's `useAssets`, which is called after the render and injected before `</head>` (solid-js 1.9.13 `web/dist/server.js:612`, `:654`).
   - An element whose rule doesn't arrive keeps today's behaviour, held at its Starting style. That happens when a render has no `</head>` (unless the app calls `getAssets()`), and for a `Suspense` chunk streamed after the shell, since `renderToStream` injects assets into the shell only (`:366`).
   - The CSS text comes from `@wardic/dom/Appear`, for any binding.
   - Rejected:
     - a `<style>` after the provider's children: a slow parse paints elements before their rule arrives, and the client has to tolerate the extra node;
     - one before each element: an unkeyed node beside each one, which shifts sibling selectors.
4. **An element qualifies whole, when the server knows its whole mount animation (Q4):**
   - **Values:**
     - static or variant-name `initial` and `animate`;
     - every animated key starting from `initial`, since an `animate`-only key starts from the element's computed style, read after mount (ADR-0022);
     - every start and target something `project` writes without the element: no `auto`, no `var()`, no length pair in mixed units.
   - **Any transition:**
     - a finite `repeat` is sampled in full;
     - an infinite one samples one cycle, played with `animation-iteration-count: infinite`.
   - **Not under `AnimatePresence initial={false}`,** which has no mount animation.
   - **Reduced motion (ADR-0029):**
     - the provider's `"never"` and `"always"` are known on the server and pick the rule;
     - `"user"`, the default, adds the reduced rule under `@media (prefers-reduced-motion: reduce)`, so the browser picks as the client would.
   - **An element that fails a rule keeps its Starting style,** and the `wardic.hydration` debug log says why (unreachable: the provider's `appear="explain"` says it since #585).
   - Rejected: qualifying per key, which puts an element's keys out of step.
5. **Variant orchestration in full, through a custom property (Q5).**
   - The element's inline style names only `animation: var(--wardic-aN)`. The head's `:root` defines it once the render is done, when every element's index, its siblings' total and every settle time are known.
   - This is needed because Solid writes an element's `style` before rendering its children (`ssrElement`, `server.js:509` then `:532`), so a parent's inline style can't know them.
   - Rules are still shared between elements; each element costs one `:root` declaration.
   - An undefined `var()` makes `animation` invalid, so an element whose rule never arrives keeps its Starting style for free.
   - Qualification is whole across the tree: a child whose start depends on a parent that doesn't qualify doesn't either, nor a parent under `when: "afterChildren"` with a child that doesn't.
   - Rejected: only what's known as each element renders (`delayChildren`, stagger from `"first"`).
6. **The Handoff, by elapsed time, in the first commit (Q6).**
   - At mount, the run finds its `wardic-…` animation (`getAnimations()`) and starts its machines that far in, velocity included (`Machine.startAt`). *Amended by *Amendment (#724)*: it looks it up in one read of its page, one a hydration pass.*
   - The elapsed time is read at the run's first tick, inside the frame that draws it: `currentTime` there is the CSS's own time for that frame.
   - In the same task, the first commit writes that frame inline and removes the CSS animation (the gate's `beforeFirstCommit`, ADR-0021 decision 6), so no paint falls between. While it ran, the animation's value beat the inline style.
   - A finished animation, `fill: both` holding its end, hands off settled.
   - The rule's name is the hash of the spec: its starting values, targets, transition and reduced motion. A client whose own spec hashes differently logs it in development and continues its own animation at the same elapsed time.
   - Rejected:
     - reading the drawn values back with `getComputedStyle`: a `transform` reads back as a `matrix()`, and velocity is lost;
     - letting the CSS finish on its own, which no gesture or new target could interrupt.
7. **On by default (Q7).**
   - `<WardicProvider appear={false}>` turns it off for an app, and an element's `appear={false}` (on `wardic.*` and `createWard`'s config) turns it off for that one element.
   - Both are read on the server, once.
   - Rejected: opt-in, which leaves the default server-rendered page hiding its content until hydration.
8. **Where the code lives (Q8):**
   - **core:** `Machine.startAt(at)`, which starts a run partway through, stepped in 60 Hz frames (`Machine.CATCH_UP_DT`), as the sampler steps. It has no CSS.
   - **solid:** one pure builder of the mount legs, shared by the spine and the server sampler so they can't drift; the provider's per-render sheet and `useAssets`; the inline `var()`; orchestration resolved at the end of the render; the `appear` props; the Handoff in the spine.
   - **dom:** `@wardic/dom/Appear`, framework-free (ADR-0021's rule for server work, ADR-0041's layout): the sampler, the spec's name, the cache across requests, the CSS text, and the Handoff's reads.
   - Rejected: everything in solid, where each binding would copy the sampler; the sampler in core, which would write CSS (ADR-0036).
9. **Sampled at 60 Hz, then thinned (Q9).**
   - Kept: the stops a straight line can't stand in for, within a tolerance per key below what a screen shows. A bare number is judged by the unit `project` draws it in: 0.1 px, 0.1°, 0.001 of a scale, 0.002 for the rest. A token in a string is judged by its own unit, `px` and `deg` alike; any other by 1/500 of its range, and never finer than the decimals it's written with (a colour channel's whole byte).
   - Measured, `y` 40→0 px and `opacity` 0→1 (`.tmp/48/density.ts`):

     | Mount animation | Every 60 Hz frame | Thinned |
     |---|---|---|
     | spring, default (170/26) | 67 stops, 3,357 B | 21 stops, 1,057 B |
     | spring, bouncy (400/10) | 107 stops, 5,403 B | 44 stops, 2,222 B |
     | tween easeOut 1.2 s | 73 stops, 3,670 B | 16 stops, 806 B |

   - Rejected: every frame, at 3–6 KB per spec; a coarser fixed rate, which cuts a bouncy spring's overshoot peaks.
10. **Delivery (Q10):** this ADR, CONTEXT.md's two terms, and the three PRs above. PR 3 adds frame-traced hydration fixtures, with JS off and reduced motion among them, and a SolidStart `/appear` route with `?hydrate=<ms>` for a phone check.

## Consequences

- **A server render's markup changes:**
  - one `<style>` in the head;
  - an `animation: var(--wardic-aN)` in each qualifying element's inline style.

  Server-rendered entrances move from first paint, and play through with JS off.
- **A server render pays:**
  - 77–122 µs once per distinct spec per process, to sample it (Bun, `.tmp/48/server-cost.ts`);
  - per qualifying element, through the Solid binding: about 8 µs with reduced motion's default `"user"` (two sets of rules), about 6 µs with `"never"`. The rest of a 100-element render costs about 4.6 µs per element (the ssr project in Node, PR 3).
- **The CSS's size:** a rule of 1–2 KB per distinct spec, and one `:root` declaration (about 70 B) per element: 10 KB for 100 elements over three specs, before compression.
- **A client pays at mount:** one `getAnimations()` per qualifying element, and a catch-up of one machine step per 1/60 s elapsed, once per run. Nothing per frame. *Since *Amendment (#724)*, one `getAnimations()` of its page per hydration pass.*
- **Not covered:**
  - a key an SVG element draws as an attribute (ADR-0014) can't be animated in CSS, so that element keeps its Starting style (since *Amendment (#245)*, only one with no CSS property: `width`, `height`, `d`);
  - a mount animation longer than 60 s;
  - a streamed `Suspense` chunk (since *Amendment (#245)*, only one whose late elements are all `createWard` spreads).

## Pinned by

- core, `packages/test/test/combinators.test.ts`, "startAt":
  - the first tick at `at()`;
  - the catch-up's steps;
  - the Frame at `k / 60` equalling 0 plus `k` steps of 1/60 s;
  - `at` read once, at the first tick;
  - settling in the catch-up;
  - no clamping at `MAX_DT`.

  Its dual type is in `packages/core/test/machine.test.ts`.
- dom, `packages/dom/test/appear.node.test.ts` (AP1–AP12):
  - the rule's name, length and stops;
  - every sample within tolerance;
  - peaks kept, discrete flips kept, colours by their quantum;
  - stops equal to `startAt`'s Frames;
  - no rule for an SVG attribute, for unsafe text, or past 60 s;
  - the cache, the name's inputs, the `animation` value, the sheet.
- dom, `packages/dom/test/appear.browser.test.ts` (HA1–HA6, Chromium; Firefox by hand):
  - the element plays the machine;
  - `find` and `matches`;
  - a Handoff with no jump, leaving nothing running;
  - a finished animation still filling;
  - an undefined custom property playing nothing;
  - a delay.

## Implementation (PR 3)

- **On a server:**
  - The provider holds a render's Appear state in its existing context: a new provider component would have moved every hydration key (ADR-0021, decision 4).
  - `serverWard` (`wardic.<tag>`, `createWard`) and the component wrap enter each element. A Variant child joins its parent's group through the server's variant context (`appearGroup`), in render order.
  - `useAssets` writes `<style data-wardic-appear>` with `innerHTML`. Solid escapes a text child, which breaks CSS quoting.
  - A user style's own `animation` is known only when `ward()` is called, so it vetoes the entry after the fact. The element keeps its own `animation`, and its slot stays undefined.
- **Timings:**
  - A child under `when: "beforeChildren"` starts at its parent's settle: the machine's own, stepped in 1/60 s as the sampler does (`Keyframes.settled`, past the rule's trimmed end).
  - Summed in 1/60 s steps, a 0.3 s tween lands just past 0.3 at its 18th step and settles there, but a 0.5 s tween lands just short at its 30th step and settles at the 31st. The settle comes from stepping the machine, not from the duration.
  - A forever-repeating tween is sampled as two runs and the `repeatDelay` after them, with no delay before: one CSS cycle, played `infinite`, its own delay in `animation-delay`. Two runs make the cycle exact for every `repeatType`.
- **The Handoff's start:** `elapsed − animation-delay − the rule's own hold + the client's transition delay`.
  - The difference is a `when` wait the client waited itself. Under it, a child can start a frame before the server's timing said; core's `startAt` holds a negative start.
- **The spec's key:**
  - Canonical text: sorted keys, `undefined`s left out, and an easing by `Easing.nameOf` (the Penner set by name; `cubicBezier`, `steps` and `spring` by their call). An app's own easing function has no name, so its element waits for hydration.
  - Written directly, once per element: built with `Match.value` per value and a sorting `JSON.stringify` replacer, the binding added 26 µs per element; profiled down to 8.
- **Found on the way:**
  - #243: a stagger's `from` (`"last"`, `"center"`) sat in the transition a spring decodes `from` from, and every leg failed. Machines now get a transition without its orchestration fields (`motionOf`).
  - In PR 1: a sampled jump holds to halfway between its frames, and `startAt` holds a negative start.
- **The hydration tests read each frame after its callbacks** (a task posted from `requestAnimationFrame`). Read inside the callback, they saw the engine's previous frame: the engine's tick is a later callback.
- **The hand check, `/appear`** in `examples/solid-start-basic`, with `?hydrate=<ms>`. Headless (`.tmp/48/drive-appear.ts`):
  - hydrated at once, at 300 ms, at 1.2 s, and under reduced motion: every element OK (played by CSS or in its delay, no step at the Handoff, the CSS animation gone);
  - with JS off, each ends at its target and holds; `/ssr` 14/14 with `appear={false}`.

### Pinned by (PR 3)

- `packages/solid/test/appear.ssr.test.tsx`, AR1–AR10:
  - the slot and the head's rule;
  - the off switches;
  - each refusal;
  - reduced motion's three settings;
  - stagger by `from` and direction;
  - `when` both ways;
  - an infinite cycle;
  - hydration keys unchanged;
  - no head;
  - a component wrap and a spread.
- `packages/solid/test/appear.hydrate.browser.test.tsx`, AH1–AH8: server render, then hydration, every frame compared with the machine at its time. That covers a spring and a tween handed off mid-flight, a late hydration, JS off, a stagger, `when`, a loop and reduced motion.
- `packages/solid/test/stagger-when.browser.test.tsx` (f), (g): #243.
- `packages/core/test/easing.test.ts`: `Easing.nameOf`.

## Implementation (PR 1)

- **`Machine.startAt(at)`** reads `at` at a run's first tick. It catches up by stepping `0`, then `CATCH_UP_DT` at a time, then the remainder, stopping at a settled Frame. A negative `delay` is a single step, clamped at `MAX_DT`, so it can't stand in.
- **A negative `at()` holds the start for that long.** PR 3's hydration test found the need. A child under `when: "beforeChildren"` can be let go by its client parent a frame before the server's computed wait ends, and clamped to 0 it ran a frame ahead of its CSS.
- **A spec's machine is a thunk,** built only when its rule isn't cached: a server render builds a mount animation's legs once per spec per process, not once per element.
- **The sampler copies each Frame before the next step.** `springValues` rewrites one Frame per run in place, and the first build's first stop read as the settled one.
- **A rule ends where every later Frame is within tolerance of the settled one,** and draws that Frame as the settled one. A 0.5 s tween stepped in 1/60 s settles a frame after it arrives, when the steps' sum crosses its duration; its rule lasts 0.5 s.
- **A jump holds the Frame before it to halfway, then steps.** A loop's seam (352.5° then 0° on the next frame), a `steps()` easing, a snap, a discrete flip: a line between the two stops drew, on a frame between them, a value the engine never draws. PR 3's hydration test caught a loop spinning backwards. `jumpAt` finds them: a change of text, or a move past its tolerance and four times its neighbours'. Halfway, not a hair before the later Frame: display frames land on the 60 Hz stops give or take a vsync's jitter, and a hold ending 0.17 ms before a stop caught them mid-step.
- **The rule fills forwards, not both.** Through a stagger's delay the element shows its inline Starting style. A reduced rule's first stop has its positional keys already snapped, and the client's snap holds them at their start until the delay ends (ADR-0029); filling backwards showed them snapped early, a step at the Handoff on the phone check's drive.
- **Unsafe text is refused:** `<`, `>`, `{`, `}`, `;`, `\` and `/*` in a declaration. A value from an app's config could otherwise end the `<style>` it sits in.
- **`release` only removes the inline `animation`:** that ends the CSS animation at the task's style update, and a `cancel()` as well changed nothing (a surviving mutation).
- **The elapsed-time read sits at the first tick, not at mount,** so its frame is the one the CSS was drawing. Inside a `requestAnimationFrame` callback, an animation's `currentTime` is the frame's.

## Amendment (#245): SVG attributes, layout nodes and streamed chunks

#245 took up what decision 4 and *Consequences* left out: an SVG element's attribute keys, layout nodes, and a `Suspense` chunk streamed after the shell. Grilled 2026-10-19, Q1–Q6, all A. It lands in three PRs, in this order.

1. **All three, in three PRs (Q1):** SVG attributes, then layout nodes, then streamed chunks, the largest, last.
2. **SVG attributes (Q2): the presentation properties always, the geometry behind `@supports`.**
   - An svg-inner element's keys are attributes (ADR-0014), and CSS can't set an attribute. But a stylesheet's or an animation's value of a property beats a presentation attribute, so a keyframe draws the attribute as its property. At the Handoff the engine writes the attribute in the same task that removes the CSS animation, and the attribute takes over value for value.
   - **Always:** `opacity`, `fill`, `stroke`, `stroke-width`, `fill-opacity`, `stroke-opacity`, `stroke-dasharray`, `stroke-dashoffset`, `stop-color`, `stop-opacity`, `flood-color` and `flood-opacity`, unitless as the attribute is. `pathLength`, `pathOffset` and `pathSpacing` are the stroke dash, so a line drawing itself plays; the `pathLength="1"` beside it never changes and is left to the Starting style.
   - **Behind `@supports`:** SVG 2's geometry, `cx`, `cy`, `r`, `rx`, `ry`, `x` and `y`, in px. Chrome and Firefox draw them from CSS; Safari only in part. A rule lists the ones it writes (`Keyframes.supports`). The binding defines its whole orchestrated group under one `@supports` for every one its members write, so a browser without them keeps the group at its Starting style rather than half of it (decision 4's "whole across the tree", per browser). The reduced block too.
   - **Still waiting for hydration:** `width` and `height`, since `@supports (width: 0px)` holds for HTML in every browser and can't tell whether one draws a `<rect>`'s from CSS (the grilled list had them; found while building); `d`, which Safari has no property for; and `points` and filter primitives' attributes, which have none anywhere.
   - **Thinned by what they mean:** a bare number on an svg-inner element was judged as "the rest", at 0.002, so `cx` from 0 to 100 would have kept nearly every frame. Now a user unit is a CSS px, 0.1; an opacity 0.002; a normalised dash 0.001 of the path.
   - Rejected: the presentation properties alone (a circle growing waits for hydration everywhere); the geometry without a guard (a browser that ignores `cx` in a keyframe holds it still, then jumps at the Handoff).
3. **Layout nodes (Q3): measured past the running animation.** The mount's Measure pass runs at the end of the hydration task, a frame before the Handoff, and clears each node's inline `transform` while it reads; a CSS animation's `transform` beats an inline style, so the box would include wherever the CSS had got. A node whose element still runs its Appear animation (its inline style names its slot, until the Handoff removes it: the flag the grill had in mind, kept by the element) gets an inline `transform: none !important` while the pass reads boxes, which beats an animation in the cascade, then its old value back. The CSS animation's timeline isn't touched: Motion's `MotionCancelOptimisedAnimation` around its measure, without the cancel and replay. Rejected: handing off before the measure (a second Handoff path reading its time away from the frame it draws, which decision 6 chose against); allowing every key but `transform`; refusing them still.
4. **Streamed chunks (Q4): one lazy `<style>` per chunk, moved into the head by the client.**
   - Solid's `$df` inserts a late chunk's server HTML until the page's first delegated event (`_$HY.done`), so a chunk is always inserted, and hydrated at once if the JS is already running. An element in it is at its Starting style only until the JS runs: the gap decision 3 left.
   - **On the server:** once the provider's `useAssets` callback has run (the shell is flushed), every element entering is late. A late element with no late Wardic ancestor renders a server-only thunk after itself, which resolves once its siblings have rendered; the first to resolve writes a `<style data-wardic-appear>` with every entry since the last write, the `@keyframes` this response hasn't sent and their `:root` declarations, and any later one writes nothing. The node is server text with no hydration key: a node that took keys moved the client's and lost list items on the next update (probed).
   - **On the client:** the provider copies those rules into its head sheet and removes the nodes, at setup for chunks that landed before the JS, and through a `MutationObserver` until `DOMContentLoaded` (the stream's end) for later ones, which runs before Solid hydrates the chunk. Copying first keeps a running animation's rule in place through every style update.
   - Rejected: leaving the nodes (a hydrated list keeps a `<style>` between its items, shifting `:nth-child`, until it next updates); a node per element as it renders (orchestration only from what's known then).
5. **A late Variant child of a group led earlier (Q5): a fresh mount from when its chunk lands.** Its CSS starts when `$df` inserts it, so its delay is `delayChildren` and its stagger among that group's late children in the chunk, with no wait on the leader's `beforeChildren`: the leader started at first paint, and CSS can't wait on another element's animation. The client's own timing differs (a chunk that landed before the JS hydrates in one pass with the shell, its items continuing the group's stagger; probed), but the Handoff carries each element on from where its CSS drew, whatever delay the client gives it. A group led inside the chunk plays as in the shell. Rejected: continuing the group's indices (a first late item waiting a stagger step per shell child, long after they finished); holding a late child of an earlier group until hydration.
6. **Delivery (Q6):** an Amendment section per PR's part, here; the README's Appear section; **Late chunk** in CONTEXT.md with PR 3; tests and mutations per PR; `bench:solid` for PRs 2 and 3, which touch client paths; and the SolidStart `/appear` route growing with each, checked on a phone.

7. **A layout node's own `x` and `y` are left out on the server (Q7, asked while building PR 2, A).** The client doesn't draw them: a layout node's transform is its projection's, which owns translate and weaves in only its own rotate, skew and scale (ADR-0016, the renderer's `buildProjectionTransform`). The server's Starting style drew them, so a layout node with `initial={{ y: 40 }}` stood 40 px off until hydration, then jumped, and stayed off with JS off; an Appear rule drawing them would have jumped at the Handoff instead, and one leaving them out would have shown the inline translate through. Now its Starting style and its Appear rule are drawn through its projection at rest (`Projection.AT_REST`), as its first commit draws it: at its box, its other keys animating. Its rule's name says so (`Spec.projected`), so the client's spec only matches a layout node's. Rejected: refusing an Appear animation for a layout node with `x` or `y` (the jump at hydration stays); drawing a layout node's own `x` and `y` on the client, as Motion does, which reopens ADR-0016. *Reversed by ADR-0009 *Amendment (#363)*: the client draws a layout node's own translate on its projection, so its Starting style and its Appear rule draw it too, as the client does.*
   - **No layout animation can start before hydration:** the engine measures a node first in the mount's Measure pass, and a plain node doesn't animate its first measurement, so its first layout animation follows a change after mount; a shift before the JS runs just reflows. The mount pass is the only measurement an Appear animation can still be running for, which is all decision 3 needs to cover.

### Pinned by (PR 1, SVG attributes)

- `packages/dom/test/appear.node.test.ts`:
  - **AP14:** presentation attributes unitless; a line's stroke dash, its `pathLength` left out and judged at 0.001; `cx` and `r` in px, judged as an HTML `x` is, and listed in `supports`; an opacity attribute at 0.002; `width` and `d` refused.
  - **AP15:** a sheet defines a slot under `@supports` for its rules' geometry and the group's the binding passes, the reduced block too, one condition with its properties in order.
  - **AP8** and **AP12** refuse `stdDeviation` now that `cx` plays.
- `packages/dom/test/appear.browser.test.ts`, **HA7** (Chromium and Firefox): a circle's `cx`, `r`, `stroke-width` and `opacity` and a path's dash play the machine from CSS, and the Handoff to attributes draws where the CSS was.
- `packages/solid/test/appear.ssr.test.tsx`, **AR12:** a `<g>` leading a circle and a path, all three under the circle's condition, in both blocks; a rect writing no geometry outside it; a `width` animation held.
- `packages/solid/test/appear.hydrate.browser.test.tsx`, **AH10:** a circle and a line, server-rendered and hydrated mid-flight, every frame the machine.

### Implementation (PR 1, SVG attributes)

- **dom:** `declarationsOf` draws an svg-inner element's routed attributes as declarations: the presentation set unitless, the geometry set with `px` on a bare number, `pathLength="1"` left out, anything else refused with its names. `Keyframes.supports` lists the geometry a rule writes, in order; `Slot.define(play, reduced?, supports?)` files the slot's declarations under `@supports (p:0px) and …` for its rules' and the binding's, the reduced block's under the same condition inside the media query. `thin` takes the tag, and a bare number on an svg-inner element is judged by `svgTolerance`.
- **solid:** `timings` carries each play's `supports` from the rule it already looked up, and notes whether any rule writes geometry. Only then does `groupSupports` walk each entry to the top of its orchestration and gather the group's.
- **Server cost,** a 100-element render (a staggered list of 50 and 50 cards) in the ssr project, five rounds interleaved with main: Appear's share went from about +8.2 to +8.7 µs per element. The first build looked each element's rule up again and sorted an empty condition every `define`, +1.5 µs; skipping the group pass when no rule writes geometry, and the empty condition at once, took it to the half microsecond left, the sheet's per-`define` bookkeeping.
- **Chromium takes a unitless `cx` in a keyframe:** the `px` is pinned by the node and ssr tests (a mutation dropping it passed the browser ones). And `Easing.easeOut` doesn't exist: a first AP14 tween given it ran linear.
- **The hand check:** `/appear` gained a circle growing across and a line drawing itself. Headless (`.tmp/245/drive-appear.ts`), 12/12 OK hydrated at once, at 300 ms, at 1.2 s and under reduced motion; with JS off the circle ends at `cx` 120 and the line drawn.

### Pinned by (PR 2, layout nodes)

- `packages/dom/test/projection-appear.browser.test.ts`:
  - **PA1:** a node registered while its element's Appear animation scales it is measured at its box; the same animation runs on, not restarted; the inline transform is back as it was, at its own priority.
  - **PA2:** `measureLayoutBox` reads past it too.
  - **PA3:** an app's own CSS animation isn't an Appear one, and stays in the box, as before.
- `packages/dom/test/appear.node.test.ts`, **AP16:** a layout node's spec is drawn through its projection at rest, its own translate left out and not judged (a `y`-only one is one stop at rest), though it settles with it, and named apart.
- `packages/solid/test/appear.ssr.test.tsx`:
  - **AR13:** a `layout`, a `layoutId` and a component wrap's layout node: Starting style and rule with no translate, the rotate and opacity kept; a plain element's with it, named apart.
  - **AR3** no longer counts a layout node among the refused.
- `packages/solid/test/appear.hydrate.browser.test.tsx`, **AH11:** a layout card entering with scale, opacity and its own `y`: never drawn off its box, handed off mid-flight, every frame the machine; then a layout change animates from its true box and size, not the scaled box the CSS drew at mount.

### Implementation (PR 2, layout nodes)

- **core:** `Projection.AT_REST`, a node drawn at its own box: no delta, no ancestors' scale.
- **dom:**
  - `Appear.pending(element)`: the inline style still names an Appear slot, so its animation runs, not yet handed off; a string read, no style resolved. The Measure pass's transform reset gives such a node an important `transform: none` while it reads (the restore puts the old value back at its own priority); so does `measureLayoutBox`.
  - `Spec.projected`: the sampler projects each stop with `AT_REST`, judges only the keys a projection draws (not `x`, `y` or the `translate*` keys), and names the rule apart.
- **solid:** `isLayoutNode` and `drawnAtRest` give every Starting style site, client and server, `createWard` and the component wrap, a layout node's values with `AT_REST`; `MountAnimation.layout` reaches the server's spec and the client's Handoff check; the refusal is gone.


### Pinned by (PR 3, streamed chunks)

- `packages/dom/test/appear.node.test.ts`, **AP17:** a sheet's `css()` writes what's new since its last call, a rule the head sent not again, the slots defined since; `chunkStyle` wraps it, "" for none.
- `packages/dom/test/appear.browser.test.ts`, **HA8:** a chunk's `<style>` adopted into the head, its node gone, its element's animation the same one, running on; in an iframe document still loading, a chunk landing later is moved as it lands, and after `DOMContentLoaded` nothing watches.
- `packages/solid/test/appear.ssr.test.tsx`, **AR14** (`renderToStream`, piped): one keyless `<style>` in the chunk, after its first root; the rules the head didn't send; the shell group's late children staggered among themselves from 0; a group led in the chunk as in the shell; the head holding none of the chunk's slots.
- `packages/solid/test/appear.hydrate.browser.test.tsx`, **AH12:** a list's items streamed in a chunk that lands before the JS (`serverStreamPage`, the chunk placed by its own `$df` script): each plays from the landing, every frame the machine through the Handoff; no `<style>` among the items after hydration; a later list update keeps them in order.

### Implementation (PR 3, streamed chunks)

- **dom:** `Sheet.css()` writes what's new since its last call. `chunkStyle(css)` is a late chunk's `<style data-wardic-appear-chunk>` as server text. `adoptChunks(document)`, once a document, moves each into a head `<style>`, those already there at once, and while the document is loading a `MutationObserver` the rest, until `DOMContentLoaded`.
- **solid, server:** `serverAppear` writes a batch at a time. Its `css()`, the head's, marks the shell flushed. An element entered after is late, and the chunk's root when no late element is around it (`within` counts the late elements a render is inside). `wardic.<tag>` and `wardic.create` render a root as `[element, thunk]`, the thunk `{ t: chunk() }`, server text with no hydration key. `timings` takes the batch: a group's children are those in it, and a leader outside it is waited on by no one.
- **solid, client:** the provider calls `adoptChunks(document)` while hydrating, before its subtree hydrates.
- **Server cost,** the 100-element render of PR 1's measure, five rounds interleaved with main: level, Appear on and off. A first build cost about +0.4 µs an element both ways: a `WeakMap` from each server ward to its entry, and a closure, an `Option` and a `Bool.match` per element for what only a late element needs. The ward keeps its entry under a symbol now, and an element in the shell, nearly all, renders through guards that allocate nothing.
- **An equivalent mutation:** making a second `adoptChunks` call skip its sweep once the document is watched survives every test, and changes nothing a page sees. The guard holds only while the document loads, when the observer moves each chunk as it's inserted.
- **Not covered:** a chunk whose late elements are all `createWard` spreads has no root to write its style: those elements keep their Starting style until hydration, as before.
- **Seen on the way:** a chunk landing after hydration mounts its items as late joiners, with no stagger of their own (index 0, total 1), yet they stagger as the CSS did. The Handoff starts each run its CSS delay in (`startAtOf`), a negative start, which holds it.
- **The hand check:** `/appear` gained a list its shell leads, its items streamed `?data=<ms>` after. On a production build, headless (`.tmp/245/drive-stream.ts`, `.tmp/245/trace-late.ts`):
  - the chunk before the JS (`?data=300&hydrate=1500`), reduced motion too: every item OK, no chunk style left, the list's children only its items;
  - after the JS (`?data=1200`): the style landed in the list and was moved before the chunk hydrated, and the items faded in staggered.

## Note (#448, 2026-10-28): a key already at its target isn't sampled

The client's first Retarget starts no Leg for a key already at its target (ADR-0005, *Amendment (#448)*), so the server leaves one out too: a key whose `initial`, coerced to its target's shape, is its target isn't in the rule, and an element whose every key is there has none, as one whose `initial` equalled its `animate` had none before. The two specs stay one, and the Handoff matches (`keyOf`). An `auto` already at its target no longer stops the rule. Pinned by AR21 and AH13. *Note (#1004):* a transform key already there, beside a transform key that moves, isn't sampled but held in every stop at its value, since the rule's `transform` replaces the element's whole (*Amendment (#1004)*). *Note (#1018):* a key there whose transition gives it a velocity is sampled, as the client kicks it, unless the mount starts at its `animate` (*Amendment (#1018)*).

## Amendment (#585, 2026-11-04): the provider's `appear="explain"` says why an element waits

**Found writing the Server rendering guide (#558).** Decision 4 had a `wardic.hydration` debug log say why each element that fails a rule keeps its Starting style. It could never be seen. The provider logged it with `Effect.runSync`, outside the app's `env`, since a server render builds no runtime: Effect's default level, `Info`, dropped it, and no logger or level an app merges into `env` reached it.

**Grilled on #585: C, then `appear="explain"`.** The rejected options:
- **A. Log it through `env`'s logger and level.** A server can't build `env`: it holds `DomLive`, which needs a page, and Effect builds a Layer whole, not its logging part alone.
- **B. Warn in development** for an element that has an `initial` but can't play. Solid 1's server build has no `DEV`, so it would rest on `process.env.NODE_ENV`, which some runtimes (Workers) don't have; and most refusals aren't mistakes (`appear={false}`, a key with no `initial` on an element with no entrance).
- **D. Drop the log,** and rely on the guide's list of what plays.

**Decided.**
1. **The provider's `appear` also takes `"explain"`** (both bindings). It plays every element as `true` does, and the server says, at Warning, why each element that doesn't play waits for the JavaScript, as the render finds it: `wardic.appear: <div> (width) waits for the JavaScript: width's start and target don't take one shape`. An element is named by its tag and the keys its mount animates: a `w.*` element's `class` and `id` don't reach its ward on a server. It's logged with Effect's own logger (`Effect.runSync`), for the reason above.
2. **Without it, nothing is kept or said:** the reasons the debug log collected for every element are gone, and so is the log.
3. **Every refusal is said,** the intentional ones too (`appear={false}`, no `initial`): the provider asked. An element whose two plays, normal and reduced, fail alike is named once.

**Tests:** AR30 (Solid 1) and AR25 (Solid 2): a page with an element that plays, one with no `initial`, one with a length in two units and one whose style sets an `animation` says three lines under `"explain"`, in render order, and nothing under `true` or no `appear`. Both fail without the fix.

## Amendment (#706, 2026-11-12): a Batch's members

A `createBatch` member's server start (ADR-0069, *Amendment (#665)*, Q63) stood at `initial` until hydration: its entrance played once the page's JS had run. A Batch's members each have their own targets, so a rule per member (this ADR's per-spec rules) is a thousand rules for a thousand members. Grilled 2026-11-12, Q1–Q21; built in two PRs, core's and dom's (#723), then the bindings'.

**Decided.**
1. **Both bindings, both forms and `Reorder.BatchGroup`, the entrance alone (Q1, Q16).** A server has no exits or gestures. A Batch Reorder group's `initial` keys but `x` and `y` move to their identity as an item enters (Q20, found here: they never moved, ADR-0072 *Note (#706)*), so its entrance is a fade or a grow at each item's place; its places don't move.
2. **Opt-in, a Batch's own `appear: true` (Q21, amending Q5's default).** A Batch that doesn't ask draws its start as before, and the provider's `"explain"` says nothing of it. Elements keep theirs on by default. The provider's `appear={false}` turns a Batch's off too.
3. **One rule a set of transitions, each member's own values as custom properties (Q2 A).**
   - The rule's stops are each key's progress, sampled from a core Batch of one member at 60 Hz (the client's own stepping) and thinned by `thin` at the key's tolerance at its longest move, rounded up to a power of two: the span, part of the rule's name, so Batches whose longest moves are near share a rule.
   - A key every member that moves shares the start and target of is written into the rule; one whose values differ reads `--wardic-<key>0` (start) and `--wardic-<key>1` (target) from the member's element, a stop `calc(var(--wardic-x1) * 0.29199)`. A member that doesn't move plays nothing and shares nothing.
   - When a transform key moves, the rule's `transform` is the element's whole: every transform key off its identity is in it, as it is or as the member's own.
   - **Members whose transitions differ** (a Default transition toward a scale of 0 is its own) are groups: a rule, and a slot, each.
   - Rejected: a `linear()` easing on a single `to` keyframe (keys on different transitions inside one `transform` can't share it, decision 2's reason; Safari 17.2 and later); a rule per member (1,000 places, about 1 MB).
4. **A `:root` slot per rule group, each member's delay its own (Q2, Q6; amended after PR 1, Q17).** Under `"user"`, only a stylesheet can pick the reduced rule, so a group's slot (`--wardic-aN: <rule> 0.82s linear 1 forwards`, no delay) is defined twice, the reduced one under the media query. A member's inline `animation` names the slot and gives its own delay as the shorthand's second time, `var(--wardic-a3) 0.035s`. A longhand `animation-delay` after a `var()` shorthand left the inline `animation` unreadable (probed in Chromium and Firefox), which `Appear.pending` reads; a delay in the slot too would be a third time, and the member's `animation` invalid.
5. **Each member's delay is its stagger by its rank among the members that move (Q2),** the count the client's change makes.
6. **The Handoff, per member (Q3).**
   - Core's `Batch.retarget` takes `startAt: (slot) => seconds`, read at the member's first step in a start pass before the loops (which only clear a flag): the keys the change turned at that time, a spring by its closed form and a tween by its curve, from the speed they came with; its other moving keys a step on.
   - The first change after members arrive running their Appear animation (the arrival's, or a Batch Reorder group's own first), whichever comes first, starts each so, and every change before that one's first step starts them the same way, a member arriving then among them: none is let go at that step from a start it was never drawn at.
   - A client looks for them only while it hydrates and its Batch asked (`appear: true`): a member's element running a Wardic element's own Appear animation, under a Batch that didn't, stays that element's. Under one that did, the Batch's slot is the member's `animation`, which vetoes the element's own (its own style sets one), and `Appear.find` passes over a Batch's rule (two hashes in its name, an element's one), so a Wardic element there doesn't take its Batch's animation for its own; its own entrance plays from hydration.
   - The page's Appear animations are read once a task (`Appear.findAll`, one `document.getAnimations()`), each member's matched by its element, released in that task. Members a change didn't move are released after its first step, or at once when nothing moves.
   - **Measured (Q3):** Chromium's `Element.getAnimations()` costs about a whole document's sort each (1,000 members in one list: 5.6 s for all of them, the document's 5.6 ms; 5,000: 174 ms; in rows of 50, 0.6 and 6 ms). Firefox's per-element reads are cheap, its document's 2 to 19 ms. ADR-0044's per-element `find` paid the same with many Appear elements: #724, *Amendment (#724)*.
7. **No rest snap at the Handoff (Q8).** The shared curve can't make each member's rest snap (0.5 px past a 5 px move), so a member's start partway is drawn where its closed form has it, unsnapped (`valueAt`'s `rests`), and lands at its next step, as at any landing: at most 0.5 px, or 0.005 of opacity.
8. **Names (Q9).** The rule's name is `wardic-b<hash(key)>-<hash(keys, shared values, spans)>`, `key` the member's transitions as canonical text and whether motion is reduced or skipped (`batchKeyOf`, the same on both sides). In development, a client checks the first part (`Appear.matchesBatch`) once per rule it meets, and notes a mismatch at Debug; members' values aren't checked. A production build has no check (Solid's `DEV`), and no `batchKeyOf`.
9. **What waits (Q4):** a transition holding an ease with no name (the whole Batch); a member whose own `style` sets an `animation` (it keeps it, and still counts in the stagger); a value that isn't a finite number.
10. **Reduced motion and `skipAnimations` (Q6):** as an element's. A 0 s tween lands as its delay ends, at that very time (core's `Batch`, found here), so a skipped Batch's rule is 0 s at the targets and reduced motion's Snap is at its first stop.
11. **Late chunks and SVG (Q7):** a Batch in a streamed chunk plays when a Wardic element in that chunk brings the chunk's CSS (Solid 1's thunk, Solid 2's head patch); with none, its members wait. An SVG member's `rotate` or `scale` turns about the SVG's origin until the Handoff; `transform-box: fill-box; transform-origin: center` in its own style is the remedy.

12. **Its cost to a client that doesn't take one over (Q11).** The Handoff's code (`batch-handoff.ts`, with dom's `findAll`, `matchesBatch` and `elapsedOf`) loads with `import()` the first time a hydrating Batch has a member running its Appear animation, its members drawn by their CSS meanwhile. *Amended by *Amendment (#724)*: the page's read and `findAll` load with every hydrating client, shared with an element's Handoff.* dom's `pending`, `release` and `PREFIX` are a module of their own (`appear-slot.ts`), as a bundler puts a module in one chunk: with the reads, they kept the reads in the first chunk. `bun run size --base main`: `s1-batch` +0.7%, `s2-batch` +0.6% gzipped (+1.3% and +1.1% before the split). A client-only Batch pays one boolean at setup: `bench:solid --batch --n 1000` against `main`'s source, 2 runs each, its change 0.385 and 0.370 ms against 0.380 and 0.360, its frame 0.800 and 0.740 against 0.770 and 0.790, its mount 6.6 and 6.7 against 6.2 and 6.6 (within `main`'s own spread); `bench:core --base main`'s Batch workloads level in Bun, Node and Chromium (B28's step).
    - **The Handoff, measured (Chromium, a grid in one parent):** at 1,000 members the longest frame as it hydrates is 33–50 ms (the reads 9.6 ms), against 16.7 ms without; at 5,000, 367–383 ms (the reads 188, the start pass 6, the release 2; the rest the browser drawing again as 5,000 composited CSS animations end), against 16.8. The reference says so, and opt-in leaves it to the app.

**Found on the way, in core's `Batch`:** a step of 0 s landed every spring of a member whose keys run their own transitions on its target (`stepRuled` skipped the matrix at `dt <= 0`), live on a Clock tick of 0 s (#723); and a 0 s tween held its start a step past its delay's end (its resolved duration, `Number.EPSILON`), landing now by its duration as given.

### Pinned by

- core, `packages/core/test/batch.test.ts`: B23–B26 (`startAt`), B27 (a 0 s step), B28 (a 0 s tween at its delay's end).
- dom, `packages/dom/test/appear.node.test.ts` AP18–AP21 (the rule against each member's own Batch, its shapes, names and spans, the sheet's slot); `appear.browser.test.ts` HA9–HA12 (one rule, each element its member, in Chromium and, by hand, Firefox; the Handoff; `findAll`; `find` passing over a Batch's rule).
- solid, `batch-appear.ssr.test.tsx` BS1–BS8 on each binding (the rule and slot, opt-in and the off switches and `"explain"`, reduced motion and a skip, keyed, groups, late chunks, a Batch Reorder group, a stagger over the members that move); `batch-appear.hydrate.browser.test.tsx` BH1–BH8 on each binding (a member beside a Wardic element frame for frame through the Handoff, a staggered grid against each member's Batch, a late hydration, JS off, reduced motion, a group's fade, a Wardic element on a member's element and a vetoed member, a Batch without `appear` leaving a Wardic element its own); `reorder-batch.browser.test.tsx` BG11 (Q20).

## Amendment (#724, 2026-11-12): one read of the page for a hydration's elements

Decision 6 had each element find its animation with a `getAnimations()` of its own at mount. Chromium's `Element.getAnimations()` costs about a whole document's read each, so a page of N Appear elements paid for the page N times: in one parent, 7.3 ms for 100, 350 ms for 400 and 5.4 s for 1,000, where one document read costs 1.2, 3.9 and 15 ms (Chromium 147; the probes and logs are in `.tmp/724-element-appear/`). Grilled 2026-11-12, Q1–Q7, and Q8 on the measure.

**Decided.**
1. **Only an element whose inline style names its slot looks (Q1).** `Appear.pending` reads its inline `animation`, with no style worked out. An element the server gave no Appear animation reads nothing, and a page with none reads nothing at all.
2. **It looks in one read of its page, still at mount (Q2, Q5).** The first element that looks reads its page's Appear animations (`Appear.findAll`, one `getAnimations()`), kept until the next microtask checkpoint, and each element that hydrates before then looks its own up there (`Appear.findIn`, which passes over a Batch's rule as `find` does). The read is solid's (`pageAnimationsOf`), shared with a Batch's Handoff (*Amendment (#706)* decision 6), whose cache it was. dom's `find` and `findAll` read at every call, as before. The elapsed time is still read at the first tick.
   - **One read a hydration pass:** probed on both bindings, a pass makes all its lookups before a microtask checkpoint, the shell's and a late chunk's alike, so each pass reads once. A lookup after one reads afresh.
   - **Two where both kinds hand off:** a page whose elements and a Batch that asked (`appear: true`) take theirs over reads twice, the elements' at mount and the Batch's at its change's first step, a frame later.
   - **Rejected:**
     - looking it up at the run's first tick instead, to share the frame's read with a Batch's: the Handoff lazy, its check moved out of the first Retarget and this decision reopened, for a read saved where both kinds hand off;
     - the cache inside dom's `findAll` or `find`: a published function caching unannounced, and stale after a `release` in the same task.
3. **One page read on every engine (Q6).** Firefox's and WebKit's own reads are cheaper than their document's: 1,000 elements in one parent cost 6.8 against 8.4 ms in Firefox 148 and 12 against 16 in WebKit 26.4, and one element's read beside 1,000 others running at most 0.02 ms against 1.9 and 3.3. Only timing tells Chromium's cost apart, and each read's style recalculation blurs it. Rejected: a lone element reading its own (Chromium one more document read a pass); choosing by the browser's name.
   - **Measured (Q3):** each example app built for production (`solid-start-basic`, `solid2-start`), a server-rendered `ul` of N Appear `li`s in one parent, hydrated 600 ms in. The hydration task, from the route's first line to its task's end, medians of 7 loads, two runs, `main` → branch:
     - **Chromium:** Solid 1, 30 → 25 ms at 100, 428 → 47 at 400 and 6,223 → 97 at 1,000; Solid 2, 37 → 31, 403 → 57 and 5,852 → 114.
     - **Firefox:** within 2 ms of `main` at 100, and at 400 on Solid 1; 2–3 ms slower at 400 on Solid 2. At 1,000, 146 → 151 on Solid 1, level on Solid 2 (188 → 188).
     - **WebKit:** within 1 ms at 100, and 2 ms at 400, where the runs disagree; at 1,000, 108 → 114 on Solid 1 and 131 → 136 on Solid 2.
     - **The first frame,** the engine's tick: level on every engine.
     - **Accepted after the measure (Q8):** a gate was set at Firefox or WebKit slower beyond the runs' spread; at 1,000 they were, by about 5 ms in 110 to 190, against Chromium's seconds.
4. **A page is a document or a shadow root (Q7).** A document's `getAnimations()` doesn't reach into its shadow trees, in all three engines, so the read is the element's root's (`getRootNode()`), and `Appear.findAll` takes a `ShadowRoot`. WebKit plays a document's `@keyframes` on an element in a shadow tree (Chromium and Firefox don't), so a document's read would miss it there, and its `forwards` fill would hold over the engine's inline style. A Batch's Handoff reads its member's root too; it read the document before.

**Consequences.** A client pays one `getAnimations()` of its page per hydration pass, where it paid one per element. dom adds `Appear.findIn`, and `findAll` takes a shadow root. The read and `findAll` load with every hydrating client now, not with a Batch's Handoff chunk (*Amendment (#706)* decision 12): `bun run size --base main`, +0.0–0.2% gzipped on every app, dom's share +0.1–0.2 KB and solid's +0.3 KB minified; `s1-slim` 99.2 → 99.4 KB and `s2-slim` 120.5 → 120.8 (over their budgets of 97.9 and 117.9 on `main` already); `s1-batch` and `s2-batch` level.

### Pinned by

- dom, `packages/dom/test/appear.browser.test.ts`: HA13 (`findIn`: the element's own, none for a Batch's rule or an app's own animation), HA14 (`findAll` of a shadow root, which the document's read misses).
- solid, `appear.hydrate.browser.test.tsx` on each binding, AH16–AH19 on Solid 1 and AH15–AH18 on Solid 2: a list reads its page once and no element its own; no slot, no read; a shell's pass and a late chunk's, a read each; a card in a shadow root taken over from its root's read. `batch-appear.hydrate.browser.test.tsx` BH9 on each binding: BH1's member and Wardic element in a shadow root, two reads of the root.
- Mutations, each failing at least one: per-element reads, no `pending` check, `findIn` keeping a Batch's rule, the document for the root, a read kept past its task.

## Amendment (#1004, 2026-11-29): a transform key already at its target is held in every stop

**What happened.** Found in #887's build. Since *Note (#448)*, an element's rule leaves out a key already at its target, as the client's first Retarget starts it no leg. That holds for a key with a property of its own, such as `opacity`: the element's inline Starting style keeps it. But every transform key is drawn in one `transform`, and a stop that writes it replaces the element's whole. So a still transform key beside one that moves was dropped from every stop, and the element jumped while the CSS played. The client writes its still keys beside the moving ones (`Spine.ts`, its keys already there), so it jumped back at the Handoff. Probed on Solid 2's server render, `main` at 57694dc0:
- **x 10 still beside a rotate from 0 to 45:** the Starting style was `translateX(10px)`, and the rule's first stop `transform:none`, then `rotate(…)` alone. It jumped to x 0.
- **A still `transformPerspective: 600` beside a moving `rotateY`:** it played flat, `perspective(600px)` in no stop (#887's depth).
- **A still `scale: 2` beside a moving `y`:** it shrank to 1.
- **Fine already:** a still `opacity` (its inline style keeps it), a still identity such as `scale: 1` (it draws nothing), and a Batch's rule, which writes the keys its members hold in each stop (AP19).

**Decided** (#1004's grill, 2026-11-29, Q1–Q8, and Q9–Q11 asked once built, each the recommendation):
1. **Held, not sampled** (Q1, (a)): such a key is drawn in each stop at its value, merged under the legs' values (`together`), and starts no leg. So the rule's length and the time it settles, which a `when` reads, are the client's. Its values join the key's text, since the rule is named and cached by it: two elements that differ only in a held key play rules of their own.
   - Rejected: sampling it from its value to itself. A transition of its own, as `x: { duration: 3 }`, would time the rule's settle past the client's, which runs no leg for it.
   - Rejected: declining the rule beside one, which would lose the entrance for a common `initial={{ y: 20, scale: 2 }}`.
2. **Transform keys alone, wherever the rule writes a `transform`** (Q2, Q10): beside a moving transform key, and beside any moving key on a layout node, drawn through its projection, or a templated element (#443), whose rule writes a `transform` in every stop (`writesTransform`). A key with a property of its own stays out, as *Note (#448)* has it, and so does a transform key where the rule writes none, the element's inline style holding it. An identity is held too, though it draws nothing: it names its rule apart from the same element's without it. The review found the layout node and the template (Q10): beside a moving `opacity`, their stops wrote `transform:none` and `perspective(500px)`, and the held x was lost.
3. **One field, both sides** (Q3): the mount animation's `held` (core's `AppearHandoff.MountAnimation`), each key it leaves where it is, at its value. The server gives every key its `moving` filter leaves out; the client's spine gives its keys already there (`there`) to the development check. dom's `heldOf` picks, on both sides, the transform keys where the rule writes a `transform`: the sampler's held keys, and the key's text, `held` in it only when it holds any, so every other element's rule is named as it was. The field is given as it is, `undefined` or empty for none, rather than left out (Q9): leaving it out cost 50 B minified in every app, and `heldOf` reads all three the same.
4. **A gap found, filed** (Q4): the server's check of a key at its target compares the values alone, while the client kicks one whose transition gives it a velocity (TH10). #1018.
5. **The record** (Q6): this amendment, a *Note (#1004)* on *Note (#448)*, and patches for `@wardic/dom` and `@wardic/core`, core's in its own words (#609).
6. **The size, accepted** (Q9): `f-slim`'s budget raised by what it measured (below).
7. **A gap the review found, filed** (Q11): a Path (#438) whose target leaves an axis still. The client puts that axis back among the keys it moves (`withPathAxes`), and the server doesn't, so its Path leg draws that axis from 0, over the held value. #1019. *Note (#1019):* fixed, the server's moving keys going through `withPathAxes` too (*Amendment (#1019)*).
8. **The review's other finds:** the two bindings' tests share `stopsOf` and `animationOf` (`appear-markup.ts`); `specOf` builds its machine once; `enterServer` names its predicate once.

**Tests** (Q5), each failing on `main` first:
- **AR32** in both bindings' `appear.ssr.test.tsx`: a still x, a still depth and a still `scale: 2`, each held in every stop, x's first stop its Starting style's `translateX(10px)`; two elements that differ only in the still x, a rule each; a parent holding x on a 3 s transition of its own, whose rule is as long, and whose `beforeChildren` child waits as long, as beside the same parent with no held key; a still x beside a moving `opacity`, no `transform` in any stop; and the same on a layout node, x held on its projection (`translate3d(10px, 0px, 0px)`), and on a templated element, x held through the template.
- **AH19** in Solid 2's `appear.hydrate.browser.test.tsx`: a card whose x is 10, beside a rotate, draws x 10 in every frame, before, at and after the Handoff, and the development check finds the server's animation its own.

**Mutations,** each run alone from a copy, on the final code, 7 of 7 caught: the held keys not drawn (AR32, AH19), left out of the key's text (AR32), sampled as legs (AR32's `when`), held where the rule writes no `transform` (AR32, Solid 1's AR21), a layout node's and a templated element's not held (AR32), a non-transform key held (Solid 1's AR21), and the client's check not given its keys there (AH19).

**Cost** (Q7): no bench. A rule is sampled once a spec, cached across requests, and the client's change is the development check's. `bun run size`: every app but `f-slim` grows 8 B minified, between −11 and +13 B gzip. `f-slim`, whose client ships the server's sampler (Foldkit's walk, #850), grows 110 B gzip (249 B minified), 204,382 to 204,492 B, its budget raised to 199.7 by what it measured (Q9).

## Amendment (#1018, 2026-11-29): a key at its target that its transition kicks plays in the rule

**What happened.** Found by #1004's grill. *Note (#448)*'s check of a key already at its target (`atTarget`) compared the values alone. The client's first Retarget leaves a key there only when its transition gives it no velocity, unless the mount starts at its `animate` (#475). A key whose transition gives one is kicked, Motion's `valueTransition.velocity`: a spring's out and back, an inertia's gliding to its bound. So the server's rule left out a key the client moves. Probed on `main` at 14ff566f, with `initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }}`:
- **A spring kick** (`velocity: 800`): the client's x went out to 23.5 px and back to 0. The rule faded `opacity` alone.
- **An inertia kick** (`velocity: 800, max: 50`): the client's x went out to 112.7 px and settled at 50.7. The rule faded `opacity` alone, so the Handoff took over a glide already under way.
- **A kick alone**, x the only key: no rule at all, so the element waited for the JavaScript.
- `RetargetLegs.legsOf` already gives a spring and an inertia their transition's own `velocity`: an inertia entrance where x moves was sampled fine.

**Decided** (#1018's grill, 2026-11-29, Q1–Q6, and Q7 asked once built, each the recommendation):
1. **The server reads the kick as the client does** (Q1, (a)): the spine's `givesVelocity` moves to `RetargetLegs`, beside `transitionForKey`, and both sides read it. On the server, a key at its target moves when its transition gives it a velocity other than 0, on a mount that doesn't start at its `animate`. The rule then kicks it from first paint, and the two sides' mount animations match, so the development check holds.
   - Rejected: declining the rule beside one, which loses the element's whole entrance, its fade among it.
2. **On the transition the server samples** (Q2, (a)): the kick is read from the server's own transition, a list of names' merged one (`VariantTarget.mergedOf`), as every key it samples is. The client runs each name's keys on its own; that divergence, where the names' transitions differ, is the server's for every key, and is left as it is.
3. **The record** (Q4): this amendment, a *Note (#1018)* on *Note (#448)*, and patches for `@wardic/dom` and `@wardic/core`, core's in its own words.
4. **A number alone is kicked** (Q7, (a)): the review found that a string kicked, an `auto` the element gives, went through `playable` and declined the whole rule, losing the element's fade, where *Note (#448)* had played it. A string can't be kicked: the client's `height: "auto"`, given a velocity, stayed at 40 px through its mount. So the server's `kicked` asks for a number, and a string at its target is left out as before. The client still runs its leg for such a key, which draws nothing, so in development its check may note the element's animation as another's: accepted, for a rare case. A kicked depth, a number, still waits for the JavaScript, as a moving one does (#887).
5. **The review's other finds:** the server's check is a named `kicked`, which a quiet mount doesn't call, as the spine's never asks; `givesVelocity` is statements, as it runs per key per Retarget; the tests' `xIn` joins `appear-markup.ts`.

**Tests** (Q3):
- **AR33** in both bindings' `appear.ssr.test.tsx`: a spring kick beside a moving `opacity`, out past 5 px and back to 0; an inertia kick, gliding to its `max`, 50; a kick alone, with a rule now. Unchanged: a mount that starts at its `animate` plays nothing, a velocity of 0 leaves x out, and a kicked `auto` height is left out, its element's fade playing (Q7).
- **AH20** in Solid 2's `appear.hydrate.browser.test.tsx`: a card's x kicked by its spring's velocity moves before hydration, the development check finds the server's animation its own, and it lands at 0.
- Each new behaviour fails on `main` first.

**Mutations,** each run alone from a copy, on the final code, 5 of 5 caught: the server's check without the velocity (AR33, AH20), its velocity read on a quiet mount (AR33), a velocity of 0 a kick (AR33), a string a kick (AR33), and the spine's own check without it (Solid 1's TH10, AH20).

**Cost** (Q5): no bench. A rule is sampled once a spec, cached across requests, and the client's check is the one it had, moved. `bun run size`: the apps 1 B more minified, between −20 and +19 B gzip as the code moved. `f-slim`, whose client ships the server's sampler (#850), grew 16 B gzip (85 B minified), and `t2-stage` 6, each just over its budget: raised to 199.8 and 246.6 by what they measured (Q5).

## Amendment (#1019, 2026-11-29): a Path's still axis goes along it from its own value

**What happened.** Found by #1004's review. A Path (#438, ADR-0065) couples `x` and `y`: with either retargeted, the client's spine puts the other back among the keys it moves, to its own target (`RetargetLegs.withPathAxes`). The server's `enterServer` didn't, and `legsOf`, given no current values on a server, started and ended the axis it lacked at 0. Probed on `main` at 8b9a8b19, `initial={{ x: 10, y: 0 }} animate={{ x: 10, y: 50 }}` on a tween with `path: arc()`: the Starting style was `translateX(10px)`, the rule's first stop `transform:none`, its midway one `translateX(-12.5px) translateY(24.4px)` and its last `translateY(50px)`, the arc of an element with no x. So the element jumped to x 0, followed the arc from there, ended at the wrong x, and jumped back at the Handoff. #1004's held x was there, under the Path leg's own. With both axes moving, the rule was right.

**Decided** (#1019's grill, 2026-11-29, Q1–Q5, and Q6–Q7 asked once built, each the recommendation):
1. **As the client does** (Q1, (a)): the server's moving keys go through `withPathAxes`, so the still axis goes along the Path from its own value and ends there. Its still keys are worked out before, by `moves`: one the Path puts back stays among the held keys, as the client keeps it among its keys already there, so both sides' mount animations match. Its held value sits under the Path leg's, which draws it.
   - Rejected: declining the rule beside one, which loses the entrance.
2. **The record** (Q4): this amendment, a *Note (#1019)* on #1004's line that filed it, a *Note (#1019)* in ADR-0065, and a patch for `@wardic/dom`.
3. **A number alone goes along the Path, and the leg builder reads the held keys as the element's own** (Q6, (a)): the review found that a still axis that isn't a number, `var(--a)` say, went into the moving keys, where `playable` declined the whole rule, losing the entrance. The client takes such an axis no path (`pathOf` reads each through `axisOf`, which gives nothing for a string), so y ran straight with x held. Now `withPathAxes` puts back a number alone, and `specOf` gives `legsOf` the held keys as `current`, as the client gives its snapshot: a string axis takes no path there either, and y runs straight with `translateX(var(--a))` held.
   - Found by the mutations: with the held keys as `current`, a still number axis starts and ends where it is on its own, so the frames come right without `withPathAxes`; what it keeps is the two sides' mount animations alike, which AH21's development check pins.
4. **A gap the review found, filed** (Q7): a transform key `initial` sets and `animate` doesn't. The client returns it to its Base value (ADR-0022), from 10 to 0 in Chromium; the server's rule drops it, so it's at 0 from the first stop. #1022.
5. **The review's other finds:** Solid 2's hydrate tests share one `debugLogs` and `mismatches` for the Handoff's check, where four tests each built their own.

**Tests** (Q3), each new behaviour failing on `main` first:
- **AR34** in both bindings' `appear.ssr.test.tsx`: x still at 10 on `arc()` starts at its Starting style's `translateX(10px)`, is bent off 10 midway, and ends at `translateX(10px) translateY(50px)`. Unchanged: both axes moving, and an element with no x, whose Path's x runs from 0, as the client's does. And x at `var(--a)` beside a moving y on `arc()` plays, x held in every stop and y straight, as on the client (Q6).
- **AH21** in Solid 2's `appear.hydrate.browser.test.tsx`: a card on that Path paints its first frame at x 10, bends off it, lands at (10, 50), and the development check finds the server's animation its own.

**Mutations,** each run alone from a copy, on the final code, 4 of 4 caught: the server without `withPathAxes` (AH21's check), its still keys worked out after it, which drops the axis from the held ones (AH21's check), a string axis put back (AR34, its rule declined), and the held keys not given as `current` (AR34, the `var()` x drawn on an arc from 0).

**Cost** (Q2): no bench, a rule sampled once a spec. `bun run size`: `f-slim`, whose client ships the server's sampler (#850), 46 B minified and 39 B gzip, within its budget; every other app the same to the byte.

## Amendment (#1022, 2026-11-29): a transform key only `initial` sets is held in every stop

**What happened.** Found by #1019's review. A transform key `initial` sets and the target doesn't name was in neither the server's moving keys nor its held ones (*Amendment (#1004)*), so a rule that writes a `transform` dropped it from its first stop: `initial={{ x: 10, y: 0 }} animate={{ y: 50 }}`'s Starting style was `translateX(10px)`, and its rule `transform:none` to `translateY(50px)`. A key with a property of its own, `opacity`, was the inline style's, which held it, until the client dropped it at hydration (ADR-0022, *Amendment (#1022)*, which keeps it on the client).

**Decided** (#1022's grill, 2026-11-29, and Q9 asked once built): the server's still keys take the keys of `initial` the target doesn't name, at `initial`'s values, as the client's spine keeps them among its keys already there. `heldOf` picks the transform ones where the rule writes a `transform`, as for every held key, so one with a property of its own is still the inline style's, and the two sides' mount animations match.
- **With them as `current`** (*Amendment (#1019)*), a Path's arc starts at such an `x` too, where the element is, as the client's does (AR35).
- **A key only a Transition end sets, which `initial` sets** (Q9, (a)): the server's target leaves its Transition end out, so it holds the key, as the client draws it until the end; the client's check, which doesn't list a key an end holds, then notes the element's animation as another's, in development, at Debug. Accepted, for a rare case, rather than every app carrying the check's extra keys.

**Tests,** each failing on `main` first: **AR35** in both bindings' `appear.ssr.test.tsx`, x held in every stop, from its Starting style's `translateX(10px)` to `translateX(10px) translateY(50px)`, the same on a Path's arc, and an `opacity` only `initial` sets kept out of the rule (unchanged); **AH22** in Solid 2's `appear.hydrate.browser.test.tsx`, a card keeping x 10 and opacity 0.2 in every frame before, at and after the Handoff, its y moving, the development check matching.

**Mutations,** each run alone from a copy, on the final code, 5 of 5 caught, the client's and the server's: the spine not writing these keys (TH10, Foldkit's, AH22), a Batch member's written (CVD7), the server not holding them (AR35, AH22), the client's check not given them (AH22's check), and the server holding a key with a property of its own (AR35, Solid 1's AR21).

**Cost:** `bun run size`: every Solid and three app 88–93 B minified, between +2 and +31 B gzip, the spine's; `f-slim` 143 B minified and 48 B gzip, within its budget, as is every app's. The spine's check is two guards: as one `Bool.and` over a named flag it measured 73–110 B minified, its gzip swinging from −50 to +102 B as the code moved, and put `s1-slim` and `f-slim` over their budgets. The mount's bench is ADR-0022's amendment's.

## Note (#1111, 2026-12-08): with `noscript: "css"`, a page with no script fills backwards

The rule still fills forwards only. A page with `noscript: "css"` (ADR-0021 *Amendment (#1111)*) writes an element's inline Starting style behind a switch, which shows the app's CSS where no script runs. So its rule also gives every element with a slot (`[style*="var(--wardic-a"]`) `animation-fill-mode: both !important` under `@media (scripting: none)`: through a stagger's delay, the element shows its first frame rather than the app's CSS. With a script, nothing changes, and the reduced rule's snap through a delay is the client's, as above.

