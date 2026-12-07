# Wards first on a Stage: the probe

> **Read at:** 2026-12-06 · **Status:** the probe is built and checked; the build plan at the end is a proposal for the owner to confirm.
>
> - **Branch:** `probe/stage-attach`, off `solid-next` at `80c62d63`. Throwaway: not pushed, not to be merged.
> - **Host:** the local WSL machine, Bun 1.3.14, Node 24 through fnm, Playwright's Chromium. No timing run was made.
> - **Source:** the grill of 2026-12-06 (Q1 to Q23), in the owner's words: wards and runes are data, made with no Stage and no Subject, and a Stage connects them.

## Summary

The shape works. A scene's ward is made as a page's is, `stage.attach(subject, ward)` gives it its Subject, and every hook but `attach` is an import from `@wardic/solid/three`. The storefront's turn-the-vase and the scene lab's pan and crates cards run on it, and the lab's ten browser tests pass.

Three things need a decision before the build:

1. **A bare read before the attach breaks production.** A component that reads its ward before attaching it runs again on Solid's production build. A ward's second attach then throws, and with a list's rows the test process died. Development only warns.
2. **The two packages can't depend on each other yet.** `@wardic/three`'s project references `@wardic/solid`'s, so the new entry can't join the build graph until three's Solid half is gone.
3. **Frame effects keep their order within one ward, not across wards.** Two effects over different wards, both made before their attach, run in the order their wards were attached.

## What was built

All of it is a stand-in over the Stage round's own ward, which stays untouched beside it. `attach` makes that ward of the runes the stand-in kept.

| File | What it holds |
|---|---|
| `packages/solid/src/hooks/scene.ts` | The ward before and after its attach, `attach`'s own half, Frame effects, `animate`, grips |
| `packages/solid/src/hooks/scene-lists.ts` | `createWards` and `createPresence`, apart so a scene with no list carries none of it |
| `packages/solid/src/three/` | `createStage` with `attach`, `scene`, `camera()` and `canvas()`; hiding and joining; drag fetched on first use; a test Stage |
| `packages/three/test/attach-probe.solid.test.tsx` | The probe's 16 checks (AP1 to AP7), on `TestStage` |
| `packages/solid/test/three-attach/types.probe.ts` | Where a target's names are checked |

## The four questions the probe was built to answer

### Frame effects: order and cost (Q7)

- **Order holds for one ward's effects.** Made before the attach, they are made on the Stage as the ward is attached, in the order they were written. The lab's pan card now makes its two Frame effects before its attach, and SL10 passes.
- **The checks are red-capable.** With the bind order reversed, AP3 gives `pan 40, panEnd, pan 80`, and SL10 gives −120° for −90°, which is the original bug.
- **Order across wards is not kept.** Effects over two wards follow the order of their attaches. Core's Frame effects have no ordered insert, so the build needs one, or a rule.
- **Finding the ward costs nothing per frame.** It happens once, as the effect is made: by the accessor's own tag, or by one untracked run of the compute. This is read from the code; no timing was taken.

### Errors on the attach line (Q9)

Both of the repo's compilers (7.0.2 and 6.0.3) agree on every case.

| Case | Result |
|---|---|
| A name no scene value has, in a rune | Error where it's written, one line: `"roughnes" isn't a value a ward on a Stage animates` |
| A rune whose names its Subject doesn't take | Error on the attach line. It ends on `"roughness" isn't a value this Subject animates`, after nine lines of nested "not assignable" |
| The same for a list's rows | Error on the attach line, but the text blames the first argument: TypeScript reports the other overload |
| A function rune that names a wrong value | **No error.** Today's `stage.createWard(light, functionRune)` has the same gap |
| A ward held as a bare `Ward` type | No check, by design: its type has forgotten its runes |

The harness's language service flagged the correct rows line that both compilers accept. Its TypeScript version is unknown, so check in an editor during the build.

### Drag on first use (Q11)

- **It works.** The chunk is asked for once, as the first ward that drags is attached, and the drag works once it has arrived (AP7). A scene whose wards don't drag asks for nothing.
- **It is out of the first load.** Neither `ThreeDrag.ts` nor the chunk's module is among what `t2-attach-features` loads first.
- **The Stage's ward starts its watch synchronously.** The wait for the chunk had to be a fiber of the watch's own Scope.
- **Not checked:** a grip pressed before the chunk has arrived.

### Size

First load, gzip at level 9, from `bun run size --only …`:

| App | Min KB | Gzip KB |
|---|---|---|
| `t2-members` (today, one ward) | 864.6 | 258.8 |
| `t2-attach` (wards first, one ward) | 873.7 | 262.5 |
| `t2-members-features` (today: drag, grip, list, presence) | 875.9 | 263.1 |
| `t2-attach-features` (wards first, no `features` given) | 879.8 | 264.9 |

- **The +3.7 KB is the stand-in.** `scene.ts` is 7.4 KB minified and `three/stage.ts` 2.8, on top of the old ward they wrap. It does not predict the real build, which replaces that ward.
- **Lists are carried only where they're imported.** `hooks/wards.ts` (8.0 KB minified) is in the features app alone, with no `stageLists` given.

## What else the probe found

### A bare read before the attach, on the production build

Solid's production build gives a component no owner of its own, so a reactive read in its body is its parent's. `attach` writes the binding in that same body.

| A component's body | Development | Production |
|---|---|---|
| Reads its ward, then attaches it | Runs once; Solid reports `STRICT_READ_UNTRACKED` | Runs again; the second attach throws "this Subject has a ward already" |
| Reads a list's rows, then attaches them | Runs once | The test worker died (SIGABRT), as a component running again without end would: nothing stops a list's second attach |
| Reads after the attach, or under `untrack` | Runs once | Runs once |
| Makes a Frame effect over the ward, then attaches | Runs once | Runs once |

- **A function rune's body is its component's body.** A bare `ward.stage()` there does the same. So Q13's "from its body" has to mean taken there and read where it's followed: an effect, a memo, a target's accessor.
- **With those reads under `untrack`, all 16 checks pass on both builds.**
- **The build must make `attach` safe here.** Solid's rule already forbids the read, but the cost of breaking it is a crash that development never shows.
- **A fix was tried, and holds (AP8).** What a ward is made in reads its binding as it is now, unfollowed: `getObserver()` as the ward is made, compared at each read. Everything else follows the binding. With a ward and a list's rows each read bare before its attach, the component runs once on both builds, and an effect over the same read still follows the attach. Development's path is unchanged, so Solid still reports the read there.

### The packages can't reference each other yet

- **`src/three` has its own `tsconfig.three.json`, outside the build graph.** TypeScript's project references can't form a cycle, and three's project references solid's.
- **Solid's own type tests can't see three's types.** `test/hooks-first-types.ts` declares a stand-in Environment whose `dragPlane` clashes with three's.

### Smaller ones

- **A read before the attach has no value of its own to give.** There is no Subject to read. The probe gives the rune's `initial`, else 0.
- **The default hide runs at both ends.** It sets `visible = true` as the Subject comes on show and `visible = false` once it's off, which includes the component ending.
- **A presence reads its Subject once per value.** The real build would re-attach one ward instead.
- **A list's rows are the old list's wards.** They have no `stage()`, so a Frame effect over a row's read can't find its Stage.
- **A mesh that is only animated needs a ward.** turn-the-vase's turntable became `createWard()` plus an attach, as Q8 said.

## Checks run

- The probe's checks: 18 of 18 on Solid's development build and on its production build, AP8 among them.
- The old members' tests beside them: 32, and all of three's Solid tests: 119.
- The scene lab's browser tests: 10 of 10, SL10 and SL4 among them.
- The repo's whole typecheck, and `tsconfig.three.json` on both compilers.
- ESLint on the new and changed files.
- The storefront's dev smoke on `/scenes/turn-the-vase`: the same as the committed tree. The gallery's link passes; the direct route's motion sample fails on this host either way.

## Not probed

- A server render, hydration, and a Stage adopting a runtime.
- The development message for a Subject in no scene (written, not checked).
- The page's `animate` handed a scene's ward.
- Any timing, and the browser tier beyond the lab's tests.

## An outline for the scene skill

1. Make wards and runes with no Stage; attach each once.
2. Read a ward where it's followed, never bare in a component's or a rune's body.
3. What comes and goes: hidden by default, `parent` to join and leave, `dispose`.
4. Lists and presence: the page's arguments, then the attach.
5. Frame effects: read a ward, or name the Stage; order.
6. Behaviours as function runes: `ward.stage()`, a rune's `ref` and its Stage.
7. Drag and grips.
8. What differs from the page.

## Proposed build plan

For the owner to confirm. Each step is one commit with its changeset.

| Step | What it builds |
|---|---|
| 0 | Decide how `attach` lands its write, so a read before it can't re-run the component in production |
| 1 | The Stage's ward made late-bound in `@wardic/solid`: made of its runes, bound to a Subject later; the rule before the attach |
| 2 | `stage.attach` for one ward and an accessor Subject; hiding, `parent` and `dispose`; the `member` rune goes |
| 3 | Runes: `ref(subject, stage)`, function runes called as the ward is made, `ward.stage()`; a function rune's config checked by its Subject |
| 4 | `createFrameEffect` and `animate` as imports; made-order kept across wards |
| 5 | `createWards` and `createPresence` with the page's arguments; rows attached by one call; a row's ward with `stage()` |
| 6 | Drag fetched on first use, and grips |
| 7 | The move: `createStage` and the Batch pieces into `@wardic/solid/three`; `@wardic/three/solid`, the 2.x halves and the members deleted; three out of the fixed group |
| 8 | The storefront's four scenes and the lab ported; size apps and budgets; the names round's renames |
| 9 | The scene skill, the `wardic-migrate` section, and the docs |

**Seams proposed,** each through the public API on `TestStage`, with the whole file run on both of Solid's builds:

- S1: a ward before and after its attach.
- S2: attach's rules: one Subject a ward, one ward a Subject, an accessor, its end with its owner.
- S3: coming and going: hide, `parent`, `dispose`.
- S4: a rune's `ref` and its Stage; a function rune's body.
- S5: Frame effects: their Stage, their order within and across wards.
- S6: lists and presence.
- S7: drag on first use, and grips.
- S8: types, on both compilers: each case in the table above, the function-rune gap closed.
- S9: the scene lab's browser tests.

**Size apps:** `t2-attach` and `t2-attach-features` take the place of `t2-members` and `t2-members-features`, their budgets set at step 8.

**Before step 7:** check that Changesets' pre mode handles a package leaving a fixed group.
