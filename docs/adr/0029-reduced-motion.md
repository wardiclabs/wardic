# Reduced motion snaps an animation's positional keys, on by default

The bindings honour the user's `prefers-reduced-motion` (#98). Under it, an animation's **Positional keys** (its transforms, and the box's position and size) **Snap**: they land where the animation would end. Its other keys (opacity, colour, filters) animate as they would, and a layout animation lands on its new box at once. It's on by default. An app sets it on the provider, and a transition opts out on its own. Core's `ReducedMotion` module holds the DOM-free policy and the Snap, and the binding applies it when each run starts.

This replaces CONTEXT.md's earlier resolution, which nothing applied: a Stream combinator that snapped every key. `ReducedMotion.respect` is removed, which supersedes ADR-0028's `ReducedMotion` row (decision 12).

## Why

- **The glossary promised what no binding did.** CONTEXT.md's *Flagged ambiguities* said the bindings apply a `respectReducedMotion` combinator by default, and none imported it (found in #93's grill, ADR-0028 decision 12). `createReducedMotion` exposed the preference as a signal, and the combinator's only callers were its tests.
- **A Stream combinator can't reach the binding's runs.** Since #74 the binding runs machines on the Frame loop (ADR-0027): the spine's legs, presence's exit and the projection's coordinator.
- **Its snap didn't snap.** Under the preference it ran the whole Stream to its last Frame (`Stream.runLast`) before emitting. Driven by the Clock, the "snap" landed when the animation would have ended.
- **What Motion does,** at 16c6122:
  - **Setting:** `MotionConfig`'s `reducedMotion` is `"user"`, `"always"` or `"never"`. Its default is `"never"` (`MotionConfigContext.tsx:72`), and an element resolves it once, at mount (`VisualElement.ts:472-480`).
  - **What snaps:** under it, an animation's `positionalKeys` (the transforms, and `width`, `height`, `top`, `left`, `right`, `bottom`) run with `type: false`, an instant animation. Every other key animates (`visual-element-target.ts:138-150`, `keys-position.ts`).
  - **Delay:** an instant animation keeps its delay (`motion-value.ts:89-98`), and lands on its final keyframe (`getFinalKeyframe`).
  - **Layout animations** snap with their delay zeroed (`create-projection-node.ts:567-573`).
  - **Drag's release** (inertia, snap to origin) doesn't consult it (`VisualElementDragControls.ts:458-530`).

## Decisions (with the maintainer, 2026-10-10)

1. **On by default, with an app-wide setting and a per-transition opt-out.**
   - `WardicProvider` takes `reducedMotion: "user" | "always" | "never"`, Motion's names. Its default is `"user"`, not Motion's `"never"`: accessibility first, as the glossary had it.
   - A transition opts out with `respectReducedMotion: false`, on both arms. A layout element reads its own transition's opt-out.
   - Presence's exit has no transition, so it follows the provider alone.
2. **Positional keys only, Motion's rule.** These snap:
   - the transforms, which are `BaseValue.TRANSFORM_IDENTITY`'s keys;
   - `width`, `height`, `top`, `left`, `right` and `bottom`.
   - *Since ADR-0036 these six are the DOM Environment's (`@wardic/dom`'s `PositionalKeysDomLive`); core names only the transforms, through the `ReducedMotion.PositionalKeys` service.*

   Opacity, colours, filters and shadows animate: a fade moves nothing.
3. **Reach.**
   - **Reduced:** the spine's legs; presence's exit; layout animations (a crossfade's new Lead, a Switch seed, a box change, a promote).
   - **Not reduced:** drag's release, meaning snap-to-origin's spring, momentum's decay, and the projection's FLIP from a dragged position back to the slot. It continues the user's own gesture, as Motion's release does. *Since ADR-0016's Amendment (#140) all three run on the drag transition, Motion's inertia; still not reduced.*
4. **The binding snaps; core holds the policy.**
   - `ReducedMotion` becomes `Config`, `applies`, `POSITIONAL_KEYS` and `isPositional`, `split`, `endOf` and `snap`.
   - The binding runs a run's positional keys as one Snap leg beside its usual legs.
   - `ReducedMotion.respect` is removed, with no alias, as in ADR-0028's slices.
5. **A Snap waits out its leg's delay, Motion's way.**
   - It holds the key where it is through the delay the leg would hold, stagger included.
   - It lands on the tick a `Machine.delay` of the same length starts its run, so it lands with the keys that fade in.
   - A layout animation lands at once. Its spring starts at 1 and at rest, so a delay in its transition only keeps the node active, at its new box, until the delay passes. Motion zeroes that delay.
6. **Where a Snap lands.**
   - For a spring, its target.
   - For a tween, `ReducedMotion.endOf`, Motion's `getFinalKeyframe`: `to`, or `from` with `reverse`. `yoyo` with an odd finite `repeat` swaps it again. A run that repeats forever lands where its first run does.
   - The tween's end follows the options the tween actually runs with.
7. **When it's read.**
   - At each run's start: each Retarget's legs, each exit, and each layout animation's (re)start. A change applies from the next one, and a run in flight keeps going. Motion reads it once per element, at mount.
   - The provider's setting is read untracked, so changing it never Retargets.

## Consequences

- **Under reduced motion, a positional key costs one leg:** one Frame, or the held Frames through its delay. A layout animation settles at its Priming step.
- **Breaking:** `ReducedMotion.respect` is gone. Core is unpublished.
- **CONTEXT.md** gains **Positional key** and **Snap**, and its flagged ambiguity is resolved again. `createReducedMotion`'s comment ("animations honour the preference either way") now holds.
- **Found here, fixed in #107:** a tween transition with no `duration` ran on `animateValues`' defaults, which dropped its `delay`, `easing`, `repeat` and `yoyo`, and a stagger (`use-wardic.tsx`, `UndefinedOr.map(options.duration, …)`). A tween's `duration` is now optional in core (0.3 s when it's missing), and the spine passes its options, so the Snap's delay, as they are.

## Implementation in #98

### Core (`f096a04`)

`packages/core/src/ReducedMotion.ts`:
- `Config`, and `applies(config, prefersReducedMotion)` as a `Match`.
- `POSITIONAL_KEYS`, `isPositional`, and `split`, which returns `{ positional, rest }`.
- `endOf(from, to, modifiers)`.
- `snap(from, to, { delay })`: a leaf built with `Machine.make`, which holds `from`, then settles at `to`. Its hold counts at most `MAX_DT` per tick, as `Machine.delay`'s does, and its span is `wardic.reducedMotion.snap`.
  - **Why a leaf:** composed as `succeed(from)`, then `holdAfter(delay)`, `concat` and `succeed(to)`, it lands two ticks late. `holdAfter` counts from the tick after its input settles, and `concat`'s seam costs a tick, so the key would land after its fade had started.

### dom (`238178e`)

- **`makeProjectionSystem(runtime, sink, { reducedMotion })`:** the accessor, read when a layout animation starts. By default, never.
- **`RegisterNodeOptions.respectReducedMotion`:** default `true`.
- **The four starts** put the progress spring at 1 and at rest. A drag release's start is left as it is, with a comment.

### solid (`d7bd157`)

- **`WardicProvider`'s `reducedMotion`:** the provider resolves the Probe and the registry once, and reads the atom at each call. Its context carries the accessor, and it passes the accessor to the projection system.
- **The spine (`runSpine`):**
  - It splits each Retarget's target and runs the positional keys as a Snap leg, then the rest as before.
  - A snapped key's velocity is set to 0.
  - With every key snapped, no tween leg runs.
- **Presence's exit:** it snaps its positional keys with no delay, and its span gains `snapped`. *Since #277 an exit builds its legs as a Retarget does (`RetargetLegs.legsOf`), so its Snap waits out the exit's delay, its stagger among it (#290), and its span names no `snapped`. Since #1108 a leave holds them instead: *Amendment (#1108)* below.*
- **The rest:**
  - A layout member passes its transition's opt-out.
  - `WardicReducedMotion` is exported.
  - The browser project gains an `emulateReducedMotion` command, as the hydrate project has.

### Tests

- **`packages/test/test/reduced-motion.test.ts`** (rewritten):
  - the policy's functions;
  - `endOf` against `Machine.animate`'s own last Frame, across `reverse`, `yoyo`, `repeat` and `repeatDelay`;
  - `snap` through both drivers, including its landing tick against a delayed tween's start.
- **`packages/dom/test/projection-reduced-motion.browser.test.ts`**, six cases on the fake-sink harness:
  - a move lands at once;
  - without reduced motion, the same move FLIPs;
  - the accessor is read at each start;
  - a node's opt-out animates;
  - a crossfade's Lead lands on its own box;
  - a release still springs.
- **`packages/solid/test/reduced-motion.browser.test.tsx`**, ten cases end to end: Playwright emulates the preference, and each case reads painted frames.
  - **The spine's legs:**
    - `x` snaps while opacity fades;
    - `x` animates without the preference, under `"never"`, and with the opt-out;
    - `"always"` snaps without the preference;
    - a tween's `x` waits out its delay and lands as its fade starts;
    - a change in the preference applies from the next Retarget.
  - **Presence's exit:** its `x` snaps while it fades, and the node goes.
  - **Layout animations:** a move lands at once, and FLIPs with the opt-out.
  - **Mutation check:** with the provider's accessor forced to `false`, the six Snap cases fail and the four controls pass.

### The gate run

`bench:core --base main` on `d7bd157`, with 11 paired reps on the bench server.

- **Time:** every workload passes in Bun, Node and Chromium. Noise controls: Bun +0.9%, Node +2.5%, Chromium −0.5%.
  - Core's only per-frame change is `snap`'s step, which runs only under reduced motion, and no workload runs it. `Machine.ts` is unchanged.
- **Node's bytes:** one flag, `springBlend/loop` at 1.05 → 1.12 MB (+6.5%), inside the range the same workload reads on identical code (1.05–1.12, #94). It isn't this change:
  - **The steps-only probe** (`.tmp/94-bytes/`: 1,000 machines stepped by hand over 2,000 frames, 11 reps) reads the same median on both cores. That's 872,589 bytes per frame for `springBlend`, and 610,027 for `springValues`.
  - **A Node-only rerun** of the gate passes every workload, with `springBlend/loop` at 1.12 → 1.12.

## Note (#171, 2026-10-14): a reduced layout animation takes no delay

A layout animation's transition can now be a tween and can have a delay (ADR-0009 *Amendment (#171)*). When reduced motion applies, it still lands at once, and its delay is dropped, as Motion's `animationOptions.delay = 0`.

## Amendment (#1108, 2026-12-07): a leave holds its Positional keys

Under reduced motion, a **leave** holds its Positional keys where they are while its other keys animate, and lands them where decision 6 says on the frame its last other key lands. A leave is a run whose Subject is going away:
- an exit under a presence, on every binding, `mode="wait"` and `popLayout` among them;
- a hook ward hidden by its `show`, a list's row whose item has gone, a `createPresence` value that's gone, and a ward taken late;
- a ward that follows a leaving one, taking its names, through the variant context (`leaving`);
- a Stage's Scene object leaving, and a Stage hook ward hidden by its `show`.

Every other run snaps its Positional keys as decisions 2 and 5 have it.

### Why

- **The jump was seen.** An exit to `{ opacity: 0, y: 8 }` moved the element 8 px at its first frame, then faded it where it landed. On an enter the same snap goes unseen, the element at its `initial` opacity, usually 0.
- **Apps worked round it.** One app had a second exit variant without the transform for each of nine runes, picked by reading the preference (`exit: () => (reduced() ? "faded" : "hidden")`), in 13 files.
- **Nobody needs to see a leaving element move.** Holding is less motion than the jump, which is what the setting asks for.
- **It departs from Motion,** whose exits snap as any run's do (`visual-element-target.ts`).

### Decisions (with the maintainer, 2026-12-07)

1. **Automatic, with no new API** (Q1). One `exit` works with or without reduced motion. Rejected:
   - a `reduced:` alternate inside a variant, a reserved word in every variant;
   - a dynamic variant told whether motion is reduced, which a server can't answer for an `initial`;
   - a provider switch, which leaves the jump as the default;
   - documenting the workaround.

   Each of the first three still has every author write the second look.
2. **Every Positional key** (Q1): the keys decision 2 snaps, the Environment's (`ReducedMotion.PositionalKeys`), box keys among them. A row leaving by `{ height: 0, opacity: 0 }` keeps its height while it fades, and the space closes as it goes.
3. **Leaves only** (Q3). Wardic can't tell a fade to nothing from any other change, so an `animate` that fades and moves still snaps its Positional keys at once.
4. **They land at the end** (Q6), where decision 6 says, so the run ends where its target says, as it does without reduced motion.
   - A leave of Positional keys alone has nothing to wait for, and snaps at once, as before.
   - A leave that turns round finds them where they were.
   - It lands when it did: with its last other key.
5. **The opt-outs are unchanged** (Q7): a transition's `respectReducedMotion: false`, `"never"`, and `skipAnimations`.

### Implementation

- **Core:**
  - A reduced-motion Snap leg says where it lands (`RetargetLegs.Snap.reducedEnd`): `endOf` for a tween, the target for a spring, the rest for an inertia.
  - `RetargetLegs.heldOnLeave` splits a leave's legs into those Snaps and the legs that move the rest. It's undefined when there's no such Snap, or nothing else to wait for.
  - The spine's `leaving`, read at each Retarget under reduced motion, holds them as **Transition ends** are held (#508). They're written once the keys the leave moves have landed: its legs', and those the running legs it carries still draw. They count toward its landing, and a later Retarget that takes their keys gives them up.
  - Writing one now has the other waiting ends check their keys again. An entry's Transition end waits for the held keys, as it does for any key its entry animates.
  - `VariantTree`'s context carries a parent's `leaving` (`VariantTree.leavingWith`), so a Variant child that takes a leaving ward's names leaves with it.
- **dom:** a presence's exit runs its other legs, then lands the held ones. A list exit's names hold theirs together, decided over every name, and land them once the last name's other legs have.
- **solid:**
  - A hook ward's `show` state says when it's leaving, and the ward's internals give it to its spine (`WardInternals.leaving`).
  - A Stage hook ward marks its config with it, a mark by a symbol that the Stage's split of a config's colours carries.
  - A Scene object is leaving while its exit runs.
- **Tests:** each was red first on the code before it.
  - Solid 2's `reduced-exits.browser.test.tsx`, RX1–RX8, each painted:
    - a ward under `<Presence>`;
    - a `show` ward, a row and a `createPresence` value;
    - a box key;
    - Positional keys alone, at once;
    - a leave that turns round;
    - the opt-out;
    - a change that isn't a leave;
    - a `show` ward kept on the page, ending where its exit says;
    - a Transition end on a leave;
    - a follower of a leaving `show` ward;
    - a `<Presence>` list exit split by name;
    - a leave begun while its entrance's snap still waits out its delay.

    RX9 to RX12 came from the code review. Two of them caught a leave that never landed.
  - Solid 1's RM-P1 and RM-S10, which said a presence exit snaps.
  - Foldkit's RXF1.
  - three's RXS1 and RXS2: a Stage hook ward and a Scene object.
  - Core's `held-on-leave.test.ts`, HL1–HL4.
