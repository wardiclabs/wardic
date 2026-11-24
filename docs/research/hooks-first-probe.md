# A hooks-first API for Solid 2: the probe

> **Read at:** 2026-11-24 · **Status:** wave 1's checkpoint. Throwaway: nothing here is merged, pushed to GitHub or published.
>
> - **Branch:** `probe/hooks-first`, off `main` at `bdc70005`.
> - **Host:** the local WSL machine (`kooki-kodes`), Bun 1.3.14, Node 24.22.3 through fnm for the storefront, Playwright's Chromium 1217. No timing run has been made yet: those go to the bench box, and each waits for a go.
> - **Sources:** this note's plan was settled in a grilling session on 2026-11-23 (47 questions); the impact map, the provider's internals and the storefront's inventory were each read by an exploring sub-agent, and the claims the prototype rests on were re-read here.
>
> **Prefixes:** a bare path is under `packages/solid/src/`; `sf:` is `examples/storefront/solid2/src/`.

## Summary

The goal is a way to write Wardic on Solid 2 with no `w.*` component, no required `<WardicProvider>` and no `<AnimatePresence>`: wards made by hooks, spread on plain elements.

What wave 1 found:

- **The provider can go.** With one fallback in `provider.tsx` and a `setupWardic` call, every route of the storefront runs with no `<WardicProvider>`, the 21 examples still on components included: their `w.*` elements, `<AnimatePresence>`, `Reorder`, Batches and `<LazyWardic>` find the page's runtime through the fallback. The smoke test's result is the same as `main`'s on this machine.
- **The server works, with one fix.** Two renders at once keep their entrance rules apart. A first ward under a `<Loading>` still waiting did hold the shell's rules back; it no longer does, through public API alone.
- **Nothing outside the Solid 2 layers changed.** The following rule needed no function in core after all, and `popLayout`'s helpers aren't needed until wave 2.
- **12 examples and the shell are converted.** Two pieces the plan put in wave 1 are not: `product-detail` needs `show` to tell the layout projection that its element is leaving, and no wave 1 example uses `wards`.
- **Both harder type checks can be written,** and cost the checker about what today's typed `ward` does.

## The API as prototyped

Names are frozen until a naming round.

```ts
// Once, at the app's entry: in the provider's place.
setupWardic({ env: DomLive, strict: true })

// An instance: today's `createWardic(features)`, which also gives `ward` and `wards`.
export const { ward, wards } = createWardic(domAnimation)
```

| Piece | What it does |
| --- | --- |
| `ward(...parts)` | One element's motion. A part is a config object, or `part((ward) => config)`. A later part wins a key; targets, `transition`, `style` and each variant merge their keys. |
| `follow: leader` | The ward's variant parent. It takes its leader's names for every prop it doesn't set itself. |
| `followers: { stagger, delay, from, order }` | A leader's timing of its followers, on the ward or inside one variant. |
| `show: accessor` | Shown, it animates from `initial` to `animate`. Not shown, it animates to `exit` (its `initial`, with none), then sets `display: none`. |
| `ward.mounted()` | True until that exit has landed, for a `<Show>` that removes the element instead. |
| `wards(list \| { each, key }, ...parts)` | A ward for each item, with `item` and `index()`. A leaving item stays in the list it returns until its exit lands. |

A converted example, `sf:examples/before-hydration/Demo.tsx`:

```tsx
const season = ward({ variants: banner, initial: "hidden", animate: "shown" })
const picture = ward({ follow: season, variants: photo })
const heading = ward({ follow: season, variants: line })

<section class="season" {...season}>
  <img {...picture} src={vase.large} />
  <h2 {...heading}>Glazes that ran in the kiln</h2>
</section>
```

## What was built

| File | What it holds |
| --- | --- |
| `hooks/setup.ts` | `setupWardic`: the page's context, one a page in the browser and one a render on a server. |
| `hooks/part.ts` | `part`, and the join of several parts into the one config a ward reads. |
| `hooks/ward.ts` | `ward(...parts)`, with `follow` and `show`. |
| `hooks/wards.ts` | `wards`. |
| `hooks/create-wardic.ts` | The instance: today's, with `ward` and `wards`. |
| `provider.tsx` | **The one existing source file edited.** Its context read falls back to the page's own, and it exports the two functions `setupWardic` builds a page's context with. |
| `packages/solid/bench/size.ts`, `run.ts`, `page-v2.tsx` | The measuring scripts: six hooks apps and a baseline, and the `--hooks` pages. |
| `packages/solid/tsconfig.test.json` | One path, so `tsc` finds the hooks' entry from the bench page. |

Not edited: `@wardic/core`, `@wardic/dom`, the files Solid 1 imports from the binding, `sf:../../shared`, the Solid 1 and Foldkit storefronts.

The hooks are not in the package's `exports`. The storefront reaches them through an alias in its own `vite.config.ts` and `tsconfig.json` (`@wardic/solid/hooks`).

## Findings

### Removing the provider

- **The fallback serves everything.** About 85 call sites read the provider's context through one function, `contextValue()`. With no provider above, it now returns the page's context, so no call site changed.
- **A provider above still wins,** so a test, or a second Environment on one page, keeps its own.
- **Not carried over:** the provider's idle prewarm (what a first element would build, built at the browser's idle time), and its disposal. The page's runtime lives as long as the page.
- **The reduced-motion switch** stays a component: one optional `<WardicConfig reducedMotion>` at the storefront's root, since it's each visitor's own setting.

### On a server

- **One context a render.** `setupWardic` keys each render's context on `@solidjs/web`'s `getHydrationWriter()`, a public export that gives one writer a render. Test HF1 runs two streamed renders at once: each head holds its own rules alone, and each counts its slots from its own start.
- **The shell's rules, behind a pending `<Loading>` (HF2).** A provider registers the head's `<style>` where it renders, at the shell. A page with none registers it where its first ward is made, and Solid files a head tag under the boundary it was registered in. So a first ward under a `<Loading>` still waiting held the whole shell's entrance rules until its data arrived. The test failed first.
- **The fix uses public API alone.** Each owner that reads the page's context registers the same style in `useHead`'s function form, and the first registration the server commits writes it; the shell commits first. It costs one small registration per component that makes a ward, until the shell is written. The alternative is five lines that set Solid's internal `_currentBoundaryId` around one registration.
- **Staggered entrances play from the first paint.** On `/server/before-hydration`, the banner's five followers carry `animation: var(--wardic-aN)` with delays of 0.1, 0.22, 0.34, 0.46 and 0.58 s: the leader's `followers: { stagger: 0.12, delay: 0.1 }`, read on the server.

### The following rule, with no change to core

The plan allowed one additive function in core, so a follower that names its own gesture could stay a Variant child on the server too. It wasn't needed. `part.ts` resolves a follower's own names against its own variants as it joins its parts, so `whileTap: "pressed"` reaches the ward as `variants.pressed`. The ward then names no variant of its own, and Motion's rule keeps it a Variant child, on the server and the client alike.

**Its limit:** a follower's own name no longer passes to followers of its own. `sf:examples/product-grid/Demo.tsx` meets it at once: a card follows the grid and would have its photo follow its hover. The photo reads the hover as state instead, through `createHover(card)`. On `main` it listens for `hoverStart` and `hoverEnd` by hand, as the example predates the sensor's ward form (#884). A flag in core's `isVariantChild` would lift the limit, at the price of that one change outside Solid.

**Also found:** a ward given as a parent must carry `variants` (#398's Listening ward rule), and a leader that only names its variants has none. The hooks give such a leader an empty set. This broke every example page until it was fixed, since the example frame's back link is one.

### `show`

It is the ward's own Retarget, run while the ward lives. The prototype wires it through the config: `animate` reads as the exit while not shown, and `style` carries `display: none` once the exit has landed. A real version would Retarget the spine directly, as a Scene object's exit does (`stage-ward.tsx`).

- **It works for a single element** that fades or slides (`sf:examples/add-to-cart/Demo.tsx`).
- **It doesn't tell the layout projection.** `product-detail` flies `layoutId` twins between a card and a dialog as the dialog leaves. `<AnimatePresence>` tells the projection that a child is leaving; `show` doesn't yet, so the twins would fly only after the exit had landed. That example stays on components until `show` does.
- **A leaving element's data.** `product-detail` also reads its open product while it leaves. A hook can't keep a `<Show>`'s last value; `wards` does keep a row's last item, so a list of one is the shape for it.

### Types

The prototype's types are loose: enough for completion on a config's keys, and a wrong name still typechecks. `packages/solid/test/hooks-first-types.ts` declares the two harder checks with no implementation, and both hold:

- **T1:** `read`'s keys and values typed across several parts, a `part(fn)`'s among them.
- **T2:** a follower's variant names checked against the names its leader hands down. A misspelt name is an error that says so. It can't yet tell a follower's own gesture name from a misspelt one.

What they cost, on a file of 300 wards each calling `read` (typescript-7's `tsc`, three runs, check time):

| File | Instantiations over the imports alone | Check time over the imports alone |
| --- | --- | --- |
| Today's `ward(config)` | 144,357 | 1.37 to 1.44 s |
| T1, a ward of two parts | 107,468 | 0.46 to 0.79 s |
| T2, a follower | 423,837 | 0.88 to 0.98 s |

The imports alone take 1.79 s and 1,404,306 instantiations. Today's `ward` also checks its transitions' entries, which the experiment's signatures don't, so T1 reading cheaper is not like for like. The follower check costs three times T1's instantiations and still less check time than today's ward.

## Numbers

All on the local machine. Sizes are deterministic; nothing here is a timing.

### The smoke test (`bun run smoke`, 83 routes)

| Build | Passed | Failed |
| --- | --- | --- |
| `main` | 81 | `/scenes/the-shelf`, `/scenes/fire-the-kiln` |
| No provider, nothing converted | 81 | The same two |
| Wave 1 converted | 81 | The same two |

The two scenes fail on `main` on this machine, before any change. One run of the wave 1 build also failed `/gestures/wishlist`, an example not converted: a type-check measurement was running beside it, and the same build passed it once the machine was quiet.

### Size (`bun run size`, gzip KB, Solid 2, `domAnimation`)

**Apps that don't use the hooks:** every one of the 35 existing apps reads the same gzip size on the branch as on `main`, to 0.1 KB (`s2-slim` 118.0 and 118.0, at its budget of 118.0). The fallback in `provider.tsx` doesn't show at that resolution.

**The same fade, five ways:**

| App | What it is | min | gzip |
| --- | --- | --- | --- |
| `s2-instance` | Today: `w.div` from an instance, under a provider | 339.0 | 125.5 |
| `s2-instance-ward` | Today: a kept ward, `w.ward(config)`, spread, under a provider | 339.3 | 125.6 |
| `h2-ward` | The hooks' `ward`, no provider, from an instance that still builds `w` | 343.6 | 127.2 |
| `h2-ward-alone` | The same, from an instance with no `w` and no `wards` | 326.2 | 121.3 |
| `h2-hooks-alone` | The same, with `wards` too | 327.2 | 121.8 |

- **A hooks-only app is 4.3 KB smaller than today's kept ward** (121.3 against 125.6, 3.4%), when its instance carries no `w`.
- **It is 1.6 KB larger** when the instance builds `w` as well, as the storefront's does while some examples still use it. The saving is the elements' code, and it comes only once nothing asks for it.
- **`wards` adds 0.5 KB.** The `h2-wards` app reads 2.0 KB over `h2-ward`, most of it Solid's own `<For>`.
- **Parts, `follow` and `show` are in every hooks app:** `h2-parts`, `h2-follow` and `h2-show` read 127.2, 127.3 and 127.2. The hooks' `ward` carries all three whatever an app uses.

### The storefront's client bundle

From each build's own output, every client chunk summed.

| Build | min KB | gzip KB | Chunks |
| --- | --- | --- | --- |
| `main` | 1,942.7 | 662.4 | 120 |
| Wave 1 | 1,944.6 | 663.5 | 120 |

Wave 1 adds 1.1 KB gzip to the whole app. The hooks land in the shared `create-wardic` chunk (66.3 to 68.1), and no route's own chunk changes by more than 0.05 KB. The 21 examples still on components keep the elements' code in the bundle, so the saving above can't show until they're converted too.

### Timing

Not run. `bun run bench:solid --hooks` is ready on this branch, and was tried once here at 100 elements and one rep to see that every page mounts, moves and leaves; that trial is no measurement. It compares: 1,000 hook wards against 1,000 of today's kept wards, the same with two parts joined, and 1,000 `wards` rows entering and leaving against 1,000 children under `<AnimatePresence>`. It needs the bench box.

## What was converted

Wave 1: 12 examples and the shell. Each keeps the class names and attributes the smoke test looks for.

| Example | Pieces it uses | Note |
| --- | --- | --- |
| `reading-progress`, `parallax`, `leaning-bar` | `ward` with Live values in `style` | |
| `stock` | `ward`, `settled()` | Its `wardRef` handle became the ward it spreads. |
| `spotlight` | `ward`, `when("hover")` | The same. |
| `before-after` | `ward`, `read`, `createDrag(ward)`, `.with({ ref })` | Two elements need their own `ref` beside the ward's. |
| `arrange-room` | `ward` with `drag` | Its `<WardicConfig>` stays. |
| `reveals`, `before-hydration` | `follow`, `followers` | |
| `product-grid` | `follow`, `followers`, `createHover(card)` | Meets the following rule's limit (above). |
| `magnifier` | `follow`, gesture names passing to the follower | |
| `add-to-cart` | `show`, layout keys | Hides; no `<Show>`. |
| The shell, the example frame, the gallery | `ward`, `follow`, one shared part | `iconButton` is a part used by three buttons. |

Already hook-based on `main`, so only running without a provider: `glaze-library`, `wall`, `checkout`.

**Not converted in wave 1, against the plan:** `product-detail` (above).

**Not exercised by any wave 1 example:** `wards`, and `part(fn)`. Neither is in the server test. `wards` has run once, in the bench page's trial here, where 100 rows entered and left. `part(fn)` has never run: a size app builds it, and nothing executes it.

### Each example's own hook

Each converted example keeps its motion and state in a `createX` hook, in its own `Demo.tsx`, so the page's code panel shows it; the component under it is markup that spreads what the hook returns. Each hook is exported.

| Hook | Example | What it returns | Made |
| --- | --- | --- | --- |
| `createMagnifier({ image, zoom, size })` | `magnifier` | `photo`, `lens` | Once |
| `createSpotlight({ tilt })` | `spotlight` | `card` | Once a card, three cards |
| `createMeter(level)` | `stock` | `fill`, `filling()` | Once a row, four rows |
| `createProductGrid({ stagger, delay })` | `product-grid` | `grid`, `card()` giving `card`, `photo`, `hovered()` | `card()` once a product |
| `createCompare()` | `before-after` | `frame()`, `handle()`, `before`, `after`, `percent()`, `onKeyDown` | Once |
| `createReveal({ root, amount, stagger })` | `reveals` | `section`, `piece()` | Once a chapter, `piece()` three times in each |
| `createBanner({ stagger, delay })` | `before-hydration` | `banner`, `photo`, `line(...parts)` | Once, `line()` four times |
| `createAddedNotice(ms)` | `add-to-cart` | `added()`, `show()`, `clear()`, `button`, `label`, `link` | Once |
| `createRoomPiece({ within, at })` | `arrange-room` | `piece` | Once a piece, three pieces |
| `createLeaningBar({ pace })` | `leaning-bar` | `bar`, `track`, `measure(el)` | Once |
| `createReadingProgress({ container, minutes })` | `reading-progress` | `bar`, `minutesLeft()`, `progress` | Once |
| `createParallax({ container, target })` | `parallax` | `layer(travel)`, `progress` | Once a banner, `layer()` twice in each |
| `createIconButton()` | The shell | `button`, `glyph(variants)` | Three buttons, on every page |

What the hooks showed:

- **A hook that hands out wards returns a function,** `card()`, `piece()`, `line()`, `layer()`, called once where each element is made. A ward is made once an element, so the call can't sit inside the spread.
- **An element that needs its own `ref`** takes its props from a function, `frame()` and `handle()`, which is the ward's `.with({ ref })`.
- **`line(...parts)` takes more parts,** so one line of the banner adds a hover and a press to what the hook gives it. It's the one place a converted example joins parts.
- **The smoke test reads the same** after the move: 81 of 83, the two scenes.

### Gesture state goes through a sensor

The rule for every converted example, from the owner on 2026-11-24: where an example needs a gesture as state, it reads a sensor given the ward (`createHover(card)`, `createPress(card)`, `createDrag(card)`), and never keeps a signal fed by a start and an end event. `when` stays for what needs the event itself: its point, its release, a tap to act on.

Where the converted examples stand:

| Example | What it reads | How |
| --- | --- | --- |
| `product-grid` | Whether a card is hovered | `createHover(card)`, in place of two effects and a signal |
| `before-after` | Whether the handle is held | `createDrag(handle)`, as on `main` |
| `magnifier` | The pointer's point at each move | `when("hover")`, `when("pressStart")`, `when("pan")`: events, kept |
| `spotlight` | The pointer's point, and its leaving | `when("hover")`, `when("hoverEnd")`: events, kept |

**Two places a sensor doesn't reach yet,** both in examples still on components:

- `studio-year` keeps the hovered point of a Batch from its `hoverStart` and `hoverEnd`. No sensor takes a Batch and gives its hovered member.
- `wishlist` keeps the held piece of a Reorder group from its `holdStart` and `holdEnd`. No sensor reads a group's hold.

Animation state is the same shape, and stage 2's: `stock` reads `isPending(() => fill.settled())` for "filling", which `animating()` would say.

## Small decisions made along the way

- **The hooks' `createWardic` is a separate function** in `hooks/create-wardic.ts`, beside today's. Putting `ward` and `wards` on the binding's own instance would add them to every app that makes one. Two more makers exist for the size apps alone: `createWardOnly` and `createHooksOnly`, with no `w`.
- **`follow` is read from the plain parts only.** A `part(fn)`'s ward is made before that part's config is known.
- **A `part(fn)`'s ward is a Listening ward the finished ward drives,** the mechanism a `wardRef` uses (#349), so its `when`, `next` and `read` are the finished ward's.
- **A leader that only names its variants** gets an empty set of them (above).
- **A hidden ward rests at its `initial`,** set at once, when its `exit` went somewhere else, so it enters from `initial` each time.
- **`wards` rows** are made under a root of their own, owned where `wards` was called. A function among its parts is called for each row.
- **The hooks' doc examples are indented text, not fences.** `site/test/solid-examples.test.ts` (EX6) compiles every fence and `@example` in the binding's doc comments against the package's public exports, which the hooks aren't among.
- **An extra server check, HF3,** beyond the two agreed: what a ward made of parts renders. It was the fastest way to see the hooks work before the storefront did.

## The impact map

From reading the code before anything was built.

| Piece | Inside the Solid 2 layers? | Note |
| --- | --- | --- |
| `setupWardic`, the instance owning the runtime | Yes | `runtime.ts` is shared with Solid 1: called, not edited. |
| `ward(...parts)` | Yes | Its own function: the variadic form collides with `ward(config, { parent })` and the Stage's accessor Subject. |
| `follow`, `followers` | Yes | As built. A flag in core would lift the limit above. |
| `show` | Yes | A Scene object's exit is the precedent. |
| `wards` | Yes for the default and `wait` | `popLayout` needs dom to export helpers that are private today. |
| State reads (`hovering()` and the rest) | Yes | Stage 2. |
| The `frame` key | Yes, as Live values in `style` | Its value loses to an `animate` on the same key, which is the rule chosen. |
| The Stage without `<WardicStage>` | Yes | `stage.ward` exists already. |
| One `layout` ward that flies | Yes | A swap within one update already carries on (ADR-0046). It throws while the old element still exits. |

**Shared with Solid 1,** so not to be edited: about 20 files, among them `runtime.ts`, `element-style.ts`, `ward-keys.ts`, `motion-props.ts` and `stagger.ts`. Foldkit and `@wardic/object` import nothing from the binding.

**What a real release would touch.** The hooks sit beside today's API, so today's docs and tests stay true. Beside them:

- 46 of the 66 Solid reference pages and 14 of the 18 guides describe what this is an alternative to.
- The storefront uses `<AnimatePresence>` in 21 files and `w.*` in 37.
- About 8 to 10 ADRs would need amendments, and about 12 `CONTEXT.md` entries would be new or amended.

## Decisions the proposal reopens

Each was made for a reason. This table is for whoever proposes the idea: nothing here has been changed.

| What the proposal does | The decision | What the probe showed |
| --- | --- | --- |
| A follower keeps following when it names its own gesture | ADR-0007 (#618) adopted Motion's rule: "Rejected: keeping Wardic's rule." | Done in the hooks' own layer, with elements' rule untouched. Its limit is above. |
| `follow` as a config key | ADR-0046 (#349) and ADR-0073 kept `parent` an option: moving it was "a breaking change to `@wardic/solid` 2.x". | Not breaking in a new function. |
| `show`: a presence where the ward is made | ADR-0046 (#349): "Presence is the element's … Rejected: the presence where the ward is made." | Works for one element; the layout projection isn't told yet. |
| A ward on a new element while its old one still exits | ADR-0046 (#349): one element at a time. | Not reached in wave 1. |
| `wards` | ADR-0048 rejected a presence keyed by a `<For>`'s items, and a presence-owned render function. | Built; no example uses it yet. |
| `show` and `wards` on a Stage | ADR-0073 rejected a join option on `ward`, and a keyed list of scene objects. | Left as they are, by the plan. |
| A function as a part | ADR-0045 (#259) refuses a whole config given as a function. | `part(fn)` marks one; a bare function is still refused. |
| A `frame` value against `animate` | ADR-0043: "the entry wins." | The plan follows it. |
| The names `follow` and `followers` | `CONTEXT.md` uses Lead and Follower for the two `layoutId` twins. | For the naming round. |

## Running it

The storefront needs Node 24 (here through fnm; the repo's nix shell has it).

```sh
cd examples/storefront/solid2
fnm exec --using=24 bun run dev      # the converted storefront, on http://localhost:3102
fnm exec --using=24 bun run smoke    # builds it, then checks every route on :4102
```

From the repo's root:

```sh
bunx vitest run --project ssr packages/solid/test/hooks-first.ssr.test.tsx   # the server checks
bun run size                                                                 # every size app, main against the branch
bun run bench:solid --hooks                                                  # the timing pages: on the bench box only
```

To see an example before and after side by side, serve `main` from a second worktree on another port. `git diff main -- examples/storefront/solid2` shows each one's change.

## What's next

1. **The timing run,** on the bench box, once it's asked for and agreed: `bun run bench:solid --hooks`, which this branch adds.
2. **Wave 2:** the `wards` modes and `mode: "popLayout"` on one shown ward, for eight more examples.
3. **`show` and the layout projection,** which `product-detail` and most of wave 2 wait on.
