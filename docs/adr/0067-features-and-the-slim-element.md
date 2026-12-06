# Features and the Slim element: an app ships what it uses

An app with one `wardic.div` that fades in shipped 180.6 KB gzipped on Solid 1 (632.5 KB minified, Vite 6, production, tree-shaken), against 2.8 KB for the same app with a plain `<div>`. On Solid 2 it was 216.9 KB, against 13.4 (#511). Every part of the binding came with it: adding `whileHover`, `layout` or `drag` added nothing, because they were already there. By package, minified: Effect 225 KB (its runtime about 60, Schema about 54, atoms about 20, `PubSub`, `Queue` and `Channel` about 20), dom 121 (its projection engine, `projection.ts`, 65), solid 108, core 73, culori 61, solid-js 25. Effect's own floor, a `ManagedRuntime` with a `Layer` and a `Scope`, is 14.4 KB gzipped.

For scale, Motion's docs (*Reduce bundle size*, Rollup bundles): the `motion` component tree-shakes to no smaller than 43 KB; `m` with `LazyMotion` is just over 5 KB for the initial render, `domAnimation` adds 24 KB and `domMax` 38 KB. Solid's users weigh closely what a library adds.

## Decisions (grilled 2026-11-01, #511)

1. **Features are opt-in** (Q1: A). #460's bar, "pay for what you use", holds for bytes: an app ships only the code for the **Features** it uses.
   - Rejected: B, trimming what every app shares while every Feature still ships (≈140 KB); C, only `layout` opt-in (≈110 KB).
2. **Both elements, Wardic's names** (Q2, asked for: "provide both options"). `wardic.*` stays the **Complete element**, every Feature built in, as Motion's `motion`. `w.*` is the **Slim element**, as Motion's `m`: it animates values (`animate`, `initial`, `exit`, variants, transitions, Keyframes), and has the Features chosen above it. One implementation: the Complete element is the Slim element with every Feature.
   - **Where Features are chosen** (Q2b: A): `<WardicProvider features={[…]}>` for the whole app, and `<LazyWardic features={…} strict?>` for a section. A Slim element has the union of its provider's and every `LazyWardic`'s between them.
   - Rejected: Slim by default (every app setting up its Features); a prop loading its Feature by itself (asynchronously, so a first layout animation could be missed); Motion's `m` and `LazyMotion` as the names, or as aliases beside Wardic's.
3. **A Feature per gesture, `layout`, Motion's presets** (Q3, asked for finer than recommended). `hover`, `press` (a **Keyboard press** too), `focus`, `inView`, `pan`, `drag` (`dragControls` and the release's inertia with it), `layout` (`layout`, `layoutId`, projection), each its own import. `domAnimation` names the hover, press, focus and in-view Features, and `domMax` every Feature, as Motion's do. The gestures' shared input code ships with the first one an app picks.
4. **The Slim element's base app: about 105 KB gzipped** (Q4: A), Solid 1 included. It comes from the Feature split, colours on demand (5), and Schema out of the runtime (9). Effect's runtime, its atoms and its Streams stay.
   - Rejected: also taking atoms and Streams off the base (≈90 KB, reversing parts of ADR-0006 and ADR-0027); a base engine in plain TypeScript with Effect only in Features (≈40–50 KB, ending "Effect end to end", ADR-0030).
5. **Colours** (Q5: A). The base reads hex, `rgb()`, `hsl()` and CSS colour names, through `culori/fn` with those modes only. A `colors` Feature registers every other CSS colour space (`oklch()`, `lab()`, `color(display-p3 …)`, `hwb()` …). Blends don't change: Wardic blends every colour in sRGB (ADR-0026, *Amendment (#156)*). Without `colors`, a wide-gamut colour isn't read as one, and development warns naming the import.
6. **`w` mirrors every form** (Q6: A): `w.div`, `w.create()`, and the ward forms, `w.createWard()` and `use:w` on Solid 1, `w.ward()` on Solid 2. Every other form puts on a Complete element.
7. **A missing Feature** (Q7: A): its prop does nothing. Development warns once per Feature, naming its import and where to add it; production says nothing. `strict`, on `WardicProvider` or `LazyWardic`, makes a Complete element rendered below it an error in development, as Motion's.
8. **Features loaded lazily** (Q8: A): `features={() => import(…)}`. Values animate at once; a Feature takes effect when it arrives, from then on, and nothing before it is replayed. No missing-Feature warning while a load is pending; a failed load is reported once. A server render is the same either way.
9. **Schema leaves Wardic's runtime** (Q9: A). Option bags, an Interpolator's values, colours and the Key rules are decoded by hand, with Wardic's own errors naming the field. `Interpolator.Entry` gives a plain `parse` / `format` pair, what its codec was built on, in place of a `Schema.Codec`. Reverses ADR-0025's *Amendment (#66)* and ADR-0026's codec shape; core is unpublished.
10. **`bun run size`, gated head against base** (Q10: A). A fixed set of apps on both bindings, built as an app ships them, reporting minified, gzip and brotli bytes and the split by package. An app fails when its gzip grows more than 1% over the base's. The Slim element's base app holds an absolute budget too, about 105 KB, set once it's reached.
11. **Interleaved with #460** (Q11: A): `bun run size` first; Schema out with #460's PR 3b; the colour and Feature splits after #460's PR 4, before its PR 5 reads the code.
12. **A Feature's components bring it** (Q12: A): `LayoutGroup` brings `layout` for the elements under it, `Reorder.Group` and `Reorder.Item` bring `drag` and `layout`.

## Decisions at the split (grilled 2026-11-01, #511)

13. **Features are Layers, built by the provider, held by the section** (asked for during #460's PR 3b: "treat every lazy thing to add as an optional layer"; Q13: A). A Feature is an Effect `Layer` of its service: its name, the service's key, and the Layer, on the provider's Environment.
    - **Built into the runtime's `MemoMap`:** the provider builds a Feature's Layer the first time an element under it asks (#51: a provider with no element builds nothing), or as a lazy one arrives, with `Layer.buildWithMemoMap` into its runtime's `MemoMap`, in a Scope of its own. A Layer two Features share, such as the gestures' pointer input or the projection system, is built once per provider, and the provider ends its Features before its runtime.
    - **Held by the section:** each `WardicProvider` and `LazyWardic` holds the services of its Features, a `Context`, joined with its parent's: Q2b's union. An element looks a Feature up by its key. A lazy Feature arriving changes its section's, so an element takes it from then on, its fibers running as they did.
    - Rejected: B, one registry per provider, which is Motion's (its `loadFeatures` writes one registry for the page), as a section's choice would reach its siblings, reversing Q2b; C, providing the section's `Context` to each element's fibers, as every run would pay a context switch (#460's PR 3 measured Effect 4.1.1's per-fiber context) and a late Feature couldn't reach a fiber already running.
14. **The gestures' input moves into the gestures** (Q14: A). `DomLive` stops building the DOM's `InputSource`. Every gesture Feature's Layer stands on one input Layer, built once per provider by the `MemoMap`, which uses an `InputSource` the Environment gives (`@wardic/test`'s `TestLive`) and else builds the DOM's. An app with no gesture ships no pointer code, about 3 KB gzipped; `InputSource` leaves the Environment's required services.
    - Rejected: keeping it in the Environment, the gestures' Features carrying their recognizers only.
15. **The split in three PRs and a short fourth** (Q15: A): (1) the mechanism, with `colors` as its first Feature: Features as Layers, `features` and `strict` on `WardicProvider`, `LazyWardic`, `w` in every form on both bindings, the missing-Feature word, lazy loading, and the base reading colours through `culori/fn`; (2) `layout`, the projection system out of the provider, `LayoutGroup`, `Reorder` and the layout hooks bringing it; (3) the gestures, one Feature each, the input out of `DomLive`, `domAnimation` and `domMax`; (4) the base app's absolute budget, `/*#__PURE__*/` measured again, and this record. Each gated by `bun run size` and both benches.
    - Rejected: one PR; the biggest cut first, the mechanism built in pieces.

## Built

**`bun run size`** (`packages/solid/bench/size.ts`, PR 1 of #511):
- **The apps:** each binding's plain Solid app, one Complete element, and the same inside `<AnimatePresence>`. The Slim element's apps (its base, each Feature alone, `domAnimation`, `domMax`) join them with the Feature split.
- **Each side built as an app ships it,** as `bench:solid`'s pages are. The build code they share moved to `sides.ts`. Size copies each package's manifest beside its sources, and the resolver hands Rollup the package's `sideEffects`, as Vite's own resolver does for an installed package. Without that, the complete app read 190.1 KB instead of 180.6: Rollup assumes a module a plugin resolves has side effects. `bench:solid` builds its pages as before.
- **Gate:** an app fails when its gzip grows more than 1% over the base's; exit 1. Sizes are deterministic, so it runs in seconds, with no reps and no quiet host. A 6 KB string logged from dom's entry failed every Wardic app (+2.5% to +2.9%).

**`/*#__PURE__*/` annotations**, measured and not shipped: all 227 top-level calls in the three packages' sources, annotated, saved 0.2 KB gzipped (−0.1%), and added 1 KB minified, since esbuild keeps the comments for downstream bundlers. The Complete element's path reaches nearly everything it imports. Measured again after the Feature split, when a Slim element's app imports modules most of whose exports it won't use.

**Schema out of the runtime** (decision 9, with #460's PR 3b): option bags checked by hand (`internal/options.ts`), a rejected one throwing `Machine.OptionError` with Schema's messages word for word (137 rejected bags compared before and after); `Interpolator.Entry`'s `parse` / `format`; `Color.parse` / `Color.format`. `bun run size`, with the rest of #460's PR 3b: the Complete element's app 180.6 → 167.0 KB gzipped on Solid 1 (−7.6%), 216.9 → 203.3 on Solid 2 (−6.3%); Effect −57.4 KB minified, core +2.1 (+1.7 for the Schema step alone). What Schema is left, 118 bytes, is Effect's own `Atom` importing it. A fresh bag resolves 35–51% faster in Node, and an Interpolator parses 2–10× faster (ADR-0025's and ADR-0026's *Amendments (#511)*).

**The mechanism and `colors`** (PR 2 of #511, decisions 13 and 15's first):
- **`feature.ts`, shared by both bindings:** a `Feature` (its `name`, its service's `key`, its `layer`, and a `server` part), Features as a list or nested (`[domAnimation, layout]`), a provider's `FeatureRegistry` (`build`, a Complete element's `section`, `warnOnce`, `dispose`), and `makeSection`, which each binding calls with its reactivity: a Feature given at once is built on first need; a lazy one's load starts on the client as its section renders, and a `Reactivity` trigger tells its arrival. A server render builds no runtime, so it runs each Feature's `server` part instead, and loads nothing lazily.
- **Both bindings:** `WardicProvider`'s `features` and `strict`, `LazyWardic`, and `w`: `w.<tag>`, `w.create` and `w.createWard` / `use:w` on Solid 1, `w.<tag>`, `w.create` and `w.ward()` on Solid 2. The forms' shared code moved to each binding's `element.tsx`, so `wardic.tsx`, `createWard` and `ward()` are the only modules naming every Feature (`features/all.ts`), and `w.tsx` names none. A Complete element under a `strict` section throws in development (`DEV`, Solid's own flag, which a production build has as `undefined`). `Reorder` renders `w.<tag>` elements, so it renders under `strict`.
- **`colors`** (`features/colors.ts`): its Layer registers the colour spaces (ADR-0026, *Amendment (#511, colour spaces)*) and has its provider's interpolator registry `forget` the pairs it resolved before; its `server` part registers them too, as a server render's Appear rules read colours. A Slim element with a colour naming a wide-gamut space, while the page reads none, logs once per provider, in development and not while a lazy load is on its way, naming the import.
- **A Feature module's top-level calls are marked `/*#__PURE__*/`.** Without the marks, Rollup kept `registerSpaces` and every space's definition in a Slim element's app that never imported `colors`: the callback given to `Effect.sync` in the module's `Layer.effect(…)` was kept as reachable, though nothing of the module was emitted (1 KB gzipped). Annotating the module's two calls dropped it.
- **`bun run size`'s apps:** each binding's Slim element alone (`s1-slim`, `s2-slim`) and with `colors` (`s1-colors`, `s2-colors`); an app the base can't build, its API new, is reported as new and not gated.

| App, gzipped KB | Solid 1 | Solid 2 |
|---|---|---|
| Complete element (main → PR 2) | 167.0 → 161.9 | 203.3 → 198.2 |
| Slim element alone | 156.8 | 193.2 |
| Slim element with `colors` | 161.8 | 198.2 |

The mechanism adds 3.6 KB minified to every Wardic app (its registry, sections and `LazyWardic`), about 1 KB gzipped. The Slim element's base is still most of the binding: `layout` and the gestures are the next two PRs.

**`layout`** (PR 3 of #511, decision 15's second):
- **The projection system leaves the provider's runtime** for the `layout` Feature (`features/layout.ts`). Its Layer builds `ProjectionSystem.make` over the provider's flush gate, with the provider's reduced motion and scale correctors, which a `ProjectionOptions` service in the runtime carries. It's built once per provider, the first time an element whose section has it asks or a component brings it, in the Features' Scope, so it still ends before the gate.
- **Who makes layout nodes:** an element whose section has `layout`. Without it, its layout props (`layout`, `layoutId`, `layoutScroll`, `layoutRoot`) do nothing, and development says so once per provider. Its node is made as it mounts, its layout props being read once: an element mounted while `layout` is on its way gets none.
- **Who brings it** (decision 12): `LayoutGroup`, for its `layoutDependency`; each `Reorder.Item`, for its own node; `Reorder.Group`; `useLayoutMember` and `useWardicProjection`. `LayoutGroup` brings it for itself, not for its children: giving them a section would add a context Provider, and with it a level to every Solid 1 hydration key below (PR 2's SV15).
- **What works with it when it's there, and brings none,** refining decision 15's "the layout hooks bringing it":
  - every element's values registration (ADR-0012 *Amendment (#137)*);
  - the presence: its crossfades, hand-backs, kept leavers, take-overs' boxes and `presenceAffectsLayout`;
  - `animateLayout`, the Instant changes and the Projection reset.

  Each reads the provider's projection system as it's used, whichever section built it. Until then there's no layout node to act on, so `animateLayout` runs `fn` and settles, as during a server render. A hook that brought it would ship the projection system in an app that loads `layout` lazily. Without it, a popped leaver isn't kept where it was seen across a scroll (ADR-0048 *Amendment (#480)*), which is Motion's behaviour.
- **Two fixes:**
  - The providers' `animateLayout` read the projection system once, when the hook was called: one taken before the first layout element mounted would only ever run `fn`. It reads it at each call now.
  - PR 2's sections built the Features given at once only when something read them, and no element did: a `w.div` under `features={[colors]}` read no wide-gamut colour. Each element now reads its section's Features as it mounts.
- **Marks:** `ProjectionSystem.ts`'s class and `make` are marked `/*#__PURE__*/`, so a Slim app can import the module's key without the engine.

| App, gzipped KB | Solid 1 | Solid 2 |
|---|---|---|
| Slim element alone (PR 2 → PR 3) | 156.8 → 135.5 (−13.6%) | 193.2 → 171.8 (−11.1%) |
| Slim element with `layout` | 157.0 | 193.2 |
| Complete element | 161.9 → 161.9 | 198.2 → 198.2 |
| Complete element in `AnimatePresence` | 168.3 → 168.6 (+0.2%) | 204.9 → 205.2 (+0.1%) |

dom's share of a Slim app falls by 70.6 KB minified. The presence's view of the projection system, built to work without one, adds 0.7–0.9 KB minified to an app with `AnimatePresence`.

**The gestures and the presets** (PR 4 of #511, decision 15's third):
- **A Feature per gesture:** `hover`, `press` (its Keyboard presses included), `focus`, `inView`, `pan` and `drag` (`dragControls`, the constraints and the release's inertia included), each in its own module under `features/`. Each one's service is its gesture's start, which wraps core's `Recognizer.watch*`, `watchPressOn` or the drag track. An element looks it up in its section.
  - With the Feature, the gesture starts through it. Without it, its props do nothing, and development says so once per provider and gesture, naming the import.
  - So an element imports none of `Recognizer`, `press.ts`, dom's input or the drag track. (`Inertia` stays: a transition of `type: "inertia"`, ADR-0064, is an element's, so `retarget-legs.ts` reads its `restOf`.) It keeps the gesture layers, the drag defaults and `dragTransitionOf`, which a layout node's release also runs on.
- **A gesture Feature arriving lazily starts an element's gesture from then on,** unlike `layout`, whose node is made at the mount. Solid 1's recognizers start from a computation that reads the section's Features with the config; Solid 2's `startRecognizers` runs again when they change. A drag is still decided at the mount.
- **The input** (decision 14): `DomLive` no longer builds the DOM's `InputSource`, and `WardicServices` no longer requires one. Every gesture Feature but `inView`, which reads only the Probe, stands on one input Layer (`features/input.ts`): the Environment's `InputSource` when it gives one (`TestLive`, a test's pushed input), else `DomInput.layer`. It's one Layer, so a provider's `MemoMap` builds it once. A gesture Feature gives the input beside its service, so a section with one has it: a `Reorder` item's keys and `createDrag` run on it.
  - Asked at the build: should the same check, the Environment's service if it gives one, apply to every Feature? Not now: only the input needs it.
- **What brings what** (decision 12): each `Reorder` item brings `layout`, `drag` and every other gesture. Decision 12 named `layout` and `drag`. The rest let `whileHover` or `whileTap` on an item work as on Motion's, for about 0.5 KB gzipped beside the drag's, which already brings `Recognizer` and the input; #511's tests caught a `Reorder` item's `whileHover` going quiet without them. `createHover`, `createPress`, `createFocus`, `createDrag` and Solid 1's `runDragTrack` bring their gesture's Feature. `createInView` reads only the Probe, so it brings none.
- **The presets:** `domAnimation` is `hover`, `press`, `focus` and `inView`, as Motion's is. `domMax` is every Feature, `colors` and `layout` included: the Complete element's list.
- **Still DOM-bound:** dom's `auto-scroll` reads the held scroll shift only the DOM's input fills, so under another `InputSource` a held drag's auto-scroll doesn't follow the page's scroll.

| App, gzipped KB | Solid 1 | Solid 2 |
|---|---|---|
| Slim element alone (PR 3 → PR 4) | 135.5 → 121.7 (−10.1%) | 171.8 → 158.0 (−8.0%) |
| Slim element with `hover` | 128.1 | 164.5 |
| Slim element with `domAnimation` | 128.7 | 165.0 |
| Slim element with `drag` | 135.2 | 171.5 |
| Slim element with `domMax` = Complete element | 161.9 → 162.4 (+0.3%) | 198.2 → 198.9 (+0.4%) |

core's share of a Slim app falls by 23.6 KB minified (`Recognizer`, `Drag`, `Inertia`, `InputFeed`), the binding's by 10.2 and dom's by 8.0. The Complete element pays about 2 KB minified for the lookups, under the gate's 1%.

**The split's end** (PR 5 of #511, decision 15's fourth):
- **`/*#__PURE__*/` measured again.**
  - Every top-level call in core, dom and solid marked (319, by a script over the TypeScript AST) saved 1.2 KB gzipped on the Slim element's app, 2.6 on `hover`'s and 3.0 on `drag`'s. Before the split, the same marks saved 0.2 KB: the Complete element reached nearly everything they could have dropped.
  - Per package: core's marks gave most of it, solid's about 0.5 KB, and dom's nothing.
  - Diffing each app's source-map split with and without the marks found the modules they let Rollup drop: core's `Recognizer`, Effect's `RcRef` (through `SharedSource`), `PressClaims`, the stepper's option checks, and solid's `appear.ts` and `motion-props.ts`.
  - 22 marks in those six modules, each reviewed as a pure construction (`Effect.fnUntraced`, `Context.Reference`, `Match` and `Predicate` combinators, `new WeakMap`/`new Set`, `Arr.filter`, and the builders `stepOf` and `cachedResolver`), give all of it. They ship. The rest don't: they change nothing in an app.
- **The budget** (decision 10): the Slim element's base apps hold absolute budgets, 122 KB gzipped on Solid 1 and 159 on Solid 2, its sizes at the split's end with a little room. They're 121 and 157 since the build target moved (#525, ADR-0040), the same room over 119.4 and 154.9. Each was raised by 0.5 KB for #594's fix (a layout element's translate in `%`), and again for #618's checks on values no animation can take and a shared source's end (2026-11-05): 122 and 158, the gate's room kept until #518. `bun run size` fails an app past its own budget, whatever its base, so changes each under the +1% gate can't add up.
  - *Note (#618, 2026-11-05):* #618's dom PR (#622) merged unmeasured, 103 bytes past Solid 1's: a debug log's level read (+116) and a longer client-only error (+59). The budget stayed. The spine reads the level alone (`Report.debugKept`), so an app that logs nothing else ships no debug log, and the error is shorter: 124,914 of 124,928 bytes. CI doesn't run `bun run size`; a PR runs it before it's pushed. *It does since #746's PR 8 (#654), below.*
  - *Note (#618, 2026-11-06):* Solid 1's budget is 122.5 KB. #618's M1, each element's Renderer read once by the provider and not through `runSync` as it mounts, costs 48 bytes in the Slim element, 3 past 122 (124,931 of 124,928); the rest of that PR saves 31. M1 makes the mount task 8.2% shorter on Solid 1 and 3.5% on Solid 2, and leaves a mount with its first frames flat (+0.6%, −0.4%): the work the reads ran moves into the first frame. Kept for the shorter task, with the budget raised (the user's call, 2026-11-06). Solid 2's stays at 158.
  - *Note (#618, 2026-11-06, PR 8):* Solid 2's budget is 158.5 KB. #618's API changes, breaking before 1.0, add 344 gzip bytes to Solid 2's Slim element, 225 past 158 (162,017 of 161,792), and 180 to Solid 1's, under its 122.5: a Measured pair split from its measurement (+81 on Solid 2), the Appear `<style>`'s `nonce` (+93, Solid 2's head tags), `springValues`' start bag and `Reorder.check`'s movement (+74), the `Option`s in core's input and drag options (+55), and the rest under 20 each. The bytes are the decided API's, and size comes after v1 (#518), so the budget was raised (the user's call, 2026-11-06).
  - *Note (#795, 2026-11-19):* the Foldkit binding's apps join the gate (ADR-0071 decision 38, its *Amendment (#795)* Q13): `f-plain`, Foldkit alone with one `h.div` and an opacity style, 96.5 KB gzipped, and `f-slim`, one `w.div` fading in under `w.Provider()` on a Handle with no Features, 195.8, its budget 196.3 from that first number with the usual 0.5 KB of room, no target. The byte groups gain `foldkit` (the binding) and `foldkit-lib` (the framework). Minified, `f-slim` ships 106.5 KB of core and 78.0 of dom where the Solid Slim elements ship 82.7 and 32.4, and 33.6 of the binding: what a Handle with no Features reaches that a Slim element doesn't is a follow-up of #795's, as is a target.
  - Decision 10's 105 KB budget, "once it's reached", and Q4's target move to #518, after v1. Wardic's focuses are, in order: performance, dev-friendly APIs, and extensibility to every environment JS runs in. Size comes after them.

| App, gzipped KB | Solid 1 | Solid 2 |
|---|---|---|
| Complete element (#511 filed → the split's end) | 180.6 → 161.3 (−10.7%) | 216.9 → 197.7 (−8.9%) |
| Slim element alone (PR 2 → the split's end) | 156.8 → 120.5 (−23.2%) | 193.2 → 156.9 (−18.8%) |
| … with `hover` / `domAnimation` / `drag` | 125.5 / 127.4 / 132.2 | 162.0 / 163.8 / 168.6 |

## Consequences

- A new user's `wardic.*` app is the same size as before; the savings are for apps that move to `w.*`.
- Every Feature is code that must load on its own: what a Feature needs from the spine becomes the spine's seam for it, and the Complete element is the Slim element with every Feature registered.
- `effect-first.md`'s "`Schema` wherever values are decoded and encoded" changes with decision 9.
- A size change is held like a time change: `bun run size` beside `bench:core` and `bench:solid`.

## Amendment (#548, 2026-11-03): a module holds one Feature's code at most

**Found on #526.** The storefront moved to the Slim element, with a provider giving `[domAnimation, layout]` and three pages bringing `drag` through `LazyWardic`.
- **The JavaScript every page loads barely moved:** −4.3 KB gzipped on Solid 1.
- **Its shared chunk still held `drag`:** `Recognizer.ts`, `drag-track.ts`, `features/drag.ts`. Stubbing the pages that drag took it out (143 → 137 KB). A static import, an `import()` and the module's own path all gave the same result.

**Why.** Bundlers assign whole modules to chunks. A module that every page reaches, and that holds a Feature's code, puts that code on every page once any page uses it. Two places did that:
- **The binding's Feature modules** each held the key every element looks up (`DragGesture`, `HoverGesture`, …) beside the Feature's Layer, which imports its code (`drag-track`, the recognizers).
- **Core's `Recognizer.ts`** held every gesture's watch. The shell's hover and press put it on every page, and `watchDrag` with it.

The barrel wasn't the cause: the packages declare `"sideEffects": false`, and Rollup and Rolldown both trace an unused re-export away.

**Decided (#548's grill):**
1. **Core's drag and pan move to `DragRecognizer` (Q1).**
   - **The new module:** `@wardic/core/DragRecognizer` holds `drag`, `watchDrag`, `pan` and `watchPan`, their options, `WatchedDrag`, `PanSample`, and the pointer fold drag and pan share.
   - **`Recognizer` keeps** hover, press, focus and inView.
   - **Shared code:** what both build on (`watchFeed`, `streamOf`) is internal (`internal/watch.ts`), so neither module imports the other.
   - **A Tier 2 move for binding authors.**
   - Rejected: a module per gesture (most churn, for little more); `Drag.ts`, which code every page loads reaches.
2. **Every Feature's key in `features/keys.ts` (Q2).**
   - **The keys:** `HoverGesture`, `PressGesture`, `FocusGesture`, `InViewGesture`, `PanGesture`, `DragGesture` (with `DragRun`) and `Colors`. The element code imports them from there.
   - **Each `features/<name>.ts`** keeps its Feature and Layer, and imports its key.
   - **`layout`'s key** was already dom's `ProjectionSystem`.
   - Rejected: a key module per Feature.
3. **The rule (Q3): a module holds one Feature's code at most, and code every page needs never shares a module with a Feature's.** Applied across the binding, with the root exports' names unchanged:
   - **The Complete forms:** `COMPLETE` and the Complete `createWard` (Solid 1) or `ward()` (Solid 2) move to `complete.ts`, since they hold `ALL`. The spine every element shares no longer reaches every Feature, so a page with one `wardic.*` doesn't put them all on every page.
   - **`domAnimation` and `domMax`** are in `features/dom-animation.ts` and `features/dom-max.ts`.
   - **The gesture sensors** `createHover`, `createPress`, `createFocus` and `createDrag` each have a module per binding (`<gesture>-sensor.ts`), apart from `createReducedMotion` and `createPageInView`.
   - **`useWardicProjection`**, which brings `layout`, is in `layout-projection.ts` per binding, apart from the provider every page renders. The provider exports `fromWardicContext` for it.
   - Rejected: only the keys and `DragRecognizer`.
4. **`layout` too** (found discussing the keys, added as a commit of its own).
   - **Its key isn't in `keys.ts`.** It's dom's `ProjectionSystem` service, whose module held `make` beside the key, and `make` imports the engine.
   - **Two small values tied the engine's modules to code every page runs:**
     - the default layout transition, which the binding's layout element code reads, lived in `internal/projection.ts`;
     - `scrollersOf`, which the gesture input reads, lived in `internal/measure.ts` beside the Measure pass.
   - **The fix:**
     - the engine's `make` and `layer` move to `@wardic/dom/DomProjectionSystem` (ADR-0041, *Amendment (#548)*);
     - the default transitions move to `internal/projection-defaults.ts`;
     - the scroll reads move to `internal/scrollers.ts`, a per-frame file as `measure.ts` is.
   - **Measured:** a page beside one that lays out loaded the engine, about 17 KB gzipped (132.4 KB with the engine against 115.2 without, on Solid 1), until this fix.
5. **`bun run size` gains multi-route apps** (`s1-routes`, `s2-routes`; stated, not asked).
   - **Their shape:** a shell giving `domAnimation` with a hover, a plain page, a page that drags and a page that lays out, each an entry as SolidStart's routes are (`preserveEntrySignatures: "exports-only"`).
   - **Measured** as what the plain page loads: the app's chunk, the page's, and their static imports, each gzipped as it's fetched.
   - **Gated:** from here a Feature that reaches a page that never uses it fails the gate.

**Measured.**
- **`bun run size --base main`,** with the layout page in:
  - `s1-routes` 138.2 → 116.2 KB gzipped (−15.9%; dom −51.2 KB, core −6.3 KB and solid −7.2 KB minified);
  - `s2-routes` 164.4 → 142.3 (−13.4%);
  - before the `layout` fix, with only the drag page, they read 119.7 → 115.4 and 145.8 → 141.5;
  - every other app within ±0.1%, and the budgets held (120.4 of 121, 156.0 of 157).
- **#526's storefront conversion** on top (SolidStart 2, Vite 8 / Rolldown), the JavaScript a route loads on a fresh visit, against `main` with every element Complete:
  - a page that doesn't drag, 212.2 → 203.7 KB (Solid 1) and 267.4 → 259.0 (Solid 2);
  - a page that drags, 214.1 → 210.9 and 269.0 → 266.3, loading its own `drag` chunk;
  - with the conversion alone, before this amendment, a page that doesn't drag saved 4.3 KB.
- **A mutation that puts the `DragGesture` class back in `features/drag.ts`** returns `s1-routes` to 119.7. Against today's `main`, which has that shape, it reads +0.0%. Against a `main` with this amendment it's +3.7%, a failure.

## Amendment (#551, 2026-11-04): a drag starts when `drag` arrives

**Found on #526's lazy card.** Its room's pieces sat in a `LazyWardic` whose `features` loaded `drag` on a press. They mounted with the section, while the load was on its way, and never dragged. Development said nothing.

**Why.** Each binding decided an element's drag once, as it mounted ("A drag is still decided at the mount", PR 4 of #511 above):
- **Solid 1's mount effect** read its section's `DragGesture` once, untracked; so did **Solid 2's `mount`**.
- **The missing-Feature warning** is muted while a load is pending, and nothing looked again once it had arrived.

Hover, press, focus, inView and pan already started when their Feature arrived. Motion's elements do too: an `m.div drag` mounted before `LazyMotion`'s bundle loads gets drag at its next render (`updateFeatures`).

**Decided (#551; on #526, 2026-11-04).**
1. **A drag starts when `drag` arrives,** from then on, in both bindings, as a gesture does. Nothing before it is replayed: a pointer pressed while the load was on its way isn't taken up.
   - **Solid 1:** an element whose config wants a drag, mounted while a load is pending, watches its section's Features (a computation) and starts its track when `drag` is among them, under its mount's owner. What the track is made with is copied into the drag's own block first, so the closures there hold only those copies. A first shape, whose closure reached the mount's own variables, moved them into its context for every element: a hover-and-press element kept 0.8% more at rest (16.62 → 16.76 KB), back to +0.1% with the copies.
   - **Solid 2:** the same watch is an effect made with the ward, which starts the mounted element's track.
   - **The spine** reads the track at each Retarget (#340's takeover). Only an element whose `drag` was on its way as it mounted gets a getter for it: one that has `drag` at the mount, or never wants it, makes nothing new.
2. **A load that arrives without `drag`** gets development's missing-Feature warning then, once per provider, as one given at once does.
3. **`layout` stays decided at the mount.** An element mounted while it's on its way gets no node (the decision above): its node is made as it mounts, with the measurements taken before each change. `LazyWardic`'s docs now say so.

**Tests.** `FG5` (Solid 1) and `FGV6` (Solid 2): an element mounted while `drag` is on its way doesn't move under a drag on the pushed input, then drags once `drag` arrives; a load that brings only `hover` says nothing while it's on its way and warns once it's here. Both fail without the fix.

## Amendment (#582, #581, 2026-11-04): a layout node is made when `layout` arrives

**Found writing the Shipping less guide (#558).** An element with a layout prop that mounted while a lazy load was on its way got no layout node, even when the load brought `layout`: #551's decision 3 kept `layout` decided at the mount. When the load brought none, development said nothing. Everything inside `<LazyWardic features={() => import(…)}>` mounts while its load is on its way, so lazily loaded `layout` laid out nothing already on screen. Motion makes an element's projection node at any render where the Feature is loaded and the element has none (`useVisualElement`), so an `m.div layout` mounted before `LazyMotion`'s bundle lands gets one once it has.

**Grilled on #582: A.** The rejected options:
- **B. Keep the rule, and warn either way** when the load lands: lazily loaded `layout` would stay useless for what's on screen.
- **C. Warn only when the load lacks `layout`,** the bug as filed.

**Decided.**
1. **An element's layout node is made when `layout` arrives,** in both bindings, as a drag's track is (#551). It registers then, is measured by the next pass, and animates its layout changes from then on; nothing before is replayed. A child that took over from a leaver at its mount (#286) doesn't start from the leaver's box, which was its mount's.
   - **Solid 1:** an element mounted while a load is pending watches its section's Features (a computation) and makes its node under its mount's owner. What the node is made with is copied into the layout block first, so its closures hold only those copies (#551's lesson).
   - **Solid 2:** an effect made with the ward makes the mounted element's node. An element that mounts after `layout` arrived, but whose ward read none at its setup, makes its node at the mount.
2. **A load that arrives without `layout`** gets development's missing-Feature warning then, once per provider, as one given at once does.
3. **A drag drives the layout node its element has as its track is made:** at the mount, or as `drag` arrives. `drag` and `layout` from one load make the node first, so the element drags through it, as one that had both at its mount does. A track made before `layout` arrived keeps moving `x`/`y`, drawn over the node (#363): the gesture's state is the track's, and switching it mid-gesture would end a projection's drag that never started. The spine reads `projected` where it uses it, through a getter only for an element whose `drag` was on its way, as it reads the track.
4. **The missing-Feature warning names the Feature and where to add it, and stops there (#581).** It ended "or use a `wardic.*` element, which has every Feature", which a `strict` section makes an error in development, and which is the heavy way round the Feature the warning is there to name.

**Tests** (`features-layout.browser.test.tsx`, Solid 1, and its `v2/` twin):
- **FL1 / FLV1:** the warning no longer names a Complete element.
- **FL7 / FLV7:** an element mounted while `layout` is on its way animates its layout change once it's here.
- **FL8 / FLV8:** a load that lands with only `hover` says nothing while it's on its way, and warns once, for two elements, when it lands.
- **FL9 / FLV9:** `drag` and `layout` from one load: an element mounted while they're on their way follows a pushed drag, and lands where one that had both at its mount does.
- All eight fail without the fix.

**Measured** (`bench:solid`, head against `main`, 1,000 elements, Chromium; every gate passes):
- **Solid 1:** warm mount +0.0%, Retarget −0.7%, unmount +1.2%; allocated +0.3% per element; kept at rest +0.1% (hover and press 16.62 → 16.63 KB, a Reorder item 27.88 → 27.89); the layout scenes within noise.
- **Solid 2:** warm mount −3.6%, unmount −0.4%; allocated −0.1%; kept at rest −0.2% (16.14 → 16.08 KB) and +0.3% for a Reorder item (26.19 → 26.26).
- **A first shape** gave Solid 2's mounted record a getter for its node (`get layout()`). A getter of its own on every record gave each record a shape of its own: an element kept 2.7% more at rest (16.13 → 16.56 KB), and its unmount ran 4.9% slower. The node is a plain field of the record, which the late path writes.

## Amendment (#618, 2026-11-06): the docs lead with `w.*`

Decision 2 kept `wardic.*` as Motion's `motion`, and rejected "Slim by default". The docs went the other way: the landing page, the README, Why Wardic, the start pages and the examples lead with `w.*` and the Features a provider gives (the storefront's elements are all `w.*`), since a page should ship only the Features it uses, and a `wardic.*` element brings about 40 KB gzipped more than a `w.div`. The review of 2026-11-05 found the two disagreeing, and chose the docs.

**Decided.**
1. **The docs lead with `w.*`,** under a provider given its Features. This supersedes "Rejected: Slim by default" for what Wardic teaches; an app still names no Feature it doesn't use, and `domAnimation` covers hover, press, focus and in-view.
2. **The API keeps both.** `wardic.*` stays the exact equivalent of Motion's `motion`, every Feature built in, for trying something out; under a `strict` provider or a `LazyWardic` it throws in development, so none reaches a page by accident.
3. **Every line that maps `motion.div` to `w.div` adds "with the Features its provider gives",** as the Motion page's table does: the README, the landing page, Why Wardic and the Motion page's opening.

## Amendment (#518, 2026-11-06): measured as an app ships, and what's left of the base

**Found measuring again for #518.** `bun run size` built each single-entry app in Vite's lib mode. For an ES library, Vite keeps the whitespace (`minifyWhitespace: false`), so annotations reach the bundlers downstream; the bundles it gated were indented code. Built as an app ships, the routes apps' way (#548), the same sources read:

| App, gzipped KB | lib mode | as an app ships |
|---|---|---|
| Slim element, Solid 1 | 122.5 | 103.9 |
| Slim element, Solid 2 | 158.6 | 132.3 |
| Complete element, Solid 1 | 164.7 | 140.0 |
| Complete element, Solid 2 | 200.8 | 168.7 |

So decision 4's target, about 105 KB on Solid 1, was met. `main` was a few bytes past both budgets.

**Grilled 2026-11-06 (#518).**
1. **`bun run size` builds every app as it ships (Q1: A).** One app build for the single-entry apps and the routes apps. The budgets move to the shipped sizes with the same 0.5 KB of room, and the sizes the docs give are measured again.
   - Rejected: bundling each package's `dist` (both sides need a package build, minutes for each run); keeping lib mode with a note.
2. **The frame loop's metrics are a Layer an app gives (Q2: A).** Without it the loop builds and updates none (−1.2 KB gzipped). The spans stay: they open only with a tracer installed, and Effect's runtime keeps `Tracer`, `Formatter` and `Hex` anyway (−0.2 KB more). Rejected: metrics always on; no metrics.
3. **One fan-out of Wardic's own (Q3: A, if the benches hold)** under `Clock.ticks`, `SharedSource` and the DOM's scroll containers, as `InputFeed.byTarget` shares a target's input (#318): a list of subscribers and a count, each subscriber's Stream a `Stream.callback`. No `PubSub`, `RcMap` or `RcRef` (−4.1 KB on both bindings, prototyped). The Streams are unchanged; `SharedSource`'s `idleTimeToLive`, which no caller passes, goes. Reverses the review of 2026-11-05's decision 6 (Effect's own sharing) and M7 (`RcMap` for the scroll containers). Rejected: keeping them; the scroll containers alone.
4. **The base reads sRGB colours with Wardic's own parser (Q4: A),** the colour names kept, pinned against culori by a seeded test as #156's blend is. culori stays behind `colors` and the other spaces' interpolators (about −3 KB). Refines decision 5. Rejected: the names behind `colors` too, as Motion has none (about −4.5, but `"white"` to `"black"` would jump); culori in the base. *Reopened at the build and dropped (below): decision 5 stands.*
5. **The Probe's `scroll` becomes the `scroll` Feature (Q5: A)**, built over the Environment's scroll service if it gives one, else the DOM's, as decision 14's input is, and brought by `useScroll` (decision 12). App code is unchanged (−1.7 KB). Rejected: an `import()` inside the DOM's Probe; keeping it.
6. **`wardic.*` keeps every Feature from its first frame (Q6: B).** Loading a Feature the first time an element needs it was #518's lever 4, possible since #551 and #582. Rejected: what an element did before its chunk arrived would be missed (a hover, an `oklch()` animation at mount, a layout change in the mount's own task). Decision 2 stands; the Slim element is how an app ships less.
7. **The three breaks land before 1.0.0 (Q7: A):** decision 2's Layer, 3's `idleTimeToLive` and 5's `Probe.scroll`, in Tier 2 (ADR-0008). The rest may follow in 1.1.
8. **The budgets ratchet (Q8: A).** Each #518 PR lowers them to its own size with 0.5 KB of room. No new target.

**Not levers.** The atoms: `Atom` is the type of every Live value and of the Probe's fields (ADR-0043), and Effect's `SubscriptionRef` has no derivation. `Duration`: `SharedSource` imports only its type, and Effect's runtime, `Atom` and `Stream` reach it. Effect's runtime itself (ADR-0030).

**By this ADR's #548 rule** (a module holds one Feature's code at most): `layout-member.ts`, the gesture callbacks' builder and the drag transition move behind their Features. `Inertia` stays (a `type: "inertia"` transition is an element's, decision 2), and so does the Appear Handoff (under 1 KB, and a forgotten Feature would replay every entrance on hydration). *Measured at the build and skipped (below).*

**Built.**
- **`bun run size`** (`packages/solid/bench/size.ts`): one `appSizeOf` for every app, its entry and pages built as SolidStart builds a client (`preserveEntrySignatures: "exports-only"`), measured as what its first page loads. Budgets 104.4 KB on Solid 1 and 132.8 on Solid 2. The figures in *Features*, *Why Wardic* and `wardic.*`'s reference are measured again: over the Slim element alone, `hover` 4 KB, `press`, `focus` and `inView` after it 2, `drag` after `domAnimation` 6, `layout` 20, `colors` 4, and every Feature 36.
- **Solid 2's client bundles drop the server render's code.** Its provider chose its context with `Bool.match(isServer, …)`, and a bundler folds `isServer` only in a literal test, so every client app carried the server render's (its Appear sampler and server context). A plain `if`, as Solid 1's provider has, gives the Slim element's app 132.3 → 123.9 KB gzipped (−6.3%), and every Solid 2 app 5–6% less; Solid 1's are unchanged. The same shape moved in the Live values' accessor and a `Reorder` item's internals, and `effect-first.md` gains the rule, which `bun run lint` holds: a build-time flag (`isServer`, `DEV`) is tested in a plain `if` or `&&`, never through `Bool`. Solid 2's budget 124.4 KB.
- **The Frame loop's metrics are an app's to give** (decision 2): core's `FrameLoop.layerMetrics`, which `@wardic/dom` re-exports for an app as `FrameLoopMetrics`, gives the four metrics through a `Context.Reference` the loop reads from a run's fiber until it has them, as `CheckFrames` is read: not once at the loop's make, as decision 2 had it, since a Layer merged beside the Environment isn't seen by the loop's own build. Without the Layer, each run's start pays that one lookup. Without it the loop makes none and updates none, and doesn't read the clock for the histogram. The observability guide's sample merges it. 103.9 → 102.8 KB gzipped on Solid 1, 123.9 → 122.9 on Solid 2; budgets 103.3 and 123.4.
- **Wardic's own fan-out** (decision 3): a subscriber's Stream is a *hearing* (`internal/hearing.ts`), fed by plain calls, whose waiting pull an `Effect.callback` resumes inside the call, as the `PubSub` resumed its subscribers. A `Queue` was tried first: its offer schedules a release of its takers on the scheduler, so the Clock went through it once a frame, which ADR-0017's decision 3 forbids (its test caught it). `Clock.ticks` hands each dt to a list of hearings, replaced as subscribers come and go. `SharedSource` keeps each target's hearings and a pump in `SharedSource.counted` (new, Tier 2), a map counted by identity, never hashed, which also holds the DOM's scroll containers. It's public because dom, which imports only core's public modules, needs it there; the grill decided the fan-out, not this export. `SharedSource`'s `Options` and `idleTimeToLive` are gone (SS6 with them); SS11 pins `counted`. 102.8 → 99.0 KB gzipped on Solid 1, 122.9 → 119.1 on Solid 2; budgets 99.5 and 119.6.
  - **Decision 3's condition held.** `bench:core` against the metrics PR: `ticksOnly`, the Clock's ticks to 1,000 subscribers, ran 45–52% faster on every engine (Node's bytes a frame 2.21 → 1.34 MB), the workloads running a Stream per element 20–46% faster, and the Frame loop's within noise. `ticksOnly` is the bench's noise control, which assumes both sides tick alike, so it called every engine too noisy: it can't judge a change to the Clock. Its Chromium rerun hung, with no browser left, and was stopped; the first pass had every workload `ok`. `bench:solid` passed every gate on both bindings: mount, Retargets and unmount within ±2%, the bytes allocated and kept flat, the layout scenes' frames a little faster.
- **The `scroll` Feature** (decision 5; ADR-0043 *Amendment (#518)*): core's `ScrollSource` holds what was the Probe's `scroll`, `DomScrollSource.layer` the DOM's, and the `scroll` Feature builds the Environment's or the DOM's, which `createScroll` brings from a module of its own. Not in `domMax`: no element prop reads a scroll. 99.0 → 97.4 KB gzipped on Solid 1, 119.1 → 117.3 on Solid 2; budgets 97.9 and 117.8.

**Measured at the build, and not done** (asked, 2026-11-06):
- **Wardic's own sRGB parser (decision 4) is dropped; decision 5 stands.** Built and exact against culori with only its `rgb` and `hsl` modes (every notation's edges, 20,000 seeded strings, 5,000 seeded `hsl` conversions), it read 7.8 KB minified and 3.4 KB gzipped: a faithful port of culori's tokenizer, its quirks and its 148 names is about the size of culori's own sRGB code. The Slim element's app saved 2.0 KB gzipped (97.4 → 95.4 on Solid 1), not 3 to 3.5, and every app with `colors`, a `wardic.*` element or `domMax` shipped both readers: +1.7 to +2.0 KB, past the gate. Registering culori's `rgb` and `hsl` without their parsers saved 0.2 of that, since its `lrgb`, `a98`, `p3`, `prophoto` and `rec2020` are each its `rgb` definition spread. Redefining those five too was rejected: Wardic would be tied to culori's definitions for 2 KB in apps that opt in. The port and its test are kept in `.tmp/518/pr6-dropped/` (local).
- **The #548 moves are skipped.** The base calls the code each would move, so the module rule alone moves nothing: each needs a seam in its Feature's service. Stubbing the calls out of the Slim element's app gave the most they could save: `layoutOptionsOf` 0.4 KB gzipped, `gestureCallbacksOf` 0.6, `dragTransitionOf` 0.1, 1.1 together, before the seams' own code. Under 1% for a refactor of both bindings' mount path, where speed comes first.

**At #518's end** (`bun run size` against `main`, every app built as it ships): the Slim element's app 103.9 → 97.4 KB gzipped on Solid 1 (−6.3%) and 132.3 → 117.3 on Solid 2 (−11.4%); the Complete element's 140.0 → 133.7 and 168.7 → 153.7; every app smaller on both bindings, and no Feature's own cost changed. *Features*, *Why Wardic* and the roadmap give the new sizes, and #518 leaves the 1.1 milestone: what 1.0 left of the size work landed before it.

## Amendment (#663, 2026-11-07): Solid 2's budget rises 0.1 KB, to 117.9

`s2-slim` measured 117.5 KB against its 117.8 KB budget when #663 began. #663 adds about 0.3 KB: a spring leg reads its velocities when asked for, instead of copying them every frame, which takes a third off its bytes a frame. Its second spring loop, chosen per run, is what keeps every engine's default path as it was, and the last 0.1 KB of it didn't fit. The budget rose to 117.9 KB for it, by choice (performance first, ADR-0067's size work after v1, #518). `s1-slim` stays at 97.9 KB.

## Amendment (#665, 2026-11-11): a Batch's gestures load at their first need

`createBatch`'s `whileHover` and `whileTap` (ADR-0070, *Amendment (#665)*) stand on the gestures' input, as a Wardic element's gesture Features do. A Batch brings it (decision 12), but not statically: imported with the rest, about 7.4 KB gzipped, nearly all the DOM's input, went into every Batch app, gestures or not (`s1-batch` +9.4%, `s2-batch` +8.1%). Its gesture code is in a chunk of its own, `batch-gestures.ts`, imported at the page's first Batch that needs it (Q62): its watches start as it arrives, nothing before them replayed, as a lazily loaded Feature's do, and every Batch after sets its gestures up as it's made. The Batch keeps its members' layers and what reads them, about 2.2 KB gzipped with Vite's preload helper for the `import()`.

- Rejected: the provider's `hover` and `press` Features, as a Slim element's, which a Complete app's provider doesn't have unless it's given them.


## Amendment (#516, 2026-11-13): Wardic instances, Features typed by name

**Found during #511's `layout` PR.** A Slim element takes every prop whatever its section has. A prop whose Feature isn't there does nothing, and only development says so (decision 7). `useAnimateLayout` and the Instant changes work only once some section has built `layout` (decision 15's refinement). What a page can use is known when its module is written, but no type says it.

**Grilled 2026-11-13 (#516; Q1–Q19, issuecomment-6867362539).**

1. **A Wardic instance: `createWardic(features)` returns a `w` and the hooks its Features unlock** (Q1 A, Q4). It sits beside `w`, `WardicProvider features` and `LazyWardic`, which don't change. 1.0.0 is public, so this is added in 1.1, and a section still gives Features to a subtree you don't make, such as a third-party component's plain `w.*`. Glossary: **Wardic instance** (never bare "instance", three's word).
   - Rejected: deprecating the section API for 2.0.
2. **An instance's elements bring their Features** (Q2 A), as a Complete element brings every one: its `w` passes `{ brings: F }` to the spine, joined with the section's Features at runtime, and its props are typed to `F` alone. So the types are true wherever the element renders. The module that calls `createWardic` puts its Features on every page that imports it (*Amendment (#548)*): per-page Features are per-page instance modules.
   - Rejected: types only, the runtime still reading the section, where `<w.li layout>` would compile and do nothing.
3. **A Feature carries its name as a type** (Q3 A): `Feature<I, S, N extends string = string>`. Each binding maps names to its own prop groups: Solid 1's callbacks, Solid 2's events, Foldkit's Messages. One `drag` serves both Solid bindings, so a Feature can't carry props of its own. `WardConfig` becomes its base group and one group per Feature, `hover`, `press`, `focus`, `inView`, `pan`, `drag` and `layout`, and the presets keep their Features' names as tuples.
   - Rejected: `Feature<Props, Hooks>`, the issue's form, which needs a Feature object per binding.
4. **Every form of `w`** (Q5 A, decision 6): `w.<tag>`, `w.create()`, `w.createWard()` and `w.ward()`, typed to `F`. Solid 1's `use:w` stays callable, bringing `F`. Solid types a directive by its name through the global `JSX.Directives`, so `use:w` takes every prop: the one form an instance can't narrow.
   - Rejected: no directive on an instance's `w`, which `use:w` would still type-check against and throw on.
5. **The hooks** (Q6, Q13 A): an instance with `layout` returns `useAnimateLayout`, `createInstantLayoutTransition` and `createResetProjection`, and they bring `layout`, which costs no bytes the instance doesn't already ship. Calling one counts as a use of the instance. The hooks that bring their own Feature (decision 12) stay global, and so do these three.
6. **`colors` has no type surface** (Q7): a colour string in a space only `colors` reads isn't a type error. `var()`, `color-mix()` and a colour built at runtime would pass anyway.
7. **A list entry may be a load** (Q8 B): `createWardic([domAnimation, () => import("./drag-feature").then((m) => m.drag)])`, typed from what the `import()` resolves to. Each load starts on the client at the instance's first mount, or its first hook call, once per instance; its Features take effect as they arrive (decision 8, *Amendments (#551)* and *(#582)*). The provider's `features` is unchanged.
   - Rejected: one load for the whole list; no lazy instances.
8. **`strict` allows an instance's elements, whatever their list** (Q9 A): the list is named in the instance's module, as `strict` asks. An instance of `domMax` isn't a Complete element.
9. **The public types** (Q10 A): `WardConfigOf<F>`, `WardicInstance<F>`, a second parameter `F` on `WardicComponent` whose default, every Feature, is today's type, and `Feature`'s name parameter. The prop groups and the name map stay internal; exporting them, so a third-party Feature could add its props, is additive.
10. **A missing Feature's prop is typed `NeedsFeature<"name">`** (Q15 B): the compiler says `Type 'boolean' is not assignable to type 'NeedsFeature<"drag">'`, as development's warning names the Feature today. On Solid 2, an instance's ward's `next` and `when` take `settled` and its Features' events; another's is the same error (Q19 A).
    - Rejected: leaving the prop out, whose error (`Property 'drag' does not exist on type 'IntrinsicAttributes & Omit<…> & …'`) names no Feature.
11. **Foldkit's `Wardic.make` handle is a Wardic instance** (Q11, Q12 A; ADR-0071's *Amendment (#516)*).
12. **The docs and the storefront lead with instances** (Q16 A). Sections are taught for subtrees you don't make and for Features handed in at runtime, with the storefront's cart flight (`arrive(piece, layout)`, #526) as their example.
13. **Three PRs** (Q17): this record and the types, with no runtime change; `createWardic` on both bindings, with type tests and size apps; the docs and the storefront. The first fixes #756 (Q18): Solid 2's `ward()` kept an unknown key once another matched, and an instance's `w.ward()` needs the guard that closes it.

**Measured** (the storefront's two apps, every `w` import pointed at an instance-typed `w`; `tsc --noEmit --extendedDiagnostics`, median of 5, on `main` f9ffced):

| | TS 6 check | TS 7, one checker | Types / instantiations |
|---|---|---|---|
| `WardConfig` split into groups | ±0 | ±0 | ±0 |
| Instance-typed `w` on every element | −0.7% (Solid 1), +0.7% (Solid 2) | +0.7% | +0.2–0.6% |

TS 7's default parallel check read +14% on Solid 2: adding the prototype's four files with `main`'s types gave +11.9% alone, as TS 7 splits files across its checkers. Over that control the types add 1.8–2.6%. A `Pick` of `WardConfig` by key measured the same as the groups' intersection, and `NeedsFeature` the same as leaving the props out.

**Built (PR 1, the types; #756's fix with them).**
- **`WardConfig` in groups:** its base props and one interface per Feature that adds props. `WardConfig` extends them all, so it holds the same 58 props, and a map from each Feature's name to its group gives a Wardic instance's props. On Solid 2, each group is Solid 1's without Solid 1's callbacks, so `pan` adds no props there.
- **Public types:** every one takes a Wardic instance's Features `F` and defaults to every Feature, which gives the type as it was:
  - **On both bindings:** `WardicInstance<F>`, `WardConfigOf<F>`, `WardicComponent<Tag, F>` and `W<F>`.
  - **On Solid 2:** `Ward<C, F>` and `WardicWrapped<P, F>` too.
  - **Inside the binding:** each reduces `F` to the names of its Features that add props, so any list with all of them is one type, and an error prints names, not each Feature's service.
  - **An unnamed Feature:** one typed without its name (`Feature`) names none. In a union, its `string` would swallow the rest.
- **Solid 2's wards:** the ward an instance's element hands to a `wardRef` callback narrows as one from its `w.ward()` does (Q19).
- **`WardConfigOf<F>` has no `NeedsFeature` props, a refinement of decision 10.** It's the instance's own props: the base and `F`'s groups. With the brands, a wrapper's props typed with it couldn't be spread on a plain `w.*`, or on an instance with more Features, since no element that has a Feature takes its brand. A prop of a Feature `F` lacks is still a type error on a wrapper, but its message names no Feature.
- **#756:** a config key that no ward takes meets `NotAWardKey<"name">`. A config with a computed key has a string index and isn't checked.
- **Measured:** apps with no instance, the storefront's two, against `main`. `tsc --noEmit --extendedDiagnostics`, median of 5:
  - check time −0.2% to +1.2% (TS 6, and TS 7 single-threaded);
  - types +0.4–1.0%, instantiations +0.25%;
  - `bun run size` +0.0% on every app.

**Built (PR 2, `createWardic`).**
- **`createWardic(features)`**, in a module of its own on each binding that names no Feature. Its list holds Features, loads and nested lists, and `const F` types its instance from the literal. Its `w`'s every form passes `{ instance }` to the spine.
- **Its Features in a provider:** one set per instance per provider, made by code the instance carries (`InstanceFeatures.own`). That code is in `instance-features.ts`, which only `createWardic` imports, so a page that never uses an instance ships none of it, whichever page does (*Amendment (#548)*).
  - **Given at once:** built on first need.
  - **Each load:** a lazy part as a `LazyWardic`'s is. It's wrapped to start once per instance, whichever provider asks first. It starts on the client when the first of the instance's elements or wards is made, or a hook is called: a ward counts as made at its setup, spread or not. A failed load is forgotten, so the next provider to ask loads again, as a new `LazyWardic` does (asked at the review, not at the grill).
  - **Ended with the provider** (the registry's `onEnd`), so a load that arrives after its provider has gone is dropped.
  - **The element** joins them with its section's (`joinSections`, over `joinOwns`, which `makeSection` and the instance's own join share), so a section's Features still count at runtime.
- **The layout hooks** ask for the same Features before they return the binding's own: given at once, the hook alone builds `layout` in its provider; as a load, it starts the load.
- **Not changed:** `strict` throws only for a Complete element, so an instance's elements render under it, a `domMax` instance's too. A failed load is reported once per provider.
- **Lifetimes, tested:** an element gone before its load arrives, or its provider, changes nothing; a load arriving after its provider ended builds nothing there (otherwise the provider's disposed runtime rejects); the next element drags at once, and nothing loads again.
- **Measured** (`bun run size` against PR 1):
  - every app without an instance: +0.1% gzipped (+0.4 KB minified, the spine's instance branch);
  - `s1-instance`, an instance of `domAnimation`: 107.5 KB against `s1-dom-animation`'s 107.0, the same Features on a provider;
  - `s2-instance`: 129.1 KB against 128.3;
  - the difference is `createWardic`, its list's split, and the three layout hooks it returns, which an instance always has at runtime: its types show them only with `layout`.

**Built (PR 3, the docs and the storefront).**
- **The storefront's Solid apps:**
  - The provider gives no Features; every element is a Wardic instance's: the shop's `lib/wardic.ts` (`domAnimation`), and a page group's (`wardic-layout.ts`, `wardic-drag.ts`, `wardic-drag-layout.ts`, Solid 2's `wardic-pan.ts`).
  - Two sections remain, for the cases an instance can't name. The cart's fly-in (`components/CartFlight.tsx`) takes the `layout` the page that moved a piece hands over. Rearrange's `LazyWardic` loads `drag` at each press, so the card can time it, which an instance's load, once per module, can't (asked at the build: keep `LazyWardic`, reversing Q16's "the Rearrange card a lazy entry").
  - The JavaScript each measured route loads on a fresh visit is within 0.3 KB gzipped of before on both apps, and the smokes pass (Solid 1 59/59, Solid 2 61/61, Next 59/59).
- **The docs:**
  - The start pages make `src/lib/wardic.ts`; *Shipping less* leads with instances, then loads, then sections; the layout and drag guides, the Motion and Why pages, the landing page and the Features, `w`, `WardicProvider` and `LazyWardic` references follow.
  - Every sample imports `w` from `~/lib/wardic.ts` (asked at the build): the site's own instance on Solid 2, and a typecheck-only module for Solid 1's. A sample that drags or lays out makes its own instance in place of a `LazyWardic`; the shipping sample keeps its section, as Rearrange does. The guides' and references' snippets do the same, one that drags making its own instance; the instance's types caught each one that drags.
  - The examples check, the samples' typecheck and the testing samples' jsdom runs resolve `~/lib/wardic.ts` alike (`site/test/wardic-instance.ts`). A snippet whose only import is the reader's instance names its binding on its fence, ```` ```tsx solid1 ````.
  - The site's own provider gives no Features either; its sidebar marker is a layout instance's.
- **Found converting the site:** a Wardic instance's ward wasn't a `Ward`. The site's logo keeps its stars' wards in an `Array<Ward>`, and the instance's `next`, `each` and `when` took fewer events than a plain ward's. They're now methods, one signature for every ward (`name: E & EventNeeds<E, FN>`, `unknown` for an event its Features have), which TS compares both ways: an app's `(card: Ward) => …` takes an instance's ward, and the instance's own still names the Feature it lacks.

## Amendment (#746, 2026-11-14): the Slim element's apps cut back, and spans an app's to give

**Found.** `bun run size` failed on `main`: `s1-slim` read 100.0 KB gzipped against its 97.9 budget, `s2-slim` 121.5 against 117.9. Every PR since the budgets were set (`6159db23`, #518) had passed its own +1% gate, and nothing ran the size check in CI (#654). Measured against `6159db23`:

- **Wardic's own growth is the same on both bindings,** +6.5 KB minified, about 2.6 gzipped. By PR, in gzipped KB on Solid 1:

  | PR | Added | What |
  |---|---|---|
  | #704 (#665) | 0.52 | A Batch member's hand-back. The spine's `holdNow` and `batch.ts` reached every app, against ADR-0070's "an app with no Batch ships none of the hold". |
  | #688 (#680) | 0.44 | The Late step. |
  | #753, #754 (#240) | 0.54 | Timeline values. |
  | #728 | 0.27 | Effect 4.1.4. |
  | #664 (#663) | 0.26 | Recorded above. |
  | #657 (#656) | 0.21 | No new code: the modules' order moved, and gzip compresses it worse. |
  | #742 (#724) | 0.20 | Recorded in ADR-0044. |
  | #758 (#516) | 0.09 | Recorded above. |
  | #750 (#714) | 0.04 | `Machine.nextFrame`'s top-level calls, unmarked, against ADR-0072's "every other app as it was". |

- **Solid 2's 1.4 KB more is its compiler.** Built with its own tooling, `6159db23`'s `s2-slim` reads 117.3, as recorded. Today's tooling reads it at 118.7. `vite.solid2.ts` hasn't changed, and Solid 1's app reads the same either way, so the difference is Solid 2's compiler, rc.21 since #728: 2.9 KB minified of `@solidjs/*` in every Solid 2 app.
- **What `s1-slim` is made of** (273.1 KB minified): Effect 97.3, `@wardic/solid` 78.8 (`spine.ts` 27.3), core 36.5, dom 28.6, `solid-js` 17.5, culori 13.5. Effect's runtime, `ManagedRuntime` and the atoms (ADR-0043) are a floor of about 77 KB minified, 26 gzipped.
- **#518's finding on spans no longer holds.** On Effect 4.1.4 the runtime reads the tracer by its key and no longer keeps `Tracer` and `Hex`. Only opening a span does: `makeSpan` falls back to `Tracer.nativeTracer`, whose spans take their ids from `Hex`. So Wardic's spans bring 1.9 KB gzipped to every app, traced or not.
- **Every cut decided below, stubbed together:** `s1-slim` 100.0 → 89.5, `s2-slim` 121.5 → 111.9. The stubs are upper bounds: a port keeps some code, and a seam adds its own. About 91–92 and 113–114 is the expectation.

**Grilled 2026-11-14 (#746; Q1–Q21, issuecomment-6872254573).**

1. **Size is what an app ships, gzipped** (Q1). The packages' install size is out of scope.
2. **Every cut that costs no speed and no behaviour** (Q2 B, Q4). Each PR passes `bench:core` and `bench:solid` within their gates and changes nothing an app sees; a cut that costs either is dropped. One exception, decision 8. The budgets ratchet to each PR's result with 0.5 KB of room, as #518's did.
   - Rejected: cutting just under the budgets, which leaves the leaks; raising the budgets to `main`'s sizes and stopping there.
3. **`s2-slim`'s budget takes in Solid 2's compiler** (Q3 A): its 1.4 KB is recorded here, as #663's 0.1 was, and Wardic's cuts are judged against Wardic's bytes.
   - Rejected: absorbing another package's growth with Wardic's cuts while Solid 2 is a release candidate.
4. **The target is the Slim element's base apps** (Q5). Every other app holds the +1% gate, and is never the reason to take or drop a cut.
5. **1.1 waits for the whole effort** (Q7 B), and `bun run size` runs in CI as its last PR (Q6, #654).
6. **The dev diagnostics are development's alone** (Q8): the `wardic.hydration` Debug log (`checkHandoff`, which alone brings `keyOf`, `textOf`, `hash53` and `Appear.matches`), the `wardic.style` warning and the `wardic.base` Debug log, about 1.0 KB gzipped. The guard sits on the binding's side: `checkHandoff` moves to core with the lift (#672, ADR-0071), and core has no dev flag. Core's `wardic.interpolator` warning stays.
7. **The errors an app can hit throw one line in production** (Q9), and today's full text in development: `WAITING_ENV`, `wardic.create`'s ref forwarding, a Batch member given `layout`. *Narrowed at the build (PR 2): the Batch's stays as it is, since it leaves the Slim element's app with PR 3.*
8. **Wardic's spans are an app's to give** (Q10 A, decision 2's exception): `WardicSpans` from `@wardic/dom`, core's `Spans.layer` (Q19 A), merged beside `FrameLoopMetrics`, as *Amendment (#518)* made the metrics. With a tracer installed and no `WardicSpans`, Wardic warns in development. `@wardic/foldkit`'s handle gives it by default: Foldkit opens a span for every Command, so its apps ship Effect's tracer anyway (ADR-0071's *Note (#746)*).
   - Rejected: spans as they are (decision 2, its largest cut left); loading the span code once a tracer is found, which misses the first animations and reads the tracer through Effect's internal key.
9. **The seams *Amendment (#518)* skipped are taken** (Q11), measured again: #518 stubbed `layoutOptionsOf` alone and never counted `registrationOf`. `layout`'s node options and registration (0.9 KB gzipped), the mount's gesture start (1.3 on Solid 1, 0.5 on Solid 2) and its drag block (0.4) move behind their Features.
10. **The seams inside the spine and the gate come before the lift** (Q16 A), each a port in core, so the lift moves them unchanged: the Imperative track, the `while*` layers, the presence seed, a Batch member's residue (ADR-0070's promise), the Timeline hooks and the gate's book of them (about 2.0 KB gzipped together). A port is a `Context.Reference` in core whose default is none, filled by the Layer its Feature or component brings (this ADR's decision 12, above), and resolved once into `WardicServices`, as ADR-0071's decision 7 resolves its ports. Those are `Context.Service`s that `DomLive` always fills; these are optional, so an app without the Feature ships neither the code nor a fill. A module that registered itself on import would break `sideEffects: false`.
11. **Wardic's own plumbing replaces Effect's streams and fiber helpers on the base path** (Q13): the frame loop takes the Clock's ticks through hearings (*Amendment (#518)*), and `FiberHandle` and `FiberSet` become a field and a set with the same lifetimes. `Clock.ticks` and `SharedSource` stay Streams for their callers, and dom's runner keeps a host's scheduler (#208), which Foldkit's needs.
12. **`/*#__PURE__*/` where a measure shows dead code kept** (Q15), as `effect-first.md` has it. Marking all 530 module-scope calls saved what the measured sites did.
13. **Fourteen PRs, one at a time off `main`** (Q17; *twelve since the build, Q24, below*): this record and the marks; the messages; `layout`; the gesture start; the drag block; `WardicSpans`; the fibers; the streams; the five ports, each added to the lift's move plan; `bun run size` in CI. The first sets the budgets to `main`'s sizes with 0.5 KB of room, and each PR lowers them to its own. The thirteenth, the last cut, measures every app again for the docs' sizes (Q21).

**Not cut.**
- **`Match`** (Q14): 0.3 KB on Solid 1, nothing in a Foldkit app, which ships it, against a change to the Effect-first rules for every package.
- **The Announcer** (Q12): `DomLive`'s type gives it, so moving it behind `Reorder` breaks an app that reads it. A cut for 2.0 (0.3 KB).
- **The Appear Handoff** (decision 6 takes most of it), the Live values' follow (any Atom is a Live value), variants and `transitionEnd` (a Slim element's own props), `use:w` (the directive's API), a Wardic instance's join (0.03 KB).

**Built (PR 1, the marks).**
- **Pure marks at the sites a measure found,** found as `effect-first.md`'s Pitfall on them describes: `Renderer.applyTo` (kept with its Stream, log and span code), `Machine.nextFrame` (#750's), `DefaultTransition.layerOneSpring`, `options.ts`'s `stepCount`, the FlushGate's `inert` gate (its `NO_VALUE` with it) and `layerInert`, `reorderTouchAction`, and `batch.ts`'s `isFirstStop`, `isMemberEntry` and `keyIndexOr`. Not its maps, as the grill had it: those a Slim app never kept. Marking all 530 module-scope calls saved the same.
- **`markLayoutElement` stays in `batch.ts` (measured at the build).** With the marks, the only `batch.ts` code a Slim app keeps is `markLayoutElement` and what it calls, which `layout-member.ts`'s registration reaches. Moved to a module of its own, it saved nothing (16–22 bytes worse, gzip's order). PR 3's `layout` seam takes the registration, and it, out of the base: the Batch leak moves to PR 3.
- **Measured** (`bun run size` against `main`): every Wardic app 0.2–0.4% smaller; `s1-slim` 100.0 → 99.7 KB gzipped, `s2-slim` 121.5 → 121.1. Budgets 100.2 and 121.6.

**Built (PR 2, development's messages).**
- **The spine takes its diagnostics from its binding** (decision 6): an optional `diagnostics`, `SPINE_DIAGNOSTICS` (the Handoff's check and the Base-value log), which each binding gives under its Solid's `DEV` alone. The spine names no flag, so the lift moves it to core as it is. The `wardic.style` warning's callback is given the same way.
- **The errors' text is chosen where `DEV` is:** both texts of each live in `messages.ts`, shared by the bindings; each client provider gives the runtime what it fails with when its `env` waits (`WAITING_ENV_FIX`, or `WAITING_ENV_LINE`), and each binding's `wardic.create` its ref-forwarding text. A server render always gives the fix: Solid 1's server build has no `DEV`, and a client build drops the server's branch (found at the review).
- **The Batch's `layout` error is left as it is (asked at the build).** It's in the Slim element's app only through `markLayoutElement`, which PR 3 takes out of the base, and choosing its text by `DEV` would thread the flag through two modules both bindings share.
- **Tests:** DD1 and DDV1 (a key started from its Base value logs `wardic.base` in development, both bindings), DDV2 (Solid 2's `wardic.style` warning, Solid 1's being LF15). The production builds were searched: none of the three notes' text is left, and the errors' one line is.
- **Measured** (`bun run size` against `main`): `s1-slim` 99.7 → 98.6 KB gzipped, `s2-slim` 121.1 → 120.0, and every Wardic app smaller. Budgets 99.1 and 120.5.

**Built (PR 3, `layout`'s element code).**
- **A layout node's options and registration are the `layout` Feature's** (decision 9): its Layer gives `ProjectionNodes` (`features/keys.ts`) beside the projection system, `layout-member.ts`'s `layoutOptionsOf` and `registrationOf`, which only `features/layout.ts` imports now. An element reads it (`projectionNodesIn`) only in the function that makes its node, from its section's Features, which have it once they have the projection system; when and where an element reads the projection system is as it was. `createProjectionNode`, which brings `layout`, registers through it too. `wantsLayoutNode`, which every element asks, moved to `feature.ts`, beside `LAYOUT_PROPS`, first.
- **Found at the review:** the first build read the section's `layout` again at mount, where Solid 1 had read it at setup, so a `layout` arriving between them could give an element held by `mode="wait"` two nodes. Reading only the element code there keeps Solid 1's timing.
- **The Batch leak with it:** `markLayoutElement`, which `registrationOf` calls, left the base, and `batch.ts` with it: no app without a Batch or `layout` ships any of it (ADR-0070's *Note (#746)*).
- **Measured** (`bun run size` against `main`): `s1-slim` 98.6 → 97.5 KB gzipped, `s2-slim` 120.0 → 118.8; every app without `layout` 0.9–1.1% smaller, and those with it, the Complete element's included, +0.0–0.1%. Budgets 98.0 and 119.3. #518 had measured `layoutOptionsOf` alone at 0.4.
- **Gates:** every suite, and the storefront's smokes (Solid 1 59/59, Solid 2 61/61, Next 59/59, the Solid 2 dev smoke 61/61). `bench:core` passes every engine (no code in core changed). `bench:solid` passes both bindings: warm mount −0.4% (Solid 1) and −2.0% (Solid 2), and every layout scene within its gate. On the first build it failed Solid 1's layout list frame once (+5.6%), a scene whose code this PR doesn't touch; on this one it read −6.3%.

**Measured at the build, and not done (PRs 4 and 5, Q22–Q25, 2026-11-14).**
- **The gesture start behind the gesture Features** (decision 9's second seam): one start, free of Solid, given by every gesture Feature's Layer, each binding handing it a host. Prototyped two ways:
  - with Solid 1's config callbacks behind the Features, `s1-slim` −0.8 KB gzipped and `s2-slim` −0.15, but every Solid 2 app with a gesture +0.6–0.7%, shipping Solid 1's callbacks it never calls;
  - with them left in Solid 1's base, −0.2 and −0.15, and every app with a gesture +0.1–0.3%.

  A Feature serves both bindings, and the lift (#672) moves the Features into dom for Foldkit too, so a Feature can't carry one binding's glue. The lift is where each binding's gesture glue takes its final shape.
- **The drag block behind the `drag` Feature** (decision 9's third): the track's config and constraints assembled by the Feature, −0.15 and −0.17 KB, with apps that drag +0.06–0.19. The host the binding hands over is about as big as what moves.
- **Twelve PRs** (Q24): this record and the marks, the messages, `layout`, `WardicSpans`, the fibers, the streams, the five ports, and `bun run size` in CI.
- **A bar for the rest** (Q25): a cut measured only by a stub is prototyped first, and dropped when it saves under 0.25 KB gzipped on its Slim app, or when it makes a typical app (`domAnimation`'s, `domMax`'s, the Complete element's) grow by more than it saves. The Batch residue's port is kept either way: it restores ADR-0070's promise.

**Built (PR 4, `WardicSpans`).**
- **What opens Wardic's spans is a Reference** in core's `internal/tracing.ts` (decision 8), as `FrameLoop`'s metrics are given (#518): its default, `none`, opens no span; `Spans.layer` gives what opens each where a tracer reads it, as #460 decided. Every Wardic span reads it from its fiber: core's `traced`, `tracedScoped` and `tracedStream`, the Frame loop's run (its span still the run's `ParentSpan`; with `none`, the run is added as before, with no closure), and, through `Spans.withSpan`, dom's and a binding's own. Without `Spans.layer`, no module an app imports names Effect's `Tracer`, so `Tracer` and `Hex` leave it.
- **Core's `Spans`** is `Options`, `layer`, `withSpan` (pipeable, for a binding's own spans) and `missing` (whether a tracer reads spans nothing gives, for development's word). It's in core's root and its reference.
- **Found on the way:** the projection system and the presence controller opened their spans with `Effect.withSpan`, under any tracer, `WardicSpans` or not, keeping `Tracer` in every app with `layout` or presence. Through `Spans.withSpan`, those apps lose it too, and their spans, given, follow #460's rule as core's do: none under Effect's default tracer or with tracing off, which ADR-0040's *Amendment (#460)* had left as they were. Nothing reads a span there, so nothing an app sees changes. Lint's `SPANS` now holds it: only `internal/tracing.ts` calls Effect's own `withSpan`, `withSpanScoped`, `useSpan` and `Stream.withSpan`.
- **`WardicSpans`** from `@wardic/dom`, beside `FrameLoopMetrics`; lint's rule on dom's root keeps both, with `DomLive`, `CheckFrames` and `VERSION`.
- **Development's word:** each provider, at its idle build (#535) and under its Solid's `DEV`, warns once (`wardic.spans:`) when its `env` installs a tracer, tracing on, and gives no `WardicSpans` (`spans-check.ts`, over `Spans.missing`). `@wardic/foldkit`'s handle is to give `WardicSpans` by default when it's built (ADR-0071's *Note (#746)*).
- **What gives it:** the observability guide and its sample, `WardicProvider`'s `env`, and the layout lab, whose timeline reads `wardic.projection.measure`. The tests that read spans give `Spans.layer` (`WardicSpans` where a test is an app's), as an app now does. New: SP1–SP3 (core: none without it, a run and its burst included; each with it), SPW1–SPW3 and SPWV1–SPWV2 (each binding: the warning once, none with `WardicSpans`, whose spans then open; none with no tracer or tracing off).
- **Measured** (`bun run size` against `main`): every Wardic app 1.2–2.2% smaller; `s1-slim` 97.5 → 95.6 KB gzipped, `s2-slim` 118.8 → 117.0. Budgets 96.1 and 117.5. Every suite passes; `bench:core` on every engine (Node's `batch/table` bytes a frame, +12.5% of about 0.01 MB in one run, passed on its rerun), `bench:solid` on both bindings (warm mount +0.4% and +0.6%, every layout scene within its gate). The first build's Frame loop made a closure for each run with no spans; the review caught it, and the benches ran on the fix.

**Built (PR 5, the fibers).**
- **Prototyped first** (Q25): −0.72 and −0.73 KB gzipped on the Slim element's apps, −0.7 on `domAnimation`'s, and +0.11–0.16 on `domMax`'s and the Complete element's, whose projection system and drag track keep Effect's `FiberHandle` and `FiberSet`. Past the bar.
- **The Frame loop's burst** is held in a field of the loop's (decision 11): forked detached and started at once, as `FiberHandle.run` forked it; a new burst's fiber replaces the one before, which is interrupted after the new one is held; the loop's Scope interrupts it and lets it go; once that Scope has closed, the loop takes no run, as the handle's closed state had it. One lifetime is narrower and can't be seen: the handle's close waited for a replaced burst still ending its runs, a synchronous finalizer's tail; the field's waits for the one held.
- **dom's runner** keeps its forks in a set of its own: each removed as it ends, every one interrupted when its Scope closes, and one forked after that interrupted at once, as `FiberSet` did. It keeps a host's async scheduler (#208).
- **Tests:** RN6 (a fork after the runner's Scope closed is interrupted at once), beside RN1–RN5 (its Scope's close, #208's scheduler) and the Frame loop's own on its bursts and its closing. That the set lets an ended fork go isn't observable from outside it.
- **Measured** (`bun run size` against PR 4): `s1-slim` 95.6 → 94.9 KB gzipped, `s2-slim` 117.0 → 116.2; every app without `layout` or `drag` 0.6–0.9% smaller, those with them +0.1–0.2% at most; core's Live values (`follow`, `velocity`, `time`, `eachFrame`) keep `FiberHandle` too. Budgets 95.4 and 116.7. Every suite passes; `bench:core` passes every workload on every engine and `bench:solid` both bindings (warm mount −1.9% and −0.7%), each against PR 4, first time.

**Measured at the build, and not done (the streams, decision 11's first half, 2026-11-14).** The Clock's `ticks` is a member of the Clock service, a Stream built as every Clock is made, so the Stream code ships whatever the Frame loop reads; taking it out of the base means taking `ticks` off the Clock, a break of Tier 2 that decision 11 ruled out (`Clock.ticks` stays a Stream). What could go without it, `tracedStream`'s Channel wrapper, is 42 and 93 bytes gzipped (the atoms keep Effect's Channel): under Q25's bar. A Clock without `ticks` is a cut for 2.0, beside the Announcer. Eleven PRs.

**Built (PR 6, the Imperative track).**
- **No port: the track goes to its one caller** (refines decision 10). A port lets an optional Feature fill a hook the base calls; the base never calls the Imperative track. Only `imperative.ts`, which `createAnimate`'s `animate` runs through (animation controls' `start` makes a Controls change, through the Retarget), asked the spine for one. So the track moves there as it was, and the spine hands over what it takes (`ImperativeHost`: its state, read live, and its leg machinery), made at the first call, once a spine. `imperative.ts` moves to core with the spine at the lift (`lift-672-move-plan.md`), so nothing in the lift changes.
- **Prototyped first** (Q25), the host in place and the track stubbed: −0.74 and −0.73 KB gzipped on the Slim element's apps, past the bar.
- **Measured** (`bun run size` against PR 5): `s1-slim` 94.9 → 94.1 KB gzipped, `s2-slim` 116.2 → 115.5; every app with a Wardic element and no `createAnimate` 0.5–0.9% smaller, `domMax`'s and the Complete element's included; an app that uses `createAnimate` (one list animated, measured apart) +0.36 KB, the host's. Budgets 94.6 and 116.0.
- **An element's first Imperative animation makes the host,** once an element: 496 bytes in Node's V8 (a literal of its shape, 100,000 made). Every other element makes two closures fewer than before. The host reads the spine's live state through functions: with getters, V8 gave each host a map of its own, 1,928 bytes.
- **Gates:** every suite, the Imperative animations' own (57 on both bindings); `bench:core` passes every engine (Node's `batch/table` bytes, a rounding's worth, passed on its rerun) and `bench:solid` both bindings, against PR 5. No gated page animates imperatively, so `bench:solid --batch --n 1000`'s `createAnimate` page, a call per element, ran on PR 5, PR 6 and PR 5 again: its change 8.03, 8.11 and 8.07 ms, its frame 1.62, 1.56 and 1.58, within PR 5's own spread.

**Measured at the build, and not done (the last seams, Q26, 2026-11-14).** Stubbed out on the code of PR 6, the presence seed would save 0.25 and 0.26 KB gzipped on the Slim element's apps, the Timeline hooks with the gate's book 0.25 and 0.34, and the `while*` layers 0.35 and 0.37; a seam keeps a lookup and a handover in the base, and each so far kept a third to two thirds of its ceiling. The `while*` layers' slow path, split off with no lookup at all, saved 0.26 and 0.28, before threading the built Features through `resolutionOf` on both bindings and a service every gesture Feature gives. All three under the bar; dropped. Eight PRs.

**Built (PR 7, a Batch member's hold).**
- **No port either** (refines decision 10, as PR 6 did): the spine already reaches the hold through `member-hold.ts`'s module slot, which only `createBatch` fills (#665), so an app with no Batch never calls it. What the hold works the spine with, the legs on a group, giving a group up, a key's speed and forgetting a key, is now `member-hold.ts`'s, functions over what the spine hands over, which PR 6's host became (`SpineHost`, the spine's `host()`, for the Imperative track and the hold, with the keys it drives). The base keeps the module slot a Retarget reads and the hook every draggable element sets for its drag; 23 bytes of `member-hold.ts` in the Slim element's app. ADR-0070's *Note (#746)* says so. The slot is module state in the binding: the lift, which takes the spine out of it, makes it a port (its move plan's *Not decided here*).
- **Kept under the bar** (Q25's exception): it saves 0.1 KB, and restores ADR-0070's promise.
- **A member's first hold makes the host,** unless an Imperative animation made it: 560 bytes a held member in Node's V8 against 384 before (a literal of each shape, 100,000 made, after `gc()`), and none more for one that also animates imperatively. The hold's parts are functions over the host, not closures, so a hold makes none of its own. `bench:solid`'s Batch pages draw plain elements, so no bench reads it.
- **The docs' sizes, measured again** (Q21, the last cut's): *Why Wardic*, the roadmap, *Features* and `wardic.*`'s reference, from this PR's apps: the Slim element's app 94 KB gzipped on Solid 1 and 115 on Solid 2; over it, `hover` 5, `press`, `focus` and `inView` after it 2, `drag` after `domAnimation` 7, `layout` 23, `colors` 4.5, every Feature 40. *Why Wardic*'s split holds: Effect 89.0 of `s1-slim`'s 255.0 KB minified (35%), Wardic's packages 134.1 (53%). It also says Wardic's spans need `WardicSpans`, which PR 4 left out.
- **Measured** (`bun run size` against PR 6): `s1-slim` 94.1 → 94.0 KB gzipped, `s2-slim` 115.5 → 115.4; the Batch apps unchanged. Budgets 94.5 and 115.9.
- **Gates:** every suite (`test:browser` 2,768, the Batch suites' among them); `bench:core` passes every engine (Bun's `chase/loop` and Node's `batch/table` bytes each passed on its rerun) and `bench:solid` both bindings, against PR 6. They ran before the host's reads and the hold's parts became functions, which no bench page reaches.

**Built (PR 8, `bun run size` in CI, #654).**
- **`ci.yml`'s `size` job,** apart from `check`, so a size failure doesn't hide a test failure. It fetches the whole history, as the base side is built from its commit. A PR is measured against its base branch, and a push to `main` against the push before: the budgets are absolute, so two PRs each under one can merge past it together, as `main` had before #746. A base with its own `bun.lock` installs its dependencies first (`depsOf`).
- **Checked** in a fresh clone of the branch, the job's command against `main`: exit 0, in 89 s on the bench host; with Solid 1's budget set 0.5 KB under its app, `s1-slim 94.0 of 93.5 FAIL` and exit 1.

**At #746's end** (`bun run size` against `main` before its first PR, `d8fbc32`): the Slim element's app 100.0 → 94.0 KB gzipped on Solid 1 (−6.0%) and 121.5 → 115.4 on Solid 2 (−5.0%). Every Wardic app is smaller: −2.3% to −6.0% on Solid 1 and −1.9% to −5.0% on Solid 2, the Complete element's −2.8% and −2.5%. Eight PRs, #763–#769 and this one. The decided cuts' stubs had read 89.5 and 111.9; the gap is the cuts dropped under Q25's bar (the gesture start and drag block, the streams, the last three seams) and what each built seam keeps of its stub. With it, decision 5's wait ends: 1.1 can go out.

## Note (#672, 2026-11-15): the Slim element's budgets raised for the lift's ports

#672's PR 2 puts the lift's ports in place while the spine is still in solid (ADR-0071, *Amendment (#672)*). Its build grill decided that a port crossing a budget raises it by exactly what's measured (Q23).

- **Measured** (`bun run size` against `main`, and a per-module build of each app): `s1-slim` 94.0 → 94.7 KB gzipped, `s2-slim` 115.4 → 116.0. Budgets 95.2 and 116.5. Every other app is within its +1% gate.
- **What it is** (`s1-slim`, +1,590 B minified, +637 B gzipped):
  - the three ports' plumbing: the provider's record (`runtime.ts` +249), its three hooks (`provider.tsx` +222), dom's `DomValues` (+210), core's three services (+183), the options each element gets (`create-ward.tsx` +105);
  - the helpers out of the spine, a net +377 across module bounds (`element-setup.ts` +663, `drag-defaults.ts` +304, `spine.ts` −590);
  - the gate's environment (+124).
- **Not in it:** the DOM's port code itself, which every Slim app already shipped through the spine. `DomLive` gives no port (PR2-Q4): a DOM binding's element code falls back to `DomValues`, so an app with no Wardic element ships none of it. Through `DomLive`, a Batch app had grown 2.0–3.2%.
- **Found and fixed at the build:** a Handoff's `matches` closure made `Appear.matches` reachable in production (+386 B gzipped), against decision 6 of *Amendment (#746)*; development's check reads the DOM's Handoff on the binding's side.

## Note (#566, 2026-11-18): Solid 2's budget raised for Solid 2.0.1

#566's first PR moves the Solid 2 binding from `2.0.0-rc.21` to Solid's stable `2.0.1` (ADR-0045, *Note (#566)*). As #672's ports did, a budget the change crosses rises by exactly what's measured.

- **Measured,** in two parts:
  - **Solid's:** `s2-slim` is 116.1 KB gzipped in CI's run of `main` (285d949, rc.21) and 117.6 in this branch's `bun run size` (2.0.1), against its 116.5 budget, now 118.0, keeping `main`'s 0.4 KB of room.
  - **Wardic's:** `bun run size` builds both its sides with the working tree's Solid, so its gate sees Wardic's own change alone: +0.1% (a ward's owner for its accessors' first calls, ADR-0045 *Note (#566)*).
- **What it is:** Solid's own code in every Solid 2 app that makes a ward, the size split's `solid-js` 61.7 → 65.3 KB minified in `s2-slim`, +1.3 to +1.5 KB gzipped from `s2-complete` to `s2-routes`. Solid's bare app (`s2-plain`) shrinks, 23.6 → 23.3 KB minified, as 2.0.1's notes say of an app that imports no lanes, guesses or projections; `s2-batch`, which makes no ward, doesn't move. *Inferred*, not split by module: it's the code a ward's imports reach (its async reads, `isPending` and `latest`, among them), which 2.0's hold and lane fixes grew.
- **Not in it:** Solid 1's apps, unchanged (`s1-slim` 95.1 of 95.2).

## Amendment (#1092, 2026-12-06): every registry forgets when the spaces register, and a `var()`'s colour is told

**Found on a form field** whose border and focus ring moved between Tailwind 4 theme variables: `{ "border-color": "var(--color-edge)" }` → `{ "border-color": "var(--color-focus)" }`. `--color-edge` is a registered `<color>`, so `getComputedStyle` gives it as `oklab(0.999994 0.0000456 0.0000201 / 0.4)`; `--color-focus` gives its text, `#f9bd09`. With no colour space beyond sRGB's registered, no kind reads the pair, and it switched at the first frame. Two gaps were behind it:
- **Only one registry forgot.** The `colors` Feature registered culori's spaces, which are the page's, and had its own provider's registry `forget` the pairs it had resolved (PR 2 of #511, above). A registry of another provider's, or a page's second runtime, kept its first answer: its Discrete pair, or a wide-gamut pair blended as its numbers. A direct `Color.registerSpaces()` told no registry at all. Colors.ts said so of another provider's.
- **Development said nothing.** Decision 7's word checks values as written (`Feature.unreadColorIn`), and a `var()` names no colour space.

**Grilled on #1092 (2026-12-06):**
1. **Decision 8 holds page-wide.** Once the spaces register, every leg built afterwards reads them, in every registry on the page; a leg built before keeps its blend. #1092's "the same pair blends the same way whenever the Feature loads" can't hold: before `colors`, `oklab()` → `oklab()` blends its numbers in oklab, after it in sRGB (decision 5), and making them agree would switch every wide-gamut pair without the Feature, or load it up front.
2. **`Color.registerSpaces` tells every registry.** dom's registry Layer (`DomInterpolators.layer`) joins a set while its scope is open, and the first `registerSpaces` on the page has each one in it `forget`; a registry whose scope has ended has left it. The Feature's own `forget` goes. Core doesn't change. Rejected: core keeping no Discrete answer (it misses a wide-gamut pair cached as its numbers, and re-resolves every keyword pair each leg), and a generation core checks at each cached lookup (a call per string pair on the per-leg path).
3. **An app that imports culori's own bundle** registers the spaces without calling `registerSpaces`, and no registry is told. `registerSpaces`' doc says to call it as well; nothing checks for it.
4. **dom's Variable value rule tells the leg's `UnreadColor`** when an end written as a `var()` resolves to a colour naming a wide-gamut space that the page can't read yet. `UnreadColor` is a Reference in `@wardic/dom/unstable/Feature` that defaults to nothing, read only on that path, so any other leg pays one regex test on its resolved strings. `Feature.tellingUnreadColors` wraps an element's Variable values to provide it for that element's legs.
5. **Both Solid bindings give it as decision 7's word,** in development, not on a Complete element: once per provider, shared with the as-written check's (`warnOnce("colors")`), naming the variable and what it resolved to, and quiet while a lazy load is on its way. It says so whether or not the pair still eases, as the as-written check does for an `oklch()` literal. It's told as a leg is built, so a leg built while the load was on its way says nothing later; the next leg says so if the load brought no `colors`, where the as-written check, an effect, says so as the load lands. A binding that gives nothing (Foldkit's) says nothing, and still has decision 2.
6. **A binding that brings its Features for itself** (Solid 2's hooks, on `solid-next`) asks for `colors` from the same word: that leg still switches, as any Feature's first use before it has arrived does, and the next one blends.

**Size.** `s1-slim`, `s2-slim` and `f-slim` raised to what they measured, rounded up, 100.6, 123.3 and 203.8 KB gzipped (100.51, 123.23 and 203.78, against `main`'s 100.33, 123.00 and 203.60): dom's 0.4 KB minified and solid's 0.1 (the owner's). culori's bytes don't change. Every app is within the 1% gate, at +0.0% to +0.2%.

**Tests.** dom's `CS3`: three registries, two still open blending #1092's pair at `rgba(252, 222, 132, 0.7)` once the spaces register, the ended one still switching. `FW3` (Solid 2) and `FE3` (Solid 1): a second provider's #1092 pair, resolved before a lazy `colors` arrived in the first, blends afterwards; a `var()` under the waiting `LazyWardic` says nothing, and nothing is said once the spaces are registered. `FW7` and `FE7`: a plain variable's `oklch()` and a registered `<color>`'s `oklab()` say so once per provider. Each fails without its fix.
