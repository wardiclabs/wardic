# A hooks-first API for Solid 2: the probe

> **Read at:** 2026-11-24 · **Status:** wave 2's checkpoint, with the entry points renamed since (`makeWard`, `createWard`, `createWards`, `createPresence`), the hooks needing nothing set up, `createPresence` taking the ward that's spread, three module splits in dom and core, and the hooks tried over a Stage for another Environment. Throwaway: nothing here is merged, pushed to GitHub or published.
>
> - **Branch:** `probe/hooks-first`, off `main` at `bdc70005`.
> - **Host:** the local WSL machine (`kooki-kodes`), Bun 1.3.14, Node 24.22.3 through fnm for the storefront, Playwright's Chromium 1217. No timing run has been made yet: those go to the bench box, and each waits for a go.
> - **Sources:** this note's plan was settled in a grilling session on 2026-11-23 (47 questions); the impact map, the provider's internals and the storefront's inventory were each read by an exploring sub-agent, and the claims the prototype rests on were re-read here.
>
> **Prefixes:** a bare path is under `packages/solid/src/`; `sf:` is `examples/storefront/solid2/src/`.
>
> **A part is a rune since 2026-11-26.** What a ward is made of was called a part, and its function `createPart`, until then; the owner renamed it: a ward is made of runes, and the function is `createRune`. The code, its tests and the storefront say "rune" throughout, with no alias (`hooks/part.ts` is `hooks/rune.ts`; `Part`, `RowPart`, `StagePart` and `PartRef` are `Rune`, `RowRune`, `StageRune` and `RuneRef`; the size bench's `h2-parts` is `h2-runes`). What's written below before that date keeps "part", as a record of what was built and decided then; read it as "rune". A component library's own parts (`Dialog.Content`) are still parts.

## Summary

The goal is a way to write Wardic on Solid 2 with no `w.*` component, no required `<WardicProvider>` and no `<AnimatePresence>`: wards made by hooks, spread on plain elements.

What wave 1 found:

- **The provider can go.** With one fallback in `provider.tsx` and one `makeWard` call, every route of the storefront runs with no `<WardicProvider>`, the 21 examples still on components included: their `w.*` elements, `<AnimatePresence>`, `Reorder`, Batches and `<LazyWardic>` find the page's runtime through the fallback. The smoke test's result is the same as `main`'s on this machine.
- **The server works, with one fix.** Two renders at once keep their entrance rules apart. A first ward under a `<Loading>` still waiting did hold the shell's rules back; it no longer does, through public API alone.
- **Nothing outside the Solid 2 layers changed.** The following rule needed no function in core after all, and `popLayout`'s helpers aren't needed until wave 2.
- **12 examples and the shell are converted.** Two pieces the plan put in wave 1 are not: `product-detail` needs `show` to tell the layout projection that its element is leaving, and no wave 1 example uses `createWards`.
- **Both harder type checks can be written,** and cost the checker about what today's typed `ward` does.

What wave 2 added:

- **Eight more examples are converted,** 20 of the 36 in all, each behind its own `createX` hook: lists that pop their leaving rows, one thing switched for another, and a drawer that leaves the page.
- **One additive change in dom,** as the plan allowed: `PresenceController` exports its own `popBoxOf` and `pin`, with their types. Nothing else outside the Solid 2 layers changed.
- **`show` and `createWards` now work with layout.** A leaving ward can be popped out of the flow, and the layout projection is told as a ward comes, pops and goes, through the same `notify()` a presence calls.
- **Five bugs the examples found,** each fixed: rows made under the component's owner broke hydration, a `show` accessor re-running with the same answer counted as a change, rows leaving together were all pinned where the first one was, a hidden layout element slid in from the page's corner, and a reactive read in an effect's callback.

What the leaving wave has added so far:

- **A presence drives the ward it's given.** One ward for every value, with no stand-in: *One ward, in place of a stand-in*.
- **A leaving ward hands its twins back,** so `product-detail` is converted, 21 of the 36: *A leaving ward hands its twins back*.
- **The router's outlet is a list of one value,** so `catalogue` and `waiting` are converted, 23 of the 36: *Pages round the router's outlet*.
- **Hooks and one boundary, side by side,** the owner's direction from 2026-11-24: `<Presence pop>` for what its author doesn't take away themselves, with `catalogue` on it and `waiting` kept on its rows: *Hooks' wards under a component presence* and *`<Presence>`, the one boundary*.
- **A ward a hook shows hears its own exit,** `exiting()` and `exitStart` and `exitComplete`: *A ward hears its own exit*.
- **The presence's `custom` and `propagate` need no presence,** so `gallery` and `quick-view` are converted, 25 of the 36, and the leaving wave is done: *`custom` and `propagate`, with no presence*.
- **`subject` has three examples of its own,** new to the storefront and not conversions, none of them a router's: *`subject`, in three examples of its own*.
- **A ward spreads on a component library's part as on an element,** so the three Kobalte examples are converted with no `w.create`, 28 of the 36: *Wave 3: a component library's parts*.
- **`createReorder` is `createWards` with a drag,** over the binding's own `reorderGroup` and `reorderItem`, so `wishlist` is converted, 29 of the 36: *`createReorder`: a list its visitor reorders*.
- **`saved` and its fly-in into the cart are rows and two twins,** and `archive-search` and `studio-year` are under `<Presence>`, a Batch's leaving members being a presence's to keep. With the three that never had a component, 35 of the 36: *The last on components*.
- **A hook ward says when its Features have arrived,** `"ready"` through its own `next` and `when`, kept once told, so `rearrange` is converted, 36 of the 36: *The last on components*. Wardic's own components left in the storefront are `<WardicConfig>` (the root's, and `arrange-room`'s), `<Presence>` in three examples, and the scenes' `<WardicStage>` and `w.*`.
- **A ward reads its own gestures and motion,** `hovering()`, `pressing()`, `dragging()`, `viewing()`, `focusing()` and `animating()`, the owner's names, each the reading its sensor gives, made at its first read: *Reads on the ward*.
- **The whole branch was reviewed against `main`** on two axes, the repo's standards and the proposal's own text: *A review of the whole branch*.
- **A part's keys are split in its types: Wardic's own, and each Environment's.** A part's type is the keys it has, so one of Wardic's keys fits the page and a scene, and a key a ward doesn't take is an error where it's given that names it, among a ward's parts and a list's rows alike: *A part's keys: Wardic's, and each Environment's*.
- **A part carries a `ref`: what it does to its ward's Subject beside moving it.** Handed the Subject once it's on show and undone once it isn't, on the page and on a Stage. One part closes three of the storefront's examples on Escape; a reorder's row written as a part works, by three reaches past what's public: *`ref` in a part*.
- **One additive option in the Solid 2 ward and one method on its lifecycle,** and in dom one optional argument: the projection hands back the twins inside a leaving element that's still a layout node, which a hook's row is.

## The API as prototyped

**The names are the owner's, from 2026-11-24.** The probe first had two calls, `setupWardic({ env })` at the app's entry and a hooks' `createWardic(features)`, whose hooks were `ward`, `wards` and `swap`. The owner asked for one call, `makeWard`, and for the hooks to be named as Solid's own primitives are: `createWard` and `createWards`. `swap` became `createSwap` with them, and then `createPresence`, the owner's name again: half its uses are one thing that comes and goes, which a swap doesn't describe, and it's the word Motion's and Solid Primitives' users have for it. The binding has a `createPresence` already, a handle that hears an `<AnimatePresence>`'s exits; the two can't share an entry, and the hook could take that handle's job over (`exiting()`, `next("exitComplete")`). This note uses the new names throughout, also where it tells of what was written before them. `part` became `createPart` the same day, the owner's name again (below). The other names (`follow`, `followers`, `show`, `pop`) still wait for a naming round.

**Since then the hooks need nothing set up** (the owner's idea, the same day): they're imported by name, and each ward brings the Features its own config uses. `makeWard` is left for a page that says more.

```ts
// Nothing to set up: no provider, no makeWard, no list of Features.
import { createWard, createWards, createPresence } from "@wardic/solid/hooks"

// Only for a page that says more: its own Environment or a provider's setting, or its Features given
// at once, in its own bundle.
export const wardic = makeWard({ features: domAnimation, strict: true })
export const { createWard, createWards, createPresence } = wardic
```

| Piece | What it does |
| --- | --- |
| `createWard`, `createWards`, `createPresence`, imported by name | The hooks with nothing set up. The page's Environment is the DOM's, and each ward brings what its config uses: `whileHover` brings `hover`, `drag` brings `drag`, a layout prop brings `layout`. Each Feature is loaded the first time a ward asks for it. |
| `makeWard({ features, … })` | The same hooks for a page that says more, called once in a module. It takes a provider's settings (`env`, `strict`, `reducedMotion`, `appear`, `nonce`, `scaleCorrectors`) and, when given, the Features its wards bring at once, and returns the hooks below, with the layout hooks when `features` has `layout`. |
| `elements` | A value to give it, `makeWard({ env, features, elements })`, which then returns `w` too: today's elements, bringing the same Features. Left out, the page ships none of their code. |
| `wardic.with(features)` | The same hooks with more Features beside its own, on the same page: for a module only some pages import. |
| `createWard(...parts)` | One element's motion. A part is a config object, or `createPart((ward) => config)`. A later part wins a key; targets, `transition`, `style` and each variant merge their keys. |
| `follow: leader` | The ward's variant parent. It takes its leader's names for every prop it doesn't set itself. |
| `followers: { stagger, delay, from, order }` | A leader's timing of its followers, on the ward or inside one variant. |
| `show: accessor` | Shown, it animates from `initial` to `animate`. Not shown, it animates to `exit` (its `initial`, with none), then sets `display: none`. |
| `ward.mounted()` | True until that exit has landed, for a `<Show>` that removes the element instead. |
| `ward.shown()` | Its `show`, false from the moment it starts to leave. |
| `pop` | On a `show` ward, or in a row's part: it's taken out of the flow as it starts to leave, pinned where it was. `true` pins it by its top left; `"bottom-right"` or another corner's name pins it by that corner, for a container that resizes as it goes. |
| `enter: false` | It starts at its `animate`, with no entrance; its `initial` is still where it enters from later. |
| `createWards(list \| { each, key, initial }, ...parts)` | A ward for each item, with `item` and `index()`. A leaving item stays in the list it returns until its exit lands. `initial: false` gives the first list's rows no entrance. |
| `createPresence(ward, value \| { value, key })` | One thing at a time, for a value that changes: the last one leaves, then the new one enters. It returns the value on the page, and the ward given is what's spread. A value of `undefined`, `null` or `false` shows nothing. Its motion is a ward's, made by `createWard` as any other (the owner's change, 2026-11-24); it was `createPresence(value, ...parts)`. |

A converted example, `sf:examples/before-hydration/Demo.tsx`:

```tsx
const season = createWard({ variants: banner, initial: "hidden", animate: "shown" })
const picture = createWard({ follow: season, variants: photo })
const heading = createWard({ follow: season, variants: line })

<section class="season" {...season}>
  <img {...picture} src={vase.large} />
  <h2 {...heading}>Glazes that ran in the kiln</h2>
</section>
```

## What was built

| File | What it holds |
| --- | --- |
| `hooks/make-ward.ts` | The hooks imported by name, `makeWard`, what it returns, and `elements`. |
| `hooks/auto.ts` | Features with no list: what a config asks for, each Feature's load, and a ward's own services. |
| `hooks/stage.ts` | The same hooks over a Stage's ward: another Environment's, tried on plain objects. |
| `hooks/setup.ts` | The page's half of `makeWard`: the page's context, one a page in the browser and one a render on a server. |
| `hooks/part.ts` | `createPart`, and the join of several parts into the one config a ward reads. |
| `hooks/ward.ts` | `createWard(...parts)`, with `follow`, `show` and `pop`. |
| `hooks/wards.ts` | `createWards` and `createPresence`. |
| `provider.tsx` | **The one existing source file edited.** Its context read falls back to the page's own, and it exports the two functions `makeWard` builds a page's context with. |
| `packages/solid/bench/size.ts`, `run.ts`, `page-v2.tsx` | The measuring scripts: nine hooks apps and a baseline, what each Feature costs when it's fetched, and the `--hooks` pages. |
| `packages/solid/tsconfig.test.json` | One path, so `tsc` finds the hooks' entry from the bench page. |

Not edited: the files Solid 1 imports from the binding, `sf:../../shared`, the Solid 1 and Foldkit storefronts. `@wardic/core` and `@wardic/dom` weren't either, until the owner asked for the three module splits (*The splits, probed*), which move code between their internal modules and change nothing either exports; before that, dom's one change was the export of `popBoxOf` and `pin`.

The hooks are not in the package's `exports`. The storefront reaches them through an alias in its own `vite.config.ts` and `tsconfig.json` (`@wardic/solid/hooks`).

## Findings

### Removing the provider

- **The fallback serves everything.** About 85 call sites read the provider's context through one function, `contextValue()`. With no provider above, it now returns the page's context, so no call site changed.
- **A provider above still wins,** so a test, or a second Environment on one page, keeps its own.
- **Not carried over:** the provider's idle prewarm (what a first element would build, built at the browser's idle time), and its disposal. The page's runtime lives as long as the page.
- **The reduced-motion switch** stays a component: one optional `<WardicConfig reducedMotion>` at the storefront's root, since it's each visitor's own setting.

### On a server

- **One context a render.** `makeWard` keys each render's context on `@solidjs/web`'s `getHydrationWriter()`, a public export that gives one writer a render. Test HF1 runs two streamed renders at once: each head holds its own rules alone, and each counts its slots from its own start.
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
- **A leaving element's data.** `product-detail` also reads its open product while it leaves. A hook can't keep a `<Show>`'s last value; `createWards` does keep a row's last item, so a list of one is the shape for it.

### Wave 2: layout, lists and switching

**Popping.** A `show` ward with `pop` measures and pins itself with the presence's own `popBoxOf` and `pin`, as it starts to leave, and takes the pin off when it's shown again or has gone. A presence never unpins, since a child that comes back is a new element; a `show` ward's element stays, so it has to.

**Telling the projection.** A ward reaches the layout projection through `useBuiltProjection()` and calls its `notify()` when it's shown, when it pops, and when it has gone. That schedules one Measure pass for the task, which is what `<AnimatePresence>` does. It is nothing with no `layout` Feature built.

**Switching is `createPresence`.** It was first written as a list of one, `createWards({ each: () => [tab()], mode: "wait" })`, which worked and read as the trick it was. `createPresence(tab, ...parts)` says it: one ward at a time, the last one leaving before the new one enters, rendered by a keyed `<Show>`. It is the same rows underneath, with a new item held out while one is leaving.

**The syntax, after the owner read it.** The first form put how a row leaves on the list, in three keys: `createWards({ each: toasts, mode: "popLayout", anchorX: "right", anchorY: "bottom" }, { layout: true }, toastMotion)`. It is now one key in the row's own config, `createWards(toasts, { ...toastMotion, layout: true, pop: "bottom-right" })`, and the same key on a single `show` ward. `createWards` has no mode left.

**What the examples found:**

- **A row's owner.** `createWards` made each row's root under the owner it was called in, the component's. Each row then took one of the component's hydration ids, at whatever moment the list was first read, and a server reads it at a different moment from a hydrating client: every key after it missed, and `browse` rendered detached. The rows now have a root of their own, made where `createWards` is called.
- **`show` re-running with the same answer.** `show: () => open().has(id)` runs again whenever the set changes, mostly with the answer it had. Each run counted as a change, which un-hid and pinned answers that had never been opened. `show` is now read through a memo. Solid 2's effects never compare, so anything that reacts to a change of state has to compare itself.
- **Leaving rows all pinned where the first one was.** Each ward measured itself and was pinned, one after another. A pin takes its ward out of the flow, so the next one was measured after it had slid into the first one's place, and so on down the list: in `browse`, nine products leaving together were pinned up to 135 px from where they had been. The owner saw it. A presence measures its leavers before its change; `createWards` now does the same, in the memo that reads the list, while the page is still as it was, and hands each row its place. Wards that pop outside a list are measured together, then pinned together. After the fix every leaving product is pinned 0 px from where it was, also when others come in beside it.
- **A hidden layout element slides in from the page's corner.** The FAQ's answers and the orders' pieces were `show` wards, hidden when closed, and layout elements (`layout: "position"`), so they don't stretch while their card grows. A hidden element measures as an empty box at the page's top left, the projection keeps that as where it was, and has no way to forget one node. Shown again, each travelled from the corner: 712 px in the FAQ, 594 px in the orders. The owner saw it. On `main` each opening is a new element with no past. They are now `createPresence(open, …)`: a new ward on a new element at each opening, which travels 0 px and fades in where it is. `createPresence`'s `initial: false` also gives what `enter: false` on one reused ward can't: no entrance the first time only, since a ward reads its `initial` once.
- **A row's item, read at a callback's top,** is a reactive read outside tracking, which Solid 2 reports. The examples read `row.item` where it's used.

**A drawer and its lists.** A hook's wards outlive a `<Show>`: made where the hook is called, they'd see the drawer open and close as remounts, and a list's "first list" would be the first ever. So the cart's lists are made by a second hook, called in a component inside the `<Show>`: each opening starts them afresh, as a presence under a `<Show>` does today.

**A leaving row's own content.** A notice's card flies off, then its row leaves. On `main` the presence holds the row's node, and the card's own `exit` keeps it off. Here the row stays alive, so the card's state would bring it back: it reads `row.shown()` and stays off the side it left by.

**Still on components then:** `product-detail`. Its `layoutId` twins fly back as the dialog starts to leave, which the presence arranges with the projection (a leaver's node kept, its twin handed back). A ward popping itself didn't do that until the leaving wave: *A leaving ward hands its twins back*.

### Features with no list, and no `makeWard`

The owner's idea, on 2026-11-24: bring each Feature by what's used, so nothing is set up, and the component API can be phased out for hooks a developer uses without knowing about Features, providers or instances.

**It works, with no change outside the hooks' own folder.** The 20 converted examples and the shell import `createWard` by name. Two of the storefront's five Feature modules are gone, and the other three stay only for the 13 examples still on `w.*`.

- **Everything it needs was there.** A Feature that arrives late is already built as it arrives (#511, decision 8), and a ward mounted before it starts its hover, its drag and its layout node from then on (#551, #582). `auto.ts` reads what a ward's config uses, loads each Feature with a dynamic `import()`, and gives the ward its own services. A ward that only listens (`photo.when("pan")`) asks as the listener is made.
- **A server render has every Feature at once.** It loads nothing, and its size is no one's download. The client's build drops that half, and `All` with it.
- **The page's Environment is the DOM's by default.** `DomLive` was the one thing every `makeWard` call said.
- **A real version is five lines in the ward.** It already knows what it wants and says so in development, at five places, when a Feature is missing: each would ask for the Feature instead. The prototype reads the config's keys from outside, so a wide-gamut colour that only an accessor gives, later, isn't seen.

**What it costs at first load, measured.** Listing nothing is not yet free:

| The same fade | gzip KB |
| --- | --- |
| Today: a kept ward from an instance given `domAnimation` | 125.6 |
| Hooks, from a `makeWard` given `domAnimation` (before this change) | 124.4 |
| Hooks, nothing set up | 132.1 |
| Today's Complete element, every Feature | 157.8 |

And what a ward fetches when it first uses one, each counted with what it imports that the first chunk doesn't hold, so what two of them share is counted in both: `hover`, `press` and `focus` 3.8 each, `pan` 6.4, `drag` 10.6, `layout` 22.1.

- **7.7 KB more than listing `domAnimation`,** though `hover`, `press` and `focus` have left the first chunk. A bundler splits by module, not by function. Code that only a Feature uses, in a module the base also imports, stays with the base once any chunk in the build needs it. That is 21 KB minified here, most of it culori's wide-gamut spaces (13.3), with parts of core (3.5) and Effect (2.5). The hooks' own loading code is 3 KB minified.
- **25.7 KB less than every Feature,** which is the only other way to list nothing today.
- **A `makeWard` given its Features pays for the loads too** (135.8, from 124.4), since a `makeWard` given none falls back to them. One that couldn't fall back should read as it did.

**The splits, probed** (the owner's go, 2026-11-24, past the probe's own limit on dom and core). Three moves, each of what every app reads out of a module whose rest only a Feature uses, with no change to what any module exports:

| Moved | To | Out of |
| --- | --- | --- |
| `registerSpaces` and the twelve wide-gamut spaces | `dom/src/internal/colorSpaces.ts` | `internal/colors.ts` |
| `readLayoutBox`, `measureLayoutBox` | `dom/src/internal/layout-box.ts` | `internal/measure.ts` |
| `KEY`, `AT_REST` | `core/src/internal/projectionRest.ts` | `Projection.ts` |

| The same fade, first chunk | gzip KB |
| --- | --- |
| Hooks, nothing set up, before the splits | 132.1 |
| After the colour spaces' | 127.8 |
| After all three | 125.7 |
| Today: a kept ward, `domAnimation` listed | 125.6 |

- **Listing nothing now costs what listing `domAnimation` does today,** to 0.1 KB, and 1.3 KB more than the hooks with it listed (124.4).
- **The code went where it's used:** `colors` is 4.7 KB when fetched (from 0.2), `drag` 12.4 (from 10.6), `layout` 24.4 (from 22.1).
- **What's left in the first chunk** is the hooks' own loading code, the helper Vite adds for a dynamic import, and functions of Effect's modules that only Features call (2.5 KB minified), which aren't ours to split.
- **Today's apps gain too.** Of the 35 existing apps, 32 read the same. The two with lazy routes are 0.6 KB smaller (`s1-routes` 115.1 to 114.5, `s2-routes` 130.8 to 130.2): a Feature only a later page uses had the same code in the first page's chunk. `s1-dom-max` reads 0.1 KB more.
- **Checked:** core's, dom's node and the site's tests (949), the Solid 2 server suite (165), the size gate over every app with no failure, and the storefront's smoke test (81 of 83, as `main`). dom's browser tests weren't run.

**What isn't measured:** how long after a page opens a gesture's Feature is there. Until it arrives its gesture does nothing; an entrance needs no Feature, and a server-rendered one plays from CSS.

**The bug it found: a signal written as a ward is made.** The first version held a ward's Feature names in a signal and wrote it as the ward was made. With the ward's own computations reading it, every page then rendered its route twice: the server's markup under the shell's `<Loading>` was left unclaimed, and the client's copy sat beside it. A write there ends hydration early for a boundary still waiting. The names are now a plain list told before the ward is made; only a listener added later writes, after the task's own code. A Feature arriving while the page hydrates is fine, and was never the cause.

**Checked:** both server test files (5 tests; HF4 and HF5 are the page with nothing set up), each gesture in a browser with nothing listed (a hover, two drags, layout rows in flight, a pan only listened to), the smoke test on a build (81 of 83, as `main`), and the smoke test's dev mode, which fails on every coded diagnostic from the browser and the server render: 79 of 82, the three that fail being scenes, whose canvas or detail never moved or settled here. The dev mode wasn't run on `main`.

**A server error the owner saw, not reproduced.** While this was being built the owner's own dev server logged `SSR_RENDER_ERROR_CONTAINED` in a `<Demo>`: "Context can only be accessed under a reactive root", a read of a context with no owner, which Solid throws in development alone. With the tree as committed, a fresh dev server renders each of the gallery's 41 routes with nothing logged, also after hot updates of a hooks file and of an example; the owner's server gives the same markup for all 41; and the dev smoke logs none. It was logged while files were changing under that server, and a second dev server of the probe's, started beside it, rewrote the dependency cache the two share. Which of those it was isn't known.

### `createPresence` takes the ward

The owner's change, the same day: a ward is always made by `createWard`, and `createPresence` is given it, as a sensor is.

```tsx
const panel = createWard(fadeUp)
const shown = createPresence(panel, tab)

<Show when={shown()} keyed>
  {(tab) => <div {...panel}><PanelFor tab={tab} /></div>}
</Show>
```

- **The ward given is the one spread, and `shown()` is the value on the page:** the form the owner chose over a first one, where `shown()` gave a ward to spread and the ward given was only a pattern.
- **At first, each value had a ward of its own underneath,** made of the parts the given ward was made of, and the given ward forwarded to it: every ward `createWard` handed out was a `Proxy`, so a later `createPresence` could point it elsewhere. A sensor or a listener made on the given ward didn't follow from one value to the next, the ward first made was never mounted, and every read of every ward went through a `Proxy`. *One ward, in place of a stand-in* below is what replaced it.
- **A boolean value** (`createPresence(answer, open)`) is rendered by a plain `<Show>`: Solid's types refuse a keyed one a boolean.
- **`createWards` still takes parts.** Its rows can each have a part of their own (a function of the row), which one ward given can't say. No example uses one.
- **Checked, as it first was:** a server test (HF6: the ward spread renders as the ward of the value showing, with and without `initial: false`, and nothing with no value), the four examples in a browser on a build (one leaves before the next enters; an answer open at load has no entrance; a closing one pops and travels 0 px), the smoke test (81 of 83) and its dev mode (79 of 82, the scenes).

#### One ward, in place of a stand-in

The leaving wave's first piece (2026-11-24): `createPresence(panel, tab)` drives `panel` itself. There's no `Proxy`, and no ward made for each value.

- **The ward leaves as a `show` ward does, and comes back on a new element.** Its presence gives it a word, whether its value is on the page, in `show`'s place. A new value waits for the exit to land, then takes its place: the `<Show>` makes a new element, and the ward enters it afresh from its `initial`, as a kept ward does an element given after the last left the page (#414).
- **A ward is made ready before its presence exists.** The ward's own target reads `animate` as it's made, so a ward `createWard` hands out reads it through a wiring that passes it on untouched and reads one signal: whose word it goes by, none at first. A presence builds `show`'s wiring when it takes the ward. A ward with one plain part and no `animate` keeps today's path, with nothing between; a list's rows aren't made ready, and a ward with a `show` of its own can't be taken.
- **Its state is derived.** What's on the page is a memo of the value and of the last exit to land, and the ward's word is a memo of that. Two writes in all: the landing, made where the ward's own is, as it settles; and the ward's hearing of its presence, once, after the page has settled. The first attempt set these from an effect, and Solid 2's diagnostics refused it three ways: the effect re-ran on its own writes, and one landing took two flushes (`EFFECT_WRITES_OWN_SOURCE`, `EFFECT_RELAY_TEAR`).
- **One additive option in the Solid 2 ward,** `entersFresh` in its internals (`ward.tsx`, which Solid 1 doesn't import): whether an element given to it now enters afresh. Without it, an element that replaces the last in the same update carries on from where the exit ended, and the first element of a value that came after the page opened starts wherever the ward was made to.
- **What it fixes.** A sensor or a listener made on the ward hears every value's element (HP2). One ward is made, where there were as many as values shown and one more. No ward is read through a `Proxy`.
- **What it changes for an app: `initial: false` leaves `createPresence`.** A ward decides how it starts as it's made, and its presence comes after, so the ward says it of itself: `createWard(fadeUp, { enter: false })`. It means what the option meant: the value there as the page opens has no entrance, and one that comes later does, the first to come included. Three examples moved (`product-tabs`, `delivery-faq`, `order-history`). `createWards` keeps `initial: false`, since it makes its rows itself. Two names for one idea: the naming round's to settle.
- **On a presence's ward, `enter: false` holds for the value there as the page opens, and no other.** The `initial` the ward reads is none until its value has left once, or from the start when no value was there; after that it's the ward's own, read as each new element enters afresh. A `show` ward's `enter: false` is as it was, and wasn't looked at for an element that goes and comes back under a `<Show>`.
- **What a real version would do, done since.** Begin the fresh start before the new element is made. As first built, a later value's element was set by its ref, and its restart then re-ran the spread's style once: Solid reported `EFFECT_WRITES_OWN_SOURCE` for it, as it did of a kept ward's returning element, which the binding's own test allowed (LE11), and the presence's tests allowed it the same way. The main entry's ward now gives such an element its Starting style as it's made, and no test allows the code: "The fresh entry's relay, fixed in the main ward", below.
- **A Stage's presence is as it was:** a ward for each value, from parts, since a Stage's ward moves its Subject from the moment it's made.
- **A hydration bug on the way, the probe's third.** The ward's hearing of its presence was registered with the binding's settled helper on a server as in a browser. That helper is client-only code's: it takes a hydration id on a server and none in a browser. Every element after a presence then missed its key, and the page stayed as the server sent it, deaf to a click. It's registered in a browser alone now. No unit test hydrates, so it was the storefront's smoke test that found it, on the FAQ and the orders; the tabs missed their keys too and passed.
- **Checked.** Six tests in a real browser (`hooks-first-presence.browser.test.tsx`, under the diagnostics gate): a switch leaves first and enters on a new element from below, its `initial`, never from above, where the exit ended (HP1); a hover sensor made on the ward reads the second value's element (HP2); `enter: false` with a value there at first (HP3) and with none (HP4); a value come back mid-exit turns the ward round on the same element (HP5); three values in a row (HP6). The Solid 2 browser project whole, since the ward gained an option: 115 files, 726 tests. The server tests (169) and the Stage's (13). The smoke test: 81 of 83, the two scenes. And on the build, frame by frame: the tabs' panel at load never under opacity 1; a switch with one panel on the page at most, the new one first seen 6.8 px below its place and never above it; the announcements the same; an FAQ answer and an order's pieces opening 0 px from where they end, faded in, the second time as the first; nine rows leaving `browse` together still pinned 0 px from where they were.
- **Not checked:** the smoke test's dev mode, which reads Solid's diagnostics on each page; size and speed, with the `Proxy` gone and a signal added to each ward that animates.

#### A leaving ward hands its twins back

The wave's second piece (2026-11-24): `product-detail`, the one example wave 2 left on components.

- **What it needed.** A card and its view share four `layoutId`s. As the view starts to leave, its twins should fly back into the card while its backdrop and its text fade. With no word to the projection they flew only once the view had gone, and the view went at once.
- **A leaving ward hands its twins back in a presence's own order.** As it starts to leave, the ward of each twin inside its element ends, its element kept, as a framework disposes a presence's leaving child. Then the projection is asked to bring them back (`handBackWithin`, the presence's own call): each comes back a leaving Follower of its other twin, which becomes the Lead and flies home.
- **A twin's ward is made under a root of its own,** so it can be ended while its element stays. The root is made on a server as in a browser, so both count the same hydration ids.
- **Two orders were tried before that one.** `handBackWithin` alone answered that it held none: it brings back nodes already disposed, and a hook's inner wards are live. Then each live twin was told to the projection as leaving (`handleLeave`, its branch for a live node). That flew the twins home from a view fully open, and was committed. The owner then closed a view while it was still opening and saw it flash open: a live twin told to leave keeps its own opening flight running underneath, and as that flight ends the projection gives the leaving element its last write at rest, one frame at its full size, part faded. HP9 pins it: on that order the view's twin reads `… 36 32 260 27 25 …` from its section's left, home being 20 and its own place 260.
- **The ward stays until every handover has ended,** as until its own exit lands and its followers'. Each is a hold on its state, a plain count read as a landing or a release is told, and its presence is told it's gone by the same write as before.
- **How a ward finds the twins inside it.** The hooks keep the element of each hook ward that has a `layoutId`, in a module-level set, and a leaving ward asks which are inside its own element. A `w.*` element's twin inside a hook's leaving ward isn't found. A real version would ask the projection, which knows every node by its element: an addition to dom, which this probe left alone.
- **The view's frame only names its states.** `createWard({ initial: "closed", animate: "open" })`, on the `position: fixed` frame, is the presence's ward. The backdrop and the text follow it (`follow: frame`) and fade by those names. One presence takes a group off the page this way.
- **A leader's landing is counted a frame on.** A ward with nothing of its own to animate lands as it's told to leave, in the flush its followers are told in, before any of them reads as moving. Counted then, the view was gone with its followers' exits not begun: HP7 failed two runs in four, and `product-detail` was spared only by its twins' flight, which holds the view longer than its backdrop fades. Counted a frame on, the Environment's own (ADR-0031), ten runs in ten pass. Every ward that hands names down waits that frame at the end of its exit, a `show` ward's as a presence's.
- **`createPresence` keeps the leaving piece,** the other thing the example needed: `showing()` is the open product, and still it while its view leaves.
- **A value that comes back mid-leave waits, when the leave can't turn round.** The owner's second report: open, close and open again in quick succession, and the backdrop came back with no view in it. The frame had turned round, its followers with it, and the twins it had handed home don't come back on those elements. A leave that hands twins home is now one with no way back: its value, wanted again, doesn't turn the ward round. It waits for the leave to land, as another value would, and comes back on a new element with twins of its own. The `<Show>` it's rendered by is keyed by a value it has already, so the presence gives it nothing for one flush first. HP10 pins it, and fails with the rule off: the view never comes back.
- **Limits.** A reopened view waits out the close, up to its length, about half a second here: a presence on components enters the new view beside the leaving one, and a real version would have the new view's twins take over mid-flight. A `show` ward that holds twins, with no presence, still turns round where it is, its twins' wards ended. I'd written "can't be reopened while it closes" of this view and not tried it: it can, by the keyboard, or a quick enough pointer. A presence's ward that is itself a twin, with a `layoutId` and an `animate` of its own, isn't handed over. A twin that arrives in the same update as the leave isn't waited for, as a presence waits (#482).
- **Checked.** Four more tests in a real browser: the label-only frame and its follower (HP7); a twin inside a leaving view, which is on its way home while the view is still on the page and home as it goes (HP8); and a view closed while it's still opening, on hooks (HP9) and on components for what the projection does of the same view (HP9r), neither ever drawing the view's twin at rest. A value that comes back mid-leave, back on a new element with its twin at its place (HP10). On the build, a view closed 120, 200, 300 and 380 ms into its opening: no write takes its transform or its photo's away, where the committed order made two each time. And a view opened, closed and opened again, 700 then 150 ms apart, 150 then 150, 300 then 60: each time one view on the page at most, the close run out, and the view open again with its photo, backdrop and text. The server tests (169), the Stage's (13), the module-state rule. The smoke test: 81 of 83, the two scenes, on its second run of the build; its first failed `/scenes/kintsugi` and `/gestures/wishlist` as well, neither on hooks, both passing the second time, as each has done before. And on the build, frame by frame: an opening photo starts on the card's photo's box and grows to its own; closing, the view stays 15 frames, its photo at 415 px of its 430 by the fifth with the backdrop at 0.7 and the text at 0.16, at 247 px by the tenth with the backdrop gone, and the card's photo is home, to the pixel, as the view goes. The tabs, the announcements, the FAQ, the orders and `browse`'s nine rows read as before.

#### Pages round the router's outlet

The wave's third piece (2026-11-24): `catalogue` and `waiting`, whose `<AnimatePresence mode="popLayout">` wraps a layout's outlet.

- **What they need.** Both pages on the page at once, the old one popped out of the flow and fading as the new one fades in, and a photo the two share flying from one to the other. And a navigation ends everything the leaving page made, its wards with it: what animates its going has to be the layout's.
- **Three ways were sketched for the owner,** who chose the second to try first. `createPresence(page, outlet)` as it is: the shortest, and one page after the other, so no photo can fly. Rows over the outlet: both there at once. And the component's own engine behind a hook: the page's own root keeps its motion and nothing wraps it, but the page's ward finds its presence through the tree again.
- **`createWards({ value }, …parts)`:** the list of the one value. Its rows are the value now and the one it replaced, until that has gone. A `key` and `initial: false` as a list takes them; `undefined`, `null` or `false` is nothing on the page. With `pop` in its parts it's Motion's `popLayout`, without it `sync`, and `createPresence` is `wait`.
- **At first the layout owned an element around each page** (since replaced: *The page as its ward's Subject*, below), and spread the row's ward on it: `<For each={pages()}>{(page) => <div {...page}>{page.item}</div>}</For>`. The page's own root no longer fades: it's a plain `<ul>` or `<article>`.
- **The outlet is resolved once** (`children(() => props.children)`), since reading it makes its page, and under whatever its pages read: `waiting`'s pages read a context its layout provides, so a small `Pages` component resolves it inside that provider, not in the layout's own body.
- **The piece's own content is the same hook over data:** another id keeps the route, and `createWards({ value: piece, key, initial: false }, slide, { pop: true })` slides the last piece off as the next slides on.
- **Two things the hooks lacked, each a presence's own step.** A leaving ward asked the projection to hand back only the twins it had ended itself; a page its router has just disposed holds twins the same way, so it's asked whichever, at the task's end when the twin's other may still be mounting (#482). And a twin nobody took kept its record: the projection drops one at a task's end only when something asks, and nothing did once the element had gone. Next piece, then back, and the first piece's card flew in from where its hero had been, a card nobody had opened. The leaving ward now tells the projection what it keeps (`keepLeaving`) and ends it as it goes. HP12 pins it, and reads 240 px with that off.
- **`propagate: { tap: false }`** is a key of a ward's config as it was a prop: the card's "Add" keeps its press from the card around it. Carried over, and not checked by a test of its own.
- **Checked.** Two more tests in a real browser, thirteen in all: the rows over one value, both on the page at once and the old one out of the flow (HP11), and the record (HP12). On the build, frame by frame: to a piece, two pages for 28 frames, the old one `absolute` and from 1 to 0 as the new one goes from 0 to 1, the hero's photo starting on the card's box, 149 px, and landing at 320, the card's photo drawn on it throughout; to the next piece, two heroes for 19 frames, one to −32 px and out, one in from 32; back, the hero and its own card together every frame, and the other card still. `waiting` the same, both ways. No hydration warning on either.
- **What it costs, to settle next.** An element round each page, where a component presence has none. And the mode is spread over two hooks and a key: `wait` is `createPresence`, the other two are rows. `rowsOf` can wait already, as a Stage's presence does, so `createWards({ value, wait: true })` is small: not added, at the owner's word to test this first.

#### The page as its ward's Subject

The element round each page, taken out the same day. The owner asked what the rows cost ("the page has to be wrapped in some element that we attach the ward to?"), and of two ways out chose the one that copies to another Environment: "I want this to be environment agnostic meaning we could copy this idea to other environments. Similar with how Solid js works."

- **The two ways sketched.** A ward offered to what's rendered under it and taken there (a `provideWard` and a `useWard`, as Solid's own context is given and used): the page puts the layout's ward on its own root, and finds it through the tree. Or the row's ward takes its value as its Subject: nothing new, and the same line on a Stage. A first name for the first, `createPages`, the owner refused as a router's: nothing in either is.
- **`subject` on the page.** A key of a part, as `follow`, `show` and `pop` are, and a Stage's already. A page's ward given one is put on that element by the hook: what a spread of the ward there does, its `ref`, its `style` and its attributes (Solid's own `spread`, called on an element the hook's caller didn't render). An element, an accessor of one, or a resolved child whose nodes hold exactly one; anything else is refused by name.
- **A row's is a function of the row,** as on a Stage: `createWards({ value: outlet, initial: false }, (page) => ({ subject: page.item }), fade, { pop: true })`, beside `createWards(list, (row) => ({ subject: row.item.mesh }), config)` there.
- **The markup is the pages alone,** `<For each={pages()}>{(page) => <>{page.item}</>}</For>`, and the document is the component version's again: `.catalogue > ul.catalogue-list`. The fragment is needed: a bare `page.item` returned from the `<For>` reads a row's item where nothing follows it, and Solid's dev build says so (`STRICT_READ_UNTRACKED`).
- **In a browser alone.** A server's markup is whoever rendered the element's, so a ward given its Subject has no Starting style there, and what's on the page as it opens can't have an entrance: `initial: false` on the rows. Both examples faded their first page in; neither does now.
- **Its two unknowns, measured on the build.** The first page's opacity each frame as the site opens, from before any of its script: never under 1, in 154 frames. And a page that comes by a navigation is at its Starting style the first time it's seen, opacity 0 beside the leaving one at 1: the hook writes it as the element is made, before a frame.
- **What it leaves open.** A page has one root, or it can't be a Subject. The layout's wards pin and fade an element of the page's own, so a `style` the page gives its root and the ward's meet on one element. And every page under a layout moves as the layout says: a page can't say how it comes and goes itself. A row's part can choose by the row, so the layout can tell its routes apart; what a page says of itself would have to reach the layout through the tree, the first of the two ways.
- **Checked.** A test in a real browser, fourteen in all: rows given elements made elsewhere move them, the first with no entrance, the next at its Starting style when first seen, both on the page at once and the old one out of the flow by its own element (HP13). On the build, both examples as before: two pages for 27 or 28 frames, the photo on the card's box then the hero's, the hero and its own card together on the way back.

#### Hooks' wards under a component presence

Asked what a page can't do for itself (nothing inside it can run an exit of its own: a navigation ends its wards), the owner drew the line on 2026-11-24: "the component and context architecture is what allows the whole component system to work", and "we could have both apis next to each other".

- **They already work together, with nothing built for it** (HP14). A page made as a router makes one, its own component, with its root's ward and a ward inside it both `createWard`'s, under an `<AnimatePresence>`. Its owner ended, the page stayed on the page, and both ran their exits before it went. `createWard` is the binding's ward underneath, and that registers with the presence above it as any ward does.
- **What carries the component system is two things, neither of them a component:** context, by which a child finds what's above it and didn't make it; and a presence's engine, which moves an element whose ward has gone. The hooks needed neither wherever the code that makes a ward also says whether it stays: 23 of the 36 examples.
- **So the line between the two is ownership.** Its author owns both sides: said outright, with a ward passed (`follow`, `createPresence(ward, value)`). Its author doesn't, a router's page, children handed in, another library's component: through the tree, at a boundary. Solid's own split is the same: its values are `create*` hooks and its boundaries are components (`<Show>`, `<Loading>`, `<Errored>`).
- **`catalogue` this way,** at the owner's "let's test this": its layout back on `<AnimatePresence mode="popLayout">` round the outlet, each page's root on a `createWard(fade)` of the page's own, the piece's content on its rows as before. On the build: two pages for 27 or 28 frames, the old one `absolute` and fading, the photo on the card's box then the hero's, the hero and its own card together on the way back, the other card still. And the first page fades in as the site opens again, its lowest opacity 0 where the `subject` rows read 1: its Starting style is in the server's markup, since the page spreads its own ward.
- **A ward that comes and goes by a hook keeps its exit to itself.** The hero's ward is a row's, and it carried `exit` in its config: the presence above ran it as the page left, and the hero slid 32 px out while its page faded. `main`'s doesn't, its hero being a nested presence's child, which leaves with what's around it only when told to (`propagate`). `show`'s wiring now leaves no `exit` in the ward's own config: it's the hook's to run. A plain ward's `exit` is still the presence's above it (HP14), and a ward a `createPresence` takes gives it up as it's taken. What `propagate` would turn back on is this.
- **`waiting` is left on the `subject` rows,** so the storefront has the two to compare: the page as the layout's Subject, and the page as its own ward under a boundary.
- **It isn't the router's alone.** It's for whatever its author doesn't take away themselves: a router's page, children handed to a component, another library's component. Everything else has a hook.

#### `<Presence>`, the one boundary

The shape the owner agreed to, built: the boundary in the hooks' words, in the hooks' entry.

```tsx
// The layout
<Presence pop>{props.children}</Presence>

// A page
const page = createWard(fade)
return <ul class="catalogue-list" {...page}>…</ul>
```

- **`pop` and `wait`,** where `<AnimatePresence>` has `mode="popLayout"` and `mode="wait"`; neither, and a child enters beside the one leaving. One or the other: both is a type error.
- **`pop` takes the corner a ward's `pop` does,** `pop="bottom-right"`, where `<AnimatePresence>` has `anchorX` and `anchorY`. The sketch the owner agreed to had `pop={{ x: "right", y: "bottom" }}`; a ward's `pop` already named corners, and one word with two sets of values would be the worse of the two. The owner's to turn back.
- **`enter={false}`,** a ward's own word, where it has `initial={false}`. `custom`, `propagate`, `presenceAffectsLayout` and `ref` as they are.
- **It's `<AnimatePresence>` underneath, and nothing else:** a component of some twenty lines that turns its props into that one's. Nothing in the main entry changed.
- **`createPresenceRef()`** is the handle for its `ref`, in the hooks' entry: the main entry's `createPresence()` under the name that leaves `createPresence(ward, value)` its own. The main entry keeps its name while the hooks are an entry of their own; the rename is real the day they share one.
- **`catalogue` is on it,** and reads as it did on `<AnimatePresence mode="popLayout">`: on the build, two pages for 28 frames each way, the old one `absolute` and fading; two heroes for 19 as the piece turns; the hero still on the way back; the first page fading in as the site opens, its lowest opacity 0; nothing logged.
- **`waiting` stays on the `subject` rows,** the owner's call (2026-11-25): the storefront keeps both, a page as its layout's Subject and a page as its own ward under a boundary.
- **Checked.** Three more tests in a real browser, twenty-four in the file, each with a page made as a router makes one, its ward its own and its owner ended as another takes its place: popped by the corner named, both on the page at once (HP21); the next kept off until the last has gone (HP22); no entrance for what's there at first, an entrance for what comes later, and a `createPresenceRef()` that hears `exiting()` and `exitComplete` (HP23). The props' types, in `hooks-first-types.ts` (T4). The server's suite, 169, and a Stage's, 13. The storefront's smoke, 79 of 83 with the machine at 35 to 37% (a game and an audio workstation running): `catalogue` passed both ways in, and the four that failed are the two that fail on `main`, `kintsugi` and `wishlist`, the two that come and go with the machine's load and that nothing here reaches.

#### A ward hears its own exit

`@wardic/solid` has a `createPresence()` already, a handle that hears a presence component's exits (`exiting()`, `next("exitComplete")`), and the hooks' `createPresence(ward, value)` is another thing under the same name. Asked which to rename, the owner asked instead whether a ward could hear its exits itself.

- **A ward a hook shows already outlives its element,** which is what a component's ward can't do ("it's disposed the moment its exit starts", `presence-handle.ts`). Checked before anything was built: on `createPresence(panel, tab)`, `await panel.next("settled")` after the value went resolved as the exit landed, with `{"opacity":0,"y":-8}`, the element still on the page; the next value's entrance resolved it again with `{"opacity":1,"y":0}`. What it lacked was names: nothing said that landing was the exit, that an exit had started, or that the element had gone.
- **So the handle's words are the ward's:** `ward.exiting()`, and `"exitStart"` and `"exitComplete"` through the `next`, `each` and `when` every ward has. On a `show` ward, a list's row and a `createPresence`'s ward alike, since each is a ward.

  ```ts
  const frame = createWard({ initial: "closed", animate: "open" })
  const showing = createPresence(frame, open)

  frame.exiting()
  await frame.next("exitComplete")
  createEffect(frame.when("exitComplete"), () => trigger.focus())
  ```

- **`exitComplete` is gone, not landed:** its own exit landed, its followers', and the twins inside it flown home. An exit it turned round from starts and doesn't complete (HP16). One value after another: the first's completes as the next takes its place, and the entrance tells nothing (HP17). A ward with nowhere to leave to starts and completes at once (HP18), so an `await` after `setOpen(false)` never hangs on a ward with no exit.
- **Told to the ward's own lifecycle,** by one method added to it (`exited(name)`), so nothing wraps a ward's `next`: a listener made before the presence is hears it (the tests make theirs first), a `createPart(fn)`'s ward hears it, and a wait ends with the ward as any other does. The two names stay out of `WardEvents`: the hooks' ward types them, so a component's ward isn't offered an event it never has.
- **`exiting()` is derived,** not shown and still mounted, from what the ward had. The events come from one effect a ward that a hook shows, over whether it's shown and what's on the page: a presence's value by identity, since one value takes another's place with `mounted` true throughout. Throwaway: a real one tells them from the leave it already tracks, with no effect of its own.
- **A row's end is told before its ward ends.** A row is disposed in the flush its exit lands in, so the list brings its exits up to date first (HP20). What listens has to outlive what leaves, as ever: a `next` awaited anywhere does, an effect made inside the row's own `<For>` callback doesn't.
- **Where a ward still can't hear it:** made inside what a boundary takes away, a router page's `createWard(fade)`. Its owner ends as the page leaves. Those exits are the boundary's to tell, through its `ref`, and with the ward hearing its own the hooks' `createPresence` keeps its name: the one left to rename is the handle's maker, `createPresenceRef()` proposed, the owner's to change.
- **Not on a Stage** in this probe: its wards have `exiting()`, and no events.
- **Checked.** Six tests in a real browser, twenty-one in the file, under Solid's diagnostics with nothing allowed for them: a presence's ward (HP15), one it turned round (HP16), one value after another (HP17), nowhere to leave to (HP18), a `show` ward (HP19) and a row (HP20). The effects over `when` are made before the presence is, and hear it. The whole Solid 2 browser project, 741; the server's, 169; a Stage's, 13. The storefront's smoke, 81 of 83, the two that fail on `main`: `kintsugi`, which failed three runs of the last build with the machine busy, passed.

#### `custom` and `propagate`, with no presence

The last two of the leaving wave, `gallery` and `quick-view`, were kept on components for a presence's `custom` and its `propagate`. Their author takes away what leaves in both, so by the line above they're hooks' work, and neither prop has a counterpart: each exists for something a hook's ward doesn't have to work round.

- **`custom` is the ward's own.** A presence has one because a child that has left takes no new props, so the presence hands the leaving photo the way it went. A photo's ward here is the hook's, still there as its photo leaves, and it reads the way itself: `createWards({ value: piece, initial: false }, slide, { custom: way }, swipe)`, the photo coming in and the one going out on the one accessor.
- **A leaving ward keeps the `custom` it left with** (`show`'s wiring; HP25). The first build went on reading it: with next, next and back in quick succession, a photo already sliding off to the left turned and crossed the stage to the right, its x from -286 to 320. A presence reads its `custom` as each child leaves (Motion's), and a hook's ward now does the same: read as it starts to leave, kept until it's shown again. The same run after: -320 to 0.
- **Each photo's swipe is heard on its own ward,** by a function part (`createPart((ward) => { createEffect(ward.when("dragEnd"), …) })`) made for each row. The component version had one kept ward handed to each photo in turn. A photo already leaving doesn't count: the part checks its row's item is the one showing.
- **A photo couldn't be dragged, which the owner found:** "it picks it up like it's going to drag and then immediately releases". Its events on the build, a slow drag held: `pointerdown`, then `dragstart` on the image 46 ms on, then `pointercancel`; the photo 8 px off its place and back. The browser was starting its own drag of the image. Every other element a ward drags carries `draggable="false"`, the ward's own, and the photo had none: the conversion kept the component's `draggable={false}`, written after the spread, and Solid drops an attribute that's `false`, so it took the ward's off. Removed: `pointerdown` and `pointerup` and nothing between, the photo under the pointer all 150 px of the way.
  - **`draggable={false}` is nothing on Solid 2,** on any element: the server's markup has no `draggable` at all for it. `draggable="false"` is what turns the browser's drag off. The reorder examples' inner images had the same dead prop, harmless there under `pointer-events: none`, and say `"false"` now. `magnifier`'s has it from `main` and is left.
  - **The check had passed it:** a flick of 270 px in a few milliseconds, over before the browser's own drag begins, and read only for the photo it ended on. A drag is checked slowly now, held, with the pointer's events and the element's place each frame (`.tmp/hooks-first/check-gallery-drag.ts`).
- **The photo's motion is eight parts,** the owner asking for more of them: `stages` names what a photo is as it comes, shows and goes; `travels` says where each name puts it, by the way you went; `fades` how each shows it; `glides` is their spring and tween; `held` is its drag and `grabbed` what it does in the hand; `{ custom: way }`; and `swipes`, a part that only listens, for its release.
  - **Two parts under one variant's name join when one is a function of `custom`,** which they didn't: `travels`' `enter` is `(way) => ({ x: way * 320 })` and `fades`' is `{ opacity: 0 }`, and the later replaced the earlier, a function and a target having no keys to merge. They're one function of `custom` now, each resolved with it and their targets merged, in either order (HF8, on a server's Starting style).
  - **Checked.** On the build the gallery's other runs as before: no entrance as the page opens, next and previous each way, turned round at 120 ms, three photos at once, a flick stepping on. The whole Solid 2 browser project, 754; the server's, 170; a Stage's, 13; the storefront's smoke, 93 of 95, the two that fail on `main`; no stray attribute on any of 46 routes.
- **`propagate` is `follow`.** A nested presence needs it so its children run their exits as the dialog around them leaves, and so the dialog waits. The view's ward names its states, and its backdrop, its panel and each suggestion follow it: `createWards({ each: left, key }, { follow: view, layout: true }, slideIn)`. They leave under the view's name, each by its own variant, and the view's presence waits for them, as it did for `product-detail`'s text. A suggestion dismissed by itself leaves by the same variant (`exit: "closed"`, a follower's own name).
- **A leader closed from rest went before its followers had moved** (HP24). The quick view closed 1.5 s after it opened was off the page 45 ms later, nothing having faded; closed 150 ms after it opened, it left as it should. A follower says it's moving as its spine is stepped, the frame after it's told to leave, and the leader's landing was counted one frame on, in a callback that could come before that step. HP7 never saw it: it closes as its follower lands, still moving. Counted two frames on now. Throwaway, as the one frame was: a real one has a follower count as moving from the moment it's told.
- **On the build, the gallery:** no entrance as the page opens (lowest opacity 1 in 161 frames); next, the old photo out to -320 and the new one in from 320; previous, the other way; next then back at 120 ms, the first photo turned round at -214 and came home; three photos at once for next and next; a swipe thrown left steps on.
- **On the build, the quick view:** closed from rest, its list under half 115 ms after the close, its panel at 313, the view gone at 524; closed 150 ms after it opened, the same order and no rise in the panel's opacity after the close; a suggestion dismissed leaves two and the view; closed and opened again 120 ms on, back whole with its three; closed and another piece opened, that piece's view and never two.
- **Checked.** Two more tests in a real browser, twenty-six in the file (HP24, HP25), each seen to fail with its fix out. The whole Solid 2 browser project, 746; the server's, 169; a Stage's, 13. The storefront's smoke, 79 of 83 with the machine busy: `gallery`, `quick-view` and `catalogue` passed, and the four that failed are the two that fail on `main`, `kintsugi` and `wishlist`.
- **What it leaves:** `examples/storefront/shared` still describes both by the component's props: this branch edits no entry that was there. `~/lib/wardic-drag.ts` has no importer left, and is still there: the owner's to remove.

#### `subject`, in three examples of its own

Asked for `subject` outside a router's transition, the owner had three written into the storefront (2026-11-25). They're new, not conversions, so the count of those stays 25 of 36. Each is a small component that takes one child and moves it, with a `createX` hook under it.

| Example | The hook | What it shows |
| --- | --- | --- |
| `/gestures/lifted-tiles` | `createLift(subject, ...more)`: `createWard({ subject }, lift, shadow, springy, ...more)` | A link, a button and a figure, each lifted under the pointer or a keyboard's focus, with no wrapper: the grid's children are `A`, `BUTTON`, `FIGURE`. |
| `/presence/gift-note` | `createFold(subject, open)`: `createWards({ value: there, initial: false }, (row) => ({ subject: row.item }), fade, folds)`, `there` the element while it's open | An element the page wrote, taken off the page and put back by the component it's handed to, in a card that resizes around it. |
| `/presence/delivery-estimate` | `createSwap(current, way)`: `createWards({ value: current, initial: false }, (row) => ({ subject: row.item }), slide, soft, { custom: way, pop: true })` | A slot whose one element someone else swaps: `waiting`'s layout with no router in it. |

- **A single ward given its `subject` had no test on the page,** only a row's (HP13) and a Stage's. Run before the examples were written, in a real browser: a child handed in was at opacity 0 and 8 px down on its first frame and landed; with `show`, it faded, was hidden by `display: none`, and came back.
- **None has an entrance as the page opens,** which is the rule for a `subject` on a server's page and why none of the three is an entrance: the tiles have gestures alone, the note is `enter: false`, the estimate's rows `initial: false`. On the build each reads opacity 1 and no move in every frame from before its script.
- **Refined the same day,** the owner asking for smoother motion and more of the composition shown. Each now reads as parts, one job apiece:
  - **The tiles' motion is five parts.** `lift` rises, `shadow` casts one, `give` yields to a press, `lean` tips a photo, `springy` is their spring. Three name `whileHover`, and the join merges them key by key, so a tile under the pointer does all three. Every tile takes the first three and adds its own: `<Lift parts={[give, lean]}>`. A keyboard's focus lifts one as the pointer does (`whileFocus`).
  - **The note's card resizes around it,** `delivery-faq`'s way: the note's ward is `fade` and `folds` (`pop`, `layout: "position"`), the card a layout element, its lines and button moved with it. A ward on an element handed in and wards spread on the page's own, with nothing said between them. The first version faded the note and then the button jumped.
  - **The estimate slides the way the choice moved,** `gallery`'s `custom` on rows with a `subject`, and the mark behind the method is one `layoutId` that glides across.
- **The refinement broke two things the owner saw,** and the check had passed both: it read the card and its button, and never the note's own place or the mark's own opacity.
  - **The note swung in from the top left.** It was `createWard({ subject, show: open }, fade, folds)`, `folds` making it a layout element, and a `show` ward is hidden on the page: the limit recorded above, *A hidden layout element slides in from the page's corner*, written back in. On the build it was drawn up to 238.5 px across and 398.3 px up from its place, over 65 frames. The note's ward is now a row over the element while it's open and nothing once it isn't, `createWards({ value: there, initial: false }, (row) => ({ subject: row.item }), fade, folds)`: closed, it's off the page, and each opening is a new ward on it with no place it was before. The same run: 0 px either way, the card resizing as it did.
  - **So `subject` with `show` is for an element that isn't a layout element,** and one that is comes and goes by rows. The earlier wave found the same of a spread ward and moved to `createPresence`; a `subject` can't, its element being one.
  - **The methods flashed bare between two choices.** The mark's opacity, frame by frame from the click: 1, 0, 0.43, 0.73, 0.91, 0.99, 1. It takes over from a mark already off the page, and with the default crossfade it faded in from nothing while it travelled. `layoutCrossfade: false` on its ward: never under 1. `product-tabs`' indicator does the same, 0 to 0.94 in its first 130 ms, a 2 px line where it's hard to see; left as it is. Whether a mark that takes over from one already gone should start from nothing at all isn't looked into: `main`'s tabs are written the same way and weren't run here.
- **A target's shadow is `"box-shadow"` to the types,** the DOM's keys being CSS's own hyphenated names; `boxShadow` runs and doesn't typecheck.
- **On the build, the rest:** each tile at rest with no shadow, 6 px up with one under the pointer and under a Tab's focus, 0.97 as it's pressed, the figure turned -1.5°, and back at rest after. The card from 259.8 px to 174.2 in 27 different heights, no step over 10.4 px, its button with it, the note `absolute` meanwhile and then off the page; back the same way, the note fading in where it rests; hidden and shown again 90 ms on, the card back at 259.8 with no step over 3.1. On to Express, the old estimate out to -28 and the new in from 28, the mark across in 23 places; back, the other way; three estimates when two changes come 90 ms apart, one mark, the right one left; nothing logged.
- **They're in the shared registry,** `apps: ["solid2"]` as twelve others are, their styles in the shared stylesheet: the owner's choice when asked, over a registry of the Solid 2 app's own. The first edits this branch makes under `examples/storefront/shared`, and additions only.
- **Checked.** The storefront's smoke opens each of the three, by its route and from the gallery's link, 89 routes now: 86 passed, the three that didn't being the two that fail on `main` and `kintsugi`, with the machine busy. The docs site's check of the registry's links passes (SF1, SF2).

### Wave 3: a component library's parts

The three examples kept on components for `w.create(Component)`, Kobalte's dialog, select and tabs, at the owner's "let's go with updating Kobalte" (2026-11-25). The cheapest thing was tried first, and it was all they needed: none uses `subject`, and none uses `<Presence>`.

- **A ward is spread on a library's part as on an element.** `<Dialog.Content class="size-guide" {...guide}>`. A ward is a `ref` and a `style`, a library's part hands both on to the element it renders, and that's the whole of what `w.create(Dialog.Content)` relied on. So there's no wrapper to make: `const Shade = w.create(Dialog.Overlay)` and `const Guide = w.create(Dialog.Content)` are gone, and the parts in the markup are Kobalte's own by name. It typechecks as written.
- **Its author still owns both sides,** which is why no boundary is needed: the page writes the part in its own markup and says when it's there. What a boundary is for is a part the page never writes.
- **`forceMount` and `createPresence`,** where it was `forceMount` and `<AnimatePresence>`: the library keeps its parts mounted, and `<Show when={showing()}>` decides when they go.
- **The dialog's shade follows its guide** (`follow`), the guide's ward the presence's, with the names "open" and "closed" between them: `quick-view`'s shape. The guide stays until the shade has gone.
- **A part's own style is the part's** (`style` in `grow`): the select's list grows from the edge Kobalte opens it at, which Kobalte writes into a variable. It was a `style` prop beside the motion props; a spread ward's `style` would have replaced it.
- **A panel Kobalte renders only while its tab is chosen enters afresh each time,** from its ward's `initial`, the ward made once for each panel and kept: what the wrapped component did.
- **On the build, the dialog:** in from 24 px down and 0.98, its shade with it, the focus inside it and its role `dialog`. Closed by Escape, by its ✕ and by a click outside: gone in 198 to 217 ms, its shade at 0 to 0.01 in its last frame, the focus back on its button each time. Closed 120 ms after it opened: gone, never past 0.74. Closed and its button activated again 100 ms on, with no pointer, since the leaving shade covers it: turned round at 0.05 on the one element, open again with the focus inside, and closed once more leaves nothing.
- **On the build, the select:** its list from 0.94, its origin `104px 0px`, the focus on an item; an order picked by the arrow key and Enter, the list gone in 150 ms, the focus back on its trigger, the shop re-sorted and each card drawn at 26 to 28 places on its way; closed by Escape the same.
- **On the build, the tabs:** each panel in from 5 px down as its tab is chosen, by a click and by the arrow key, the underline across in 27 places, one underline. Two panels are on the page for one frame at each change: Kobalte's own swap, not looked at on `main`.
- **What it leaves:** the three entries in `examples/storefront/shared` still say `w.create` and `<AnimatePresence>`; this branch edits no entry that was there. Nothing in the Solid 2 storefront calls `w.create` now. `~/lib/wardic-layout.ts` has one importer left, `saved`.
- **Checked.** The storefront's smoke, 87 of 89, the two that fail on `main`: the three by their routes and from the gallery's link, `gift-note` by the button it now watches, and `kintsugi` passing.
- **28 of the 36 are converted,** 29 with `wishlist` below. Left: `saved`, `checkout`, `rearrange`, and the four that are a Batch's (`glaze-library`, `archive-search`, `studio-year`, `wall`).

#### `createReorder`: a list its visitor reorders

The hook form of `Reorder`, at the owner's word (2026-11-25). Most of it was there already.

- **Solid 2's Reorder is two functions with no context between them,** `reorderGroup(config)` and `reorderItem(list, config)`: "refs that carry their props, as a ward is" (`reorder.tsx`), the group handed to each item. `Reorder.Group` and `Reorder.Item` are built on them, and `wishlist` already made its group with one. So what a hook form adds is what the other hooks have: rows, parts, and a name of the family's.
- **`createReorder({ each, onReorder }, ...parts)`** gives the group, spread on the list's element, with `rows()`, a ward for each item as `createWards` gives: its `item`, its `index()`.

  ```tsx
  const list = createReorder({ each: items, onReorder: setItems }, { whileDrag: { scale: 1.03 } })
  <ul {...list}>
    <For each={list.rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
  </ul>
  ```

- **The group's own is unchanged:** `move(item, toIndex)`, `axis()`, and `next`, `each` and `when` of `"holdStart"`, `"reorderEnd"` and `"holdEnd"`. `wishlist`'s three effects over them are as they were.
- **Considered and left:** the two calls under new names, `list.item(value, ...parts)` made in each `<For>` callback. It's the factories' own shape, and it leaves the list in two places, the app's `<For each={items()}>` and the group's `values`.
- **A row that leaves the list leaves by its exit, kept until then** (HR6), which `createWards` gives and the components need an `<AnimatePresence>` round the `<For>` for. The rest reorder by a drag after it.
- **Built on what was there, by two small seams.** A hook ward's maker (`Begun.make`) makes the binding's ward of the config its parts join into, a plain ward's unless it says otherwise: here `reorderItem(list, config)`. And a list's rows may each have a maker of their own item's (`Keeping.wardFor`). One line of `reorder.tsx` changed, for the bug below.
- **A group spread as a member of another object wrote its own members on the element as attributes,** which the owner saw in the page: `<ul class="side-by-side" group="{…}" axis="function () {…}" move="(value, toIndex) => {…}" next=… controller=…>`. A group is a function that gives its spread's props when it's called, which is what Solid does with `{...list}`. A custom hook hands it back in an object, `{...compared.list}`, and Solid reads a member of another object as an object, key by key: and the group's reads were its own enumerable keys, where its comment says they aren't (`refCarrying`: "`props` enumerable (a spread applies them), `reads` not"). They're defined not enumerable now. It's the binding's own: `reorderGroup` spread the same way did the same (HR8, both). A ward was never open to it, its members being on a prototype.
  - **The checks had passed it,** the smoke among them: none read what was on the list's own element. On the build after, each of the four lists carries its `class` and `style="overflow-anchor:none"` and nothing else, and a walk of all 46 routes for an attribute that's code, an object, or a ward's or a group's own name finds none (`.tmp/hooks-first/audit-attributes.ts`). With the fix: the whole Solid 2 browser project, 754; the hydration project, 54; the server's, 169; a Stage's, 13; the storefront's smoke, 93 of 95, the two that fail on `main`, the four reorder routes each way.
- **It costs a page that doesn't reorder nothing.** It's an export of its own in the hooks' entry, not one of `makeWard`'s: the storefront's shared hooks chunk is 135.82 kB with it and was 135.89 without. `wishlist`'s own chunk went from 47.52 kB to 27.40 (18.13 to 11.18 gzip), the components gone from it.
- **Not carried:** `key`, for a list whose items are made again (they match by identity, as the group's `values` do); a `createPart(fn)` among the parts; `follow`, passed on and not tried.
- **`wishlist` is on it,** 29 of the 36: the list `createReorder({ each: order, onReorder: setMine })`, and the line that says who moved what a row over one value (`createWards({ value: last, initial: false }, fade)`), where it was a keyed `<Show>` under `<AnimatePresence initial={false}>`. No `Reorder`, no `<AnimatePresence>`, no `w.*` in it.
- **On the build:** a `ul` of `li`s, each a tab stop; the first piece dragged past the second, under the pointer and raised, the second piece up 80 px in 28 places with no step over 9.6 px, the order kept after the drop and "You moved the Moon Vase." under it; the last piece lifted by Space, moved by the arrow and dropped, the focus still on it; a second move's line beside the first's as it fades, two at most; "Put it back" back to the order it opened with; nothing logged.
- **Then in custom hooks, its rows in parts,** the owner asking for both. The page's state is `createSharedWishlist()`: the order to show, and what a visitor's hands do to it (`reorder`, `hold`, `drop`, `release`). The rows are `createWishRows(wishlist)`, which makes the list and hears its holds and reorders for the wishlist. The component is markup.
  - **Four parts on every row:** `states` names what a row is, "ready" under the pointer or a keyboard's focus and "held" while it's dragged or lifted with the keys; `lift` and `shadow` each say what "held" is, joined by the name (a part's `variants` merge name by name); `springy` is the spring. `createReorder({ each, onReorder }, states, lift, shadow, springy)`.
  - **A row's grip follows its row** (`createWard({ follow: row }, handle)`): faint at rest, shown as the row's ready, bigger as it's held. It names nothing; the row does. A row is a ward, so it's followed as any is.
  - **The shadow held is the theme's own,** `"box-shadow": "var(--shadow-m)"`: a value that's wholly a `var()` stands for the custom property's on the element, so it blends from the shallow one layer for layer, two in the light theme and one in the dark.
  - **On the build, each thing that moves read itself:** as the page opens the row is at rest and its grip at 0.45 in all 130 frames; under the pointer the grip is at 1 and its neighbour's still at 0.45; held, the row is at 1.03 with the deeper shadow (its blur 18 px where it rests on 2) and its grip at 1 and 1.3; dropped, all back. The neighbour up 80 px in 23 places, the held row's scale in 16 with no step over 0.005. By the keys alone: Tab onto a row, grip at 1; Space, the row at 1.03 and the grip at 1.3; dropped, back, the grip still at 1 under the focus.
  - **Checked** by a seventh test (HR7): parts joined by a state's name, and a ward that follows a row taking the name, by a drag and by a keyboard lift.
- **Three plainer ones beside it,** the owner asking for less sophisticated examples and other versions of a reorder, a grid among them. New to the storefront, not conversions, each a signal, the hook and two parts (`lift`, `springy`), about 1.2 kB of its own:

  | Example | The hook | What it shows |
  | --- | --- | --- |
  | `/gestures/shortlist` | `createReorder({ each: order, onReorder: setOrder }, lift, springy)` | A list, up and down, each row showing its place (`row.index()`). |
  | `/gestures/side-by-side` | the same, with `axis: "x"` | A row, across: a drag straight down moves nothing. |
  | `/gestures/shelf-grid` | the same, with `axis: "xy"` | A CSS grid, any way: the pieces between shuffle along, round a row's end. |

  - **On the build, each thing that moves read itself:** none has an entrance as its page opens (opacity 1 and no move in every frame); every item is a tab stop. A piece held is at 1.03, 1.04 or 1.06 on the deeper shadow, raised (`z-index: 2`), and back at rest after. The list: the second row up 68 px in 13 places as the first passes it, and the rows' numbers after it 1 to 4 in the new order. The row: its neighbour across 225 px in 17 places. The grid: a piece dragged down a row and two across goes from first to seventh, the six between each in 15 places, the one that rounds the row's end in 21, the eighth still. By the keys: the list's last piece up two; the row's last left one; a grid's piece down a row by the down arrow, four places on, then right one.
  - **A grid taller than what's left of the screen scrolls the page as a piece nears its bottom edge,** the group's own Auto-scroll: 113 px in one frame in the run that found it, every piece's place on the page unchanged. The grid was made small enough for both rows to be on the screen at once. Whether one frame is how that scroll should go wasn't looked into.
- **Found, and not this branch's: a hydrated Reorder item is never told what describes it.** On the build each row has its `tabindex` and no `aria-describedby`, the instructions' element on the page beside it. Mounted in a browser alone it has both (HR2). The factories themselves do the same: `KReorderFactories` hydrated, `tabindex=0 describedby=null` at once and 600 ms on. A server renders no id, the client's is a browser-only memo, and nothing writes the attribute after hydration. The keyboard reorder works; a screen reader isn't read its instructions on a server-rendered page. `main`'s to fix.
- **Checked.** Six tests in a real browser with a real mouse and real keys (HR1 to HR6): a slow drag of b past c, one `onReorder` with the swapped order, the rows and the DOM after it and b under the pointer; a part on every row; `move`; the keyboard; the group's events of one drag in order; a row leaving by its exit. Its types, in `hooks-first-types.ts` (T5). The whole Solid 2 browser project, 752; the hydration project, 54; the server's, 169; a Stage's, 13. The storefront's smoke, 87 of 89, the two that fail on `main`, `wishlist` by its route and from the gallery's link.

#### The last on components

At the owner's "let's continue with the next wave" (2026-11-25). Of the seven listed as left, three had no component in them (`checkout`, `glaze-library` and `wall` are `createAnimate` and `createBatch` alone). Three more are done here, and `rearrange` is left with a recommendation.

- **`saved` is a list's rows, two twins, and a part that listens.** State in `createSaved()`, motion in `createSavedRows(pieces)`, the component markup.
  - **Seven parts on every row:** `named` says "away" and "here" for what follows it; `whole` is what "here" is for the row itself; `oneByOne` times its followers; `settles` (`layout`) and `closesUp` (its spring) close the gap; `stepsOut` (`pop`) and `fades` (`exit`) are how it goes.
  - **A row's words and its buttons follow it in** (`createWard({ follow: row }, comesIn)`), one after the other. The row has no "away" of its own, so a row that comes back is there at once and never dims the photo flying home in it.
  - **One part makes the two photos twins.** `arrivalTwin(id)` is `createPart({ layoutId, layoutCrossfade: false })`, exported beside the arrivals: the row's photo takes it with `homing`, and the cart's takes it with `tossed`, `shrinks` and `lands`.
  - **The cart's fly-in is rows too** (`createCartArrivals()` in `components/CartFlight.tsx`), and `lands` is a `createPart(fn)` given by a function of the row: it hears its own ward's `layoutComplete` and lets the piece go. A function part among a list's parts had been left untried by `createReorder`; it works here.
- **No Feature is handed over any more.** `arrive(piece, layout)` was the page handing the shell its `layout` at runtime (#526), with `<LazyWardic features={layout()}>` round the fly-in. The cart's ward asks for `layout` by its own `layoutId`, and the page's rows have loaded it by then: `arrive(piece)`. The docs' Features guide cites this example for exactly that hand-over ("Features handed over at runtime", `site/src/content/guides/features.mdx`), and isn't edited here.
- **An item back in its list while its row leaves with a twin handed on has a row of its own** (HP26). The store refusing a move does it, inside the row's 220 ms fade. A row turned round on its element came back with a photo whose ward had ended at the handover: no twin, so nothing to fly home. A list now reads whether a row's leave can be turned round (`leaveCommitted`, the state `createPresence` already kept), and a row that can't goes on out while the item gets a new row, on a new element, with a live twin. A row with no twin handed on still turns round where it is.
  - **The old row then lay unseen over the new one,** up to 1386 ms on the build: held for a handover that was the new row's photo's by then. It lets go as the item's new row is made (`letGo`), and is gone as its own exit lands: 354 to 432 ms.
- **A leaving row that lays out didn't hand its twins back** (HP27). Moved to the cart, the row's own photo stayed drawn while its twin flew: two photos in 12 frames, 130 to 308 ms after the click, where the components draw one in every frame, and the row gone at 374 ms where theirs waits for the flight, 719.
  - **The engine declined it.** `handBackWithin` starts by asking whether the leaving element is still a layout node, and returns if so. A presence's child never is: Solid has ended it, and the presence keeps the element. A hook's ward lives through its exit, so a row with `layout` is one as it leaves. Rows that don't lay out were fine, which is why HP8, HP12 and the quick view never showed it.
  - **dom: `handBackWithin(el, onDone, live?)`.** One optional argument, the hooks' leave passing `true`. After it: no frame with two photos, the row there until 707 ms.
  - **The wait before the ask was changed, and put back.** The first fix changed two things at once, the guard and when the leave asks (a microtask on, then `@wardic/core/Microtask`, then `Effect.yieldNow` at the owner's word that internals use Effect 4's own). Taken apart on a build, the guard alone fixes it, and the wait is as it was. Two things learnt on the way: Effect 4's `runFork` runs a fiber at once up to its first async step, so `runFork(Microtask.next…)` is one microtask; and `Effect.yieldNow` resumes through the scheduler, `setTimeout(0)` in a browser, a task later.
- **On the build, each thing that moves read itself, beside the published shop on components:**

  | | Components | Hooks |
  | --- | --- | --- |
  | Frames with two photos drawn, a move | 0 | 0 |
  | Frames with none, until it lands | 0 | 0 |
  | The leaving row there | 0 to 719 ms | 0 to 707 ms |
  | The row below, 110 px up | 28 places, no step over 13.3 px | 31 places, no step over 9.8 px |
  | The flight, 967 px | 52 places, no step over 52.3 px | 50 places, no step over 52.3 px |

  - **Refused 300 ms on,** the photo mid flight: the new row's photo takes over at 714 px across and flies home in 53 places, one photo in every frame, its words in from 12 px and nothing, and the store's line under the list.
  - **Refused at once,** the row still leaving: two rows of the piece until 354 ms, then one, one photo in every frame.
  - **Refused after it landed:** the row is back with its photo in place, nothing to fly.
  - **Reduced motion:** nothing flies, the row fades, and the rows below move up in one step.
  - **All removed and saved again:** each row there at once, its words fading in. **Two moved 150 ms apart:** two photos in flight, none left.
  - **As the page opens:** the server's markup has every row's words at opacity 1, and nothing moves in 708 frames. Mid flight, the photo in the cart carries `class`, `src`, `alt` and `style`.
- **The two Batches are under the boundary.** `archive-search` and `studio-year` are `<Presence>` where they were `<AnimatePresence>`, each with its hook (`createArchiveSearch()`, `createStudioYear()`). A Batch plays its members' exits itself, and what keeps a leaving member's element on the page is a presence above it: the first use of the boundary that isn't a router's. A hook form, a Batch giving its rows as `createWards` does, is work in dom's `BatchMembers` and isn't tried.
  - **On the build they read as the published shop does:** a search takes 488 of 600 cards out over 323 to 723 ms, each fading to 0 and 0.8 where it is; cleared 80 ms on, none is removed and the leaving ones turn round at 0.71; a family picked shrinks 240 of 288 points away; a point under the pointer is at 2 and the caption reads it.
- **`rearrange` was left at first, for want of one thing to hear.** Its lesson is a section that loads `drag` when a button is pressed (`<LazyWardic features={() => import(…)}>`), holds the import back for "Slow connection", and says how long `drag` took. A hook's ward asks for `drag` as it's made, and nothing said when it had come. Shown a read (`ready()`) and an event, the owner took the event: "I do like the 'ready' idea as another event".
- **`"ready"`: a hook ward's Features have arrived.** Through the ward's own `next` and `when`, beside its exits:

  ```tsx
  const piece = createWard({ drag: true })
  createEffect(piece.when("ready"), () => setHint("Drag a piece to move it."))
  ```

  - **It's kept, where a ward's other events are heard from the call on.** It happens once, so a listener made after it would wait for ever: asked for then, `next("ready")` is resolved already and an effect over `when("ready")` runs at once (HY2). So it isn't told through the lifecycle's waits: it's one promise a ward, resolved once none of its Features is still on its way. `each("ready")` isn't offered: there's nothing to loop over.
  - **Nothing is made for a ward nobody asks.** The promise, and the one effect that follows the ward's Features (`Feature.Own.pending`, what the binding's own late-arrival effects read), are made at the first ask, under the owner the ward was made under. What every hook ward pays is its own `when`, `next` and `each` over the shared ones, which the hooks imported by name had already, for a gesture's Feature asked for at its first listener; a `makeWard`'s wards have them now too.
  - **For both kinds of hook ward:** one that brings what its config uses (HY3: `drag` fetched because the ward asked, and a ward that asks for nothing ready as it's made), and one a `makeWard` made with its Features given, a load among them (HY1: nothing told while the load is held, and a real drag moves the piece under 2 px; once it lands, told once, and the drag moves it).
  - **Its promise is made where it's asked for, not in the memo that reads it:** a promise made inside a computation while a page hydrates is one that never settles (Solid 2's own rule).
  - **Not carried:** a `createReorder`'s rows and a Stage's wards; a `createPart(fn)`'s ward hears it and its type doesn't say so; a load that fails is reported and counts as arrived.
- **`rearrange` is on it,** 36 of the 36. State and motion in `createRearrange()`: a piece's ward is three parts (`dragged`, `walled`, `lifted`) and its place, made once the pieces are wanted, and the first to say `"ready"` times the arrival.
  - **"Slow connection" is kept, by a load of the room's own.** The page's text tells a visitor to switch it on, so it stays, and holding a Feature back needs the load in hand: `wardic.with(async () => { …hold…; return (await import("~/lib/drag-feature.ts")).drag })`, made in the hook, so it runs again at each press as the section's did. It's the one example that names a Feature, and says why in its comment. A ward that brings its own has nothing to hold back, which is the point of it.
  - **On the build, beside the published shop on components,** each step of a slow drag held:

    | | Components | Hooks |
    | --- | --- | --- |
    | Scripts fetched on the press | `drag-feature` | `drag-feature` |
    | Arrived, a fast connection | (not read) | 13 ms |
    | Arrived, "Slow connection" | 1611 ms | 1509 ms |
    | A drag meanwhile, 8 steps | the sofa at 153, 661.3 in each | the same |
    | A drag once arrived | under the pointer, 1.05 in the hand, 1 at rest | the same |
    | Let go 600 px past the wall | back to the wall, at 1.05 for 700 ms | the same |

    The piece carries `class`, `data-id`, `draggable="false"` and `style`. The last row is the binding's own, a piece staying at its `whileDrag` while it springs back to the wall: the same on both, and not looked into.
  - **A check that read the wrong switch said the hold didn't hold.** The page has two `.switch` inputs, the header's among them, and the first script clicked that one. The room's own is `.lazy-bar .switch`.
- **Raised by the owner, and not built: every browser event through `when`,** so a hook holds what the markup's handlers do. Answered with what it would cost: a `when` is a memo for an effect, so it runs after the browser has finished with the event (no `preventDefault()` for a form, a key or a link), several in one flush run it once, and Wardic's `dragStart` would sit beside the browser's `dragstart`. `when("tap")` covers a press, a pointer's and the keyboard's, already. What was put forward for the rest: a part that carries its element's own handlers and attributes (`createWard(gives, { onClick: () => move(piece) })`), spread with the ward, run inside the event, joined across parts as `whileHover` is. A part's type refuses `onClick`. (An earlier wording here said a config carries Wardic's own gesture callbacks, `onTap` and `onDragEnd` among them. That's Solid 1's config. Solid 2's leaves them out, a gesture being heard through `next(name)`, so `onDragStart` on a Solid 2 element is the browser's: `packages/solid/src/motion-props.ts:167-181`.)
- **What it leaves:** `~/lib/wardic-layout.ts` has no importer now, as `~/lib/wardic-drag.ts` hasn't; both are still there. `saved`'s and `rearrange`'s entries in `examples/storefront/shared` still say `AnimatePresence mode="popLayout"` and `LazyWardic`. Wardic's own components left in the Solid 2 storefront: `<WardicConfig>` at the root (`App.tsx`, the header's reduced-motion switch) and in `arrange-room` (`transformPagePoint`); the boundary, in `catalogue` and the two Batches; and the scenes' `<WardicStage>` and `w.*` (`fire-the-kiln`, `the-shelf`, `kintsugi`, `turn-the-vase`, `lib/scene-view.tsx`). An earlier wording of this line said the scenes alone, which the review below corrected.
- **Checked.** Two tests in a real browser, twenty-eight in the file (HP26, HP27), each seen to fail with its fix out. The whole Solid 2 browser project, 756; the hydration projects, 253; the server's, 170; a Stage's, 13. dom's own browser tests pass with the new argument; three timing tests of other packages failed in the run of every project at once and pass alone. The storefront's smoke, 93 of 95, the two that fail on `main`, with the machine at 15 to 18%. No stray attribute on any of 46 routes.
  - **With `"ready"` and `rearrange`:** four tests more in a real browser with a real mouse (HY1 to HY4), HY1 seen to fail with the load ignored, and its types (T6). The whole Solid 2 browser project, 760; the hydration project, 54; the server's, 170; a Stage's, 13. The smoke, 93 of 95, the two that fail on `main`, `rearrange` by its press and its drag; a first run stopped at the kiln's button with the machine at 15%, the page itself found whole on the build. No stray attribute on any of 46 routes.
  - **Not this wave's, and red:** `site/test/solid-examples.test.ts` (EX6) reads the examples in the hooks' doc comments against the package's main entry, where `Presence` is a type and `createPresence` takes nothing: ten errors, from comments written in earlier waves. The checker would need to know the hooks' entry.

#### A review of the whole branch

At the owner's word (2026-11-25), every change since `main` read on two axes, apart, by two reviewers that changed nothing: the repo's documented standards with a baseline of code smells, and the proposal's own text with the owner's goal ("completely move away from components entirely", "all of the animation state to be defined/managed by wardic"). Eleven of their claims were checked in the code and held. What it found, shortly; the hooks' Effect-first lint findings were known and left out.

- **Standards, hard.** Memos that do more than derive: `createPresence`'s `on` memo mutates and queues a write to its own source, a row's `shownFor` runs in two memos and queues one, the rows' memo makes roots and measures, and six signals take a blanket `ownedWrite`. Effects that compare. The page's runtime kept in a module and never ended, and `TWINS` a strong set across pages. The binding's first import of `@wardic/dom`'s root. One guard written three times where `Predicate.isObject` is it, and native array methods in ten places. `follow` and `followers` against the glossary's Follower.
- **Standards, judgement.** `ShowState` reassigned from five functions; a ward's `when`, `next` and `each` shadowing its prototype's; `<Presence>` a wrapper and no more; the event table in `auto.ts` a copy of the lifecycle's, without its drag and layout events; names that say little (`Begun`, `Kept`, `Taken`, `Latent`, `On`).
- **Spec, missing.** The components still needed, as *The last on components* now lists them. The state still the app's: a `<Show>` for each presence, a `<For>` for each list, signals that only feed motion, sequencing by hand, handlers in markup that only move things, and a `<Show>` with a `layoutId` for a tab's mark.
- **Spec, not asked for.** `<Presence>`'s `custom`, `propagate` and `presenceAffectsLayout`; `createInstantLayoutTransition` and `createResetProjection`, exported and used by nothing; `StagePresenceSource`; `PartConfig.popBox` in the public type.
- **Spec, contradicted.** A presence's ward with `exit` and no `animate` leaves at once, saying nothing. `exit: false` runs and doesn't typecheck. Four lines of this document, corrected since.
- **One cause under most of the hard ones,** as read here and not by either reviewer: "comes and goes" is built over a ward that doesn't know of it, `show` wired through its config with memos, effects and signals of the hooks' own. A ward that left by itself, retargeting its spine, telling its exits and handing back its twins, would need none of them, and is what dropping `<AnimatePresence>` from the package, and not from the markup alone, waits on.
- **Put to the owner, and theirs to pick from:** gesture and motion reads on the ward (built, below); a sensor for a Batch's hovered member and a Reorder group's held item; a part that carries its element's handlers, which a second spread of a plain props object does already; one layout ward that flies; a hook that takes the children and gives them back, in `<Presence>`'s place; `transformPagePoint` as a key of the ward that drags. Advised against: a ward that holds what's open, which is the app's to say and Solid's to derive.

#### Reads on the ward

The first of those the owner took, with their names: "keep the sensors and use those names, although I'd like 'viewing', 'focusing' for the other sensors".

```tsx
const card = createWard({ whileHover: lift })
<article {...card}>{card.hovering() ? "Over" : "Away"}</article>
```

- **Six accessors on a hook ward:** `hovering()`, `pressing()`, `dragging()`, `viewing()`, `focusing()` and `animating()`. Each gesture's is what its sensor reads given the ward, a signal over the ward's own events, so nothing listens to the element twice; `animating()` is `isPending(() => ward.settled())` by a name someone would guess.
- **The sensors stay.** `createHover()` as an element's `ref` has no ward to read, and `createDrag(handle)` gives a drag's samples where `dragging()` says yes or no.
- **Nothing is made until one is read** (`hooks/reads.ts`). A getter makes its signal and listens at its first read, and keeps the accessor: `card.hovering` is the same one each time, and reads the same taken off the ward (HD7). A read asks for its gesture's Feature as a first listener does, so `createWard({})` reads `hovering()` with no `whileHover` (HD1, HD4: both fail with the ask out). `dragging()` asks for nothing: a ward drags by its config.
- **The sensors themselves aren't imported:** each brings its Feature with it, in its module, and the hooks' chunk would carry all five for every page.
- **`focusing()` watches the element,** a ward telling no focus events: the Focus gesture of the ward's own Features, once it and the element are there, and again on another element.
- **False on a server, each of them,** and its markup can read them (HF9).
- **Throwaway where they sit:** six getters defined on each ward, one function apiece for every ward. A real one has them on the prototype every ward shares, beside `settled` and `tapped`, and a ward carries nothing.
- **A function part reads the ward it's handed,** the owner asking for it once told it couldn't (HD8, HF10). It's where a behaviour written once wants them most:

  ```ts
  const dims = createPart((ward) => ({ animate: () => ({ opacity: ward.hovering() ? 0.5 : 1 }) }))
  ```

  with no listener and no signal of the part's own.
  - **Five of the six came with the getters alone.** A part's ward is made first and the finished ward drives its element for it, the two sharing one lifecycle, so the part's hears every event the finished one tells.
  - **`focusing()` didn't,** read false whatever had the focus. What a driven ward isn't told is the element: its driver hands it values and recognizers, and `focusing()` is the one read that watches the element itself. The hooks now say which ward a part's is part of (`drivenBy`), and the read looks its element up as its effect runs, since a part may take a read off its ward before the finished one exists.
- **Not carried:** `focusing()` on a `createReorder`'s row, which has no Features of its own to ask.
- **`animating()` trips Solid's own diagnostic when its ward is retargeted many times a second:** `WASTED_RECOMPUTE` on the lifecycle's memo of its landings, 28 runs in a second in the test that found it, all giving the same value. It's `isPending(() => ward.settled())` underneath, and so is today's. The test was at fault, a pointer sent on and off the element with no wait between; a real one would say `animating` from the lifecycle's own count of starts and landings, which changes only when the answer does.
- **In two examples:** `product-grid`'s card says `card.hovering()` where it made `createHover(card)`, and `stock`'s meter `fill.animating` where it wrote `isPending(() => fill.settled())`. On the build beside the published shop: the card's photo at 1.05 under the pointer and the card 4 px up on both, the next card's still; the meter's label "filling…" for 600 ms and the same 36 frames of the bar's travel on both, after "When" changes.
- **Checked.** Seven tests in a real browser with a real mouse (HD1 to HD7), one on a server (HF9), its types (T7: `inView` and `focused` are errors). The whole Solid 2 browser project, 767; the hydration project, 54; the server's, 171; a Stage's, 13. The smoke, 93 of 95, the two that fail on `main`, the machine at 24%. No stray attribute on any of 46 routes.
  - **With a part's reads:** an eighth in the browser (HD8, its focus seen to fail before the part's ward was told its element) and a second on a server (HF10). The whole Solid 2 browser project, 768; the hydration project, 54; the server's, 172; a Stage's, 13. The smoke, 92 of 95: the two that fail on `main` and `wishlist`, with the machine at 19 to 36%; `wishlist` on the same build, by a real drag and the keys, reorders as it did and logs nothing.
  - **The tests' own retries were wrong at first,** and passed: a move sent again at each poll with none waited for, so the pointer was in two places at once. Each is waited for now (`again`), and the eight pass three runs in three.

### Another Environment: the hooks over a Stage

The owner's question, 2026-11-24: the hooks imported by name have nowhere to say another Environment, so what of one that isn't the DOM, OpenTUI on Solid for one?

**What's the DOM's in the hooks:** the Environment they default to (`DomLive`), the Features a ward loads (dom's modules), how `show` hides and `pop` pins (CSS), and the server render. `makeWard({ env })` takes another Environment of the DOM's kind, a test's or `DomLive` with more Layers beside it; that wasn't exercised. A ward on an element was the DOM's before the hooks too: its Starting style, hydration, layout, drag and `style`.

**How another Environment comes today:** as an entry of its own, with its own hooks. `@wardic/three/solid` has its own `createStage`, `ward` and sensors, over the binding's second, smaller ward (`stage-ward.tsx`'s `stageWard(environment)`), which `@wardic/object` runs on plain objects.

**The probe:** `hooks/stage.ts`'s `stageHooksOf(stage)` gives `createWard`, `createWards` and `createPresence` over a Stage's ward. Five tests run them on `@wardic/object`, in Node with no DOM, on frames the test pumps (`hooks-first.stage.test.tsx`):

| | What runs with nothing of the page's |
| --- | --- |
| HS1 | Parts join over a Stage's ward, its Subject given first. |
| HS2 | `show`: not shown, it leaves to its `initial`; `shown()` is false at once and `mounted()` once it has landed. |
| HS3 | A list's rows, each its item's Subject: an item taken out stays a row until its exit has landed. |
| HS4 | One value at a time on one Subject: the value that was leaves before the next one enters. |
| HS5 | What isn't carried is an error that says so: a ward with no Subject, and `follow`. |

- **Most of the hooks carried over as they were.** The join of parts, `show`'s state, the rows and their waiting are the same code for both. Three seams were needed, each small: a part's `subject` key; `joined` leaving out a key its ward doesn't take (a Stage ward's `exit`), with `show`'s wiring free to give no `style`; and a presence's "one at a time" split from what the page's adds to it.
- **What doesn't carry:** `follow` (a Stage's variants pass down its scene's graph, and its ward takes no parent), `pop` and hiding (CSS), and the Features loaded from dom. A function part wasn't tried.
- **A presence takes parts there, not a ward.** A Stage's ward moves its Subject from the moment it's made, with no `ref` to wait for, so a ward made only to be a pattern would move it too. On the page the pattern is never mounted, which is what `createPresence(ward, value)` rests on. The two Environments' presences don't share a signature in this prototype.
- **So the Environment is chosen by the entry the hooks are imported from,** with the same names in each, as `@wardic/three/solid`'s `ward` is today, and not by a provider's prop. The item still unbuilt, `const { createWard } = stage`, is this seam's public form.
- **OpenTUI itself is further off.** Its docs pin `@opentui/solid` to solid-js 1.9.12 exactly (read 2026-11-24), and these hooks are Solid 2 only. It renders through Solid's universal mode, so it would be a Stage over its renderables, with its own frames, input and Key rules for whole cells.

### A part's keys: Wardic's, and each Environment's

The owner's, 2026-11-25, once the part API's design had turned on which of a part's keys say motion and which belong to what's moved: "Let's start by splitting the part types into wardic core plus environment." Fifteen questions settled the design before any code, each answer the owner's. The questions, and the step's two commits, called a part's keys its words; the owner chose "key" afterwards, the rest of the code's name for them, and the types, the error's text and this section were renamed to it.

- **Wardic's keys are one interface, and each Environment takes those its ward carries and adds its own.** A key a ward doesn't take is a type error, at the `createWard` given it, and the error names the key.
- **Wardic's:** `initial`, `animate`, `exit`, `variants`, `transition`, `custom`, `inherit`; `whileHover`, `whileTap`, `whileFocus`, `whileInView`, `whileDrag`; `show`, `enter`, `follow`, `followers`.
- **The page's own:** `style`, `layout` with its keys and `layoutId`, `pop`, `viewport`, `drag` and how it's set, `appear`, `transformTemplate`, `onUpdate`; and, the probe's call, `key`, `propagate` and the layout's measuring callbacks.
- **A scene's:** Wardic's without `whileFocus`, `whileInView`, `follow` and `followers`, with its own `drag` and settings, what its Environment adds to those (`@wardic/three/solid`'s `dragPlane`), and its Subject by its type. The same for every Stage. Most of what's left out is what a Stage's ward already throws for in development, so its types caught up with it.
- **In the hooks' types alone.** Core, dom and the main Solid entry are untouched, and nothing runs differently.
- **An Environment is chosen by the hooks called,** and there's no third `createPart` for Wardic's keys alone: the page's and a scene's each write a part, and either's fits the other when its keys do.
- **If exact types had cost an editor's completions or the error where a part is written, those two won.** They did, each once, and those two won: see what the first shapes got wrong, below.
- **In this order:** the keys (this step); `ref` in a part; the value names a target may animate; `props`; a ward's own events and reads per Environment; a function part in a scene.

What the step built, in `hooks/part.ts`, `hooks/stage.ts` and two signatures (`ward.ts`, `wards.ts`):

```ts
const lifts = createPart({ whileHover: { y: -4 } }) // its type has `whileHover` and no other key
const pops = createPart({ pop: true, exit: { opacity: 0 } })

createWard(lifts, pops) // the page takes both
scene.createWard(mesh, lifts) // a scene takes Wardic's keys
scene.createWard(mesh, pops) // error: "pop" isn't a key a ward on a Stage takes
```

- **`WardicKeys`, `PageKeys`, and `PartConfig` the two together;** `StagePart` a pick of the first with `StageKeys`. `popBox`, which a list gives its rows, left the type: the hooks still read it by its name.
- **A part's type is the keys it has and no others** (`MadePart`), where `createPart(config)` gave back the whole of a part's type. Each key is typed as its Environment types it, not as the literal was written: `lifts.whileHover` is a part's `whileHover`, not `{ y: number }`. With a part's keys in its type a ward can check them: `createWard` maps over each part's own keys, types each by its Environment's, and gives a key that isn't one of them the error's text as its type (`GivenPart`). Nothing marks a part as the page's or a Stage's.
- **`createPart` takes its config the way a ward takes a part,** by the same check, and gives back the keys it was given. So what's written there is checked as it was before: a misspelt key, and one misspelt inside a key's value (`stiffnes` in a transition).
- **Both `createWard`s check the same way,** so the page refuses a Stage's `dragPlane` as a Stage refuses `pop`, alone or beside keys both take.
- **`drag` is each Environment's own key, by one name.** In a Stage's part it's a Stage's drag, which has a `z`, so the page doesn't take that part whatever axis it gives. In the page's, a Stage takes it: `x` and `y` are its axes too. So are a drag's settings and `subject`. Wardic's own keys are one type on both, which is what carries a part across.
- **A function part is refused by a Stage in its types,** as its hooks throw for one when it's given: there, it's told "a function part (`createPart(fn)`) isn't carried on a Stage". A Stage's `createPart` takes a config and never a function.
- **A Stage's rows take a Stage's part:** its `createWards` and `createPresence` take `drag: "z"`, and refuse a function part and a foreign key written in the call. This step didn't check them key by key as a ward's parts are; the next did: *Rows, checked as a ward's parts are*, below.
- **The Stage hooks have a `createPart` of their own,** the config itself as the page's is, typed by a Stage's keys: `stageHooksOf(stage).createPart`. They're still not exported.
- **A Stage's types are named `Stage…`,** as its ward's config already is (`StageWardConfig`, `StageDragConfig`). `Scene…` in this binding is a Scene object's (`SceneWard`), a different thing.

What the first shapes got wrong, each seen in what they accepted or the errors they gave. The first two were found by the review, not by the probe's own lines:

- **A part that kept its literal's own type lost the check inside a key's value.** `transition: { type: "spring", stiffnes: 400 }` compiled in a `createPart`: the misspelt key was part of the type being inferred, so nothing called it extra. The lines written first misspelt only a part's own keys. It's what the owner's fourteenth answer was for: where exact types and the error at the part can't both be had, the error wins and a part's type carries the keys it uses.
- **A part typed by its keys alone, inferred as a union of them, lost an editor's completions:** with a part's keys taken from those written so far, there were none left to offer. The same answer names completions. The shape that keeps both is the one a ward's parts already had.
- **A Stage's `createWard` took no arguments, by its types,** and threw for having no Subject. It's given one thing at least.
- **A bare function passed as a part, where it had been an error.** A check of each key a part has finds nothing to check on a function, which has none. It's told apart first now, on both Environments: "a function isn't a config". The same gap let `createPart(fn)` be read as an empty config, until a function was inferred as itself and not by its keys.
- **A Stage's `createWard` took an accessor of its Subject first, by its types,** where its hooks read one as a part: a Stage tells a Subject from a part, and a function is neither to it. Its types take a Subject first, and an accessor as a part's `subject`.
- **Two overloads, the Subject first or a part's, told only the last one's error,** which blamed the Subject for a part's key. One signature now takes both: the first thing given is a Subject, or a part.
- **`C & Checked<C>` met a literal's error as `never`.** `pop: true` against the error's text is `true & "…"`, which is `never`, and the checker then called the whole config `never`: every key an error, none saying why. The check is a mapped type of its own now, with no intersection with the part.
- **A wrong value read badly through the check,** `type: "sprong"` reported as not being an accessor. Each known key is typed by its Environment's own type, so it reads as it did: `Type '"sprong"' is not assignable to type '"inertia" | "spring" | "tween"'. Did you mean '"spring"'?`

What an error reads as now. Written in the call, it's one line on the key:

```
Type 'true' is not assignable to type '"\"pop\" isn't a key a ward on a Stage takes"'.
```

Given as a constant, it's on that argument, and ends with the same line under the part's type and `Types of property 'pop' are incompatible`.

Where a part is written, a misspelt key reads the same way (`"animte" isn't a key a ward on the page takes`), without the checker's guess at the key meant, which it gave when a part was one plain type. A key misspelt inside a key's value is the checker's own error, as it was: `'stiffnes' does not exist in type …`. A function part whose own config has an error reads, in the command line's one line, as "a function isn't a config", the last overload's; an editor shows both overloads, the real one among them. It was as indirect before.

**An editor's completions, measured** (`.tmp/hooks-first/check-completions.ts`: TypeScript's own language service over the package's test project, at marked places in a file that's never written):

- **A part's keys are offered as before, and each Environment its own.** 45 on the page, in a `createWard` and in a `createPart`, first part or second, as the old signatures offered; 20 in a scene, with `dragPlane` and without `pop`, `layout`, `style`, `whileFocus` or `follow`. The page's 45 have no `dragPlane` and no `popBox`.
- **Inside a part, an editor offers what it always did:** a target's value names, `style`'s, a transition's three types, and a drag's axes, `x` and `y` on the page and `x`, `y` and `z` in a scene. Under the signatures as they were and as they are.
- **Corrected, 2026-11-25: the hooks did complete inside a part before this step.** This section first said they never had, and that the cause was one type by two names: a value typed `X | Accessor<X>`, by Solid's alias, offering nothing where the same written out (`X | (() => X)`) offers everything. That was the probe's doing, not TypeScript's. Its language-service host didn't follow links (no `realpath`), so `solid-js`'s own imports didn't resolve from where the package is linked, `Accessor` was `any` across the whole program, and every value typed through it offered nothing. On a host that follows links, as an editor's does, a part's type as it was before the split (33af723c) offers 556 names inside a target, 552 inside `style`, a transition's three types and a drag's two axes. The step's fix, a part's keys typed from `PerKeyApart`, changed nothing an editor shows, and is taken out: a part's keys are `WardConfig`'s own again, and every place offers the same. `PerKeyApart` is for the main entry's checked config (#306), which is another problem. Found while taking the probe to a list's rows, where a row's `row` read as `any` under it and as itself under both compilers.
- **What the first host didn't spoil, each run again on one that follows links:** the counts above, and that a `createPart` typed by its keys alone offers no keys (below).

**What it costs the checker** (`.tmp/hooks-first/measure-part-types.ts`: 300 wards, each of a `createPart` constant and a part written in the call, a program apiece, never written; the classic compiler's API, so these compare with each other and not with *Types*' table below):

| File | Instantiations over the imports alone |
| --- | --- |
| The signatures as they were | 0 |
| The page's now | 41,519 (138 a ward) |
| A Stage's now | 47,838 (159 a ward) |

The imports alone are 1,184,273. As the split was first committed the two were 37,969 and 44,700: the check a ward now shares with a list's rows has one more branch. Check time isn't claimed: over two sessions the imports alone took from 9.8 to 18.4 s, and three runs of one file spread wider than the files differ.

Not covered, each known:

- **A helper generic in its part no longer compiles:** `<P extends Part>(part: P) => createWard(part)`. The checker can't check a part's keys before it knows them. Taken as `Part`, one or many, a helper passes its parts on as before, and nothing in the storefront took one any other way. It's what exact parts cost.
- **A Stage's target still accepts the page's value names.** `animate: { width: 100 }` typechecks on a mesh (T8 has the line, to turn into an error when they're split). The keys are split; what a target may animate is the step after `ref`.
- **A row's part wasn't checked key by key in this step,** on either Environment: a constant with a foreign key beside shared ones passed (`pop` beside `exit` in a Stage's row, and `follow` beside `animate`, which then threw as the ward was made), and so did a function of its row. Done since: *Rows, checked as a ward's parts are*, below.
- **`makeWard`'s hooks take the page's whole part,** whatever Features it was given, as agreed; so does `createReorder`.
- **A scene's variant can still say `followers` inside it,** a variant's value being the page's. It goes with the value names.
- **An undeclared Subject reads as a part.** A scene's `createWard` given an object no Environment added to `StageSubjects` says its first key isn't one a ward on a Stage takes. True, and not the first thing to guess.

One test changed, the Stage hooks' own (`hooks-first.stage.test.tsx`), where the plan had said none would: its Subject is declared as an Environment declares one, since a Stage's hooks take a Subject by its type; and HS5's `follow` is an error in its types before its ward throws, so that line expects both. One was added there, HS6: a part of every key of Wardic's a Stage's part has, by its type, makes a ward that doesn't throw, and `whileFocus` and `whileInView`, which the type leaves out, each do. Read beside `stage-ward.tsx`'s own list, a Stage's part is that list's sixteen keys and the three the hooks read for it (`exit`, `show`, `enter`) with `subject`; HS6 is what keeps the two from drifting, the list being the main entry's and not exported.

**Reviewed** on two axes, against the repo's standards and against the fifteen answers, by two readers given the commit and no conclusions. What they found and this section now reflects: the lost check inside a key's value, the Stage's rows said to refuse what they take, `createWard()` on a Stage, an example above that was false (`backgroundColor` is no value name on the page either), `Scene…` for a Stage's types, two type parameters a letter apart, and three comments that said more than their code. They also asked whether "word" should stand for what the rest of the code calls a config's key: the owner chose "key", and the types (`WardicKeys`, `PageKeys`, `StageKeys`, `MadePart`, `NotAKey`) and the error's text follow. They also noted the completions fix riding in the same commit as the split. It fixed nothing, and is out: the correction under *An editor's completions*, above.

**Checked.** The types' own lines (T8 in `hooks-first-types.ts`), each seen to fail first: a part's type is the keys it has, pinned both ways; a misspelt key, and one misspelt inside a transition, a target and `followers`, in a `createPart`, a Stage's, and a ward's own call; a part of Wardic's keys fits both, whichever `createPart` wrote it, and so does one with none; `pop` on a Stage, four ways, with the error's text read off the hook's own type; `whileFocus`, `whileInView`, `follow` and `followers` on a Stage; a Stage's `createWard` given nothing; `dragPlane` on the page, and `drag` each way; a function part on a Stage, with what it's told; a bare function, and an accessor given a Stage first; a Stage's rows; an app's own hook passing parts on. An editor's completions, every place of the probe's, after each change of shape (on a host that didn't follow links, as it turned out; run again on one that does, with the same result for a part's keys and the opposite for what's inside one, as corrected above). The repo's whole typecheck: every package, its tests, the examples and the site. The storefront's 72 `createPart`s and 88 `createWard`s compile as they were written. The whole Solid 2 browser project, 768; the hydration project, 54; the server's, a Stage's and the node project, 1,893, with the one that was red before (EX6, the same ten errors).

#### Rows, checked as a ward's parts are

The owner's, once the review had left it open (2026-11-25). A list's parts were one plain type, so a constant with a key its ward doesn't take passed beside keys it does: `follow` beside `animate` in a Stage's row compiled, and threw as each row's ward was made.

```ts
const pops = createPart({ pop: true, exit: { opacity: 0 } })

scene.createWards(meshes, (row) => ({ subject: row.item }), pops) // error: "pop" isn't a key a ward on a Stage takes
scene.createWards(meshes, (row) => ({ subject: row.item, pop: true })) // the same, on the key
createWards(posts, (row) => ({ animte: { opacity: 1 }, custom: row.index() })) // error: "animte" isn't a key a ward on the page takes
```

- **Every hook that takes a row's parts checks them:** `createWards` on the page and on a Stage, a Stage's `createPresence`, and `createReorder`. A part is checked as a ward's is, and a function of the row by the part it gives (`FitRowPart`, `wards.ts`).
- **What's caught that wasn't.** A foreign key beside shared ones in a constant: `pop` beside `exit` and `follow` beside `animate` on a Stage, `dragPlane` beside `whileDrag` on the page. And a foreign or a misspelt key in what a function of the row gives, which was an error before only when the part had no key of a part's at all. Each was seen to compile under the signatures as they were, reproduced beside the new ones (`.tmp/hooks-first/read-types.ts`). Two lines were errors already and still are: a function part in a Stage's row, and a part that's no object.
- **What a ward takes where it is, is one type** (`PartsTaken`: `OnThePage`, `OnAStage`): a part's config there, whose ward it is in an error's text, and whether it carries a function part. The checks are written once over it (`GivenPart`, `FitPart`, `PartsGiven`, `RowPartsGiven`), where the page and a Stage each had a copy, and a third Environment's hooks would declare one interface.
- **`createWards` is one signature, where it was two overloads,** a list's and a `{ value }`'s. The checker told only the last overload's error, so a key a row's ward doesn't take read as the list not being a `{ value }`: what a Stage's `createWard` did in the step before. For one signature to keep a `key`'s item typed, `WardsValue<T>`'s `T` is the value when there is one (`value: Accessor<T | undefined | null | false>`). Its rows carry that; they carried `NonNullable` of the accessor's whole type, which kept `false`.
- **One shape failed first.** With the parts held to objects (`A extends ReadonlyArray<object>`), a row's function lost its `row`: the checker reads a function's parameter from the type it's given to before the part's own type is inferred, with the constraint in the part's place, and a checked object has no function in it. So the parts are unconstrained, a part not yet known is the plain `RowPart`, which has the function, and what's no object is refused by the check itself.
- **What an error reads as.** In what a function gives, one line on the key: `Type 'true' is not assignable to type '"\"pop\" isn't a key a ward on a Stage takes"'`. For a constant it's on that argument, and ends in the same line under `Types of property 'pop' are incompatible`, as a ward's does. Both compilers, the command line's and an editor's.
- **An editor's completions,** on a host that follows links: a row's part offers a part's keys, 45 on the page and 20 on a Stage, written in the call and in what a function of the row gives, as the first key or after one; and inside one, a target's value names, a transition's types and a Stage's three axes. A `{ value }`'s rows, a keyed list's, a Stage's presence and a reorder's rows the same. The signatures as they were offered the same: nothing lost, nothing gained.

Not covered:

- **A key misspelt inside a key's value, in what a function of the row gives.** `(row) => ({ transition: { type: "spring", stiffnes: 400 } })` compiles, as it did: the checker has no error for what's extra inside a returned literal. Written in the call or in a `createPart`, it's an error. T9 has the line.
- **What a target may animate is still the page's,** in a Stage's rows as in its wards.
- **A presence's value is typed as it was.** `createPresence`'s, the page's and a Stage's, still give `NonNullable` of the accessor's type, `false` kept, where a `{ value }` list's rows no longer do.

**What it costs the checker** (the same script and its caveats; 300 lists, each of a `createPart`, a function of the row and a part written in the call):

| File | Instantiations over the imports alone |
| --- | --- |
| A list as it was | 943 (3 a list) |
| The page's list now | 121,126 (404 a list) |
| A Stage's list now | 121,130 (404 a list) |

Some 400 a list of three parts, against 138 for a ward of two: a row's part goes through one more choice than a ward's, and a function's is inferred through what it gives. The 300 lists add a tenth to what the imports alone cost. Check time isn't claimed, for the reason above.

**Checked.** The types' own lines (T9 in `hooks-first-types.ts`): a Stage's list given `pop` in a constant, `follow` beside `animate`, and `pop` in what a function of the row gives, each seen to fail first, with the error's text read off the hook's own type; its presence the same two ways; the page's list given `dragPlane` in a constant, in what a function gives, and over one value; a reorder's rows, seen to fail first; a key misspelt in what a function gives, and the line that isn't caught; a list's parts as they were taken, its rows' items and a `{ value }`'s typed; an app's own hook passing a list's parts on as `RowPart`. The lines that turned at once with the shared check, each read under the signatures as they were. Both compilers over the package's tests, typescript-7 and the classic 6.0.3 an editor runs. An editor's completions, 21 places for rows beside the wards' own, four of them the signature as it was, on a host that follows links. The repo's whole typecheck, every package, its tests, the examples and the site: the storefront's lists compile as they were written, its six `{ value }` lists among them. The whole Solid 2 browser project, 768; the hydration project, 54; the server's, a Stage's and the node project, 1,893, with the one that was red before (EX6, the same ten errors).

#### `ref` in a part

The part API's third step, the owner's design from thirteen questions (2026-11-25 and 26), each answered yes. A part carries what it does to its ward's Subject beside moving it:

```ts
const closesOnEscape = (close: () => void) =>
  createPart({
    ref: (subject) => {
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return
        event.preventDefault()
        close()
      }
      subject.addEventListener("keydown", onKey)
      return () => subject.removeEventListener("keydown", onKey)
    },
  })

const panel = createWard({ show: open }, rise, closesOnEscape(close))
```

- **`ref: (subject) => void | undoing`,** one a part. Every part's runs, in the order the parts were given, and each one's undoing in the reverse. A `ref` written on the element itself still runs, and first: it has the element before it's in the page.
- **Handed its Subject and nothing else,** named `subject`, the owner's: "it's not going to be referred to as an 'element'". From here on the hooks say Subject for what a ward animates, and "element" only for what a Subject is on the page.
- **Once its Subject is on the page,** after the flush that put it there, where Solid's own `ref` has it unconnected and can undo nothing. So it can be measured and focused. A ward's `ref`s begin once the page has settled, which is where Solid has such work begin (`onSettled`).
- **Its life is the time its Subject is on show,** the ward's `mounted()`, not the element's identity. It's undone once a `show` ward's or a row's exit has landed, hidden where it is (`display: none`) or taken away alike, and not as it starts to leave; when the ward moves to another Subject, a presence's next value; and when the ward ends. Shown again, it runs again, on the same element or a new one. A leave it turns round from undoes nothing.
- **It isn't tracked and owns nothing.** A behaviour that needs its ward, a signal or an effect is a function part: its body is the setup, once for its ward, and its `ref` the half for each Subject. Solid 2's two-phase directive, with a part in its place.
- **Each Environment's own key, typed for its Subject:** an `HTMLElement` on the page, the Stage's Subject on a Stage, where it runs as the ward takes its Subject and follows one given as an accessor. A page's part with a `ref` is a type error on a Stage, its function taking an element, and a Stage's on the page.
- **Bare.** Nothing ships for listening, and no `ward.subject()` read: both belong to later steps. What a part's author is told instead is in the key's own comment (`PartRef`, `hooks/part.ts`): a listener added to its Subject hears a click, a key or a pointer's event before every handler in the page's markup, the Subject's own and those inside it, since Solid hears those from the root; so it takes an event with `preventDefault()`, which those handlers then see, never with `stopPropagation()`, which would keep the event from all of them, and leaves alone one that began in a child which should keep it. HR12 pins that order, for a key. It holds for the twenty-two events Solid delegates and no others: a handler for one it doesn't (`onScroll`, `onFocus`, `onPointerEnter`) is on its element from the start and hears it first there. This section first said "every handler", which the review corrected.
- **One memo and one effect a ward** (`hooks/refs.ts`), made only for a ward whose parts give a `ref`, the same for both Environments. The hooks read `ref` themselves, as they do `subject`: none wins, and the ward's own config never sees it.

What building it found, each from a test that failed:

- **A signal read as a `ref` runs is read once, and Solid reports it, as it reports one in a `ref` of its own.** A row's `ref` that read `row.item` had Solid report a reactive read that won't update (`STRICT_READ_UNTRACKED`). The hooks first called every `ref`, and its undoing, under `untrack`, saying for each part's author that the read was meant once. That kept a row's `ref` quiet, and kept as quiet a `ref` that means to follow a signal and never will: one of this step's own examples set a class from `ward.hovering()`, once, with nothing said. Solid reports the same read in a plain `ref`, run to see, so the hooks' `untrack` took away a warning a Solid developer has everywhere else. The owner chose to have a part's `ref` called as it is (2026-11-26). A value meant once is read outside it: a row's `item` in the row's function, which a list calls untracked already. One rough edge: the report says "in an effect callback", the hooks' own, where Solid's for its own `ref` says "in a ref callback" (HR21).
- **A signal written as the `ref` itself runs costs the ward's effect a second run,** and Solid says so (`EFFECT_RELAY_TEAR`). Written from a listener the `ref` adds, as a behaviour's is, it costs nothing. The key's comment says which.
- **The memo is needed, and the first tests didn't show it:** with it taken out, all ten still passed. A Stage's Subject given by an accessor that reads more than it gives is what does: asked again, it gives the same Subject, and without the memo the `ref` was undone and run again on it (HS8).
- **What runs a `ref` has to take none of Solid's hydration ids.** With an id of its own, the elements after the ward missed the server's on hydration (HR11, with the option taken out).
- **A Stage may be live outside a browser,** so the check for a server sits with the page's hooks, not with what runs the refs.
- **`ref`'s return is held to nothing or its undoing.** Solid's own idiom, `ref: (subject) => (el = subject)`, returns the element and is an error here: written `void (el = subject)` or in braces. An `async` one is an error too, a `ref` not being waited for.
- **A part's `ref` written through `createPart` is its Environment's by type,** as its `drag` is, so one that would run on any Subject (`(subject: object) => …`) still doesn't fit the other Environment. Written in each call, it does.

Already there, and met again: a `show` ward a `<Show>` takes away, shown a second time, reported the relay the presence tests allowed of a later value's element (`EFFECT_WRITES_OWN_SOURCE`, #414). The same ward with no `ref` among its parts reported it too. Fixed since, in the main ward, below.

**In the storefront,** one part where three examples each had the same seven lines (`lib/behaviours.ts`'s `closesOnEscape`, in `cart-drawer`, `quick-view` and `product-detail`). It listens on the window, as they did, so nothing they do has changed: it has no use for the Subject it's handed, only for how long that's on show. On a build, each closes on Escape, twice over, with no page error; and the window carries no Escape listener before one opens, one while it's open, and none once it has gone, where each example's own was on for as long as its page (`.tmp/hooks-first/check-escape.ts`). Its ward's element carries no attribute it didn't before, and the audit of all 46 routes finds no stray one.

**In tests alone,** as agreed: focus on arrival, each time it's shown (HR13), and a press outside, with a press inside left alone and nothing heard once it's hidden (HR14).

**Drag-to-reorder as a part: a spike** (`hooks-first-ref-reorder.browser.test.tsx`). A row from plain `createWards`, not `createReorder`'s, given one part, `reorderable(group)`, over the binding's own group. It passes on the terms set: a slow drag of one row past the next tells `onReorder` once, the page follows and the row stays under the pointer; and Space, an arrow and Space move one by the keys. What it took is the result:

- **Three reaches past what's public.**
  - The group's controller (`group.controller`, marked internal): the only way an item joins a group.
  - Its ward's lifecycle, for each drag sample inside the pointer's own dispatch. The public way reorders too, a drag sensor on its ward read in an effect; but the group applies a reorder with a `flush()`, which Solid refuses from an effect's callback and reports.
  - Its attributes, written by hand in `ref` (`tabindex`): not in a server's markup, and `props`' job.
- **Two things rebuilt from public pieces,** where the binding's item is handed the real one.
  - Its layout handle: its slot and how far it's drawn from it, read off the element, and a count of its measures from the `onLayoutMeasure` key. Enough for the group to order by.
  - Its keys: a listener in `ref`, and its own adapter to the controller's key event. Heard before the page's handlers, where the binding's item hears them after.
- **Not attempted:** the group's instructions for a screen reader, a keyboard lift turning the row's `whileDrag` on, keeping Enter and Space from a row's own press, and its drag's axis read at each gesture's start.
- **Found on the way, and not `ref`'s:** with the hooks' own Features, fetched as a config first asks, the same drag reordered and then left the row a slot from the pointer, three runs of three. With every Feature there as the row mounts, it's under the pointer to the pixel. Read in the ward's code and not isolated by a test of its own: a drag is given the layout projection only if `layout` is there as the drag is set up, and it's the projection that holds a dragged row where it was grabbed as its slot changes. The binding's item brings its Features with it.
- **So `ref` is the right way in for the Subject, and not enough for a reorder.** With `props` it would cover what the row writes and hears. What's left is what joins a ward to a group, which no part's key reaches: the controller, and the drag's samples as they come.

Not covered, each in the key's comment and pinned by a test:

- **A ward with no `show`, whose element a `<Show>` of the app's own takes away, isn't told.** Solid tells a `ref` nothing of a removal, so its undoing waits for the ward's next Subject or its end (HR16). Agreed in the design.
- **A ward made inside what a `<Presence>` takes away is undone as its exit starts,** not once it has landed: the boundary ends that ward then, as a framework ends a leaving child, with its element still on the page (HR18). The design's "not as it starts to leave" holds for a ward a hook shows, and not for the boundary's. Found by the review.
- **Under `<Presence wait>` the next page's `ref` ran before it was on the page.** The boundary builds the next child, its effects among it, while the last one leaves, and puts it on the page only then; nothing told a ward of that (HR19). The one case found where "once its Subject is on the page" didn't hold, which the design asked to have reported. Found by the review. Gone since the cheap `ref` (behaviour-runes, e9eba35c): the binding holds that page's mount for the boundary and runs its refs with it, and HR19 pins it on the page now (the owner's yes).
- **A Subject given to the page as an accessor is read once,** as a part's `subject` on the page always was; a Stage's is followed.
- **A function part on a Stage,** still refused: a Stage's behaviour that needs its ward waits for that step.

**Reviewed** on two axes, by two readers given the commit and the design as the owner confirmed it, with no conclusions of mine. Found and fixed:

- **A ward given its Subject and then taken by a presence was never undone.** A presence gives a ward a `mounted` of its own after the ward is made; one that already had its element read the first, and nothing that would have it read again. On the page a ward's `ref`s begin once the page has settled now, by when a presence made in the same component has taken the ward (HR17, which failed first). The first fix read `mounted` behind a signal written as the ward was taken: see *Read against Solid 2's rules*, below.
- **A `layoutId` twin's `ref` outlived its ward.** A leaving view ends the twins it holds while their elements stay, and what ran their `ref`s was made outside the twin's own root. It's made with the ward now (HR20, which failed first).
- **Three rules of four were written down:** the one that leaves a child's own event alone is in the comment now.
- **"Before every handler in the markup" was too much,** as above.
- **The spike's `ref` named its Subject `element`,** against the owner's own rule; and a name here (`refsOf`) was already the main entry's, for something else.
- **Two more limits, and a `ref` that ran early,** written above with their tests.

Left as they are, and the owner's to weigh:

- **Four tests allow a diagnostic they don't make on purpose,** the known relay of a ward's later element (#414): a `show` ward under a `<Show>`, shown twice, is a new case of it. Its cause is in the main entry's ward, which this step doesn't change.
- **The spike's rows are `makeWard`'s,** with every Feature given up front. With the hooks' own it reorders and leaves the row a slot away, as above.
- **One key touches several places:** two sets of key names, each Environment's type, and each Environment's hooks, with the server's check in only one of them.

**Read against Solid 2's rules,** at the owner's word (2026-11-26), every one in its own guide for agents (`.claude/skills/solid-2.0`), over the step's code, its tests and the storefront's part:

- **One breach, mine, taken out.** The signal that told a ward's `ref`s a presence had taken it was written in a component's body, where Solid 2 allows no write: it had been let through with `ownedWrite`. Nothing is written now. The `ref`s begin at the settle (`onSettled`, which is where Solid has work that needs an element on the page begin), and the `mounted` they read by then is the one the ward goes by.
- **A part's `ref` is called as Solid calls its own,** with no `untrack` said for its author, above.
- **Two tests read a prop in a component's body,** and two a signal in an assertion: each says `untrack` now.
- **What holds as written:** every effect is the two-function kind, its compute a memo, so the same Subject is no change; nothing writes in a memo or a compute; what runs a `ref` takes no hydration id; no name of Solid 1's is used; a flow's argument is read in JSX; a test applies a write (`flush()`) before it asserts.
- **One exception stood, and is fixed.** Solid says to fix a code at its cause and never to quiet one. Six of these tests allowed `EFFECT_WRITES_OWN_SOURCE`: every one that moves a single ward to a second element, with or without a `ref`. Run with nothing allowed, each reported it and nothing else, and both effects it named were the main entry's ward's (`ward.tsx`), which the probe had left as it was. The presence tests allowed the same, and the main entry's own for a kept ward's returning element (#414). At the owner's word the cause is fixed there, next, and none of the sixteen allows it now.
- **Not checked by a tool:** the repo's lint has no configuration for the storefront, so `lib/behaviours.ts` and the three examples were read, not linted. Their one part reads no signal and writes none.

**Checked.** Its types (T10 in `hooks-first-types.ts`), each line seen to fail before the key was there: `ref`'s type pinned both ways on each Environment; its Subject typed with no annotation in a constant, in the call, in what a row's function gives and in a function part; a page's `ref` on a Stage, in a ward and in a row, and a Stage's on the page; a number and a promise returned; the key misspelt. In a real browser (`hooks-first-ref.browser.test.tsx`, HR1 to HR21, the last seen to fail while the hooks still said `untrack`): handed its Subject once in the page, in the parts' order; undone in the reverse as its ward ends; a `show` ward hidden and shown again, turned round, and taken away by a `<Show>`; a presence's ward, a list's rows, a ward given its Subject; a `ref` on the element itself, after the spread and through `with`; a function part; the three behaviours, with the order of a part's listener and the markup's handlers; a ward of one part and a reorder's rows; and the five cases the review raised. On a Stage (HS7, HS8, both seen to fail first): its Subject, its exit, a row's, and one given as an accessor. On a server, no `ref` runs (HF11); hydrated, each is handed the server's own element, once (HR11). Most of the browser's first lines passed with the first thing written, so the code was changed four ways to see them fail: with no memo (HS8, once a line was added for it), with `mounted()` ignored (HR3, HR5, HR6), with the undoings in the parts' order (HR2), and with a hydration id (HR11). The spike, three runs of three. Both compilers over the package's tests, an editor's completions for `ref` as a key and for its Subject's own members, and the repo's whole typecheck. The storefront on a build, as above. The whole Solid 2 browser project, 790, run again after the read against Solid's rules; the hydration project, 55; the server's, a Stage's and the node project, 1,896, with the one that was red before (EX6, the same ten errors).

#### The fresh entry's relay, fixed in the main ward

At the owner's word (2026-11-26): the one place the probe changes the main entry's ward, for a fault that was the ward's own (`ward.tsx`, `element-style.ts`).

- **What Solid reported.** `effects "div.spread" → "ward.tsx:1736" → "div.spread" relay writes in a cycle`. The element's spread wrote the ward's `element` (its ref runs in the spread's effect); the mount effect ran again and wrote the style's trigger, the restart; and that fed back into the spread, which reads `style`. Three flushes for one element, on every ward moved to a second element.
- **Why it was a write.** One style serves every element a ward is spread on, and what it gives depends on whether the gate has committed, which is the last element's fact. A new element's spread reads `style` before its ref runs, so it read the last element's committed style. The ref then decided the element enters fresh, the mount effect began that, and it had to tell the style to run again.
- **The repair is the one Solid gives: derive it.** Whether an element enters fresh is a function of what's known as its style is first read: the last element given, whether that one is still on the page, and what a presence says. So the ward works it out there. A computation reading the ward's `style` for the first time is an element being made: Solid makes one for each element's props and runs the same one again after (checked with a throwaway test: the same owner at each run, another for the next element). An element that will enter fresh reads its Starting style then, from the config as it is. The mount effect still begins the entry, once the ref has given the element, and doesn't run that read again.
- **Every other read is told as it was.** What reads the style through `entering` is re-run by a trigger of its own, made at the first such read, so a ward that's only ever on one element has none. A restart to the Starting style those reads were given re-runs every read but them. So a style read through a memo of the app's own, one reader for every element, is told as before (LE14), and so is that memo with a second element reading the ward's style beside it (LE16). The restart re-runs the entry's own read too when its Starting style changed between the read and the mount (ES6), or when two were given different ones (ES9). An element taken for a fresh one that mounts as it was reads its style again (ES8). Solid 1's binding shares the style module and calls none of what's new.
- **A reader found the first version wrong.** It kept one mark for "the entry's style has been read" and skipped the restart's telling on it. A second reader, unanchored on mine, traced the case: the ward's own element styled through the app's memo, and a second element made with it reading the ward's style itself. The second was seen coming, the mark was set, and the memo was never told: the ward's element sat at its last style until its first commit, then jumped to `initial`. LE16 is that case, seen to fail before the two triggers.
- **One narrow difference stands.** A computation that reads the ward's style with no element to follow, on a ward whose last element is off the page or whose presence has said the next enters afresh, reads the Starting style where it read the committed one, until the next first commit or held key re-runs it. Nothing in the binding reads a ward's style that way: each of its elements reads it once, from one computation (the same reader's check). The fresh start is also worked out twice for each such entry, once at the read and once at the mount.
- **Not measured:** the bundle, which gains a `WeakSet` and a few lines for each ward's `style`. They run when an element's props run, never in a frame. The storefront's smoke test in its dev mode, which reads these diagnostics page by page, wasn't run: it needs a dev server beside the owner's.

**Checked.** With the allowance taken out of all sixteen tests that had it, each failed, naming those two effects: LE11, six of a part's `ref` (HR5, HR6, HR9, HR13, HR16, HR20) and nine of a presence's (HP1 to HP4, HP6, HP8 to HP10, HP17). All sixteen pass with nothing allowed. Four more on a ward (`late-elements.browser.test.tsx`): a spread element that replaces the last within one update carries on, as a wrapped one does (LE13); a style read through the app's memo still enters fresh (LE14); one spread through `.with` enters fresh under its own style (LE15); and the reviewer's case (LE16). Six on the style module itself (`v1/element-style.browser.test.tsx`, ES4 to ES9), for the rules a rendered ward can't reach. The fix was broken on purpose to see them fail: every first read taken for a fresh entry (LE11, LE13, LE15); that, with the correction for one that isn't taken out as well (LE13, on the element's own style); a restart that tells no one (LE14); one that skips the other readers (ES5, ES7, LE16); one that never re-runs the entry's own read (ES6, ES9); and two reads given different Starting styles not told apart (ES9). The assertions on the page pass with or without the fix in LE11, LE15 and the hooks' fifteen: what fails them is the diagnostics gate, with nothing allowed. Both compilers over the package's tests, lint over the changed files, and the repo's whole typecheck. The Solid 2 browser project, 794; Solid 1's, 1,300; the two hydration projects, 55 and 189; the layout lab on both bindings; and the two servers', a Stage's and the node project, 2,111, with the one that was red before (EX6, the same ten errors, all in the hooks' files).

#### The hooks' own examples, checked as the hooks'

- **EX6 was red for the whole probe,** ten errors in three of the hooks' files. The test that typechecks every example in the Solid 2 source's doc comments takes a name an example doesn't import from whichever entry exports it, the main entry first; and the main entry has a `createWard`, a `createPresence` and a `Presence` of its own, `Presence` a type there and the other two with other arguments.
- **An example in the hooks' files now takes a name from the hooks' entry first** (`site/test/solid-examples.test.ts`), by its file, since the entry isn't in the package's `exports`. EX9 pins it: three lines that are right as the hooks' pass, the same three read as the main entry's fail, and a misspelt key of a part's fails by its name.
- **Four examples were wrong once they were read as the hooks'.** One had a `return` outside a function. Three read a property of `row.item` on a list the example never typed (`props.posts`, `items`): the test declares such a name `any`, and the hooks give the rows of an untyped list an `item` of `unknown`, under both compilers, where `<For>` gives `any`. Each example shows a typed list now. Whether an untyped list's rows should read `any` is open.

#### The rest of the hooks, read against Solid 2's rules

At the owner's word (2026-11-26): every rule in Solid's guide for agents, over the hooks' other files, as the `ref` step's were read.

- **No signal in the hooks is made with `ownedWrite` now.** Five were (two in `ward.ts`, two in `wards.ts`, one in `auto.ts`). With the option taken off all five, every test of the hooks passes, in a browser, hydrated, on a Stage and on a server. By reading, each is written from an effect's callback, a frame or a handover's end after one, the settle, or a microtask: never in a component's body, a memo or an effect's compute. The option was Solid's protection switched off for nothing; with it gone, a later change that writes one of them where Solid refuses is told so.
- **One breach, with a fault a visitor could meet.** `focusing()` watched its element from an effect whose compute read the ward's services whole. An effect runs again whenever what it reads does, the same answer or not, and a ward's services change as each of its Features arrives: the watch was ended and begun again, and a new watch starts at `false`. A button holding the focus read as not focused once `hover` landed, until it was blurred and focused again (HD9, seen to fail first). Its gesture is read through a memo now.
- **And what that uncovered.** With the memo in, a function part's `focusing()` stopped working whenever `focus` had already arrived (HD8, in a run of the whole file). Its effect looked its element up once, as the read was made, before the part's ward was joined to the finished one, and had found the right element only because that same unneeded run came a microtask later. It begins at the settle now, as a part's `ref` does, by when the join is made.
- **What holds as written:** every effect is the two-function kind, and reads a memo or guards its own callback; nothing writes in a memo, a compute or a body; no name of Solid 1's is used; `<Presence>` reads its props in its markup; `ready`'s promise is made where it's asked for and only read in its memo, as hydration needs.
- **Within the rules' letter, and worth a second look.** Three writes are asked for by a computation and made a microtask later, where Solid's diagnostics can't follow them: a ward's Features growing as a listener is added (`auto.ts`), a list's row letting go of what it held (`wards.ts`), and a presence bringing the same value back on a new element, a flush on (`wards.ts`). Each has its reason beside it. The list's and the presence's memos also keep plain state as they run: which rows are kept, whether a value has been away. Making either pure is a redesign of how a row or a value comes back, not a cleanup, and neither is changed here.
- **Not Solid's, the repo's own:** its Effect-first lint has 35 errors in the hooks' files (`for` loops, ternaries, `?.`, `??`), each there before this step, and none in a line this step wrote.

**Checked.** The hooks' tests with no `ownedWrite` anywhere: 70 in a browser, one hydrated, 21 on a Stage and a server. HD9 seen to fail before the memo, and HD8 with the memo and no settle, in three runs of its whole file; all nine of that file pass three times over now, and HD8 alone. EX6 seen at ten errors, at four once the hooks' names were the hooks', and at none; EX9 beside it. Both compilers over the package's tests, the storefront's, and the repo's whole typecheck. The Solid 2 browser project, 795; Solid 1's, 1,300; the two hydration projects, 55 and 189; the layout lab on both bindings; and the two servers', a Stage's and the node project, 2,113, with none red: the first whole run of the branch that is.

#### A part is a rune

The owner's rename (2026-11-26), asked for in the grill on value names: "createPart" was right as a description and flat as a name beside `createWard`. A ward is made of runes, and the function is `createRune`.

- **The word goes everywhere, with no alias:** `createRune` and a function rune; the types (`Rune`, `RowRune`, `StageRune`, `RuneRef`, `RuneConfig`, `RunesGiven` and the rest); `hooks/rune.ts`; doc comments, tests, the storefront, the shared example texts that describe the hooks, and the size bench (`h2-runes`).
- **Where "part" stays:** ordinary English ("the ward it's part of", "part way"), a component library's own parts (`Dialog.Content`), and what this note wrote before the rename.
- **Svelte 5 calls its reactivity primitives runes.** Weighed by the owner and by me, and taken: in a config object for motion, in a Solid library, nobody reads one for the other. The discussion's draft asks its readers.
- **Its own step and commit, before the value names,** so every type and test after it was written once. Nothing but names changed: the suites' totals are what they were (795, 1,300, 55, 189, 2,113).

#### A target's values, by Environment

The step after `ref`: a rune's keys were split in its types, Wardic's from each Environment's, and what a target names inside one of them was still an element's on both. On a Stage the hooks took `width` and refused `roughness`.

**The design,** settled in a grill (2026-11-26, twenty-four answers, each the owner's yes):

- **On a Stage, a target names what that Stage's Environment animates.** The page's CSS names are errors there, and three.js's are values.
- **A ward that has its Subject is checked by that Subject's own.** A light can't name `roughness`. One that may be either of several kinds takes what every kind takes. One whose type doesn't say what it is (a loaded model's node, a bare `Object3D`) takes any of its Environment's, and three's own error covers it as it runs. One no Environment says anything of takes any name.
- **A rune written alone may name what any declared Stage's Subject takes,** and is checked again by the ward it's given to. Each `createRune` is its own Environment's, with no third for both: a rune for both names what both animate (`x`, `y`, `z`, `rotateX` and its two fellows, `scale`, `scaleX`, `scaleY`, `opacity`), and what a value means stays its author's to know. A page's `y` is in pixels and a scene's in its own units.
- **Each value is typed,** and the rule is one wherever a value is named: `initial`, `animate`, `exit`, the gestures, each variant and what a function there gives, a Transition end, and a transition's entry for one value.
- **A wrong name's error mirrors a wrong key's:** `"border-radius" isn't a value a ward on a Stage animates`, `"roughness" isn't a value this Subject animates`. A wrong value's type is the checker's own.
- **An Environment's package says what its Subjects take,** by declaration merging, as it says what they are: one new declaration, `StageTargetValues<S>`, in `@wardic/solid`'s Stage types, filled by `@wardic/three/solid` alone, whose `StageValues` gains each name's type.
- **Unchanged:** the page's own names, with no split by element; `style`, which stays the page's key; the main entry's `ward(subject, config)`; a Stage's Batches and `stage.animate`; and everything that runs.

**Built, in the types only.**

- **A place says its values.** What a ward takes where it is (`RunesTaken`, `rune.ts`) gained the values its Subject does, beside its keys. The page's are core's own map; a Stage's are what the Environments declare of the Subject (`SubjectValues<S>`, `hooks/stage.ts`), every Stage's where no Subject is known.
- **A rune's check goes one level down.** A key that names values is read into: each name in a target, a variant, a Transition end and a transition's entries is one the ward animates, or the error's text where its value was. Through a function into what it gives, so an accessor's target and a dynamic variant's are checked too.
- **A rune kept in a constant keeps what its targets were written as.** It held each key as a rune types it, which forgot the names: a page-made `lifts` given to a Stage was the page's whole target type, strings for `x` among it, and fitted nothing. Its other keys are typed as before.
- **A Stage's ward takes its Subject as a type of its own,** apart from the runes after it (`StageWardOf`): what an editor needs to know the Subject while a rune is still being written.
- **three.js says what each Subject takes** (`SceneTargetValues<S>`, `solid.ts`): its number keys a number, its colours a colour, by three's own types as its `animate` reads them. A bare `Object3D`, a bare `Material`, and a mesh whose material isn't typed take any of three's.
- **One export on the main entry,** `StageTargetValues`, with its line on the docs' Stage page: the test that every export has a page wants one. The main entry's own ward doesn't read it.

**What building it found.**

- **The checker already knows what a rune was written as.** A `createRune`'s own type is inferred whole, each target's names and what an accessor gives among it, though nothing in the signature asked for more than its keys. So there was nothing to add to learn the names, only to keep them.
- **Laid over every rune, the check cost four times the time.** The first version wrote each key that names values out again, checked, and joined it to the key's own type: 300 page wards went from about 2.5 s to check to about 11 s, a list's from about 3 s to 19 s. Now a target whose names all fit asks nothing more than the key's own type, and only a wrong name has the key written out with the error in it. Measured on this machine, which isn't quiet, three runs each, over what the imports alone cost:

  | 300 of | before | checked, every key | checked, a wrong name only | after the review's fixes |
  | --- | --- | --- | --- | --- |
  | a page's ward | 41,519 instantiations, 2.4 to 2.8 s | 195,463, 10.9 s (one run) | 155,243, 1.5 s | 181,667, 1.3 to 2.3 s |
  | a Stage's ward | 47,838, 1.6 to 2.8 s | 253,371, 2.5 s (one run) | 217,990, 1.2 to 1.4 s | 249,416, 1.3 to 2.3 s |
  | a page's list | 121,126, 2.3 to 3.2 s | 378,189, 18.8 s (one run) | 315,795, 2.8 to 3.6 s | 358,399, 4.3 to 6.4 s |
  | a Stage's list | 121,130, 2.9 to 3.0 s | 495,121, 13.6 s (one run) | 438,440, 1.5 to 2.8 s | 486,360, 4.0 to 4.5 s |

  With a wrong name only written out, the time came back within what this machine's runs differ by. The review's fixes added 11 to 17% to the instantiations, which are three to five times what they were before the step. The last column's times aren't to be trusted: a lint run and two typechecks of mine ran beside that measurement, and the run made again with nothing beside it was stopped when the machine ran short of memory. So whether a list's time is up by half, as that column reads, isn't known. A quiet run belongs with the timing run this note has yet to make.
- **An editor needed the Subject as a type of its own.** With a Stage's ward given its Subject and its runes as one list, errors were each Subject's own and completions weren't: a lamp was offered a weight's value, the list not being known until the rune being written was. With what's given first a type parameter apart, both hold. In what a function of a row gives, an editor still offers every Stage's values, the row's Subject being in the same thing it's completing; a name the row's Subject hasn't is an error there all the same.
- **A value named as one of a transition's own keys has no entry in a transition.** A spring has a `mass` and an inertia a `power`, which a three.js light has too: `transition: { power: { duration: 1 } }` reads as the inertia's. True of the main entry as well; found by naming the test's made-up value `mass`.
- **A limit of the rows' check went with it.** A transition misspelt inside what a function of the row gives wasn't caught: the checker has no error for what's extra in a transition a function gives back. Checked by name now, it is.
- **`width` is three's too,** a `RectAreaLight`'s: a bare `Object3D` takes it, and a mesh doesn't.
- **A misspelt value on the page reads in the hooks' words now** (`"opactiy" isn't a value a ward on the page animates`), where it read as the checker's own "may only specify known properties".
- **A target kept in a constant is held to its names on the page too.** The checker's own rule for a name that's extra looks only at an object written in place; the hooks' check reads a rune's names wherever it was written. So a rune a Stage's `createRune` wrote, given to a page's ward, is refused for `brightness` there, as the design's second answer asks.

**What the review found.** The step read on two axes, apart, by two reviewers that changed nothing: the settled design's twenty-four answers, and the repo's standards with a baseline of code smells. Each claim was checked in the code before it was acted on.

- **A rune typed as wide as a Stage's own was refused by a ward that has its Subject.** With no literal behind it, it names nothing to look up, and the check wrote it out against the Subject's names all the same. It fits by its types now, as the page's does.
- **A light's `power` broke an inertia's.** A value named as one of a transition's own keys was typed as that value's entry, so `transition: { type: "inertia", power: 0.8 }` on a light was an error. A transition's own keys keep their own types, and only the other names are entries.
- **A rune kept in a constant lost its `subject`'s kind,** so a ward given `{ subject: lamp, … }` from a constant was checked by every Stage's names, not a lamp's. It keeps it.
- **A Subject that may be either of two kinds took either kind's type for a name both have.** A `tint` that's a string or a number on one and a number on the other took a string. It takes what both take.
- **A Subject that takes any name couldn't give a transition an entry for one** (a `ShaderMaterial`'s uniform): there, a transition's keys are its own and any other name's entry. One of its own misspelt reads as a value's entry, which a number isn't, so it's still an error.
- **`followers` in a variant got through on a Stage from a constant.** It's refused wherever the Stage's rune has no `followers`.
- **Most of the lines that must fail would have failed with no check at all,** by the config's own types. Nine don't: with the check stubbed out, exactly those nine stop failing, one for each kind of place the check alone reaches (a constant, what an accessor gives, what a dynamic variant gives, a page-made rune on a Stage, a Stage-made one on the page, a transition's entry, a row's transition, a Subject that takes any name, `followers`).
- **On standards, nothing hard:** three names said more of how than what and were changed (`SubjectValues`, `OrKeyframes`, `everyName`), a type that restated `RunesGiven` was dropped, the docs' line no longer names this probe, and `@wardic/three`'s test reads the hooks by a `paths` entry beside the one it reads the package by.

**What it leaves.**

- **The two entries disagree on a Stage.** `ward(mesh, { animate: { width: 100 } })` from the main entry typechecks, and the same through the hooks is an error, until the main entry follows.
- **Two checks of one idea.** The main entry checks a transition's entries against the keys each drives (`ward-keys.ts`), and the hooks have their own beside it, by name. Core's config types aren't generic over a map of values, so a Stage's target and rune are built again in `hooks/stage.ts` (`StageTarget<V>`, `StageRuneWith<V>`) over core's pieces. Both want settling when the main entry follows.
- **An Environment says its names twice,** every Subject's at once (`StageValues`) and by Subject (`StageTargetValues<S>`). three.js derives both from one type; nothing makes another Environment's two agree.
- **A Subject given first and again in a rune:** `createWard(lamp, { subject: weight, … })` is checked by the lamp, and the ward that runs has the weight, the last given winning as every key's does.
- **"Any of three's values" is its sixteen kinds',** the list a scene's ward takes keys by (#934): a bare `Object3D` can't name a value only a class outside them has.
- **A rune typed wide isn't read for its names:** one passed on as a `Rune`, with no literal behind it, fits by its types alone.
- **A rune's `ref` on a Stage is still handed any Stage's Subject by its type,** not its ward's own.
- **No storefront scene is on the hooks:** each uses the main entry's `ward`, and where a scene imports the hooks from isn't settled. A ward's `read` on a Stage, and a Live value's way to a Subject there, are steps of their own.
- **`@wardic/three`'s type test reads the hooks through `@wardic/solid`'s built declarations,** as that package's tests read the rest of it: it's current after a build, which the repo's typecheck runs first.

**Checked.** T11 in `hooks-first-types.ts`, on a made-up Environment declared there as a package would (a bare base type, two kinds over it, a Subject no one says anything of): each rule above as a line that passes or one that must fail, the three errors' texts read off the hooks' own types, and sixteen of the failing lines' own messages read once from the compiler, each the one its rule gives. With real three.js types in `@wardic/three`'s `types.test.ts`: a mesh, a camera, a light, a group, a material, a bare `Object3D`, a mesh with no material typed, a rune written alone, one the page's `createRune` wrote, a transition's entry and a list's rows. Both compilers over both packages' tests, and TypeScript's own language service asked for each test file on its own, as an editor asks: no error in either that the compilers don't give. An editor's completions at twelve new places (`check-completions.ts`): a lamp's target, a weight's gesture, a bare prop, a rune written alone, a variant, a transition, a row, a Subject given as a rune's, after a name already written, a Transition end, the page's target, and what an accessor gives. After the review's fixes, all of it again: both compilers over both packages' tests, the storefront's and the repo's whole typecheck; the language service on both; the completions, all 91 places; and the check stubbed out and put back, for the nine lines that depend on it. Nothing that runs changed: the hooks' diff is types, one return type and two casts, and the lint's findings on each changed file are what they were (the hooks' known Effect-first ones, 14 and 12). The suites, each on its own: the Solid 2 browser project, 795; Solid 1's, 1,300; the two hydration projects, 55 and 189; the layout lab on both bindings; and the two servers', a Stage's and the node project, the site's checks among it, 2,113. None red.

#### `props` in a rune

The step after the value names: what a rune sets on its Subject beside moving it. A rune could run a `ref` on its Subject and couldn't give it an attribute, so the three dialogs each wrote `role="dialog" aria-modal="true"` by hand beside the rune that closed them, and the reorder spike wrote its `tabindex` in a `ref`, where a server's markup never had it.

```ts
const dialog = createRune({ props: { role: "dialog", "aria-modal": "true" } })
const marksState = createRune((ward) => ({ props: { "data-hovering": ward.hovering } }))
const drawer = createWard({ show: open }, slides, dialog, marksState)
```

**The design,** settled in a grill (2026-11-26, nineteen questions, each the owner's answer):

- **`props` is a nested key on a rune, the page's own,** taken wherever a rune is: a ward's, a function rune's config, a row's function, a presence's. A Stage has none in this step: the key's own error there.
- **An element's global attributes, typed as Solid's own JSX types them:** `role`, `tabindex`, `id`, every known `aria-*`, any `data-*`. Not a handler, a `class`, `ref`, `style`, content, or an attribute only some elements have. A name Solid's types don't know is an error; a new attribute is declared once, where an app's markup learns it.
- **Each value is a value or an accessor;** `false` and `undefined` leave the attribute off. `props` itself is a plain object, so what a ward sets is known as it's made.
- **Through the ward's spread:** in a server's markup, hydrated, and a component's props. A ward given its Subject writes them itself, follows them, and puts back what was there as it lets go. On the element for as long as it's rendered, leaving included.
- **Across runes a later one wins, and ARIA's six lists of ids join.** Beside the element's own attributes, Solid's rule: position decides. `ward.with({ ref, style })` carries them through.
- **On a Reorder row,** a rune's `tabindex` is in the binding's default's place, and its `aria-describedby` joins the group's instructions.
- **Four errors, checked by name wherever a prop is written:** a handler, a rune's own key and a class are each told the way out; anything else reads `"tabindx" isn't a prop a ward on the page sets`.
- **Hooks only,** with nothing ready-made. The owner asked what the check by name costs before agreeing to it, and whether unknown names should pass, and took "checked": measured below.

**Built.**

- **Its type and its check** (`RuneProps`, `CheckedProps`, `NotAProp`, in `rune.ts`). A rune's `props` is read by name as a target's values are: where every name fits, nothing more is asked, and a wrong one has `props` written out with the error where its value was.
- **A function rune's config is checked by name too.** `createRune(fn)` took what the function gives as a rune's plain type, and the checker has no error for a name that's extra in what a function gives back: a misspelt prop there passed, and so did a misspelt value's name in a target, which the last step missed. Its signature infers what the function gives and checks it as a config written in place.
- **`hooks/props.ts`:** each name one getter over the runes that give it, the last rune's or the ids joined, added to the ward's spread and to the ward. Its `with`, wrapped. And a ward given its Subject has them written by the hooks themselves, what the element had before put back as the ward's owner ends.
- **A Reorder row's two** go to its item's own config, which the binding already reads them from (`reorder.ts`).
- **A Stage's hooks throw for `props`,** as they do for `follow`, beside its types' error.
- **One word in the main entry, at the owner's word:** a server ward's `with` is configurable (`ward.tsx`), so the hooks can wrap it there as they do in a browser. See what building it found.
- **In the storefront** (`lib/behaviours.ts`): `dialog`, the two attributes; and `modal(close)`, `dialog` and `closesOnEscape` in one rune. `cart-drawer`'s drawer and `product-detail`'s card take `modal(close)`; `quick-view`'s panel takes `dialog`, its view keeping `closesOnEscape`.

**What building it found.**

- **A ward's spread is one object, made at its first spread and kept** (#495), and Solid calls the ward for it wherever it's spread: on an element, and through `merge`. So the hooks add a rune's names to that object, and nothing of the main entry's is called. Its own way in (`withSpreadProps`) holds one set of names a ward, and a Reorder row's is the binding's already.
- **A component handed a ward reads the ward, not its spread.** `<Part {...ward} />` gives the component the ward itself as its props, so a name only on the spread was `undefined` to it (HT9, which failed first). Each name is on the ward too, as its `style` and its Starting attributes are. No attribute's name is one of a ward's own members: T12 pins that in the types.
- **Through `ward.with()` on a server, a rune's props couldn't be carried from the hooks,** and it mattered more than a late attribute: Solid takes a server's attributes as they are when it hydrates, so one missing from the markup stayed missing (HT13's last line, which failed on it). A browser's `with` is a member every ward shares, which the hooks put their own over; a server's was a key of its own that couldn't be replaced. Put to the owner with what it would take, who chose the one-word change over a recorded limit.
- **Where the binding sets a name itself, it keeps it.** A ward that drags is `draggable="false"`, which its drag needs, and a rune's `draggable` there is left out with nothing said. Both of a ward's own keys are fixed, so adding one of the same name threw (seen with the check taken out).
- **An accessor given as `props` fitted its type.** Every key of `props` is optional, and a function has none of them to get wrong. It's told apart first.
- **Solid types an `aria-` state as its words:** `aria-expanded` is `"true"` or `"false"`, in a rune as in the markup, and a boolean accessor is an error. The storefront's buttons already write `String(open())`.
- **A hand-built attribute declared on `@solidjs/web`'s JSX namespace is read by `props`,** under both compilers (T12's `commandfor`): the design's way in for a name Solid doesn't know holds.
- **`modal(close)` fits two dialogs of the three.** A rune's `ref` is undone as its own ward leaves, so one rune can hold both halves only where the dialog's ward ends as the dialog goes. In `cart-drawer` it does: one ward is the dialog's and is what comes and goes. In `product-detail` the dialog is the view's card, a `layoutId` twin, which the leaving view ends as it starts to go (HR20): `twins(piece, ...card)` gives the view's card `modal(close)`, and the grid's card, made by the same hook, is given nothing. In `quick-view` the dialog's ward is a follower of the view's with no end of its own, under a `<Show>`, which isn't told when its element goes (HR16): Escape stays on the view's ward, and its panel takes `dialog` alone. The design said all three would take `modal(close)`; the review found the second, which this note first said couldn't.
- **What the check by name costs, measured twice.** Before it was agreed, in a stand-in for the hooks' signatures (`.tmp/hooks-first/measure-props-types.ts`, 300 runes of four attributes): 16 instantiations a rune by the checker's own rule, 43 by name, and no difference in time outside this machine's noise. What the check by name buys, seen there: a misspelling in a `props` kept in a constant and in what a function gives, both of which the checker's own rule passes, at the cost of its "Did you mean 'tabindex'?". Then on the hooks themselves, 100 wards, two runs, instantiations over the imports alone:

  | 100 of | before | after, no `props` | after, with `props` |
  | --- | --- | --- | --- |
  | a page's ward | 60,663 | 60,664 | 68,808 |
  | a Stage's ward | 84,212 | 84,212 | n/a |
  | a page's list | 119,595 | 119,696 | 127,914 |
  | a Stage's list | 162,956 | 163,056 | n/a |

  A ward with no `props` costs what it did. One whose rune has four attributes costs 81 more, about an eighth of a page's ward; a row whose function gives three, 82. The imports alone went from 1,198,058 to 1,199,412. Times spread from 0.3 to 2.4 s over the imports within one shape's two runs, so none is claimed. At 100 wards, not 300: the last step's 300 ran this machine short of memory.

**What the review found.** The step read on two axes, apart, by two reviewers that changed nothing: the nineteen answers, and the repo's standards with a baseline of code smells. Each claim was checked in the code, or by a test that failed, before it was acted on.

- **A ward given its Subject on a hydrated page never got its runes' props.** They were put on it by Solid's own spread, which writes no attribute on a connected element while the page hydrates, taking a server's markup as it is; and a ward given its Subject puts nothing in that markup. The hooks write them themselves now (`settingOn`), and Solid's spread of such a ward is told to leave those names (HT14, which failed first).
- **Through `with`, a Reorder row had a rune's `aria-describedby` without the group's instructions.** The binding's `with` leaves a row's two keyboard attributes out, and the hooks then added their own getters for them. The names the binding sets itself are left to it everywhere now, `with` among it (HT10's last lines, which failed first). That a Reorder row's `with` drops its `tabindex` and its instructions is the main entry's, with or without a rune, and not this step's to change.
- **`product-detail` could take `modal(close)`,** as above: this note's reason against it was wrong.
- **A later rune's `false` against its `undefined`** wasn't tested: `undefined` says nothing of a name, as it does for every key of a rune's, and `false` takes the earlier rune's off. HT3 pins both. The owner's to change if a later `undefined` should clear.
- **The error's text was pinned for a ward's call alone.** It's read off the hook's type for a `props` in a constant and for what a row's function gives too.
- **On standards:** the new module's branches that pick a value are matches, by the Effect-first rule the hooks' older files don't all keep; `props` was listed among the keys a function is the value of, and never read as one; a comment said a ward given its Subject "has no spread", where the hooks spread it themselves; the names a ward carries went by three words in three files, and are `PropKeys` in each; the test's pointer helpers were a copy of another file's, and are one; and a list this step added to `reorder.ts` goes by the binding's name for the same list, which it doesn't export.

**What it leaves.**

- **The hooks add to an object the main entry made.** What a ward's call returns is the main entry's own, and its being one object, kept, is #495's and nothing a type says. The main entry following would have its own way in take a second set of names.
- **A rune can't change `draggable` on a ward that drags,** and isn't told: the one name found that the binding keeps with no config of its own for it. Not asked for in the design, which gave the binding its way for a Reorder row's two alone: the owner's to weigh against a ward whose drag a rune could break.
- **Three things the design didn't ask for, each small:** a Stage's hooks throw for `props` where the design asked for its types' error alone; a fifth error's text, for `props` given as an accessor; and a function rune's whole config checked by name, its targets' values among it, which a function rune written loosely before may now fail.
- **What a given Subject had is read as its ward takes it.** Changed since by whoever renders it, it's the older value that's put back as the ward lets go.
- **`class`, a handler, and an attribute only some elements have** are errors, each as designed. The four `aria-expanded` buttons keep theirs in the markup, where their click is written: a rune that took both would hear the click in its `ref`.
- **A misspelt `data-` name can't be caught:** it's the one open namespace.
- **A ward given its Subject by an accessor reads it once,** as it always has on the page: its props are set on that element and put back as the ward's owner ends.
- **The storefront's dialogs aren't in a server's markup,** being opened by a click: a server's half is the hooks' own tests'. And what checks the storefront is a script run by hand against a build (`.tmp/hooks-first/check-dialog-attributes.ts`, which fails on a dialog without its three attributes), as the Escape check is: nothing committed asserts it.

**Checked.** Its types (T12 in `hooks-first-types.ts`), each line seen to fail before the key was there: what `props` takes, a value and an accessor, a function rune's reads, the four errors with each text read off the hook's own type, a wrong value's type, `props` as an accessor, a constant's and a row's function with their texts, a ward's call, a function rune's, a Reorder's, a Stage's three ways with its text, a declared attribute, and no member of a ward's being an attribute's name. In a real browser (`hooks-first-props.browser.test.tsx`, HT1 to HT12 and HT15): as rendered; a value following its signal; several runes joined, a later one's `undefined` and its `false`; the element's own before and after the spread; through `with`; a function rune reading its ward's hover, with a real pointer; rows and a presence; a ward given its Subject, set, followed and put back; a component; a Reorder row, and through its `with`; as it leaves and hidden; the binding's own name kept; and a `layoutId` twin's ward. Most passed as they were first run, so the code was changed seven ways to see them fail, each the tests it should: the ids not joined (HT3), the binding's names not kept (HT10, HT12), nothing put back (HT8), `with` not wrapped (HT5), values read once (HT2, HT3, HT5 to HT8), a Reorder row's config not handed its two (HT10), and nothing carried on a server (HF12, HF13). HT1 and HT9 failed as written. On a server (HF12, HF13 in `hooks-first-auto.ssr.test.tsx`): in the markup, an accessor read there, a read that's false there, ids joined, a row's own, and through `with`. Hydrated (HT13, HT14): on the server's own element, followed from there, the elements after it claiming theirs, through `with`, and a ward given its Subject. HT13's last line, HT14 and HT10's lines for `with` each failed before what they're for was built. A Stage (HS5). The reorder spike with its `tabindex` a prop, three runs. An editor's completions at six new places, 97 in all: the names inside `props` in a rune, a ward's call, a row's function and a function rune's config, a role's values and an `aria-` state's two. Both compilers over both packages' tests, the language service on both, and the repo's whole typecheck. No new lint finding in any file changed, the new module with none. The storefront on a build: the three dialogs' attributes read while each is open, the same before and after (`check-dialog-attributes.ts`); each still closes on Escape and listens only while it's on show; and the audit of 46 routes finds no stray attribute. The suites, each on its own, after the review's fixes: the Solid 2 browser project, 808; Solid 1's, 1,300; the two hydration projects, 57 and 189; the layout lab on both bindings; and the two servers', a Stage's and the node project, 2,115. None red, and no test of this step's allows a diagnostic.

#### What a function rune's ward reads

The step after `props`. A function rune was handed a ward with its gestures and its motion to read, and not whether it was shown: `mounted`, `shown` and `exiting` were the finished ward's alone, and its exits and `ready` weren't in the type of the one a rune was handed. So a rune couldn't take an attribute off as its Subject left, or act once it had gone.

```ts
const inertAsItLeaves = createRune((ward) => ({ props: { inert: ward.exiting } }))
```

**The design,** settled in a grill (2026-11-26, eight questions, each the owner's answer):

- **A function rune is handed its ward, by its type too:** the finished ward's own type. `mounted`, `shown`, `exiting`, its exits and `ready`, beside the six reads.
- **The three reads are right wherever they're read,** an effect or a memo made in the rune's own body included; and the same for the ward `createWard` hands out, read before a presence takes it.
- **Right from the first read where the ward's `show` is known,** and corrected once the page has settled where a presence, or a `show`, arrives after the read was made.
- **A bare read in the body is Solid's to report,** as a `ref`'s is.
- **No `ward.subject()`:** the Subject stays a `ref`'s. The owner sees a use for a Subject that's followed, and none yet.
- **A Stage is left as it is,** and what a Stage's wards are in the hooks is the owner's to discuss before more of a Stage's is built (*What's next*). A Reorder's rows are left as they are too.
- **No `on` key.** A grill on one was begun and stopped at its first round: a rune's events are its `ref`'s.

**What was true before, found with two throwaway tests:**

- **A function rune's ward already heard its exits and `ready`,** sharing the finished ward's lifecycle: only its type hid them. It had none of the three reads.
- **An effect's compute and a memo made in a function rune's body run at once,** inside the body, before the ward's config is known.
- **The finished ward had the same gap.** An effect that read `panel.shown()` before `createPresence(panel, tab)` was called read "shown", followed nothing, and never heard the presence; one made after it did. Whether a ward is shown was two plain functions, swapped as `show` was wired or a presence took the ward: what read the first ones tracked nothing of the swap.

**Built,** in `hooks/ward.ts` and one type:

- **`RuneWard` is `HookWard`,** and a function rune's ward is given the finished ward's own three accessors.
- **A read made before the ward's word has arrived follows one signal of its ward's** (`hearing`), made at the first such read and written at most once, as the page settles after a presence has taken the ward or a `show` has been wired (`tell`): where Solid 2 allows a write, there being none while a component's body runs. The read runs again and finds what's wired. A ward read only once its word is settled, which is every read made as it's rendered, makes nothing.
- **The ward's own `animate` hears a presence by the same signal.** A ward a presence may take read a signal of its own for that, written at the same settle: two signals and two writes for one arrival, once this step had added its own. The presence's word is a plain field now, read behind the one signal.
- **A list's row whose runes include a function rune ends after the flush its exit is told in,** not in it. A row's root ends with its row, and what a rune made of its own is under that root: ended in the same step that told the exit, an effect over `ward.mounted()` or `ward.when("exitComplete")` never ran for the end it was made to hear. Every other row, a Stage's among them, ends as it did.
- **A plain rune's `show` is wired before any function rune runs** (`showingEarly`): its memo made then, and taken by `show`'s wiring for its own. What a rune reads in its body is right at that first read and follows the memo; `mounted` is the same memo until the wiring makes its own, the two agreeing until the ward first leaves, by when a reader has run again.
- **Nothing is written in a component's body,** and no `ownedWrite`. The main entry is untouched.

**What building it found.**

- **A settle's callback gives back its cleanup, and a setter gives back what it set:** the one write, returned as it was, was "an invalid cleanup value" and halted the page's reactivity. Said `void`.
- **The read made before a presence can't be right from the start,** as the design says: it has run by the time the presence exists. It says shown once, and the truth at the settle (HD10 pins both).
- **On a server nothing settles, and mostly nothing needs to:** a server reads as it renders, after every ward of the page is made, and runs no effect. A memo made in a rune's body does run there, at once: it's right where the ward's `show` is a plain rune's, and under a presence it says shown, where the truth differs only for a value that isn't there, whose element a server doesn't render.
- **A function rune that gives its ward's `show`** is the other late arrival (HD15), whichever of the runes comes first: told at the settle, as a presence is.

**What the review found.** The step read on two axes, apart, by two reviewers that changed nothing: the eight answers, and the repo's standards with a baseline of code smells. Each claim was checked by a test, or in the code, before it was acted on.

- **On a list's row, a function rune's effect never heard the end,** nor could it act on `exitComplete`: the row's root was ended in the step that told the exit. HD17 failed on it (two of the row's three states heard, and nothing done once gone) and passes with the row's root ended after the flush, above. The design's "the same on a list's row" was tested for what a row renders alone.
- **A memo made in a rune's body is wrong in a server's markup where the ward's `show` is a function rune's.** It runs once there, as it's made, before that rune has been asked, and nothing settles to run it again: a ward not shown says shown. The design said a server's markup is right; it's right for a value read as it's rendered, and for a plain rune's `show` however it's read. HF15 pins the limit, with the same read right beside it.
- **The signal and its write repeated the presence wiring's own:** folded into one, above.
- **Three comments this step had made untrue, a hand-written `&&`, two helpers that each walked the plain runes** (one shared now, which also took a `for` out of `follow`'s), and three test files with the same constants: each put right.

**What it leaves.**

- **A server's markup, for a memo made in a rune's body of a ward whose `show` only a function rune gives,** above. A browser corrects it at the settle.
- **One signal a ward for an early read,** for as long as its word may still arrive: a ward `createWard` hands out with no `show`, which a presence may yet take, makes one the first time its `shown` or `mounted` is read, and reads it at each read until a presence does. The hooks' own read is one of those, for a ward with a rune's `ref`.
- **An untracked read of such a ward is one Solid now reports,** where it read a constant before and said nothing: `ward.mounted()` at the top of a component's body, in a `ref`, or in an effect's callback. The same read on a `show` ward was reported already.
- **A rune's `ref` follows a presence made after the page first settled,** which it didn't: it reads `mounted` as everything else does now. Not asked for; it's what the repair gives.
- **A Stage's ward** is as it was, by the design: its `shown` and `mounted` are its state's own functions, with nothing heard.
- **A function rune among a Reorder's runes** isn't carried in the probe, as its module says; nothing refuses one.
- **What checks the storefront is a script run by hand against a build,** as the Escape check is.

**Checked.** Its types (T13 in `hooks-first-types.ts`), each seen to fail first: the type pinned both ways against the finished ward's, the three reads in a rune's `props`, its exits and `ready` awaited and as a memo, a row's function rune, a misspelt read, a misspelt exit, and no read of its Subject. In a real browser (`hooks-first-reads.browser.test.tsx`, HD10 to HD15), five of the six failing before the repair: a ward's reads made before its presence, corrected at the settle and then hearing all the read made after did; a function rune's `inert` on only while it leaves; an effect and a memo made in a rune's body told the ward's state from their first reading, with no wrong one before, and each state in turn after; the focus handed back on `exitComplete`, and not as the ward starts to leave (this one passed as written: a rune's ward heard its exits already); a list's row, the one that leaves inert and the one that stays not, and a presence's ward; a `show` given by a function rune; and, from the review, a row's and a presence's rune following its ward to the end and acting once it has gone (HD17, which failed first). The code broken three ways to see the rest fail: no `show` wired early (HD12), early readers never told (HD10, HD14, HD15), and a rune's ward given none of the three (HF14, HD16). On a server (HF14, HF15): by its `show`, shown and not, under a presence, and the limit. Hydrated (HD16, a new `hooks-first-reads.hydrate.browser.test.tsx`): in the server's markup, on the server's own element, an effect made in the rune's body told shown and nothing else first, and each state in turn as it leaves. The storefront on a build (`.tmp/hooks-first/check-drawer-inert.ts`, which fails otherwise): the cart drawer not inert as it enters or while open, inert in each of nineteen samples as it left, twice over; its dialogs' attributes, its Escape, the audit of 46 routes and the two presences on one ward as they were, checked again after the review's changes. Both compilers over both packages' tests, the language service, an editor's completions and the repo's whole typecheck; no new lint finding, and three fewer in `ward.ts`. The suites, each on its own, after the review's fixes: the Solid 2 browser project, 815; Solid 1's, 1,300; the two hydration projects, 58 and 189; the layout lab on both bindings; and the two servers', a Stage's and the node project, 2,117. None red, and no test of this step's allows a diagnostic. Not run: the storefront's own smoke test, which serves on the port the owner's dev server uses.

### Types

The prototype's types are loose: enough for completion on a config's keys, and a wrong name still typechecks. `packages/solid/test/hooks-first-types.ts` declares the two harder checks with no implementation, and both hold:

- **T1:** `read`'s keys and values typed across several parts, a `createPart(fn)`'s among them.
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
| Wave 2 converted | 81 | The same two |
| `makeWard`, `createWard`, `createWards`, `createPresence` | 81 | The same two |
| The hooks with nothing set up; `createPresence(ward, value)` | 81 | The same two |
| The splits in dom and core | 81 | The same two |
| `createPresence`'s ward spread, and the value returned | 81 | The same two |

The two scenes fail on `main` on this machine, before any change. Twice in about a dozen runs a third route failed and passed when the same build was checked again: `/gestures/wishlist` once and `/library/size-guide` once, both examples not converted, both waiting on a click or a drag. A type-check measurement was running beside the first; nothing was beside the second. A third time, after the hooks were put over a Stage, two failed in one run, `/library/size-guide` again and a scene, `/scenes/kintsugi`, with the owner's own dev server running beside it; the same build passed 81 when checked again. A fourth time, after the spotlight's function part, `/scenes/kintsugi` and `/gestures/wishlist` failed in one run and the same build passed 81 again. Each of these is a route waiting on a click, a drag or a canvas, and none is a converted example. `main` was run once, so whether it flakes the same isn't known.

### Size (`bun run size`, gzip KB, Solid 2, `domAnimation`)

**Apps that don't use the hooks:** every one of the 35 existing apps reads the same gzip size on the branch as on `main`, to 0.1 KB (`s2-slim` 118.0 and 118.0, at its budget of 118.0). The fallback in `provider.tsx` doesn't show at that resolution.

**The same fade, four ways,** measured after `makeWard` took the two calls' place, and before the hooks needed nothing set up. The numbers since are under *Features with no list*, where `h2-ward` is the app with nothing set up and `h2-ward-made` the one below:

| App | What it is | gzip |
| --- | --- | --- |
| `s2-instance` | Today: `w.div` from an instance, under a provider | 125.5 |
| `s2-instance-ward` | Today: a kept ward, `w.ward(config)`, spread, under a provider | 125.6 |
| `h2-ward` | `createWard`, no provider, from a `makeWard` with no `elements` | 124.4 |
| `h2-ward-elements` | The same, from a `makeWard` given `elements` | 129.0 |

- **A hooks-only app is 1.2 KB smaller than today's kept ward** (124.4 against 125.6), from a `makeWard` with no `elements`.
- **It is 3.4 KB larger given `elements`,** as the storefront's is while some examples still use `w.*`. `w` costs a hooks app 4.6 KB, which is why it's asked for and not always returned. The saving is the elements' code, and it comes only once nothing on a page asks for it.
- **What `makeWard` returns costs 1.7 KB over `createWard` alone.** Before the rename, a maker written for measuring returned `createWard` and nothing else, and its app read 122.7. `createWards` and `createPresence` are 0.8 KB of the difference. The other 0.9 KB is the rest of what `makeWard` returns whatever an app uses: the three layout hooks, as today's instance has them, and `with`.
- **Popping costs every hooks app about 1.4 KB,** whether it pops or not: that smallest app read 121.3 after wave 1 and 122.7 after wave 2.
- **`h2-wards` reads 126.4,** 2.0 KB over `h2-ward`, most of it Solid's own `<For>`.
- **Parts, `follow`, `show` and popping are in every hooks app:** `h2-parts` and `h2-show` read 124.4, and `h2-follow` 124.5. `createWard` carries them all whatever an app uses. Splitting popping out, as a part an app names, would give its 1.4 KB back to apps that don't pop.

### The storefront's client bundle

From each build's own output, every client chunk summed.

| Build | min KB | gzip KB | Chunks |
| --- | --- | --- | --- |
| `main` | 1,942.7 | 662.4 | 120 |
| Wave 1 | 1,944.6 | 663.5 | 120 |
| Wave 2 | 1,948.9 | 665.6 | 121 |
| Wave 2, after the FAQ's and the orders' move to `createPresence` | 1,950.0 | 665.9 | 121 |
| `makeWard` | 1,948.5 | 664.8 | 118 |
| The hooks with nothing set up | 1,981.5 | 677.6 | 141 |

Both waves add 3.2 KB gzip to the whole app, 0.5%. The hooks land in the shared `create-wardic` chunk (66.3 to 68.5), and no route's own chunk changes by more than 0.2 KB. With `makeWard`, the storefront's five instances are one call and four `with`s: three chunks fewer, and 1.1 KB gzip less than the build before it, 2.4 KB over `main`. With nothing set up, the build has 23 more chunks and 12.8 KB gzip more in all. A sum of every chunk says less once Features load when they're used: what one page loads first wasn't measured in the storefront. The 13 examples still on components, and the scenes' own elements, keep the elements' and the presence's code in the bundle, so the saving above can't show until they're converted too.

### Timing

Run once, on the bench box, at the owner's word (2026-11-26): `bun run bench:solid --hooks` at 849f8dc5, the branch as it stands after `props` and a function rune's reads, in a worktree of its own beside the bench clone. The box passed its quiet check before the run (0.4% busy). Chromium 147, 1,000 elements, 4 rounds a page, 11 paired reps, each hooks page against today's on the same Solid 2 build. Warm, in ms, the median across reps; the ratio is hooks over today's, paired per rep, its median and its quartiles.

| 1,000 of | task | today | hooks | hooks over today |
| --- | --- | --- | --- | --- |
| `createWard(config)`, no provider, against `w.ward(config)` under one | mount | 27.61 | 29.87 | +8.6% [+5.0 to +12.2] |
| | firstFrame | 8.49 | 8.56 | +2.2% [−0.4 to +2.5] |
| | retarget | 10.47 | 11.20 | +8.9% [+5.9 to +10.4] |
| | restRetarget | 10.38 | 10.75 | +5.0% [+0.7 to +8.1] |
| | unmount | 2.63 | 2.85 | +2.4% [−0.7 to +10.6] |
| `createWard(a, b)`, two runes joined, against the same | mount | 27.61 | 30.10 | +8.3% [+5.7 to +12.2] |
| | firstFrame | 8.49 | 8.59 | +2.1% [−0.1 to +3.0] |
| | retarget | 10.47 | 11.29 | +8.0% [+3.8 to +9.1] |
| | restRetarget | 10.38 | 10.83 | +5.5% [+2.2 to +6.6] |
| | unmount | 2.63 | 2.82 | +6.9% [−0.4 to +7.4] |
| `createWards(rows)` against `<AnimatePresence>` over a `<For>` | enter | 31.72 | 50.81 | +59.7% [+56.9 to +60.8] |
| | firstFrame | 7.38 | 8.23 | +13.0% [+11.0 to +14.2] |
| | leave | 11.30 | 12.51 | +10.7% [+8.0 to +11.4] |
| | until gone | 214.84 | 262.47 | +22.3% [+21.8 to +23.0] |

What it says, and no more:

- **One ward costs 5 to 9% more to mount and to retarget,** about 2 µs each to mount, and nothing measurable on its first frame.
- **Joining two runes costs nothing over one:** the two pages read the same within their quartiles.
- **A list is where the hooks cost:** 1,000 rows take 60% longer to enter, 19 µs a row, and 22% longer from leaving to gone, 48 ms in all, which is three frames at 60 Hz and may be frames waited more than work done.
- **Not known:** where a row's cost is. Each row is a root of its own with `show`'s memos and effects beside its ward's, the probe's quick wiring (*`createWards`*); which of those is the 19 µs wasn't looked at. And what the four steps since `ref` added: this is the branch's first timing run, so there's no earlier one to set it beside.

It's one run. The numbers are findings, as the plan had them, and no gate.

### Where the time is

Profiled on the bench box the same day, at the same commit, the box quiet: `.tmp/hooks-first/profile-hooks.ts`, a throwaway beside the bench. It builds the bench's Solid 2 page unminified, samples each page with V8's profiler every 100 µs, cuts the profile at the page's own timed tasks and at the stretch after each, and drops the cold round: three pages of four rounds a kind, nine warm rounds. Its ms are a profiled page's, a little over a timed one's, for 1,000 elements; run again at 500 to see what grows how.

**A list's rows, entering** (34.1 today, 53.0 the hooks, +19.0):

- **14.2 of the 19.0 is one line:** `createEffect(ward.when("settled"), …)` in `show`'s wiring (`wire`, `hooks/ward.ts`). `when` is a memo that's pending until its event (`whenOf`, `waiters.ts`), and a pending memo makes Solid's `NotReadyError`: 12.3 ms is in that error's making, 12 µs a row. Every ward with a `show`, or one a presence takes, pays it, not a row alone. It grows with the rows, no faster (6.4 at 500).
- **The rest is small and spread:** the runes joined (1.8), the row's own root and memo (1.0), `withMounted` (0.7), the exits' telling (0.6), `pop`'s wiring (0.6), `show`'s memos (0.5). Against it, the hooks have no `w.div` component to run, about 5 ms of today's.
- **Until the rows have landed,** after the task: +11.7, of which 6.8 is garbage collected.

**A list's rows, from leaving to gone** (the stretch after the task: 28.2 today, 88.7 the hooks, +60.5):

- **About 30 is the list's own bookkeeping** as its rows land, in `hooks/wards.ts`: the list read again (`rows`, 8.4, and `leavingIn` under it, 8.4), every row's place worked out again (`positions`, 9.5), each landed row filtered out of the order (4.0), the wards handed out again (2.2). Solid's own work on the list each time, its `<For>` and its scheduler, is some 14 more.
- **It grows with the square of the rows.** At 500 the same stretch has 8.2 ms in `hooks/wards.ts`, against 30.4 at 1,000: 3.7 times, for twice the rows. The page's "until gone" is 7 ms over today's at 500 and 48 at 1,000. So the 48 ms was work done, not frames waited, as the timing run alone couldn't say.

**One ward** (mount: 28.6 today, 31.9 the hooks, +3.3; retarget: 10.8, 12.3, +1.4): nothing stands out. Mounting, it's the runes joined as getters (1.5), `withMounted` (0.8), `bindingWardOf` (0.9) and `withOwnEvents` (0.4); a retarget's is thinner still, the reads through the join.

`ward.when(name)` costs the same 12 µs for anyone who calls it, today's API included: noted here, and no more (whether it's an issue to file is the owner's).

### What's settled for the hooks' speed

Settled with the owner in a grill on 2026-11-26, sixteen answers, before anything was changed.

- **The target is the bench's own gate:** every task of the hooks' no more than 5% over today's at the median, on all three pairs, at 1,000 elements.
- **The hooks alone change** (`packages/solid/src/hooks/`): the main entry, core and dom are untouched, and a fix that needs one of them goes back to the owner first.
- **Nothing is written for speed:** no `createWard` that says a presence will take it, no flag. If one ward can't reach the gate without it, the numbers go back to the owner.
- **Fix 1, the landing heard directly:** `show`'s wiring listens for `settled` on the ward's lifecycle, as its reads do (`hooks/reads.ts`), in place of an effect over `ward.when("settled")`. It's heard as the frame commits, a microtask sooner; if a test shows that moment matters, the moment is kept by one deferred call a ward, not by a memo. `ward.when` itself is as it was. A Stage's ward has the same line (`hooks/stage.ts`), and it stays: what a Stage's ward is waits for the owner (*What's next*, 4).
- **Fix 2, rows leave in one read:** rows whose exits land in one flush leave the list in one change, each row's bookkeeping constant. Today the list is handed out once for every row that lands: 60 rows landing together, 60 changes (a throwaway test, removed). Pinned by one test, written first: rows landed together leave in one change, the rows that stay keep their order, and a row with a longer exit leaves later in a change of its own.
- **No list of another shape yet:** each row stays a root with its own ward. One presence for the whole list, as `<AnimatePresence>` has, is raised only if the gate isn't met once the fixes and the trims below have run out.
- **Then the trims,** a row's and one ward's, which are the same work: what a ward doesn't use isn't wired (`pop`'s two effects where no rune names `pop`), its exits told from its landing and not by an effect of their own, its reads defined once, a cheaper join. Each a commit of its own, kept only if the profile shows it paid.
- **How it's accepted:** the paired run and the profile on the box, after the two fixes and after the trims, their numbers here; the bench isn't changed to pass. The whole suite with no test of today's edited, both compilers, no Solid diagnostic allowed, and the bundle's size before and after.

### After the two fixes

Both are in (1a7db84d, 1be3787e). What building them found: **the first fix is most of the second.** Each `when` memo landed on its own, which is why a list was handed out once for every row; heard from the lifecycle, the rows that land in a frame land in one flush. HP28, the test the grill had with the second fix, is red without the first (`acdefg`, `acefg`, `aceg`, where one change was due) and green with it, so it went in with the first. What was left for the second is the bookkeeping: a landed row is marked gone and left out at the list's next read, where its own effect filtered it out of the order, every row for every row.

The paired run again, on the box at 1be3787e, quiet as it began, the same settings:

| 1,000 of | task | today | hooks | hooks over today | before the fixes |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.27 | 31.63 | +11.7% [+7.7 to +15.5] | +8.6% |
| | firstFrame | 8.44 | 9.12 | +2.6% [−8.3 to +7.9] | +2.2% |
| | retarget | 10.39 | 11.84 | +10.3% [+1.4 to +13.3] | +8.9% |
| | restRetarget | 10.37 | 10.76 | +4.6% [−1.1 to +7.5] | +5.0% |
| | unmount | 2.67 | 2.96 | +6.5% [−1.5 to +13.4] | +2.4% |
| `createWard(a, b)` | mount | 28.27 | 31.12 | +10.0% [+5.8 to +13.7] | +8.3% |
| | firstFrame | 8.44 | 8.70 | +2.0% [−2.4 to +2.3] | +2.1% |
| | retarget | 10.39 | 11.48 | +7.5% [−8.1 to +10.1] | +8.0% |
| | restRetarget | 10.37 | 10.80 | +4.7% [−2.8 to +7.0] | +5.5% |
| | unmount | 2.67 | 2.84 | +6.9% [+2.1 to +9.6] | +6.9% |
| `createWards(rows)` | enter | 31.72 | 36.20 | +14.6% [+10.1 to +16.9] | +59.7% |
| | firstFrame | 7.57 | 8.09 | +9.8% [+6.8 to +11.5] | +13.0% |
| | leave | 11.28 | 12.38 | +8.1% [+4.3 to +20.4] | +10.7% |
| | until gone | 215.23 | 216.14 | +0.6% [−0.0 to +1.2] | +22.3% |

- **A list's leaving is today's:** until gone is within 1 ms of `<AnimatePresence>`'s, from 48 over.
- **A list's entering is 14.6% over, from 59.7%:** 4.5 ms for 1,000 rows where it was 19. Still over the gate.
- **One ward is as it was,** which neither fix touched: a ward with no `show` never made the memo. Its quartiles are wider than the first run's, and so is the run to run difference (today's own mount read 27.61 then, 28.27 now).
- **The profile taken straight after isn't used:** a test run began in the box's other clone while it ran, and its numbers read high on both sides. It's taken again with the trims.

### The trims

Taken again on a quiet box, the profile put a row's 4.4 ms over today's (1,000 rows) in the hooks' own wiring, none of it large: the runes joined (2.6), the row's own root (1.2), `pop`'s wiring (0.9), `withMounted` (0.8), `show`'s memos (0.5), the exits' telling (0.4), `withOwnEvents` (0.4). Five commits, timed in two batches:

- **A row matched by identity keeps its item with no memo** (394edb89). A list matches by identity unless it's given a `key`, and such a row's item is the one it was made for. One fewer memo a row, and one fewer reader of the list at every change of it.
- **What's known before a function rune runs is found with no list made** (cd6d60df): asked twice of every ward, three lists each time. Too small to time alone.
- **One plain rune is read through as it's written, not joined** (21d04f5f, 6135a4aa, cda38017). A ward of one rune with an `animate` was joined, a getter a key over a loop of one, because a presence may take it later; a list's row was joined out of three runes, `{ show }`, the row's own and where it popped, though only one gives the ward anything. `joinedOne` (`hooks/rune.ts`) reads the one rune through and takes the hooks' own keys from the runes beside it.
  - **Tried first with an object made over the rune,** the rune its prototype, the wired keys the object's own. That was slower than the join: one ward's mount went from 11.7% over today's to 20.7%, and the profile put 2.2 ms in the ward's reads of its config (`config-view.ts`). The bench makes a rune for every ward, so every config had a prototype, and a shape, of its own.
  - **As it stands, the rune itself is the ward's config,** and the wired keys are its `fixed`: the values a ward's internals fix over its config's, the main entry's own, which a `<Reorder>` item's `layout` uses. No object, no getter, nothing copied. A Reorder row's runes are still joined, since its binding adds to the config it's given; and `auto`'s Features, found by a config's keys as they read, ask for that reading only where they're used (`asRead`).

The paired run at cda38017, with every trim in, beside the run after the two fixes:

| 1,000 of | task | today | hooks | hooks over today | after the two fixes |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.48 | 32.57 | +13.2% [+9.0 to +15.5] | +11.7% |
| | firstFrame | 8.45 | 8.71 | +3.3% [+1.1 to +5.1] | +2.6% |
| | retarget | 10.31 | 11.22 | +8.5% [+4.4 to +10.3] | +10.3% |
| | restRetarget | 10.20 | 10.61 | +3.2% [+0.9 to +4.8] | +4.6% |
| | unmount | 2.68 | 2.78 | +3.0% [−2.4 to +6.8] | +6.5% |
| `createWard(a, b)` | mount | 28.48 | 31.23 | +9.6% [+6.3 to +13.8] | +10.0% |
| | firstFrame | 8.45 | 8.96 | +8.0% [−4.3 to +10.7] | +2.0% |
| | retarget | 10.31 | 11.59 | +14.0% [+5.8 to +14.3] | +7.5% |
| | restRetarget | 10.20 | 10.91 | +5.9% [+4.8 to +14.3] | +4.7% |
| | unmount | 2.68 | 2.85 | +4.1% [+0.5 to +10.0] | +6.9% |
| `createWards(rows)` | enter | 32.66 | 37.09 | +12.1% [+9.6 to +15.2] | +14.6% |
| | firstFrame | 7.50 | 8.01 | +6.8% [+6.2 to +8.5] | +9.8% |
| | leave | 11.33 | 11.17 | −0.9% [−3.0 to +2.6] | +8.1% |
| | until gone | 214.63 | 216.03 | +0.8% [+0.1 to +0.9] | +0.6% |

**These numbers weren't taken alone.** Another session's `bench:solid --features` run was going in the box's other clone from 06:26 box time, and what was timed for the trims ran beside it: the run and the profile that showed the prototype's cost, and the profile and the table above for the form that's kept. (The profile that ranked a row's costs had finished as it began.) The box's quiet check passed each time, because a bench that mostly waits on frames is under its 3% (one busy thread of sixteen is 6%), and only the first start had looked at what else was running. A paired ratio stands some steady load on both sides, so the large effects hold (a list's leaving, the prototype's 9 points); the small ones were already inside a mount's three points from run to run. The first run's table and the one after the two fixes were taken alone. What's owed is one paired run of the finished code on a box with nothing else timing.

What it says, against the gate (no more than 5% over):

- **A list's leaving meets it,** the task and the time until gone: the item's memo was most of the task's.
- **A list's entering doesn't:** 12.1% over, from 14.6% after the fixes and 59.7% at the start. The profile agrees on the direction (a row's enter 3.6 ms over under it, from 4.4), and says the join is no longer where a row's time is.
- **One ward's mount doesn't, and the trims didn't move it:** 13.2% where it read 11.7% and, in the first run of all, 8.6%, on code that was the same for one ward between those two runs. So a mount's ratio moves three points from run to run, and one run can't show a trim worth one. Under the profiler the read-through is a gain for one ward (mount 3.8 ms over, from 4.6; a retarget 0.5, from 1.1); the join's cost is partly paid again in the `fixed` it's read through.
- **`createWard(a, b)` is still joined,** two runes that both give the ward's keys, and reads as it did.

**What the review found, and what was done** (fb1c5c87, 59539da4). Two reviewers read the seven commits, one against the repo's standards and one against what was settled.

- **The second fix had moved a leaving row.** A row still leaving goes back among the rows by its place in the list's order, and the landed rows, marked gone and no longer filtered out as they land, were still in it: every leaving row after one sat a place late. Seven rows cut to `a`, `c` and `e` with `d` the slow one read `aced`. HP28 had its slow row last, where that place is clamped, so it passed. The landed rows now leave the order once, as the list is next read, before anything goes by it; HP29 pins it, red first.
- **A frozen rune threw** under the hooks with nothing set up: its keys as they read were a view over the rune itself, and a view must answer a frozen object's key with that object's own value, which an accessor's result isn't. The view is over an object with no keys; HF16 pins it, red first.
- **A landing that failed was told to no one.** The effect over `when` had Solid log it; the listener swallowed it. It's reported as the binding reports any failure.
- **The wired keys were worked out twice,** in `joined` and in `joinedOne`, `initial` with no entrance word for word. One function gives them to both (`wiredOf`).
- **Left as it is, and open:** the landing is heard as the frame commits, before a write made earlier in that same commit has been applied, so a ward shown again by such a write (from an `onUpdate`, say) could have its landing counted. No test shows it, and the owner took the earlier moment with the tests to decide; one deferred call a frame would put the moment back.
- **Against "kept only if the profile shows it paid":** the lookup's trim (cd6d60df) was too small to time alone and is kept as fewer steps for the same answer; the two commits that read a rune through a prototype (21d04f5f, 6135a4aa) measured slower and stay in the history, with cda38017 the form that's kept.

**The checks,** on the finished code (59539da4): Solid 2's browser project 817 (815 before this work; HP28 and HP29 since), hydration 58; Solid 1's browser project 1,300, hydration 189; the two layout labs; server, Stage and node 2,118 (HF16 the new one). No test of today's was edited, and none allows a Solid diagnostic. Both compilers and the repo's typecheck pass, and the changed files have the lint findings they had. **Size:** each hooks app is 0.5 KB gzip larger than before this work (`h2-ward` 129.8 to 130.3, `h2-wards` 131.8 to 132.3, +0.4%, inside the size gate's 1%), all of it reading a rune through; today's `s2-instance-ward` is unchanged at 125.9.

**Where that leaves the gate.** What's left of one ward's 3 µs is what a hooks ward is: its three reads of its own and its six gesture reads defined on it (`withMounted`, 0.6), its own `when`, `next` and `each` (`withOwnEvents`, 0.5), and being ready for a presence to take it, its `animate` read through a signal of its own. A row adds its root, `show`'s two memos and signal, and four effects (the exits' telling, `pop`'s two, its own end). None is a defect of the kind the two fixes were, and trimming them further is no longer a trim: it's fewer effects doing the same work in one, the members moved to a prototype of the hooks' own, or, for a list, one presence for its rows. Those are the owner's to choose between, with these numbers (*What's next*, 5).

### The hooks as the base

The owner asked why the hooks cost what they do, and whether taking the components out of the base would end it. The answer the profile gives: `w.div` and `createWard` both make the same ward (`wardWith`, `ward.tsx`), and `createWard` runs none of `w.*`'s code, so cutting `w.*` can't make it faster. What costs is that the hooks wrap that ward from outside: members defined on every ward, every ward with an `animate` wired in case a presence takes it, and a list's row a `show` ward of its own. A hooks-only app already ships no `w.*`.

Settled with the owner in a grill on 2026-11-26 and 27, twenty-two answers:

- **There is one ward, and it's `createWard`'s,** with no wrapper around it. "Cut the ward" meant the `w.*` component, not the ward. Solid 2 only; nothing a developer writes changes.
- **Speed first, in three steps,** each timed and each a place to stop: the ward's reads, `mounted`, `shown`, `exiting` and `"ready"` built in, on the one prototype every Solid 2 ward shares; a ward handed to `createPresence` directly, with nothing wired on every animated ward in case; one presence for a list's rows.
- **The hooks' way of leaving stays as it is.** The steps move where its bookkeeping lives, and nothing else.
- **The Solid 2 library files may be edited;** core and dom are added to, no more, and anything more is discussed with the owner first.
- **Checked by** every test as it stands, both compilers, and after each step the paired run against today's API with the 5% gate, the hooks before against after, and the bundle's size.
- **Then the components go,** all of them in the end, which of the last few are needed being the owner's to discuss with the list above (*What a component does that its hook doesn't*). Their tests are rewritten as a ward's and a rune's, the same assertions, an area at a time; one for what the hooks can't do yet goes on that list. No file is deleted without the owner's word.

**The baseline,** the paired run of the finished speed work (59539da4) that was owed, taken on 2026-11-27 with nothing else timing on the box, checked at every poll:

| 1,000 of | task | today | hooks | hooks over today |
| --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.23 | 30.36 | +6.9% [+4.4 to +12.0] |
| | firstFrame | 8.24 | 8.33 | +1.3% [−0.7 to +4.4] |
| | retarget | 10.38 | 10.80 | +4.7% [+1.3 to +5.4] |
| | restRetarget | 10.20 | 10.24 | +0.2% [−1.2 to +1.0] |
| | unmount | 2.59 | 2.79 | +5.4% [+4.3 to +9.8] |
| `createWard(a, b)` | mount | 28.23 | 30.60 | +7.9% [+7.7 to +10.3] |
| | firstFrame | 8.24 | 8.67 | +5.2% [+2.9 to +6.8] |
| | retarget | 10.38 | 11.18 | +7.4% [+1.1 to +8.6] |
| | restRetarget | 10.20 | 10.65 | +4.7% [+1.1 to +7.2] |
| | unmount | 2.59 | 2.82 | +10.6% [+3.9 to +12.6] |
| `createWards(rows)` | enter | 31.64 | 35.21 | +11.4% [+8.5 to +12.9] |
| | firstFrame | 7.32 | 7.94 | +6.7% [+4.4 to +9.2] |
| | leave | 11.14 | 10.86 | −2.4% [−3.9 to −0.9] |
| | until gone | 213.87 | 215.51 | +1.0% [−0.2 to +1.1] |

Taken alone, the speed work reads better than it did beside the other session's bench: one ward's mount is 6.9% over where that run had 13.2%, and its retarget, 4.7%, is inside the gate. So reading one plain rune through did pay for one ward, which that run couldn't show. What's over the gate from here: a mount (6.9%), a list's enter (11.4%) and its first frame (6.7%), and the two-rune ward, which is still joined.

**Step 1: a ward has its members built in** (8aef7d4f). The hooks gave each ward twelve properties of its own as they made it: `mounted`, `shown` and `exiting`, its six reads, and its own `when`, `next` and `each`. They're now on the prototype every client ward shares, where the base's own members have been since #525, each a getter over one record the hooks keep of the ward on the ward's own state (`hooks/kept.ts`). How a presence takes a ward, what brings its exits up to date and its `show` state are in that record too, where each was a symbol on the ward or an entry in a WeakMap. `ward.tsx` gained the slot, a way to give the prototype more members, and three of its own that can be given again. A ward built for a real page carries `ref` and `style` as its own and nothing else, read off a production build. A ward the hooks didn't make reads as one with no `show`; a ward with no state of its own, a server's or a Stage's, is given its members as it was.

The paired run, nothing else timing beside it:

| 1,000 of | task | today | hooks | hooks over today | the baseline |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.26 | 29.70 | +5.8% [+2.4 to +7.9] | +6.9% |
| | firstFrame | 8.30 | 8.39 | +0.7% [−0.2 to +2.4] | +1.3% |
| | retarget | 10.21 | 10.60 | +2.8% [+2.3 to +4.6] | +4.7% |
| | restRetarget | 10.13 | 10.30 | +0.2% [−0.5 to +1.5] | +0.2% |
| | unmount | 2.59 | 2.76 | +6.2% [+2.3 to +8.2] | +5.4% |
| `createWard(a, b)` | mount | 28.26 | 29.71 | +5.8% [+2.6 to +8.0] | +7.9% |
| | firstFrame | 8.30 | 8.39 | +1.5% [−0.2 to +2.5] | +5.2% |
| | retarget | 10.21 | 10.85 | +6.5% [+4.5 to +8.1] | +7.4% |
| | restRetarget | 10.13 | 10.55 | +3.8% [+2.3 to +4.6] | +4.7% |
| | unmount | 2.59 | 2.77 | +4.7% [+3.0 to +8.9] | +10.6% |
| `createWards(rows)` | enter | 31.60 | 33.89 | +7.2% [+4.9 to +8.5] | +11.4% |
| | firstFrame | 7.33 | 7.93 | +8.2% [+5.6 to +10.9] | +6.7% |
| | leave | 11.20 | 10.66 | −5.5% [−6.9 to −3.5] | −2.4% |
| | until gone | 213.74 | 214.57 | +0.5% [−0.2 to +1.0] | +1.0% |

A list's enter is where it shows most, 11.4% over to 7.2%: a row was two wards' worth of members. One ward's mount is 5.8% over from 6.9%, and its retarget 2.8% from 4.7%. Still over the gate: a mount by a point, a list's enter and first frame, the two-rune ward's retarget.

**Step 2: a presence takes a ward as it is** (3d4d62c4). A base ward learns of its presence once, from context, as it's made, and `createPresence(ward, value)` comes after; so the hooks set every ward with an `animate` up for one ahead of time, its `animate` read through a wrapper that followed a signal of the ward's own. Now nothing is set up as a ward is made: one plain rune is the ward's config as it's written, whether or not a presence may take it. When one does, `show`'s wiring is made then, and the base is told two things it couldn't be before: more of the ward's config is fixed from here on (`fixLater`), and its target is worked out again at the settle (`targetAgain`), since it read `animate` before any presence was and follows nothing that says one has it. The tests found what the first cut missed: a leader's followers stayed on the page as it left (HP7, HP24, HP10's twin), because the names a leader hands down are worked out from the same `animate` in a memo of their own, which is now read again with the target.

The paired run, nothing else timing beside it:

| 1,000 of | task | today | hooks | hooks over today | after step 1 |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.16 | 27.31 | −3.3% [−4.4 to −3.2] | +5.8% |
| | firstFrame | 8.25 | 8.32 | +1.0% [−1.1 to +1.8] | +0.7% |
| | retarget | 10.32 | 10.60 | +2.7% [−0.2 to +4.5] | +2.8% |
| | restRetarget | 10.07 | 10.21 | +0.2% [−1.6 to +0.8] | +0.2% |
| | unmount | 2.56 | 2.61 | +0.2% [−1.4 to +2.6] | +6.2% |
| `createWard(a, b)` | mount | 28.16 | 29.05 | +2.8% [+1.5 to +3.6] | +5.8% |
| | firstFrame | 8.25 | 8.44 | +1.9% [+1.1 to +3.9] | +1.5% |
| | retarget | 10.32 | 11.21 | +8.8% [+7.4 to +9.4] | +6.5% |
| | restRetarget | 10.07 | 10.49 | +4.9% [+1.6 to +6.1] | +3.8% |
| | unmount | 2.56 | 2.70 | +6.6% [+2.1 to +7.6] | +4.7% |
| `createWards(rows)` | enter | 31.86 | 33.99 | +7.6% [+5.4 to +8.3] | +7.2% |
| | firstFrame | 7.34 | 7.92 | +8.1% [+7.0 to +8.7] | +8.2% |
| | leave | 11.20 | 10.64 | −4.9% [−5.7 to −3.5] | −5.5% |
| | until gone | 213.65 | 215.25 | +0.5% [+0.3 to +0.8] | +0.5% |

- **One ward now mounts 3.3% faster than today's `w.ward(config)` under a provider,** where it was 5.8% slower a step ago and 8.6% slower at the first run. Every task of one ward is inside the gate.
- **A list's rows are as they were,** which this step didn't touch: a row has a `show` of its own.
- **The two-rune ward** mounts inside the gate (2.8% over), and is over it to retarget (8.8%) and to unmount (6.6%): its config is still a getter a key over both runes.

**Step 3, a list's rows, its first part: one effect where a row had four** (82b29cf9). A ward with a `show` of its own had three effects from the hooks: two for its place in the layout, one telling its exits. A list's row had a fourth, the list's, watching for the row's end. And as it was wired, a `show` ward made everything its place in the layout might ever do, a dozen closures, whether or not it ever popped, handed a twin home or left. Now its place in the layout has one effect, over whether it's shown and whether it's mounted at once; what a change does is made the first time something changes, so a ward that only ever mounts makes none of it; its exits are told from that effect, which they go by the same two things as; and so is its row's end, last, as the list's own effect came last. A presence's ward keeps an effect of its own for its exits, which go by that presence's word and value, and a Stage's row is still watched by its list.

The paired run, nothing else timing beside it:

| 1,000 of | task | today | hooks | hooks over today | after step 2 |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.35 | 27.36 | −3.6% [−5.7 to −1.5] | −3.3% |
| | firstFrame | 8.29 | 8.29 | +0.4% [−0.7 to +0.9] | +1.0% |
| | retarget | 10.21 | 10.64 | +4.4% [+3.3 to +5.3] | +2.7% |
| | restRetarget | 10.13 | 10.09 | −0.3% [−0.9 to +0.1] | +0.2% |
| | unmount | 2.60 | 2.61 | −1.9% [−4.1 to +0.0] | +0.2% |
| `createWard(a, b)` | mount | 28.35 | 28.28 | −1.3% [−1.8 to +2.2] | +2.8% |
| | firstFrame | 8.29 | 8.45 | +2.0% [+0.8 to +2.8] | +1.9% |
| | retarget | 10.21 | 11.11 | +8.8% [+7.7 to +9.7] | +8.8% |
| | restRetarget | 10.13 | 10.43 | +3.3% [+2.8 to +4.6] | +4.9% |
| | unmount | 2.60 | 2.68 | +2.9% [−1.1 to +5.4] | +6.6% |
| `createWards(rows)` | enter | 31.75 | 32.78 | +2.6% [+0.8 to +4.2] | +7.6% |
| | firstFrame | 7.33 | 7.76 | +5.9% [+3.6 to +6.8] | +8.1% |
| | leave | 11.11 | 10.39 | −6.0% [−7.6 to −5.2] | −4.9% |
| | until gone | 214.02 | 215.56 | +0.7% [+0.4 to +0.9] | +0.5% |

- **A list's enter is inside the gate:** 2.6% over, from 7.6% a step ago, 11.4% at this work's baseline and 59.7% at the first run of all.
- **Still over it:** a list's first frame, by a point (5.9%), and the two-rune ward's retarget (8.8%).
- **What a row's first frame is paying for:** under the profiler, the stretch after a list's enter has 6 ms more garbage collected for the hooks than for today's, of 7.7 over in all. A row still allocates more than a `<AnimatePresence>` child does.

**Step 3, its second part: a memo fewer for a ward with a `show`** (0b4f52c9, made right in cf4846f4, below). A ward with a `show` counted its `show`'s changes in a memo of its own over the memo of `show`, so that a landing could be checked against the count it landed in. The count is now part of the memo of `show` itself. The paired run of cf4846f4, nothing else timing beside it:

| 1,000 of | task | today | hooks | hooks over today | after the first part |
| --- | --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.19 | 27.21 | −3.6% [−5.0 to −2.5] | −3.6% |
| | firstFrame | 8.19 | 8.28 | +1.3% [−0.9 to +2.7] | +0.4% |
| | retarget | 10.35 | 10.60 | +1.4% [−0.9 to +3.9] | +4.4% |
| | restRetarget | 10.12 | 10.11 | −1.3% [−4.3 to −0.0] | −0.3% |
| | unmount | 2.57 | 2.55 | +0.0% [−0.8 to +1.7] | −1.9% |
| `createWard(a, b)` | mount | 28.19 | 28.28 | +0.2% [−0.5 to +1.1] | −1.3% |
| | firstFrame | 8.19 | 8.49 | +2.7% [−0.3 to +4.5] | +2.0% |
| | retarget | 10.35 | 11.03 | +7.2% [+4.3 to +7.4] | +8.8% |
| | restRetarget | 10.12 | 10.57 | +3.5% [+0.9 to +4.0] | +3.3% |
| | unmount | 2.57 | 2.69 | +4.3% [+0.6 to +6.4] | +2.9% |
| `createWards(rows)` | enter | 31.70 | 32.31 | +1.7% [+0.4 to +2.4] | +2.6% |
| | firstFrame | 7.35 | 7.72 | +5.8% [+3.4 to +6.6] | +5.9% |
| | leave | 11.25 | 10.27 | −8.5% [−9.5 to −8.1] | −6.0% |
| | until gone | 214.81 | 215.68 | +0.6% [+0.3 to +0.9] | +0.7% |

- **A list's enter, leave and time until gone are inside the gate,** and it leaves 8.5% faster than under `<AnimatePresence>`.
- **Its first frame is on the line:** 5.8% over here, and 2.0% [+1.3 to +2.1] in the run of 0b4f52c9 just before, the same memos in both. It's the one number that moves that much between runs, and what moves it is when the garbage of the rows' entering is collected.
- **What a row still allocates over an `<AnimatePresence>` child,** by V8's sampling heap profile on the box: 5.4 KB a row a round, of 78. The most of it isn't the hooks' own wiring but the engine doing more for a hooks row: as a row's exit lands, its `animate` goes on to where it would rest while hidden, a target and a Retarget for a row that's dropped in that same flush. The rest is the row's own closures and the events its landing is heard through.
- **Still over:** the two-rune ward's retarget (7.2%).

**Several runes read through** (bf0f21dc, with 2528d5e4). A ward of two or more runes was still joined, a getter a key with each read looping over every rune; that's how a ward is made of runes, and the two-rune ward was the one pair over the gate. `joinedOver` (`hooks/rune.ts`) reads any number through: the first rune that gives the ward a key is the ward's config itself, and what the others give is fixed over it. Timed at bf0f21dc, nothing else beside it, it's a trade and not a plain gain:

| 1,000 of | task | joined (cf4846f4) | read through (bf0f21dc) |
| --- | --- | --- | --- |
| `createWard(a, b)` | mount | +0.2% [−0.5 to +1.1] | +4.4% [+3.1 to +6.2] |
| | firstFrame | +2.7% | +0.5% |
| | retarget | +7.2% [+4.3 to +7.4] | +5.5% [−0.2 to +7.5] |
| | restRetarget | +3.5% | +0.9% |
| | unmount | +4.3% | +2.4% |
| `createWards(rows)` | enter | +1.7% [+0.4 to +2.4] | +2.9% [+2.3 to +4.3] |
| | firstFrame | +5.8% | +9.0% [+7.6 to +10.1] |

- **A two-rune ward retargets and unmounts for less, and mounts for more.** What it gains is the getter and the loop at every read. What it pays is the ward's own: a config with anything fixed over it has that looked up at every key it reads, and a ward reads sixty or so as it's made. By the bench's own rule every task of it now passes (a median over 5% with a lower quartile over none fails; its retarget's lower quartile is under).
- **A list's row lost a little,** its one rune's keys read across all three where they'd been read from the one: put right in 2528d5e4, which reads a key only one rune gives from that rune.
- **That lookup is the base's to make cheaper,** and every ward with a `show` pays it too, a list's row among them: `valueAt`, `config-view.ts`. Not done here.

**Step 3, its last part: what a row did for nothing** (bb595dd7). The heap profile's two finds. A row's landing was heard through a listener for `settled`, and a listener has the ward make its waits and read every landing for them: the lifecycle has one listener of the hooks' own now (`landingsHeardBy`). And as a row's exit landed, its `animate` went on to where it would rest while hidden and its `style` hid it, for a row dropped in that same flush: a ward that ends as it goes (`ShowState.ends`) does neither. The paired run, nothing else timing beside it:

| 1,000 of | task | today | hooks | hooks over today |
| --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.36 | 27.55 | −1.2% [−4.8 to +1.3] |
| | firstFrame | 8.25 | 8.32 | +1.0% [−2.6 to +2.1] |
| | retarget | 10.22 | 10.62 | +3.8% [+1.8 to +5.6] |
| | restRetarget | 10.25 | 10.15 | −1.4% [−4.0 to +1.2] |
| | unmount | 2.60 | 2.57 | −0.6% [−4.7 to +0.2] |
| `createWard(a, b)` | mount | 28.36 | 28.78 | +1.6% [−1.3 to +4.6] |
| | firstFrame | 8.25 | 8.34 | −0.1% [−0.4 to +1.1] |
| | retarget | 10.22 | 10.97 | +7.8% [+6.2 to +8.1] |
| | restRetarget | 10.25 | 10.34 | +0.8% [−1.9 to +2.5] |
| | unmount | 2.60 | 2.66 | +2.6% [−2.6 to +3.5] |
| `createWards(rows)` | enter | 31.89 | 31.97 | +0.6% [−1.8 to +0.9] |
| | firstFrame | 7.38 | 7.61 | +2.8% [+1.2 to +3.0] |
| | leave | 11.15 | 10.45 | −6.0% [−7.8 to −5.1] |
| | until gone | 213.86 | 213.84 | −0.0% [−0.4 to +0.1] |

- **A list is inside the gate on every task,** and level with `<AnimatePresence>` to enter (0.6% over, from 11.4% at this work's baseline and 59.7% at the first run of all) and until gone, with its leave 6% faster.
- **A row allocates less than an `<AnimatePresence>` child now:** 70.3 KB a row a round against 72.7, where it was 78.0 against 72.6.
- **One ward is inside it on every task.**
- **The two-rune ward's retarget is the one number over it** (7.8% here, 5.5% the run before): the ward's own lookup of what's fixed over its config, at every key its target reads. Made a bit a key in the commit after this one.

**An audit against Solid 2's rules and the Effect-first ones** (cf4846f4), at the owner's word, over every line this work added (910 of them). One thing was wrong: the memo of `show` had been made to add to a counter beside it as its answer changed (0b4f52c9, a memo fewer for every ward with a `show`). Solid reports no such thing, since it's no reactive write; but a memo that writes as it runs is wrong the moment it's run without its result being kept. The count is now part of the memo's own value, worked out from the value before and nothing else: still one memo where there were two. And one `?.` on a moved line is a guard. Nothing else to change: no ternary, `??`, loop or native array method in the added lines; every effect has its two functions and returns nothing or a cleanup; no write and no `refresh` in a component's body, a memo or an effect's compute; no `ownedWrite`; no test allows a diagnostic. What it shares with the files it's in, and the review named before: `let` in a callback where the Effect-first table has a `MutableRef`, and `&&` in a condition where it has a named predicate, on a path where each ward's cost is what's being timed.

**A bit a key for what's fixed over a ward's config** (70ccd967). A view with anything fixed over it asked `fixed` at every read of every key whether the key was its own. I took that for what the two-rune ward's retarget paid, and made it a mask: a bit for each of a kind's keys, found once. A ward's `fixed` is whole as it's given, so a ward's view has one (`ConfigView.over`); a Reorder group's is filled in after it's handed to the view, as an element is given the group, so it's still asked at each read (`ConfigView.of`), which LW9 caught when every view had a mask. The paired run, nothing else timing beside it (cb3eb88e):

| 1,000 of | task | today | hooks | hooks over today |
| --- | --- | --- | --- | --- |
| `createWard(config)` | mount | 28.24 | 27.32 | −2.2% [−6.8 to −0.5] |
| | firstFrame | 8.29 | 8.18 | +0.2% [−2.1 to +0.4] |
| | retarget | 10.41 | 10.74 | +2.9% [+0.7 to +3.9] |
| | restRetarget | 10.18 | 10.07 | −1.5% [−2.0 to −0.0] |
| | unmount | 2.59 | 2.64 | +1.5% [−1.0 to +1.8] |
| `createWard(a, b)` | mount | 28.24 | 29.08 | +3.2% [−1.8 to +5.9] |
| | firstFrame | 8.29 | 8.28 | +1.3% [−1.0 to +3.3] |
| | retarget | 10.41 | 11.13 | +6.5% [+5.3 to +6.8] |
| | restRetarget | 10.18 | 10.37 | +2.8% [+1.2 to +5.9] |
| | unmount | 2.59 | 2.72 | +5.7% [+2.1 to +7.6] |
| `createWards(rows)` | enter | 32.07 | 32.23 | +0.7% [+0.2 to +1.8] |
| | firstFrame | 7.41 | 7.50 | +2.0% [−0.3 to +2.3] |
| | leave | 11.21 | 10.21 | −9.2% [−9.4 to −8.1] |
| | until gone | 213.87 | 214.51 | +0.1% [−0.2 to +0.4] |

- **One ward and a list are inside the gate on every task.** A list enters level with `<AnimatePresence>` and leaves 9% faster.
- **The mask didn't do what it was made for.** The two-rune ward's retarget is where it was (6.5%, after 5.5% and 7.8% in the two runs before), so the lookup wasn't what it paid for. I'd said it was without a profile of that pair, and was wrong.

**Where the two-rune ward's retarget goes.** A CPU profile of the two-rune ward beside the one-rune one, both the hooks', the same config in both. Under the profiler the second rune costs 1.13 ms a thousand at the retarget (12.08 against 10.96), 1.79 at the mount and 0.46 at a retarget from rest. At the retarget, 0.75 of it is inside the engine's own retarget (`Spine.ts`: a superseded leg giving up its keys, 0.31; a key's velocity as it's let go, 0.25) and 0.30 in the target's equality check, which resolves the config again. The hooks' own code is 0.14 (`read`, `rune.ts`). So the engine does more for a two-rune ward that resolves the same target, and nothing of the hooks' on the stack says why. What differs on the way there is how `animate` is read: the engine reads it several times as it resolves a target, and a key a rune gave beside the first was read each time through a function that looks across every rune.

**A key one rune alone gives is that rune's own value** (0b415386). Where no other rune gives the key and it's written plainly, what's fixed over the first rune is the rune's own accessor, called as the ward calls the first rune's own, or its value (`fixedFor`); a key several runes give, their `variants`, and a getter's are read across as before. Its first timing run isn't one: another session's test run started on the box partway through it, and its spreads are several times a clean run's. Two clean ones since, the second with one closure fewer for every ward (1e9ed09f, which a269cdce had added):

| 1,000 of | task | hooks over today, 0b415386 | hooks over today, 1e9ed09f | before (cb3eb88e) |
| --- | --- | --- | --- | --- |
| `createWard(config)` | mount | −3.4% [−5.0 to −0.3] | −1.9% [−5.5 to −1.4] | −2.2% |
| | firstFrame | −0.2% [−2.3 to +2.0] | +0.7% [−1.5 to +1.0] | +0.2% |
| | retarget | +3.4% [−0.9 to +4.1] | +4.9% [+3.9 to +5.8] | +2.9% |
| | restRetarget | −1.2% [−3.1 to −0.7] | −1.1% [−4.1 to −0.2] | −1.5% |
| | unmount | −2.4% [−4.3 to −1.5] | −0.2% [−2.5 to +2.9] | +1.5% |
| `createWard(a, b)` | mount | +0.9% [−1.0 to +1.5] | +2.9% [+1.4 to +4.7] | +3.2% |
| | firstFrame | +0.4% [−1.3 to +2.1] | +1.0% [−0.3 to +1.6] | +1.3% |
| | retarget | +3.9% [−0.1 to +4.7] | +6.3% [+5.3 to +7.1] | +6.5% |
| | restRetarget | −0.7% [−2.1 to +0.5] | −1.0% [−2.1 to +0.3] | +2.8% |
| | unmount | −0.6% [−3.0 to +1.9] | +1.9% [−1.0 to +2.2] | +5.7% |
| `createWards(rows)` | enter | +1.3% [−0.1 to +1.8] | +0.0% [−0.4 to +3.0] | +0.7% |
| | firstFrame | +12.3% [+10.8 to +12.9] | +10.3% [+9.2 to +11.8] | +2.0% |
| | leave | −8.9% [−10.0 to −8.2] | −7.6% [−8.1 to −4.5] | −9.2% |
| | until gone | +0.1% [−0.3 to +0.3] | −0.2% [−0.8 to +0.4] | +0.1% |

- **The second rune costs about a point at the retarget now, where it cost four.** The two-rune ward's retarget over the one-rune ward's: 3.6, 4.0 and 4.1 points in the three runs before, 0.5 and 1.4 in these two. Its unmount and its retarget from rest are level with one rune's. So that was it: the read across every rune, at each of the engine's reads of `animate`. Kept.
- **Against today's it's at the gate's edge, because one rune is.** A ward of one rune retargets 1.4 to 5.0% over today's ward across this work's runs, the same ward underneath, and 3.4 and 4.9% in these two; two runes are that and a point. The first of these runs has both inside the gate, the second has two runes over it (6.3%). What one rune's few per cent is hasn't been looked for.
- **A list's first frame reads 10 to 12% over in both, and 2% the run before.** Nothing a row does in its first frame changed between them: what a269cdce added to a row is made as the row is, or asked as it leaves. The time over is the collector's. In a profile, the stretch after a list's enter has more garbage collected for the hooks than for today's, and the stretch after its leave less: 2.24 ms more of 2.31 over in all at cb3eb88e, and 1.43 less; 3.78 more of 4.58 at the tip, and 1.22 less. The hooks' rows have the garbage of their entering collected sooner. How much of that falls inside the one frame the bench times is what this number reads, and it's on a knife's edge: a row allocates about 1 KB more a round at the tip than at cb3eb88e (71.1 KB against 70.1, by a sampled profile), a seventieth, and the first frame reads ten points worse. It has read 2.0, 2.0, 2.8, 5.8, 5.9, 6.7, 8.1, 8.2, 9.0, 10.3 and 12.3% across this work's builds with nothing else moving with it. A row still allocates less than an `<AnimatePresence>` child over a round (71.1 KB against 72.6), and a list's enter, its first frame and its leave together are level with today's (50.98 ms against 50.61). What would settle it is less garbage as a row is made: how a row's runes are read through is worked out for every row (about 0.7 KB of lists, closures and the record of it), where it's the same for every row of a list.

**Where it stands against the gate,** at the tip (1e9ed09f), by the two clean runs:

- **One ward: inside on every task.** It mounts 2 to 3% faster than today's.
- **Two runes: inside on every task in one run, its retarget over in the other** (3.9% and 6.3%), a point over one rune's where it was four.
- **A list: inside for its enter, its leave and its time until gone; its first frame over** (10 to 12%), the collector's, and 2% a commit before.

**After the three steps: whatever is still slower than today's, one at a time.** The owner's ask: the hooks as fast as components, or faster.

**A list's first frame was my own doing, and not the collector's** (1c40fec0). The paragraph above put its 10 to 12% down to where a collection falls. A profile of the stretch after a list's enter says otherwise: at the tip every row's `style` is worked out there through the hooks' wiring (`style`, `wired.style`: a millisecond a thousand in the ward's own style), and a commit before, none of it. a269cdce had a row asked, as its `animate` and `style` are read, whether it ends as it goes: whether its item is still in the list, and then whether it's mounted, each row reading both as it was made. The collection was that work's garbage. Whether a row can be hidden with its item still in the list is known for the whole list: only a `show` of the row's own does it. A row of any other list answers with a constant again; one with a `show` of its own is asked, and has a test now (HP32). Timed clean (2e9493de):

| 1,000 of | task | today | hooks | hooks over today |
| --- | --- | --- | --- | --- |
| `createWards(rows)` | enter | 32.24 | 32.07 | −0.2% [−2.2 to +0.9] |
| | firstFrame | 7.47 | 7.59 | +1.6% [+0.1 to +2.1] |
| | leave | 11.26 | 10.11 | −10.6% [−11.1 to −9.7] |
| | until gone | 213.67 | 214.53 | +0.4% [+0.2 to +0.5] |

A list is level with `<AnimatePresence>` or ahead of it on every task. And a number that moves ten points between two builds is to be profiled before it's explained: I explained this one by its history.

**One rune's retarget is the page's setup, and not the ward** (2e9493de). The hooks' ward under a provider, as today's is, against today's ward, in the same run as the pair with none:

| 1,000 of | task | hooks, no provider | hooks, under a provider |
| --- | --- | --- | --- |
| `createWard(config)` | mount | −2.9% [−6.3 to −2.1] | +0.9% [−0.9 to +2.5] |
| | firstFrame | +0.7% | −0.3% |
| | retarget | +3.4% [−0.3 to +4.3] | +0.8% [−1.5 to +1.4] |
| | restRetarget | −0.4% | +1.4% |
| | unmount | −0.7% | +0.7% |

Under a provider the ward is level with today's on every task. With none it mounts four points faster and retargets two and a half slower: a quarter of a microsecond a ward, which a sampled profile of the two can't place (its samples have them level). Not found.

**What more runes cost** (`bench:solid --runes`, 9493ab9c), asked by the owner. The hooks' ward against today's with the same keys in its one config: a fade's two, which the round animates, and gestures' targets (and for ten: `custom`, `exit`, `viewport`, `style`, `variants`), which nothing turns on. Before anything was done about it:

| 1,000 of | mount | retarget | restRetarget | unmount |
| --- | --- | --- | --- | --- |
| five keys, one rune | −1.3% [−3.2 to −0.8] | +4.2% [+0.8 to +4.5] | +0.6% | −2.6% |
| five runes, a key each | +14.4% [+11.6 to +16.7] | +6.4% [+4.9 to +7.0] | +1.1% | +0.4% |
| five runes, `initial` and `animate` each given by two | +17.7% [+14.5 to +18.5] | +12.8% [+10.5 to +13.8] | +6.5% | +1.6% |
| ten runes, a key each | +9.4% [+7.4 to +9.6] | +3.7% [+2.6 to +7.3] | +5.8% | +0.1% |

- **Runes cost as the ward is made:** about 6 µs a ward for five (47.65 ms a thousand against 41.09 for one rune of the same keys), where the keys themselves cost nothing over today's.
- **A read costs nothing more unless runes share a key:** two points at the retarget with a key each; thirteen where two runes each give half of `animate`, which is merged across them at every read, and the engine reads `animate` three times as it resolves a target.
- **The first frame isn't read here:** on these pages it ran from −26% to +33% within one run.
- **Where the 6 µs is** (a profile of the five-rune ward beside the one-rune one, 4 µs under it): 1.2 in working out how the runes are read through, four passes over them; 1.1 in the element's mount, where the gestures read their keys through a function made for each plain value; the rest in a pass over the runes for each thing only some wards have (a function rune, a follow, `props`, a `ref`, a `layoutId`, a `subject`, an `animate` to be taken by).

**What a ward's runes cost, less** (a44f5f2f, 130c573f, 5cddaa5b). One pass over the runes where there were four, each rune's keys listed once; a rune's plain value fixed over the first rune as it is, where it was a function called at every read; the pass notes which of the rarer keys it saw, so nothing looks across the runes for them again; and `isFunctionRune`, asked of every rune of every ward, is plain checks where it was a `dual` call. Three clean runs, hooks over today's ward of the same keys:

| 1,000 of | task | before (9493ab9c) | 130c573f | 5cddaa5b |
| --- | --- | --- | --- | --- |
| five runes, a key each | mount | +14.4% | +12.1% | +11.3% [+10.5 to +13.3] |
| | retarget | +6.4% | +5.4% | +6.2% |
| five runes, two keys shared | mount | +17.7% | +15.5% | +15.0% |
| | retarget | +12.8% | +9.8% | +12.8% |
| | restRetarget | +6.5% | +4.9% | +6.6% |
| ten runes, a key each | mount | +9.4% | +5.8% | +3.6% [+1.7 to +5.0] |
| | retarget | +3.7% | +4.9% | +3.4% |
| | restRetarget | +5.8% | +2.8% | +3.4% |

- **Ten runes are inside the gate on every task.** Five aren't at the mount, and that number isn't the runes' alone: on the five-key pages a collection falls in the frame after the mount for today's ward and for one rune (their first frame is 12.6 ms), and inside the mount for five runes (theirs is 9.5). A profile of the pair has it: 1.68 ms more of the collector in the five-rune ward's mount, and 2.10 less in the stretch after it. The two tasks together say what the runes cost: 56.18 ms against today's 54.18 for five runes (+3.7%, from +6.4% before), 67.45 against 65.04 for ten (+3.7%, from +8.5%).
- **It's the collector's because of what a ward of several runes allocates:** 2.2 KB a ward more than one rune of the same keys, by a heap profile, and it's enough to bring a collection forward. 1.5 KB is in reading the runes (a list of each rune's keys, a closure a rune, a descriptor a key), 0.4 in Effect's array functions behind them, 0.25 in the record of the runes, 0.2 in the mask. That's what's left to take: the runes read with no list or closure made (a plain loop, which lint keeps to the per-frame and mount-path files it lists), or not read at all for a rune `createRune` made, read once as it's made.
- **Runes that share a key are where they were:** `animate` given by two is merged at every read, and read three times a resolution by the engine. Nothing in the hooks changes that short of a memo a shared key; the engine reading it once would, for today's ward too, and that's core's.
- **A list gained by it too:** every row is a ward of three runes. Its enter is 1.9 to 4.5% faster than `<AnimatePresence>`'s in the two runs since, where it was level.

**A store given as a rune stopped being followed, and is again** (5cddaa5b). A key one rune alone gives beside the first is fixed as the rune's own value where it's written plainly, found by looking the key up. A Solid 2 store answers that lookup with the value itself (Solid 1's answered with a getter), so its value was taken once as the ward was made: 0b415386's doing, and no test had a store for a rune. HY7 has one now, written first and seen to fail. A store's keys are read where the ward reads them, as a getter's are.

**The standard pairs at 5cddaa5b,** clean:

| 1,000 of | task | hooks over today |
| --- | --- | --- |
| `createWard(config)` | mount | −4.6% [−6.7 to −4.0] |
| | firstFrame | +1.6% |
| | retarget | +4.6% [+3.5 to +6.7] |
| | restRetarget | +0.7% |
| | unmount | +0.0% |
| `createWard(a, b)` | mount | +1.7% [+0.3 to +6.0] |
| | firstFrame | +1.2% |
| | retarget | +6.2% [+4.8 to +7.6] |
| | restRetarget | +0.1% |
| | unmount | +2.5% |
| `createWards(rows)` | enter | −1.9% [−2.7 to −1.3] |
| | firstFrame | +1.5% [+0.9 to +2.0] |
| | leave | −10.9% [−12.0 to −10.7] |
| | until gone | +0.6% |
| `createWard(config)`, under a provider | mount | +0.9% |
| | retarget | +2.1% [+0.4 to +6.1] |

- **What's slower than today's now is the retarget with no provider:** 3.4, 5.9 and 4.6% for one rune in the three runs with the pair, against 0.8, −0.3 and 2.1% under a provider, and two runes are that and a point or two. Everything else of one ward, two runes and a list is level or faster.
- **It isn't what a provider builds at idle** (b24c7af7, backed out in fc3e7b73). A provider, once mounted, builds at the browser's idle time what its first element would: its gate, three interpolators warmed, its root section's Features. A page with no provider was given the same: its retarget read +6.1%, and its mount, 3 to 5% faster than today's before, +2.3%. Not found yet.
- **Size:** a hooks app is 2.2 KB heavier (gzip) than at the baseline (130.3 to 132.5, +1.7%), from 1.8 before these; today's 0.4.

**A rune is fixed once made** (cad09bc7, c9be40cb, 79dfaa1c). The owner's rule, settled 2026-11-27: *a rune is fixed once made. What changes is an accessor or a store; what depends on the ward itself is a function rune.* And keys are fixed at creation.

- **What's enforced:** `createRune(config)` freezes the object it's given and the plain data inside it (targets, transition, variants), in every build: setting, adding or deleting a key throws, and so does changing a value inside one. An object given straight to `createWard`, a function rune's config and a list's row's own are frozen with the data inside them as the ward is made, in development (79dfaa1c; below). A store, or Solid's merged or omitted props, isn't frozen: it's read through an object of the keys it has as the rune or ward is made, each a getter through it, so a key it gains later isn't read and a value it changes is followed. A getter or an accessor is read where the ward reads it. What's under `custom`, `layoutDependency`, `dragControls` and `subject` is the app's own: the key is fixed, what's inside isn't touched. A Stage's runes the same. HX1 to HX7, each written first and seen to fail.
- **Found on the way:** a getter in a rune, a store, or Solid's merged props was read in the component's body as the ward was made (Solid's `STRICT_READ_UNTRACKED`); a rune's keys are read once, untracked, now. And the base ward read its starting values in the component's body, which a store's target trips: untracked as a whole now (`ward.tsx`).
- **What it buys:** what a ward works out of a rune `createRune` made (its keys, whether it's to be joined, what each key is fixed as beside another rune) is worked out once, as it's made, and kept with it; where every rune of a ward is one, the answer for them all is kept too. Timed clean (80ad9415), hooks over today's ward with the same keys in one config:

| 1,000 of | mount | retarget | restRetarget | unmount |
| --- | --- | --- | --- | --- |
| five runes, each made by `createRune` | +3.4% [−0.3 to +5.6] | +6.8% | −1.1% | +0.1% |
| ten runes, each made by `createRune` | +1.1% [+0.1 to +1.7] | +3.5% | +3.4% | −1.1% |
| five runes, two of them object literals | +13.0% | +5.3% | −0.2% | +0.8% |
| five keys, one rune | +6.9% [−0.8 to +7.7] | +6.1% | +0.5% | −1.7% |

  Ten runes made by `createRune` are inside the gate on every task, and mount within a point of today's. Five mount within 3.4%. Their retarget is what one rune of the same five keys pays (+6.1%): the retarget with no provider, not the runes.
- **What it cost an object literal, and what's left of that:** a literal given straight to `createWard` is worked out as each ward is made, and 80ad9415 had it worked out for what only a kept rune needs as well (c9be40cb takes that out), and frozen in a build, for every ward. Timed back to back, clean:

| 1,000 of, mount | before (5cddaa5b) | frozen in a build (c9be40cb) | frozen in development (79dfaa1c) |
| --- | --- | --- | --- |
| one rune, a literal | −4.6% | +0.3% [−2.1 to +2.1] | −1.7% [−5.0 to −1.4] |
| two runes, literals | +1.7% | +5.2% [+1.7 to +6.2] | +4.1% [+2.2 to +6.2] |
| a list's enter | −1.9% | −2.2% | −2.4% |
| one rune under a provider | +0.9% | +3.9% | +2.9% |

  Freezing a literal for every ward in a build costs a point or two at the mount; the tip freezes them in development alone (79dfaa1c), the owner's to keep or take back. What's left over 5cddaa5b, a point to three, is within how far these pairs have moved between runs of one build (one rune's mount from −4.6% to −1.7%, two runes' from +1.7% to +4.4%), and isn't separated from it. A list's rows gained nothing and lost nothing: each is three runes, two of them the list's own literals.
- **A type bug found, not of this change, and fixed** (382f1349): a rune `createRune` made of any key typed by the ward's own config (`viewport`, `custom`, `layoutId`, `dragElastic`…) was one `createWard` refused under `exactOptionalPropertyTypes`, since the config's optional key read as its type `| undefined`. T3 gives a ward four such runes now.

**The no-provider retarget, and a grill on bringing the rest down** (2026-11-28). The bar, the owner's: within 5% of today's on every task. Settled in the grill: core may read each key once (its diff seen before the commit); object literals frozen in development alone (79dfaa1c, kept); several literals in one ward accepted (+4%, `createRune` the fast path); a hooks app's size within the size script's 1% line, trimmed last; a mount and its first frame reported together, and a multi-key ward's mount judged by what it allocates.

- **The no-provider gap was core's reads.** `bench:solid --setup` (b0d045be) times the hooks' ward under a provider against the same ward with none, under a context of Solid's that's nothing to Wardic, and with its page context built by the page itself. Two runs had another session's tests start beside them and were set aside (they hinted at the context); the third, clean, 21 reps with core reading each key once applied: no provider −0.6% [−3.1 to +1.9] at the retarget, under the other context −1.6%, built by the page +0.8%. All level. And against today's, one rune's retarget with no provider read +0.8% with the change, where it had read +3.0 to +4.9%.
- **Core reads each key once** (851081a1): `resolutionOf` read `animate` up to four times a resolution, `custom` up to six, `variants` twice; a config is a view whose getter works a key out at each read, and a key two runes give was merged at each. Retarget, hooks over today's, before and with it: one rune +3.0–4.9% → +0.8%; two runes +4.6–6.2% → +1.7%; one rune of five gesture keys +6.1% → +1.3%; five `createRune` runes +6.8% → +3.1%; ten +3.5% → +1.6%; five with `animate` given by two +12.8% → +6.2%. `bench:core` passes; every suite passes.
- **A memo of a key several runes give didn't help** (be5c37c1, backed out in 710eeff6): retarget +8.2% with it against +7.9% without, a retarget from rest +6.2% against +3.1%. With core reading once, the key is merged about once a Retarget; what's left is what sharing costs, two accessors and a merge where one rune gives one. `createRune`'s documentation says a key is best given by one rune.
- **What a five-key ward allocates** (V8's sampled heap profile, an element a round, 300 of each): today's 131,787 bytes; the hooks', one rune 134,097 (+1.8%), five runes made by `createRune` 133,772 (+1.5%), five literals 135,241 (+2.6%), five sharing two keys 137,317 (+4.2%). Within 5%: on these pages a mount and its first frame together read +7.6 to +11.6% only because today's ward's collection fell after both, and the hooks' in the first frame (their own time unchanged run to run). The bench reports a mount and its first frame together now (6fcb3477), which settles where a collection falls inside the two, not after them.
- **One rune's `variants` passed as written helps, and is kept** (8d3c770e). Where one rune alone gives `variants`, the ward's config hands that rune's own object on, as it does any other key one rune gives, where before it was merged into a new one. `bench:solid --runes`, 11 reps, hooks over today's, the commit before (710eeff6) against it, on a box with nothing else running: ten runes written inline, retarget +5.7% → +3.0%, from rest +4.7% → +1.2%, mount with its first frame +3.4% → +2.3%; ten made by `createRune`, retarget +2.0% → +0.3%, mount with its first frame +1.7% → −0.6%.
- **Trimmed for size, in four commits.** Each is the owner's answer in the grill: the bit a key over a ward's config taken out (a2444ae4: it moved nothing that was timed); the data inside a `createRune`'s rune frozen in development alone, as `createWard` does a literal (cb0aee9e); a ward keeping what a presence would take it by as data, the taking built by `createPresence` alone (ef242acd); and each hook that needs nothing set up an export of its own (e50065c3). The last is most of it: the hooks were exported by taking apart one object, which kept every hook in every app that imported any, so the first three left `takenLater`, `fixLater`, `targetAgain` and Solid's `refresh` in an app with no presence. `makeWard` still returns one object of them all, so an app that makes one keeps them.

  | App (`bun run size`, gzip KB) | before the base work (59539da4) | before the trims (80518eec) | after (e50065c3) |
  | --- | --- | --- | --- |
  | today's ward (`s2-instance-ward`) | 125.9 | 126.3 | 126.1 |
  | `createWard` (`h2-ward`) | 130.3 | 132.9 | 130.0 |
  | two runes (`h2-runes`) | 130.4 | 133.0 | 130.1 |
  | `show` (`h2-show`) | 130.3 | 132.9 | 130.0 |
  | `createWards` (`h2-wards`) | 132.3 | 134.9 | 133.0 |
  | `makeWard` (`h2-ward-made`) | | 136.6 | 136.3 |

  A hooks app with nothing set up is lighter than before the base work: the trims took 2.9 KB, and the base work had added 2.6. It's 3.1% over an app on today's `ward()`; one that makes a `makeWard` is 8.1% over it. (What `w` costs a hooks app, 4.6 KB above, is the elements' code, not a hooks app against a component app.)

  The trims cost no time. `bench:solid --hooks`, 11 reps, hooks over today's, the commit before them (80518eec, one clean run) against the tip (e50065c3, two clean runs); two more runs of the commit before had another session's tests beside them and were set aside:

  | 1,000 of | retarget | from rest | mount with its first frame | unmount |
  | --- | --- | --- | --- | --- |
  | one rune, no provider | +1.2% → +3.1%, +1.9% | +0.3% → +1.6%, −0.8% | −1.7% → −0.6%, −2.1% | +1.5% → −0.2%, +2.5% |
  | two runes | +3.4% → +4.1%, +3.4% | +0.2% → +1.2%, +0.5% | +2.7% → +2.1%, +3.2% | +5.4% → +4.7%, +5.2% |
  | one rune, under a provider | +2.1% → +2.2%, +2.0% | +0.4% → +1.6%, +0.1% | +4.0% → +1.4%, +3.6% | +2.0% → +5.1%, +3.9% |
  | a list (`createWards`) | | leave −12.0% → −12.3%, −11.4% | enter with its first frame −3.0% → −3.0%, −2.6% | |

  Each change is inside what one run moves from the next. One number sits on the 5% line in all three: a two-rune ward's unmount (+4.7 to +5.4%, about 0.1 ms over 1,000 elements), there before the trims as after; the second run of the tip has its quarter-point over 1.0 as well, which the gate counts as over. The unmount under a provider moves between +2.0 and +5.1% run to run.
- **A two-rune ward's unmount, profiled** (the owner's ask, 2026-11-28). An unmount here is 1,000 boxes taken off the page at once, `setShown(false)` and its flush, with no exit: Solid disposes each box, and each ward stops its fade and drops its engine state. `profile-hooks.ts` on the box, nothing else running. Over 8 pages of each kind, today's ward, one rune and two runes profile level (2.85, 2.86 and 2.85 ms), under the tool's floor of about 3% on one task. Over 40 pages of the two hooks kinds (160 rounds each, about 1%): one rune 2.81 ms, two runes 2.83 ms (+0.7%). Wardic's own disposal is level or lower, function by function (`endRun`, the ward's `dispose`, the engine's `dispose`, all within 0.03 ms); what's more is Solid's: unlinking a computation's sources (`graph.js`, +0.05 ms) and disposing owners (`owner.js`, +0.03 ms), a second rune being one more thing its reads follow. No collection falls in it for either. The timed run's three points over one rune aren't in the profile: nothing of Wardic's to take. A heap profile on the side (local, 100 elements, 4 pages): a two-rune ward allocates 2.1% more a round than one rune (103.5 KB an element against 101.3), half in the config view's getter reading the second rune's `animate` through what's fixed over the first (`config-view.ts`, +1.1 KB), half in reading the runes as the ward's made (`factsOf`, `joinedOver`, `readAll`, `readRune`). That's the mount's and the retarget's, not the unmount's.

**What two reviews of the base work found.** One against the repo's written standards, one against what was settled.

- **Standards** (cb3eb88e): the hooks add their members to the shared prototype as their module loads, which is module state and wasn't marked as it; a second interface with the shape of `waiters.ts`' `Listener`; a constant that was `constUndefined`; `poppedOf` with no word on what it's for. Left, and the probe's files have them throughout: `let` in callbacks, `&&` and `||` in conditions, the hooks branching on whether a ward keeps state in seven places.
- **What a ward did before this work and didn't after** (a269cdce), none of it pinned by a test, so each has one now, written first and seen to fail:
  - A callback on any rune but the first was never called (HY5): `onUpdate` on a second rune was asked for as an accessor and never told. Runes that give a callback beside the first are joined, as before bf0f21dc.
  - A ward a presence took ran its exit for an `<AnimatePresence>` above it too (HP30): the effect that keeps what its exit resolves from read `exit` before the presence took it.
  - A ward a presence took left without its exit on a component it was given to, `wardRef` (HP31): the component's driving ward was made over what the given ward was made with, and not what was fixed later.
  - A colour only `colors` reads wasn't found in an `animate` that's an accessor, for a one-rune ward with nothing set up (HY6): the Feature wasn't loaded, and a change to a colour in another space jumped.
- **Done and not asked for, taken back:** a row hidden with its item still in the list rests and is hidden again (`ShowState.ends` is asked as the row goes); the hooks' listener for a ward's landings stops at a failed one, as a listener for `settled` does.
- **Done and not asked for, kept:** several runes read through (bf0f21dc, 2528d5e4, 0b415386) are outside the three steps. And step 3 was done as a row's own wiring made lean, not as one presence for a list's rows: a row is still a `show` ward of its own.

**What it weighs** (`bun run size --base 59539da4`, the tip at 0b415386, gzip):

| App | before | after | change |
| --- | --- | --- | --- |
| today's ward (`s2-instance-ward`) | 125.9 | 126.3 | +0.3% |
| `createWard` (`h2-ward`) | 130.3 | 132.1 | +1.3% |
| two runes (`h2-runes`) | 130.4 | 132.1 | +1.3% |
| `show` (`h2-show`) | 130.3 | 132.1 | +1.3% |
| `createWards` (`h2-wards`) | 132.3 | 134.0 | +1.2% |

- **The speed cost 1.8 KB in a hooks app,** over the size script's line of 1% in all four. Minified, 3.9 KB of it is the binding's own (the hooks' wiring made lazy and taken later, the read-through, the mask) and 1.1 KB is more of Solid kept: `refresh`, which a taken ward's target is read again by, is the one thing of Solid's this work newly imports.
- **An app on today's ward pays 0.4 KB** for what the base carries for the hooks: the shared members' hooks, the mask, what's fixed later.
- Nothing was trimmed for size: it's the first thing to look at if this is kept.

## What was converted

Wave 1: 12 examples and the shell. Each keeps the class names and attributes the smoke test looks for.

| Example | Pieces it uses | Note |
| --- | --- | --- |
| `reading-progress`, `parallax`, `leaning-bar` | `createWard` with Live values in `style` | |
| `stock` | `createWard`, `settled()` | Its `wardRef` handle became the ward it spreads. |
| `spotlight` | `createWard`, `when("hover")` | The same. |
| `before-after` | `createWard`, `read`, `createDrag(ward)`, `.with({ ref })` | Two elements need their own `ref` beside the ward's. |
| `arrange-room` | `createWard` with `drag` | Its `<WardicConfig>` stays. |
| `reveals`, `before-hydration` | `follow`, `followers` | |
| `product-grid` | `follow`, `followers`, `createHover(card)` | Meets the following rule's limit (above). |
| `magnifier` | `follow`, gesture names passing to the follower | |
| `add-to-cart` | `show`, layout keys | Hides; no `<Show>`. |
| The shell, the example frame, the gallery | `createWard`, `follow`, one shared part | `iconButton` is a part used by three buttons. |

Already hook-based on `main`, so only running without a provider: `glaze-library`, `wall`, `checkout`.

**Wave 2,** eight more:

| Example | Hook | Pieces it uses |
| --- | --- | --- |
| `toasts` | `createToasts` | `createWards` with `pop: "bottom-right"`, `layout` |
| `browse` | `createShelf` | `createWards` with `pop`, `key` and `initial: false`, layout keys |
| `product-tabs` | `createTabs` | `createPresence`, a shared `layoutId` |
| `announcements` | `createAnnouncements` | `createPresence`, `createHover()` as a sensor |
| `delivery-faq` | `createFaqItem` | `createPresence` on whether it's open, with `pop` and `initial: false`, layout keys |
| `order-history` | `createOrderRow` | The same |
| `notifications` | `createNoticeRows`, `createNotice` | `createWards` with `pop`, `shown()`, `next("settled")` in an action |
| `cart-drawer` | `createDrawer`, `createCartLists` | Two `show` wards under one `<Show>`, two `createWards`, an optimistic store |

Hidden or removed, as the plan asked to record:

- **Hidden:** the notices' "Undo", the cart's empty note and the "View cart" link. None is a layout element.
- **Removed:** the cart's drawer and backdrop, as a dialog, with `<Show when={drawer.mounted()}>`; every `createWards` row and every `createPresence` ward, once it has gone; and the FAQ's answers and the orders' pieces, which were hidden first.

**The rule that came of it:** `show` hides, and suits what isn't a layout element. A layout element that comes and goes needs a new element each time, which `createPresence` and `createWards` give. A real version could have a hidden ward let go of its layout node, which would lift the rule; that's a change in the binding's ward, or in dom's projection.

**Not converted then, against the plan:** `product-detail` (above). It is now, in the leaving wave.

**A function part, run at last** (2026-11-24, at the owner's question: can a part be handed its ward and add to it, as a plugin would?). Until then `createPart(fn)` (then `part(fn)`) was built and executed by nothing. Two runs:

- **`spotlight`:** its turn toward the pointer is now a function part, `towardThePointer(degrees)`. It listens to its ward's `hover` and `hoverEnd`, keeps its own springs, and returns a `style`; `createSpotlight` joins it to the part that turns the light on. A check of the built page reads the same before and after: the light on, at 85% and 20% under a pointer at the card's top right, the card turned, and all of it back at rest once the pointer has left. The dev smoke passes it with no diagnostic.
- **In a list's rows,** tried on `browse` and taken out again: a `tilt` part beside `show`, `layout` and `pop`. A row turned under the pointer and went flat after it, and nine rows leaving together were still pinned 0 px from where they were.

What a function part can do: be handed the ward it's part of, listen to it, read it, give it to a sensor, and add to its config. What it can't: add members to the ward, or hand a value back to the code that made the ward. A `createX` hook does that.

**`part` is `createPart`** (2026-11-24, the owner's name). Three reasons it holds:

- **Its function is a hook's body.** It runs once for each ward the part is given to, as that ward is made and under its owner, and it's where a part calls `createSignal`, `createEffect` and `createSpring`. `create` says so, as it does on every hook beside it.
- **One prefix.** Everything a component imports is `create*`, so the whole API comes up under one word. One isn't: `useAnimateLayout`, the binding's own name, which `sort-by` imports.
- **`part` is a local's name.** The hooks' own code has `parts.map((part) => …)`, which shadowed the import; an app's would too.

What the name costs: every other `create*` here gives something live, for one element, and `createPart(fn)` gives a description any number of wards can take. Solid's `createContext` is the same kind of `create`, called once in a module for something made use of later.

**`createPart` takes a config too** (the probe's addition, not asked for; one commit, to drop if it isn't wanted). Given a plain config it returns that same object, and its only work is the checker's: the config is checked against a part's type where it's written. A plain object is still a part without it. What it changes, each a line of `hooks-first-types.ts` (T3):

- **A literal keeps its type.** The proposal's `spring` part was `({ transition: { type: "spring", … } }) as const`; without the `as const`, `type` widened to `string` and the error came at the `createWards` that took the part, not at the part. It's now `createPart({ transition: { type: "spring", … } })`.
- **A misspelt key is an error where it's written.** A plain object in a constant has no such check anywhere: `createWard` takes a constant with a key it doesn't know beside one it does (`{ animte: …, animate: … }` compiles).
- **Its keys complete** as a ward's config does.

Its type is the part's (`PartConfig`), not the literal's. A real version that types `read` across parts (T1) would keep the literal's, and would then have to check its keys another way.

**Every part kept in a constant is now written with it** (2026-11-24, the owner: "that way they can get the typed config"). The rule the examples keep:

- **A part in a constant is `createPart({ … })`.** Nothing else checks one there. Seventeen constants: five in the proposal's example (`fadeIn`, `grow`, `rise`, `lift`, `press`) and twelve across nine storefront examples (`add-to-cart`, `announcements`, `browse`, `cart-drawer`, `delivery-faq`, `notifications`, `order-history`, `product-tabs`, `toasts`). Each lost its `as const`.
- **A part written in the ward's own call stays a plain object:** `{ layout: true, pop: true }`, `{ show: open }`. That call checks it.
- **What isn't a part isn't wrapped:** a variants map given as `variants:` (`lighting`, `riseIn`, `turnOver`, `sides`), a target (`lift` in `product-grid`), a transition (`FILL`).
- **Parts are listed, not spread.** Seven calls spread a constant into a new object, `{ ...growIn, layout: true, pop: true }`; they're now `growIn, { layout: true, pop: true }`. The join does what the spread did, and a spread is left meaning one thing in an example, a ward going on an element. The owner had once read a spread part as possibly a ward.

The storefront typechecks with each constant typed as a part and not as its literal, so nothing there read a part's own keys.

`createWards` is now in four examples, and `createPresence` in four.

### Each example's own hook

**Rewritten 2026-12-01,** from the owner's grill that day (Q1–Q15, every answer theirs). Until then, by the rule of 2026-11-25, each example kept its state *and its wards* in a `createX` hook, and the component under it was markup that spread what the hook returned. This section's table listed 33 of those hooks and the wards each handed out; it's kept, folded, at the section's end. The rule that replaces it:

- **A hook holds state, and the runes that depend on it. A component, or a row's callback, makes the wards it spreads.** A ward is one Subject, so a hook that returns wards fixes which elements there are. Runes are what a ward is made of, and a ward made beside its JSX says what moves there.
- **A hook returns state** (accessors and actions), **runes that close over its state, rune factories** (`drifts(travel)`, `pulses(line)`), **and `createRuneWith` values** (`createOrbit`, `createSlideshow`). Never a ward.
- **Every ward is made in a component's body or a row's callback:** `createWard`, `createWards`, `createPresence`, `createBatch`, and a Reorder's rows. A follower is written out where it's made, `createWard({ follow: frame }, dims)`; no rune factory takes a leader.
- **A rune is made once for what it describes:** at module level if it depends on nothing, once in its hook if it depends on the hook's state, and by a factory per element if it depends on which element. Never in JSX or a spread.
- **A hook with no state goes:** its runes move to module level, and its wards to the component.
- **A hook that reads its own ward returns a function rune** (`createRune((ward) => …)`). Where the reading is the page's business, the component wires it.
- **`createReorder` may be made in a hook,** since its list is a rune with an API. The rows are the component's.
- **TSDoc and these findings say so.** Nothing enforces it: no lint, no development warning.
  - The hooks' own TSDoc states it, at the owner's word (2026-12-02): the module's header; `createWard`, where a ward is made and what an app's hooks give, with a follower written out; `createWards` and `createPresence`, made where their wards are drawn; and `createRune`, where a rune is made and why a hook that reads its own ward gives a function rune.
  - The storefront's hooks' TSDoc says what each returns.

**The sweep** (2026-12-01), one commit for each area. Of the storefront's 59 hooks, 26 went and one came (`createWishReorder`), which leaves 34, none of which makes a ward. A throwaway scan (`.tmp/sweep/hooks-making-wards.ts`) finds every `create*` function whose body makes one. Over the whole app it finds none now. Run as a check over four of the files as they were before (the orbit dial, the magnifier, rearrange and studio-year), it finds all 32 of their ward-making calls.

- **Gone, with no state of their own:** `createProductGrid`, `createMeter`, browse's `createShelf`, `createCartLists`, `createFaqItem`, `createOrderRow`, `createTabs`, `createSwap`, `createFold`, `createGallery`, `createSavedRows`, `createSpotlight`, `createReveal`, `createBanner`, `createRoomPiece`, `createLift`, `createNoticeRows`, `createMoveLines`, `createPages`, `createPieceTurn`, `createOrbitDial`, `createCartArrivals`, `createCrossover`, and the shell's `createIconButton`.
- **Replaced:**
  - The orbit dial's `createOdometer` is an `Odometer` component.
  - `createWishRows` is `createWishReorder`, which returns the list with its holds and drops wired to the wishlist.

The hooks that stayed, and what each returns now:

| Hook | Example | What it returns |
| --- | --- | --- |
| `createMagnifier({ image, zoom, size })` | `magnifier` | `tracks`, a function rune: the photo's hover, press and pan place the lens. `magnifies`, the lens's rune |
| `createLeaningBar({ pace })` | `leaning-bar` | `leans`, `runs`, `measure(el)` |
| `createReadingProgress({ container, minutes })` | `reading-progress` | `grows`, `minutesLeft()`, `progress` |
| `createParallax({ container, target })` | `parallax` | `drifts(travel)`, `progress` |
| `createCompare()` | `before-after` | `width()`, `frameRef`, `knobRef`, `onKeyDown`, and `slides`, a function rune: it steps the keys from where its handle is drawn, and a drag takes over from them |
| `createAnnouncements(messages)` | `announcements` | `current()`, `progress()`, `hovered`, `held()`, `toggle()`, `step()` |
| `createAddedNotice(ms)` | `add-to-cart` | `added()`, `show()`, `clear()` |
| `createDrawer()`, `createProductDetail()`, `createQuickView()`, `createPieceDetails()` | `cart-drawer`, `product-detail`, `quick-view`, `orbit-dial` | `open()`, `show(…)`, `close()` |
| `createPairings(piece)` | `quick-view` | `left()`, `dismiss(other)` |
| `createSizeGuide()` | `size-guide` | `open()`, `setOpen` |
| `createSort()` | `sort-by` | `order()`, `sortBy(next)`, `open()`, `setOpen` |
| `createDetailsTabs()` | `details-tabs` | `tab()`, `setTab` |
| `createOrderCard()` | `gift-note` | `open()`, `toggle()` |
| `createDelivery()` | `delivery-estimate` | `chosen()`, `choose(method)`, `way()` |
| `createSlideshow(pieces)` | `gallery` | A `createRuneWith`: a function rune that steps on a swipe, with `piece()`, `at()`, `go(to)` |
| `createToasts()` | `toasts` | `toasts()`, `show(kind, text)`, `dismiss(id)` |
| `createSaved()` | `saved` | Unchanged: `pieces()`, `empty()`, `failure()`, `move`, `remove`, `restore` |
| `createNotice(options)` | `notifications` | `swipes`, a function rune: a fling throws the card, and an action waits on its landing. `out()`, `undoable()`, `undoNow()` |
| `createTestTile()` | `test-tiles` | `turned()`, and `turns`, a function rune: a tap turns it over |
| `createShelf(pieces)`, `createShortlist(pieces)`, `createSideBySide(pieces)` | `shelf-grid`, `shortlist`, `side-by-side` | `order()`, and `list`, the `createReorder` |
| `createSharedWishlist()` | `wishlist` | Unchanged |
| `createWishReorder(wishlist)` | `wishlist` | `list`, its holds and drops told to the wishlist |
| `createArchiveSearch()` | `archive-search` | `query()`, `search(text)`, `shown()`, `columns()`, `height()`, `fit(el)` |
| `createStudioYear()` | `studio-year` | `measure()`, `family()`, `show`, `pick`, `shown()`, `top()`, `yOf(glaze)`, `pointed()`, `point(glaze)` |
| `createRearrange()` | `rearrange` | Its state; `loadDrag()`, for the page's `wardic.with`; `inside`, a rune; and `times`, a function rune that hears `ready` |
| `createOrbit(count, options)` | `orbit-dial` | Unchanged: a `createRuneWith` |
| `createPieceInfo(piece)` | `orbit-dial` | `fetch()`, `pulses(line)` |
| `createAddToCart(piece)` | `orbit-dial` | `copy()`, `add()`, `adding()`, `ended()` |
| `createCounting(value, step)` | `orbit-dial` | Unchanged: a memo |

What the sweep showed:

- **Five hooks read their own ward,** and each now returns a function rune: `createMagnifier`, `createNotice`, `createTestTile`, `createRearrange` and `createCompare`. The last was found by the sweep's review: its first conversion had the component reset the hook's aim on a drag's start, the hook's own business wired from outside it. A function rune runs once for each ward it's part of, so one made at module level serves every card: the spotlight's `tilts`, `towardThePointer(8)`, is made once for three cards, and each card still has its own springs.
- **One reading is the page's business:** `studio-year`'s Batch hovers. A Batch has no function rune, so the component wires `points.when("hoverStart")` to the hook's `point(glaze)`.
- **A component is where a page's ward maker goes too:** `rearrange` calls `wardic.with(room.loadDrag)` in its component, since its wards are the component's.
- **Followers written out read better than the factories they replace:** `createWard({ follow: banner }, risesIn)` in place of `line()`. One example added runes to a line, `line(nudges)`; that is now `createWard({ follow: banner }, risesIn, nudges)`, and nothing is special about it.
- **Solid 2 was tidied on the way:**
  - Derived values read in several places are memos: the dial's and the dots' `front`, `studio-year`'s `named`, and reading-progress's whole minutes, so its words change only as a minute passes.
  - A rune's runes are read once with `untrack`, as in `Lift` and `Odometer`.
  - `.with(…)` is called in the body and not in the spread.
  - Every ternary in a touched file went, replaced by a lookup record, `<Show>`, `wordOf(…)` for an `aria-*`, or an `if`. `wordOf(value)` (`lib/words.ts`, over Effect's `Bool.match`) gives a boolean's word, `"true"` or `"false"`, typed as the word: it's how all 38 of the app's `aria-*` states and `{ true, false }` lookups read, where each was `String(value) as "true" | "false"`. Two were missed at first and found by the review, in announcements and stock. The one left is the draft example's own line in its test, kept for a reader who knows no Effect.
  - A rune is made once even when it's made in a component: before-after's two labels share one `showsWhile(held)`, and the odometer's places one `turns`.
- **The checks, for each area:** the storefront's typecheck; the production smoke, 97 of 99, the two scenes that fail on the baseline too; the attribute audit, 0 stray attributes on 48 routes; and the smoke's screenshots compared with two baselines taken first.
  - Two runs were spoiled by a busy host (FL Studio and Voicemeeter running on Windows). One failed wishlist, lifted-tiles and kintsugi as well; each passed alone and in the next full run. The other stopped at fire-the-kiln, waiting 30 s for its button, which is there alone. The final run, on everything, is 97 of 99.
  - Each page shows its own `Demo.tsx`, so the screenshots are compared above the code panel. Within that, only the baselines' own noise differs: the leaning bar's ticker, the glaze library, the order history and the wishlist.
  - The magnifier, the spotlight, the test tiles and the notifications' swipe and undo were driven in a browser (`.tmp/sweep/check-live.ts`).
- **Rune names made alike** (2026-12-02, at the owner's ask: each file keeps its own definitions, under names that match across files).
  - **The grammar:** a rune is named for what its element does, as a verb (`fades`, `risesIn`, `lifts`, `gives`, `travels`); a rune that only sets a transition is named as an adjective (`springy`, `snappy`, `soft`, `slow`).
  - **One name for one behaviour, in every file.** The values are each page's own:
    - `resizes` (`layout: true`) and `travels` (`layout: "position"`);
    - `stepsOut` (`pop`), with `stepsAside` and `travelsAside` for `pop` with each layout;
    - `entersLater` (`enter: false`);
    - `fades`, `fadesIn`, `fadesOut`, `fadesUp`, `risesIn`, `slides`, `slidesIn` and `grows`;
    - `lifts`, `gives` (a press), `nudges` (a hover's lift and a press's give), `dims`, `opens`, `arrives` and `leads`.
  - **What changed:**
    - `{ layout: true }` was `resizes`, `settles` or `slides`, and the gallery's sideways `travels` is `slides`.
    - delivery-faq's and order-history's `stepsOut` also held `layout: "position"` and `enter: false`, so it's `travelsAside` and `entersLater`.
    - A noun or a participle became a verb: the wishlist grip's `handle` is `brightens`, and `shadow` is `castsShadow`.
  - A throwaway inventory (`.tmp/sweep/rune-names.ts`) finds 148 runes in constants, and no config under two names.
- **Found on the way, and not the sweep's:** a pointer resting on a spotlight card as the page loads starts no hover there until it leaves and comes back. HEAD's spotlight, built and probed the same way, does the same.

<details>
<summary>The hooks before 2026-12-01, each handing out wards</summary>

| Hook | Example | What it returned | Made |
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
| `createProductDetail()` | `product-detail` | `showing()`, `open(piece)`, `close()`, `frame`, `backdrop`, `text`, `twins(piece)` | Once; `twins()` once a card, and once in the view |
| `createPages(outlet)` | `waiting` | A ward for each page on the page | Once a layout |
| `createPieceTurn(piece)` | `catalogue` | A ward for each piece on its page | Once a piece's page |
| `createGallery(pieces)` | `gallery` | `photos()`, `piece()`, `at()`, `go(to)` | Once |
| `createQuickView()` | `quick-view` | `showing()`, `open(piece)`, `close()`, `view`, `backdrop`, `panel`, `pairings(piece)` | Once |
| `createPairings(piece, view)` | `quick-view` | `rows()`, `dismiss(other)` | Once a view, through `pairings(piece)` |
| `createSizeGuide()` | `size-guide` | `open()`, `setOpen`, `showing()`, `guide`, `shade` | Once |
| `createSort()` | `sort-by` | `order()`, `sortBy(next)`, `open()`, `setOpen`, `showing()`, `list`, `card()` | Once; `card()` once a card |
| `createDetailsTabs()` | `details-tabs` | `tab()`, `setTab`, `panel()`, `underline()` | Once; `panel()` and `underline()` once a tab |
| `createShortlist(pieces)` | `shortlist` | `list`, with its `rows()` | Once |
| `createSideBySide(pieces)` | `side-by-side` | `list`, with its `rows()` | Once |
| `createShelf(pieces)` | `shelf-grid` | `list`, with its `rows()` | Once |
| `createSharedWishlist()` | `wishlist` | `order()`, `me()`, `lastMove()`, `problem()`, `reorder`, `hold`, `drop`, `release`, `reset` | Once |
| `createWishRows(wishlist)` | `wishlist` | `list`, with its `rows()`, and `grip(row)` | Once, under the page's `<Loading>`; `grip(row)` once a row |
| `createMoveLines(last)` | `wishlist` | A ward for each line on the page | Once, under the foot's `<Loading>` |
| `createLift(subject, ...more)` | `lifted-tiles` | Nothing to spread: its ward is on the element it's given | Once a tile, in `Lift` |
| `createFold(subject, open)` | `gift-note` | Nothing to spread | Once, in `Fold` |
| `createOrderCard()` | `gift-note` | `open()`, `toggle()`, `card`, `lines`, `button` | Once |
| `createSwap(current, way)` | `delivery-estimate` | A ward for each element in the slot | Once, in `Swap` |
| `createDelivery()` | `delivery-estimate` | `chosen()`, `choose(method)`, `way()`, `mark()` | Once; `mark()` once a method |

What those hooks showed, then:

- **A hook that hands out wards returns a function,** `card()`, `piece()`, `line()`, `layer()`, called once where each element is made. A ward is made once an element, so the call can't sit inside the spread.
- **An element that needs its own `ref`** takes its props from a function, `frame()` and `handle()`, which is the ward's `.with({ ref })`.
- **`line(...parts)` takes more parts,** so one line of the banner adds a hover and a press to what the hook gives it. It's the one place a converted example joins parts.
- **The smoke test reads the same** after the move: 81 of 83, the two scenes.

</details>

### What a hook is given is a memo, where it's worked out

From the owner on 2026-11-24, who asked for the proposal's `createShop(() => props.products.filter(…))` to be a `createMemo` and for the examples to follow Solid 2's conventions. The rule the examples now keep: a hook takes an accessor, and one that's worked out from other state is a memo, never a function written in the hook's call.

Two reasons, both Solid's:

- **A list written as a function is a new list each read.** `createWards` reads its `each` wherever it needs it; a memo works the list out once a change and hands every reader the same one.
- **A memo compares, a function doesn't.** A row's `() => open() === order.id` re-runs every row's readers whenever `open` changes. As a memo, a row is told when its own answer flips, which is Solid 2's own example for a memo (`createMemo(() => status() === "active")`).

Where it changed, five places in all:

| Where | Was | Is |
| --- | --- | --- |
| The proposal's example | `createShop(() => props.products.filter(…))` | `const shown = createMemo(…)`, `createShop(shown)` |
| `cart-drawer` | `suggestions`, a function over the lines, given to `createWards` | A memo |
| `delivery-faq` | `createFaqItem(() => isOpen(index()))` | `const opened = createMemo(…)`, read by the hook and by `aria-expanded` |
| `order-history` | `createOrderRow(() => open() === order.id)` | The same |
| `stock` | `createMeter(() => props.left() / SHELF)` | `const share = createMemo(…)` |

What stays a function: an accessor that only reads (`each: () => options.lines`, `root: () => panel`), and a key of a config (`animate: () => ({ scale: … })`, `show: () => …`), which the ward reads in a computation of its own.

The converted examples were also read against the rest of Solid 2's rules, by search: no props destructured, no one-function `createEffect`, no Solid 1 name, and no accessor passed as a prop but `stock`'s `left`, which is `main`'s.

### Gesture state goes through a sensor

The rule for every converted example, from the owner on 2026-11-24: where an example needs a gesture as state, it reads a sensor given the ward (`createHover(card)`, `createPress(card)`, `createDrag(card)`), and never keeps a signal fed by a start and an end event. `when` stays for what needs the event itself: its point, its release, a tap to act on.

Where the converted examples stand:

| Example | What it reads | How |
| --- | --- | --- |
| `product-grid` | Whether a card is hovered | `card.hovering()`, the ward's own read since 2026-11-25; `createHover(card)` before it, in place of two effects and a signal |
| `before-after` | Whether the handle is held | `createDrag(handle)`, as on `main` |
| `magnifier` | The pointer's point at each move | `when("hover")`, `when("pressStart")`, `when("pan")`: events, kept |
| `spotlight` | The pointer's point, and its leaving | `when("hover")`, `when("hoverEnd")`: events, kept |

**Two places a sensor doesn't reach yet,** both on hooks now, and both keeping the signal the rule says not to:

- `studio-year` keeps the hovered point of a Batch from its `hoverStart` and `hoverEnd`. No sensor takes a Batch and gives its hovered member.
- `wishlist` keeps the held piece of a Reorder group from its `holdStart` and `holdEnd`. No sensor reads a group's hold.

Animation state is the same shape: `stock` read `isPending(() => fill.settled())` for "filling", and reads `fill.animating()` now (*Reads on the ward*).

## Small decisions made along the way

- **`makeWard` is a separate function** in `hooks/make-ward.ts`, beside today's `createWardic`. Putting the hooks on the binding's own instance would add them to every app that makes one.
- **`makeWard` is one call for the page and its Features,** the owner's choice over a `setupWardic` at the entry and an instance beside it. `make*` is called once, in a module, as `Wardic.make` is; `create*` in a component, where Solid's own primitives are. Its `features` are its wards' to bring: the page's own section gets none.
- **`w` is asked for, with `elements`.** The owner wants `makeWard` to set the components up too. A flag (`elements: true`) would put the elements' code in every page; a value the app imports lets a bundler leave it out of a page that names none. The size table gives what it's worth. The alternative is a `makeWard` that always returns `w`, at that price to every hooks-only page.
- **`wardic.with(features)`** is how a module asks for more Features on the same page. The storefront has five such modules (`sf:lib/wardic.ts` and four beside it), so only the pages that lay out, drag or pan ship that code. Calling `makeWard` again would also work and would set the page's settings a second time, the last call winning.
- **The module that calls `makeWard` has to load before anything renders.** The storefront's `App.tsx` imports `sf:lib/wardic.ts` by name for that. Under a dev server, an edit to that module makes a second runtime for the wards made after it: the first is never disposed, as the page's is kept for the page's life.
- **`follow` is read from the plain parts only.** A `createPart(fn)`'s ward is made before that part's config is known.
- **A `createPart(fn)`'s ward is a Listening ward the finished ward drives,** the mechanism a `wardRef` uses (#349), so its `when`, `next` and `read` are the finished ward's.
- **A leader that only names its variants** gets an empty set of them (above).
- **A hidden ward rests at its `initial`,** set at once, when its `exit` went somewhere else, so it enters from `initial` each time.
- **`createWards` rows** are made under a root of their own, owned where `createWards` was called. A function among its parts is called for each row.
- **The hooks' doc examples are indented text, not fences.** `site/test/solid-examples.test.ts` (EX6) compiles every fence and `@example` in the binding's doc comments against the package's public exports, which the hooks aren't among.
- **An extra server check, HF3,** beyond the two agreed: what a ward made of parts renders. It was the fastest way to see the hooks work before the storefront did.

## The impact map

From reading the code before anything was built.

| Piece | Inside the Solid 2 layers? | Note |
| --- | --- | --- |
| `makeWard`, the page owning the runtime | Yes | `runtime.ts` is shared with Solid 1: called, not edited. |
| `createWard(...parts)` | Yes | Its own function: the variadic form collides with `ward(config, { parent })` and the Stage's accessor Subject. Solid 1's binding has a `createWard` of its own, which a Solid 2 app never imports. |
| `follow`, `followers` | Yes | As built. A flag in core would lift the limit above. |
| `show` | Yes | A Scene object's exit is the precedent. |
| `createWards`, `createPresence` | Yes for the default and `wait` | `popLayout` needs dom to export helpers that are private today. |
| State reads (`hovering()` and the rest) | Yes | Stage 2. |
| The `frame` key | Yes, as Live values in `style` | Its value loses to an `animate` on the same key, which is the rule chosen. |
| The Stage without `<WardicStage>` | Yes | `stage.ward` exists already. |
| One `layout` ward that flies | Yes | A swap within one update already carries on (ADR-0046). It throws while the old element still exits. |

**Shared with Solid 1,** so not to be edited: about 20 files, among them `runtime.ts`, `element-style.ts`, `ward-keys.ts`, `motion-props.ts` and `stagger.ts`. Foldkit and `@wardic/object` import nothing from the binding.

**What a real release would touch.** The hooks sit beside today's API, so today's docs and tests stay true. Beside them:

- 46 of the 66 Solid reference pages and 14 of the 18 guides describe what this is an alternative to.
- The storefront uses `<AnimatePresence>` in 21 files and `w.*` in 37.
- About 8 to 10 ADRs would need amendments, and about 12 `CONTEXT.md` entries would be new or amended.

### Installing: `@wardic/solid` alone, once the hooks lead

The direction the owner set (2026-11-27), for when the hooks become the main way to animate with Wardic: an app installs `@wardic/solid` and nothing else. Not done on this branch.

- **Where it stands.** `@wardic/core` and `@wardic/dom` are regular dependencies of `@wardic/solid`, so they come with it, and a hooks app with nothing set up imports from neither (`makeWard`'s Features come from `@wardic/solid`, its `env` defaults to `DomLive`). `effect` is the one left: a required peer (`^4.1.4`) of all three. npm 7+, pnpm 8+ and bun install it on their own; yarn only warns, and the install docs have to name it.
- **The change.** `effect` becomes a regular `dependency` of `@wardic/solid`, the same range. Core and dom keep it as a peer, which a package manager fills from their parent's dependencies. A changeset goes with it: it changes what the package ships.
- **What it costs.** An app on a matching Effect 4 dedupes to one copy; one on another version ships two (Wardic's share is about 92 KB minified in `h2-ward`). Anything an app builds with its own Effect and hands Wardic (an Environment, #83's Effect API) needs the same copy, which a peer guarantees and a dependency gives only when deduped. A hooks-only app never touches Effect, so it meets neither. An Effect app can pin its own version with an override.
- **Not the route:** bundling Effect into the published files, which would duplicate it for every app that already uses Effect.
- **Also before launch.** The hooks entry isn't in `@wardic/solid`'s `exports` yet (`.`, `./v1` and `./unstable/v2`); an app in this repo reaches it by an alias. It needs one, `@wardic/solid/hooks` or wherever the hooks land.

## Decisions the proposal reopens

Each was made for a reason. This table is for whoever proposes the idea: nothing here has been changed.

| What the proposal does | The decision | What the probe showed |
| --- | --- | --- |
| A follower keeps following when it names its own gesture | ADR-0007 (#618) adopted Motion's rule: "Rejected: keeping Wardic's rule." | Done in the hooks' own layer, with elements' rule untouched. Its limit is above. |
| `follow` as a config key | ADR-0046 (#349) and ADR-0073 kept `parent` an option: moving it was "a breaking change to `@wardic/solid` 2.x". | Not breaking in a new function. |
| `show`: a presence where the ward is made | ADR-0046 (#349): "Presence is the element's … Rejected: the presence where the ward is made." | Works for one element; the layout projection isn't told yet. |
| A ward on a new element while its old one still exits | ADR-0046 (#349): one element at a time. | Not reached in wave 1. |
| `createWards` | ADR-0048 rejected a presence keyed by a `<For>`'s items, and a presence-owned render function. | Built; four examples use it. |
| `show` and `createWards` on a Stage | ADR-0073 rejected a join option on `ward`, and a keyed list of scene objects. | Left as they are, by the plan. |
| A function as a part | ADR-0045 (#259) refuses a whole config given as a function. | `createPart(fn)` marks one; a bare function is still refused. |
| A `frame` value against `animate` | ADR-0043: "the entry wins." | The plan follows it. |
| The names `follow` and `followers` | `CONTEXT.md` uses Lead and Follower for the two `layoutId` twins. | For the naming round. |

## What a component does that its hook doesn't, and what closes it

Read out of the code on 2026-11-27, at the owner's word. Read again on 2026-11-28, after `setupWard`, `makeWard` asking for its Features and the export split: most lines held, some had changed, and four were missing, each marked below. Then settled in a grill the same day, 52 answers, each the owner's: the hooks close every gap, so they can be the main way to animate with Wardic.

**The rules it set.**

- **A primitive first.** Each gap is closed by a hook, a rune key or an option the hooks' entry exports. A component may stay, or come back, as a utility, built only from those exports (Q1, Q6); a check keeps its files importing nothing private.
- **Three verdicts:** closed (a primitive, with tests), a utility over primitives, or dropped, its reason here (Q2). Whether a component survives as a utility is decided gap by gap (Q7).
- **The bars:** a test written first and seen to fail, at a seam agreed for that piece; the 5% gate on a timed path; the size script's 1% line, nothing added to an app that doesn't use it (Q3).
- **Out of scope:** the Stage, Solid 1 and Foldkit (Q4). **No component is deleted** until every gap it covers has closed, and then at the owner's word (Q5).
- **One shape for every scope:** a `create*` hook returning a value with `within(fn)`, its component a one-liner over it (Q47). A hook can't scope the rest of the component it's called in: a Solid 2 component has no owner of its own (`createComponent` is `untrack(() => Comp(props))`), so a context set from its body would land on the owner around it, and on every sibling made after it. `within` is Solid's own context provider around `fn`.

**Presence,** built in this order (Q21):

| Gap | Verdict |
| --- | --- |
| A ward with an `exit` and no `animate` leaves at once | A bug: taken by its `exit` (Q16) |
| `usePresence()`'s `safeToRemove` | A public hold on a ward's leave, handing back its release, built on the hold the hooks keep already (Q15) |
| What its author doesn't remove, a router's page; and, found on 2026-11-28, a hook ward under `<Presence>` never sees its own leave (`shown()` stays true, no exit events) | `createPresenceScope()`: a value with `within(fn)`, `exiting()`, and `next`, `each` and `when` of its exits (Q9, Q47). Made at module level if wanted, keeping nothing on a server, one boundary a scope (a second while the first is on the page warns in development, SW1). **As built** (Q53, the owner's word once the first sketch failed against a router, which ends the leaving page's owner as it switches): `within` is `<AnimatePresence>`'s controller round `fn`, which runs each ward's exit from the record it registered, after the page has ended; `<Presence>` is a one-liner over a scope, its own or one it's given (`scope={…}`, for a scope shared from where a router is). A ward made under one hears its own leave by a presence watch, as `usePresence` does: `shown()` false and `exiting()` true from its exit's start, its exits on waiters its owner's end doesn't end, and `hold()` (the code review, c63cbca0). Not built: `leaving()` (its word is `exiting()`, a ward's) and `leave(element, release)`, a utility's way in that `<Presence>` over the controller doesn't need |
| `subject` has no Starting style on a server | By design (the code review, the owner's word): a ward given its Subject never rendered that element, so it can't style it in a server's markup. What's on the page as it opens has no entrance (`enter: false`, a list's `initial: false`). "Closed with Q9" held for `<Presence>` over `createWards` with `subject` rows, the shape not built |
| A Batch's leaving members | Members that are a `<Presence>`'s own children leave by their exits, as under `<AnimatePresence>` (HW5). Members inside a child that leaves don't, under either: a Batch registers each member with the presence by its key, for that member's own leave (`memberFor`, dom's `BatchMembers`), so a page that leaves stays only for its own exit and goes with its members as they were. Moved to the `createBatch` rework, as dom's, at the owner's word (Q19) |
| Found on 2026-11-28: a ward inside a `createWards` row or a `createPresence` value, not following it, goes with it unexited | Every row, and every presence value, is a scope for its own element (Q20), measured against the 5% gate: judged, for a multi-key ward's mount, by its allocation, as Q7 and Q10 have it (+0.13%; its time read +5.9%). One with no exit of its own waits for what's inside it too (the code review, 79c50051) |
| `propagate` | A follower's own `exit` runs when its leader leaves, and the leader waits for it (Q12) |
| `wait` over a list | A `wait` option on `createWards`, tested on a set swapped row by row, staggered (Q10) |
| One handle for every leaver | `when("exitComplete")` on what `createWards` and `createPresence` return (Q13). A row hears its own through a function rune already |
| `presenceAffectsLayout={false}` | `affectsLayout: false` on `createWards`, `createPresence` and the scope (Q14): HP54 to HP57, and SL1 for the scope |
| `initial={false}` for every ward below | Kept per ward, per list and per presence. A follower takes its leader's `initial`, `false` included (core's `initialOf`); tests pin it under an `enter: false` leader and presence (Q11) |
| A view opened again waits out its close | By design (Q17): once it has handed its `layoutId` twins home, turning round would bring back a view with nothing in it. An app that wants the two at once uses `createWards` keyed per opening (untested). The owner is trying it further |
| `useIsPresent()`, `usePresence()`, `usePresenceData()` | Dropped (Q52): what cares about leaving has a ward, one with no motion if it needs none (`root.exiting()`, `root.hold()`). Under `<Presence>` those held only once a ward heard its own leave there (the code review, c63cbca0); read where code still runs, as `useIsPresent`'s caveat says of its own |

The names stay in the domain's word (Q18): `createPresenceScope` and `<Presence>`. Threshold read as a value crossed, as a scroll's; warden, vigil, passage and sanctum were turned down.

**As built, and what was tried beside it** (2026-11-28):

- **`within` keeps today's records** (Q53). A router ends the leaving page's owner as it switches, wards and all (HR18), so a scope can't make the wards inside run their exits by wiring them then. Each ward registers a record as it mounts, and the scope's controller runs its exit from that after the page has ended. Tried beside it, at the owner's ask: each ward made in a root of its own (`runWithOwner(null)`), playing its own exit when the scope takes it (branch `probe/roots-proto`). It needed five ways round Solid's rules for the plain case alone (nothing made in an effect's callback, no settle outside a component being made, `refresh` refused under an owner, no exit events without a presence, and a frame torn by an effect's write), and on the box, 1,000 rows each with its own ward, it cost 8% less CPU to enter and 3.6 times as much to leave (39.4 ms against 141.6), its exits ending 11% later: taking a ward late makes its whole wiring as it leaves.
- **Rows as scopes** (Q20) is built as a registry of wards by element, set as each is handed its element, and a walk of a leaving row's element: the wards in a row are still alive as it leaves, since a list keeps a leaving row until its exit lands. A rough version (branch `probe/q20-rough`) on the box: nothing measurable on any page, against the probe's tip; taking a live ward late costs about 0.1 ms a ward, paid only by a row with wards inside it, as it leaves. As built (793ccd20), against the commit before it, both runs clean on the box: retarget, unmount and a list within a point or two (a list's leave 16.6% faster than today's, from 12.2%); one number on the gate, a two-rune ward's mount with its first frame, +5.9% from +3.2%, its upper quarter at +14.5%. By the rule set for a multi-key ward's mount (Q7, Q10), its allocation: 93,754 bytes an element a round before, 93,875 after (+0.13%), +1.8% over today's ward; one rune +0.25%. The collector's, then, not Q20's. +1.1 KB gzip on a hooks app (+0.8%).
- **The rest of Presence**, each test-first at the seam agreed for it, its test seen to fail first (or, for a pin of what already held, seen to fail once the test was made wrong), and the hooks' suites passing after each:
  - **Propagation** (Q12, 20df3909, HP46–HP48): a follower with an `exit` of its own runs it as its leader leaves, a presence's value or a list's row, and the leader waits for it. A leader that comes back brings it back. +0.2 KB gzip.
  - **`wait` over a list** (Q10, ab20b54a, HP49–HP51). A row's `index()` read as the row is made (by a stagger in its row's function, or by the Features reading its accessors) threw before the list's places existed; it now gives the place the row is being made at.
  - **A list's and a presence's own exits** (Q13, e7f190fd, HP52–HP53, T16): `next` and `when` on what `createWards` and `createPresence` return, `"exitStart"` as the first row starts leaving and `"exitComplete"` once the last has gone, rows that left together one leave. +0.2 KB gzip on a list app.
  - **`affectsLayout: false`** (Q14, c2125f76, HP54–HP57, T17) on `createWards`, both its forms, and `createPresence`. A row or a presence's ward then tells the layout projection nothing as it's hidden, popped, shown again or gone, and a `layout` element beside it moves at once. On the page only: a Stage's list and presence refuse it in their types. Nothing in size.
  - **`enter: false` reaches a follower** (Q11, f0582c95, HP58–HP59): a follower takes an `enter: false` leader's, and so does a leader with its follower under `<Presence enter={false}>`; one that comes later enters with its follower.
- **Found building Q14, then built at the owner's word:** a `createWards` row that entered didn't move a `layout` element after it by animation. It jumped, where under `<AnimatePresence>` it slides (PAV2), and so does what's after a `createPresence` value that comes on. A row's mount told the projection nothing ("the projection hears of itself" holds only for a row with a `layout` node of its own). Now a row made after the list's first rows tells it as it mounts, unless the list says `affectsLayout: false`; the first rows are laid out with the page, as `<AnimatePresence>`'s are (HP60–HP61). The projection queues one pass for any number of rows told at once. +0.1 KB gzip on a list app; untimed, since the bench's hooks pages build no `layout`, where it costs a row that comes later one lookup and two writes.
- **The code review's two findings, built at the owner's word** (2026-11-28), each test-first at seams agreed for them:
  - **A leaver with no exit of its own** (79c50051, NE1 to NE4). A row, a presence value or a leader with neither `exit` nor `initial` had nowhere to leave to: it was gone in the flush it was hidden in, before what's inside it (Q20) or following it (Q12) was taken, so those went unexited. Now, as it's hidden, it asks whether a ward inside its element would leave by an exit of its own, or a follower has one: if so it stays, moving nothing itself, until theirs have landed, as `<AnimatePresence>` keeps a plain child for what's inside it (#392). Building it found a second bug: a row with nowhere to leave to was dropped by its own effect writing to the list in the flush that took its item out, which Solid reports as a tear (`EFFECT_RELAY_TEAR`). Such a row is now left out by the list itself in that change, and the list still tells its own exit begun and ended for it. Not covered: a presence's ward with no runes at all (`createPresence(createWard(), value)`), taken with nothing to leave by, has none of the wiring and still goes at once.
  - **A ward under `<Presence>` sees its own leave** (c63cbca0, bcaf0be3, PW1 to PW3). Its owner ends with the leaving child's, before its exit runs, so it now hears the leave from the presence by a watch of its own, as `usePresence` does: `shown()` false and `exiting()` true from its exit's start, read where code still runs (a handler, a timer, after an `await`); `next`, `each` and `when` of its exits on waiters its owner's end doesn't end; and `hold()` holding the leave under way. Two additions to core and dom, their diff shown to the owner first: a watch's `leave` is handed a `hold`, for a hold taken after the leave has begun, and a watch may have an `ended`, told once its child has gone. The base ward keeps the presence it found, for a ward made under one, so a hook ward looks nothing up again.
  - Size +0.1 to +0.2% on a hooks app and a list app. A closure a `show` ward, a check a leaving row, and a watch a ward made under a presence: timed afterwards, below.
- **The storefront's stock meters crashed on Replay** (found by the owner, 2026-11-28; 51a15318, AS1 and AS2). The hooks with nothing set up work out a ward's Features from its config as it's made, and read an `animate` accessor to look for colours only `colors` reads. Remounted, the meters' count was loading again: the read was a pending one in the component's body, and Solid halted (`PENDING_ASYNC_UNTRACKED_READ`, then `REACTIVITY_HALTED`). It's read now as the base ward reads its own setup (#257 item 1): with no owner, untracked, under `latest`, a key still loading left out. A coloured key that was loading is followed until it lands, and asks for `colors` then. The landing's own flight jumps, the Feature's code loading as it's asked for, which the owner chose over holding the flight (HY6 records the same of an accessor); every later change blends. From d84e7e47, before this grill. The owner checked the page in their own browser.
- **Timed on the box** (2026-11-29, `bench:solid --hooks` at 51a15318 and at 54455528, nothing else on the box): every hooks pair inside the 5% gate. A one-rune ward's mount and first frame −1.5% and −2.1% against today's, a two-rune ward's +2.4% and +1.6% (p25 +0.8%); the stock fix costs nothing seen.
- **Today's list entrance went from 27.5 to 32 ms at 73bf737e, and that was a return, not a slowdown.** Every run from 2026-11-27 until just before Q20 has it at 31.8 to 32.3 ms. Q20 put a write of each element into a `WeakMap` in the base ward's `ref` (`WARD_ON`), and both lists dropped, today's to 27.5 ms and the hooks' from 31 to 26.5 ms; 73bf737e moved the write into the hooks, so today's went back. Found commit by commit (a73a12ce, 79c50051, c63cbca0 and bcaf0be3 at 27.4 to 27.8 ms, 73bf737e at 32.3), then shown on the tip in the same hour: 31.7 ms as it is, 27.4 ms with an unused `WeakMap` write of each element put back in the base ward's `ref`, 32.0 ms with one of each ward under a presence instead. Single wards didn't move in any of them. Why a write of each element saves some 4 ms over 1,000 rows entering under a presence isn't known. The hooks' list, which writes it once already, was 2 ms slower with it written twice. Writing the base ward's two hand-offs to the hooks with no callback (54455528) moved nothing. So the hooks' list now enters 10 to 16% faster than today's, where it read −3.5% while both wrote it.
- **Environment-agnostic** (Q54; the research note `docs/research/presence-without-jsx-context.md`). Context isn't the DOM's: it's Solid's core, the Stage finds itself by it, and the provider can be called as a function. No Solid 2 API defers or intercepts a branch's disposal, so on the DOM something at the render position keeps a leaving node; that needn't be JSX. The shape to build: a keeper that's a plain function over accessors (what's there now, and what's leaving until it's done), context set by calling the provider, and `within` and `<Presence>` the DOM's conveniences over them. It's built with Q55.
- **Parked, with a grill of its own** (Q55): the generic half of dom's presence controller moved to core, an exit scope over any Subject with a tree each Environment gives, so a Stage leaves as the DOM does. Today a Stage's objects leave one by one: one with no `exit` goes at once while its parent is still leaving.
- **Not taken** (Q56): a presence holding the frame by a pending read, so a router's leaving page stays alive. It gives `wait` alone, and holds every write in the frame.

**SVG,** in this order (Q25): the `tag` key a piece at a time, then `subject`, then the pop test.

| Gap | Verdict |
| --- | --- |
| SVG on a server; and, found on 2026-11-28, the client's first-render Starting style, the server's Appear keyframes, `pathLength`'s starting dash, `createReorder` rows, and a rune's `props` and `ref` typed for HTML alone | A `tag` page key, `createWard({ tag: "circle" }, …)`, routing each and typing `props` and `ref` by it; refused on a Stage, as `props` is (Q22) |
| `subject` takes an HTML element only | Any element, routed by its own tag in a browser (Q23) |
| An SVG child in a `pop` presence exits in place | Not a gap: SVG children aren't in a flow, so leaving in place is what popping gives, and CSS `position` doesn't apply inside an SVG. A test pins it, for a `pop` list (SP1); `<Presence pop>`, `<AnimatePresence>`'s controller underneath, has it pinned already (#702). `<tspan>` runs are left until something needs them (Q24) |

**The `tag` key, as built** (2026-11-28, e84e4bca and 364c5fb9), each piece at a seam agreed with the owner:

- **Routing.** A rune's `tag` is one of the hooks' own keys, never the ward's config. The last rune to give one, a function rune's included, hands it to the base ward's internals, the tag a `wardic.*` component passes. So one wiring gives a hook ward everything the components' tag gives: attribute keys as attributes in a server's markup (SG1) and in the client's first frame (SG2), its Appear keyframes playing them as CSS under the `@supports` guard (SG4), and `pathLength`'s starting dash (SG5). SG2 to SG5 were written after the wiring, and each was seen to fail without it. A `createReorder` row (SG6) failed for real: Reorder made its item without the row's internals. It now goes through the binding's own `reorderItemWith`, as `Reorder.Item`'s `as` does.
- **Types, at the owner's word, twice.** First: a ward's spread is typed for the element its tag names, so a tagged ward spreads on its element and one with no tag stays an HTML element's. That catches, in an app's types, an SVG spread with no `tag`, which is what renders wrong on a server. Chosen over widening the base ward's spread `ref` to any element. Second: a tag types `ref` and `props` in the rune it's in, not in the other runes of the call. TypeScript can't hand a `ref` written in place the element another rune names. Read off the runes' list, the tag isn't known until each rune is, that `ref` among them. The `ref` either lost its type (an untagged `createWard({ ref: (subject) => … })` went implicit `any`), or the runes stopped being inferred as written and the misspelt-name checks went silent, both seen in both compilers. Positional runes (`createWard(first?, second?, third?, fourth?, ...rest)`) did type across runes, and were turned down for what they'd break (a `Rune[]` spread into a ward, the tests that pass explicit type arguments to `createWard`). So `createRune({ tag: "circle", ref })` hands `ref` the circle, an annotated `ref` is checked against its own rune's tag, and a function rune's `ref` is any HTML element's unless annotated. Where two runes name different tags, the spread is either element's (T18).
- **What the types cost the checker** (`.tmp/hooks-first/measure-tag-types.ts`, 300 wards and 300 lists, instantiations over the imports alone, the signatures before `tag` declared from the types they were made of): a ward 181,660 before, 209,367 now (+15%); a list 338,791 before, 398,020 now (+17%); a tagged ward 543,041 and a tagged list 730,574. As first built it was +83% for an untagged ward: a tag read through a type parameter of its own cost `createRune` some 380 a call even with no tag, and inferring an optional `tag` out of every rune cost a ward a fifth again. A tagged config on overloads of its own, and a cheaper test for whether a rune has a `tag`, brought it down. Times aren't claimed: one run each, beside an editor's language server.
- **A Stage refuses it**, in its types (no key of a Stage's rune) and as its ward is made, as it refuses `props`.
- Nothing in size: +0.0% on a hooks app and on a list app.
- **`subject` on any element** (Q23): a ward given an SVG element, or a resolved child whose one element is SVG, is put on it, where it threw. The element is found as the ward is made, before the base ward is, and an SVG element's own tag goes into the ward's internals as a rune's `tag` would: its attribute keys stay attributes from its first frame (SB1, SB2). Each failed first, SB2 by putting the old filter back.
- **The pop test** (Q24): circles in a `pop` list keep their places, the leaving one while it fades and the one after it (SP1). It passed as written; an exit that moves the circle made it fail, so it does see a move.

**SVG is closed**, Q22 to Q24.

**Elements,** in this order (Q33):

| Gap | Verdict |
| --- | --- |
| `create(Component)`'s error for a `ref` that isn't forwarded | A development warning: a ward whose `style` was read (it was spread) and whose `ref` never ran, by the time its owner has settled (Q29) |
| A dynamic tag | Not a gap: a ward spread on `<Dynamic>` moves to the new element without entering again. A test pins it (Q31) |
| The storefront's last `w.*`, found on 2026-11-28: `the-shelf`, `fire-the-kiln` and `scene-view`, page elements beside a Stage | Made `createWard`s; the `<WardicStage>` waits for the Stage (Q32) |
| Variants through the tree, and a follower's own name stopping at it | `follow` the primitive, `ward.Provider` kept for a subtree. The chain lifted by an additive flag in core's `isVariantChild`, its diff shown to the owner first (Q26) |
| `w.*` | A utility over `createWard`: today's props, an optional `runes`, its `tag`, and `ward.Provider` round its children. Its keys are fixed as it's made, as every ward's are (Q27) |
| `create(Component)` | A utility over `createWard`, as `w.*` is (Q50) |
| `createWardic` and `wardic.*` | Dropped for `makeWard` (Q50) |
| `forwardMotionProps` | Dropped: a component is handed runes or a ward as values (Q28) |
| A drag's defaults set on the element by `create(Component)` | Dropped: they come through the spread (Q29) |
| With nothing set up, a Feature arrives after its ward is made | By design: `makeWard({ features })` gives them at once, and `"ready"` says when (Q30) |

**The elements, as built** (2026-11-28 and 29), each at a seam agreed with the owner, its test seen to fail first:

- **A `ref` that isn't forwarded** (Q29, c10d8034, DW1 to DW4): a hook ward spread on a component that never calls its `ref` warns once in development, by the time its owner has settled; one forwarded, one on an element, and one behind a `<Show>` that opens later warn nothing, nor does a server's render. The base ward tells the hooks its `style` was read (a development-only call through its internals), and the hooks look for its element at the settle. DW1 was silent at first: a ward of one plain rune is made by a path of its own, so the check is on all three make paths.
- **A dynamic tag** (Q31, 57954e33, DY1): a ward spread on `dynamic()`, and on the deprecated `<Dynamic>`, moves to the new element as its tag changes, at its landed values, without entering again. Not a gap; the test pins it.
- **The storefront's last `w.*`** (Q32, a1719ad2, fe28bbab): the scene view's photo and scene, the shelf's detail and the kiln's step line made `createWard`s. Nothing in the storefront used `makeWard`'s elements after, so its two element modules went; its `makeWard` stays for `strict` and a page's `with`.
- **A follower's own gesture name** (Q26, 9c6c6e2e, VF1 to VF3): a follower that names a gesture of its own hands the name to followers of its own, as a `w.*` child does, and still follows its leader, entering by the leader's names, on a server too. Core's `isVariantChild` takes an additive `variantChild` flag (the diff shown to the owner first), which the base ward's internals carry: a follower whose runes name a gesture sets it.
- **`w.<tag>`, the utility** (Q27, 9f2a2b90; its trims 5bb0ac4d, 8611e5b8, 749ecd9a and 33241b37):
  - Built from the hooks' public names alone (HU1): its motion props one rune, its keys fixed as it's made, as every ward's are; a `runes` prop; for an SVG element its `tag`; the user's `ref` beside the ward's, and `wardRef` handed the ward; `ward.Provider` round its children where its props change what they read. The main entry's `w.<tag>` is it, its ward made as the hooks' `createWard` makes one; `w.create` and `w.ward` stay today's; `makeWard({ elements })` builds it from its own `createWard`.
  - **Today's tests of it, unedited** (Q49's seam), through a test-only alias that points `wardic.<tag>` at it: 507 of 552 passed at first. The owner ruled on each group that failed: a ward given to `wardRef` to drive, dropped (with hooks the ward is spread); Features loaded at first use, by design (Q30); `isValidProp`, to the scopes (Q43); `strict`'s Complete rule, obsolete with `wardic.*` (Q50); the `isWardicComponent` mark, dropped; computation counts, to be timed. After the trims, all 129 browser files through the alias: 881 of 923, the 42 in those groups, three of them the alias's own import of the hooks (it sets up a page, so nothing outside a provider throws).
  - **Nine of today's `w.*` tests**, of the Slim contract, moved at the owner's word to `SlimDiv`, `w.create("div")`, what `w.div` was (FGV1, FGV4, FGV6, FLV1, FLV8, FLV9, FW2, FW3, FV1). Every other `w.div` test tests the utility.
  - **Found building it.** A function's own `name` and `length` copied onto the element broke an `<input name>`: its spread copies enumerable keys alone. And importing the main entry set up a page: `w` imported the hooks' `make-ward.ts`, which sets one up as it loads, so `useWardicRuntime()` outside a provider stopped throwing. `w` makes its ward as `createWard` is made (`hookWardOf(auto)`), without that module.
  - **Its cost, against today's `w.div`** (`bench:solid --elements`, 1,000 elements, 11 paired reps, on the box with nothing else running). First: mount and first frame +4.2%, retarget +12.4%, unmount +45%. A profile (`profile-hooks.ts`, the utility against today's `w.div` and against the same ward spread on a `<div>`) found four costs, each trimmed in a commit of its own:
    - **Every hook ward watched for a late gesture** whether it named one or not; today's elements don't, by #525's `gestureless` (5bb0ac4d). A hook ward that names none of `whileHover`, `whileTap`, `whileInView` and `whileFocus` now makes no watch until a first want, its read of `hovering()` among them; one sharing a function rune's lifecycle keeps its watch, its wants told through that one's (HT6 found it). CCV4 pins one computation fewer, of one rune and of two; HD18 the read on two runes. The utility made six computations in development where today's makes four; now five, two of them development-only, so three in a production build, as today's. Every hook ward gains it.
    - **Its rune read each prop through a getter,** which the hooks read again at each look the ward took (8611e5b8): a prop given as a value is now its value, one that follows a signal an accessor of it, as the hooks read a rune fastest. A function a key takes as its value, `custom` among them, and a parent's spread whose keys can change keep their getters. A retarget against the `<div>`'s ward went from +1.30 ms to +0.81.
    - **Naming its tag made its rune one the hooks join,** not one they take as written (749ecd9a): its `tag` is given for an SVG element only, as `dynamic()` tells one (Solid's `SVGElements`); an HTML element's routes as none does.
    - **A root an element,** kept so a hydrating page's ids match the server's memo (33241b37): a browser not hydrating renders under the component's own owner; a hydrating one keeps the root.
  - **After them:** mount and first frame +2.0% and +2.2% on two clean runs; retarget +2.6% and +9.2% (a retarget's ratio moves several points between runs of near-identical code); unmount +18.4% and +14.9%, some 0.4 ms over 1,000 elements. A clean profile of the last: the same ward spread on a `<div>` is within 2.5% of today's `w.div` on a retarget and an unmount, and the utility over it +0.89 ms and +0.47 ms. A throwaway count gave both the same runs, one an element a change: each of the utility's costs more to end, in Effect's resuming of its fiber and the Spine round it, with no one cause in the profile.
  - **Its shape, grilled** (the owner's answers, 2026-11-29): the bar stays today's `w.div`; the ward is spread, so a server writes its Starting style and Appear keyframes (a `subject` shape writes neither); `dynamic()` stays, as today's renders through it too (a compiled template per tag was turned down); HU1 stays, and no `createWard` option for speed. **Q27 is closed** at these numbers, `w.*` held to them. Open, for the hooks' speed work: why a `w.div`'s run costs more to end than the same ward's on a `<div>`.
  - Not sized: the size script installs the base's dependencies.

**Reorder,** in this order (Q40):

| Gap | Verdict |
| --- | --- |
| A row's function rune (broken: its config is rebuilt without it, which drops `follow` too), `follow` (passed on, untested), `"ready"` (never told) and `focusing()` (always false) | Four bugs (Q37) |
| `key` | An option, as `createWards`' (Q35) |
| The list's own element takes no runes | A ward, as its rows are (Q36) |
| Untested: drag handles, `axis` `"x"` and `"xy"`, a store's values, a server, hydration | A test each (Q38) |
| `<Reorder.Group>`, `<Reorder.Item>` | Utilities over `createReorder` (Q39) |
| Batch reorder | With the `createBatch` rework (Q34) |

**Reorder, as built** (2026-11-29 and 30), in the order the Reorder round's grill settled (13 answers): the row bugs, `key`, the list as a rune, the untested ground, rows made by hand, then the utilities. Each piece at a seam agreed with the owner, its test seen to fail first, or, passing at first, made to fail once.

- **The four row bugs and a fifth** (RF1 to RF5; e0fe5717, 2d0f3de4, 4fb85dcd, 2fc6a51c, 027afdf1). A row's function rune never applied: the binding's `reorderItemWith` took the parent and the tag of the internals it was given and dropped the rest, a function rune's shared lifecycle among them; it takes them all now. A row told no `"ready"` and read `focusing()` as false: its Features were a fixed set with no events of their own, and an element given an instance built what the instance held alone, where the binding brings a Reorder item's drag, layout and gestures; a row's Features are a hooks ward's (`auto()`) now, and an element's instance and what it brings are joined. `follow` (RF2) and rows reordered before a frame (RF5, rows bring `layout` with `drag`) held as written.
- **RF4 was order-dependent:** it failed whenever a test that left a row focused ran first, at the round's start too. A Focus watch begun while its element already had focus read false until the next focus event: dom's per-element feed tells only what comes after, and core's `watchFocus` began unfocused, where its doc said its handler heard "whether it has focus at first". The hooks' read begins its watch at the settle, once the Focus Feature arrives, and lost the race to a Tab. Core's `InputSource` takes an optional `focusNow` (additions only, the diff shown first; an `Option`, as core's surface gives a missing value, after the review), which `watchFocus` hears first; dom's is built as its feed over many targets tells a member a focus already within it (f1a58318, WT16). An autofocused field had the same bug.
- **`key`** (KG1, RK1, RK2; a915aeff, d0edb8c1). Core's Reorder group takes it: values match by it wherever the group matched by identity, an item's source found by its key, its lookup and its matcher decided once in `make`. dom's controller takes it beside, and the owner chose two more of its behaviours: an item's index, element, hold and lift match by it, a remake no longer drops a lift, and what the controller tells the app (`holdStart`, `reorderEnd`, `holdEnd`, an announcement) hands the latest object under the key, where a kept row holds the first. The binding's group config and `createReorder` take it, read once as a function beside `onReorder`; `createReorder`'s rows match by it.
- **The list is a rune** (RL1, RL2, LW1 and LW2 in the grill, renamed apart from `listening-ward`'s, 629c5a79; 089f8cc9): `createWard(fade, list)` gives the ward the group's `ref` and style, and alone the list still spreads. The owner chose a mark any value can carry, `CarriedRune`, which a ward takes as it is, its keys its maker's, over a check that knows a Reorder list by name. Building the utilities found it broken at run time where the list alone gave the ward keys (below).
- **The untested ground, pinned** (RT1 to RT6, d1809e50): a drag handle, `axis` `"x"` and `"xy"`, a store's values, a server's markup and hydration each held as written, and each failed once by a mutation. None found a bug.
- **Rows made by hand** (RW1, 4c98e54e): `list.row(item, ...runes)`, one item's row where it's rendered, of the list's runes and then its own; `rows()` made the first time it's read, under the hook's owner. A counting function rune shows four row wards for four rows made by hand, eight with `rows()` made eagerly. With `initial: false`, a row made by hand before the hook's first settle has no entrance, as `rows()`'s first rows have none (RW3, 2ccaeebd, found by the review).
- **`<Reorder.Group>` and `<Reorder.Item>`, the utilities** (299ce08e, RG1 1cdafc1e):
  - Built from the hooks' public names alone (HU1, `hooks/reorder-elements.tsx`): the group a list of its props, its element `w`'s of its tag with the list as one of its runes; an item its group's row (`list.row`) of its motion props as one rune, `tabindex` and `aria-describedby` its own, spread as a spread of a row reads it (called with nothing, #495). The main entry's `Reorder` is them, the Batch pair as it was. `createReorder` reads its source's options through it, so a prop that changes is followed.
  - **Today's 49 plain Reorder tests and the Solid 2 server tests pass unedited.** The forms Q6 dropped, a group given to `groupRef` and an item to `wardRef`, are gone from the types and their tests with them, as the owner OK'd: GW12, GW13 and two parts of GW4, LW9, LW10, a part of SV23 and of RS7, the Reorder parts of KGiven and KListening, and the scene's given form. RG1 pins `<Reorder.Group key>` in an app's `<For keyed>`.
  - **Found building them** (RW2): a list alone as a ward's rune, or beside an empty one, was taken for the ward's config, and a function is no config; a carried rune is read through an object of its keys now, as a store is. And a ward its kind makes itself, a Reorder row, of no rune or of one plain rune was made a plain ward: two fast paths skipped its maker.
  - Its helpers duplicate a few of `w.<tag>`'s (reading a prop into a rune, the plain element, the refs, the Provider check), which HU1 keeps it from importing: about 1 KB minified. Its list of an item's motion props repeats the elements' too, so a new motion prop is two edits.
  - **After the review** (1373be29, 5d856431, cb98048a): `<Reorder.Item>` takes `key` into its rune and keeps the `drag` and `layoutId` its group sets off its element, as today's did (RG2: they reached the `<li>`); a group given to `groupRef`, or a ward to `wardRef`, to drive is an error naming the callback each takes, where both were called as callbacks and did nothing (RG3); today's components are deleted, and the site's Reorder pages give the callback forms (EX7 typechecked a given group).
  - **What the main entry's utility has that an app doesn't:** its list maker with no `rows()` (`reorderListOf`), kept internal at the owner's word, as the main entry's `w` makes its own `createWard`.
  - **Not plain `createWard` and `createWards` underneath** (the owner asked): the group's element is a `createWard` (`w[as]`, the list one of its runes), and the rows are `createWards`' machinery (`rowsOf`) and `createWard`'s engine (`wardOf`), but each row's ward is made by a maker of its own, `rawWardOf({ ...auto(), make: reorderItemWith })`: a Reorder item has internals no rune expresses today (`drag` and `layout` fixed against a later rune, the controller's feed of its drag samples, keys, blur and press, the gesture's axis, a keyboard lift setting its held state from outside, `touch-action` as its base style). The owner wants utilities built from the same primitives an app has: after the round, a spike of a Reorder item as a rune on plain `createWard`/`createWards` (a carried rune per item, as the list is for its group), listing what a rune would need.
- **Found by the round's review, beside the above:** RF3's fix (`provider.tsx`'s `broughtBeside`) makes every element given an instance build what it brings beside the instance's, today's elements under `makeWard` too, not only a Reorder row; and the hooks' make path changed for every ward (a carried rune read through, two fast paths that ask whether a ward's kind makes it), which the `--hooks` rerun below times.
- **Size** (ddaf8088), against the commit before the round, gzipped: a new app, `s2-reorder` (a `<Reorder.Group>` of ten items lifting while held), first read +1.2%, and `s2-reorder-batch` +3.5%: the Batch pair's app shipped the utilities through the one `Reorder` object, made as the module loaded, and the list app shipped `createReorder`'s rows, which its items never read. The owner's word was "trim, then decide": the utilities are made at their first use, shaken out of a Batch app as today's components were (−5.1%), and take their list maker as `elementsOf` takes its `createWard`, the main entry handing them one with no `rows()` (+0.1%). After the review's fixes, at the round's end: `s2-reorder` 181.3 to 181.8 KB (+0.3%), `s2-reorder-batch` 122.5 (−5.1%). Every other app within 0.2%; the slim and stage budgets fail at the base as at the head.
- **Timing** (`bench:solid --reorder`, a mode of its own, 517598d3: the Solid 2 `Reorder.Group` page, `page.tsx`'s on that binding, head against base): the round's end, 629c5a79, against c34bb18f, 1,000 items, 11 paired reps, on the box with nothing else running (control −1.3%):
  - **Mount to first paint misses the 5% gate:** column 66.0 to 72.2 ms, +9.6% [+5.2% – +10.7%]; grid 64.5 to 71.7 ms, +10.3% [+8.5% – +11.6%]. Not profiled. The likely costs are what each item carries now: a full hooks ward (`auto()`'s Features, its runes joined, its events and reads), its props read into a rune, and the group's element a `w.ul` ward with the list read through as a rune, where today's item went straight to the binding's on a plain element.
  - **Frames while dragging pass:** column −2.7%, grid −0.5%; the longest frame about +1% (reported, not gated). **Retained** per item +4.4% (27.69 to 28.92 KB); an unmount leaves 0.16 KB.
  - **The owner's word on the miss:** recorded, and made a bar for the spike that rebuilds a Reorder item as a rune on plain `createWard`/`createWards` (below), rather than trimming a path the spike may replace.
  - **The hooks' own pages** (`--hooks`, the hooks against today's, at 629c5a79 and at c34bb18f), for the make path every ward's changed: a single ward's own times moved 1–2% at most (a mount 26.08 to 26.18 ms, a retarget 10.98 to 10.94); its ratios moved more, a retarget's +0.1% to +5.3%, from today's side (its retarget 11.02 to 10.34 ms between the runs). `createWards`' rows read enter +4.7% and a first frame 6.74 to 7.79 ms, against a base run whose first frame spread wide (its p75 −0.1%); nothing in the round touches the rows' path but a check of each rune, so read as noise, at the owner's word, not rerun.
- **Next, at the owner's word:** a spike of a Reorder item as a rune on plain `createWard`/`createWards`, held to today's mount; and a grill of drag controls, which the owner sees as a rune too (a storefront wishlist picked up by its grip, through today's `createDragControls`, is on the page uncommitted).

**Scopes and setup,** in this order (Q48):

| Gap | Verdict |
| --- | --- |
| `<LazyWardic>`'s two edges: a colour only an accessor gives later, and a drag set up before `layout` | Bugs: `colors` asked for the first time an accessor's target shows a colour; a `createReorder` row brings `layout` with `drag`. `<LazyWardic>` is dropped (Q46) |
| `<WardicConfig>`'s transition, `skipAnimations` and `transformPagePoint`, for the page | Page settings of `setupWard` and `makeWard`, each able to follow a signal (Q41) |
| …for a group of wards | A rune they share; `transformPagePoint` a rune key (Q42) |
| …from a component, or for one request on a server | A scoped config hook with `within`, `<WardicConfig>` a utility over it (Q43) |
| `<LayoutGroup>`'s `id` | `createLayoutGroup(id)`: `within` for a component one doesn't own, a `layoutGroup` rune key for a ward made in the same body, `<LayoutGroup>` a utility. Code one owns can prefix with `createUniqueId()`. Its `layoutDependency` is any ward's already, and every measure reads the whole tree (Q44) |
| `<WardicProvider>`: a test's Environment, a widget's own settings, a runtime that ends, idle prewarm, the tracer warning | `createWardicScope(settings)` with `within`, `<WardicProvider>` a utility. Prewarm runs in the scope; the warning is given at the page too (Q45) |

**The tests** (Q49): a utility, rebuilt, is accepted when today's tests of it pass unedited. The exceptions, each a decision above: `forwardMotionProps`, a key that first appears after its ward is made, and `create(Component)`'s drag defaults. `<AnimatePresence>`'s tests move to `<Presence>`, and `<LazyWardic>`'s become tests of loading at first use.

**The order** (Q51): Presence, SVG, elements, Reorder, scopes. **Parked:** the `createBatch` rework (the owner's), with Batch reorder and a Batch's members inside a child that leaves (Q19); and the Stage. **Named as each is built:** the hold, `leave`, the scoped config hook, `createWardicScope`, `createLayoutGroup`. **Put to the owner once their gaps close:** deleting `<AnimatePresence>`, `<LazyWardic>`, `createWardic` and `wardic.*`, and the three presence hooks.

**The inventory the grill read,** 147 Solid 2 test files that aren't the hooks' (grouped by file name, tests counted by `it(`):

| Area | Files | Tests | Does a hooks test cover it? |
| --- | --- | --- | --- |
| Element basics | 40 | 236 | Partly: runes on a server, reads, `ref`, `props`; not retargets, keyframes, transitions, `settled`, errors |
| Gestures | 15 | 110 | Partly: the reads, `"ready"`; not events, drag, controls, inertia, keys |
| Layout | 11 | 64 | Partly: twins on a leave; not layout itself |
| Presence | 13 | 67 | Partly: 30 tests; not SVG, `usePresence`, `key`, order |
| Reorder | 6 | 78 | Partly: 8 tests; Batch reorder (35), no |
| Variants | 6 | 35 | Thinly; no stagger |
| Server and hydration | 24 | 150 | Partly: 18 server, 4 hydrate; not Appear frames, Reorder, Batch, SVG |
| Stage | 2 | 14 | Partly: wards only |
| Features, provider, config | 9 | 35 | Partly |
| Batch | 5 | 27 | No |
| Live values, imperative | 8 | 47 | No; components are scaffolding there |
| Types, entries | 8 | 50 | Partly |

111 of the 147 name a component other than the provider, and 118 name the provider. 32 give an Environment other than the plain one, which the hooks can't do test by test. Eight helper files use components.

## Behaviour runes: the spike

**What it asked** (the behaviour-runes grill, 2026-11-30, 34 answers): can a Reorder group and item be built
on the hooks' own primitives, so a user could write the reorder or swap in another library's; and can drag
controls be a rune. Built on `probe/behaviour-runes`, cut from `probe/hooks-first` at 57f1211f, a throwaway
spike at seams agreed in the grill (Q31).

**What was built**, a commit a piece:

1. `ward.drag` on a function rune's ward (Q5, Q17, Q34): `onSample`, `onKey(fn, { describedBy, tabStop })`,
   `onBlur`, `onPress`, `measured()`, each listener ended with its owner (Q18), and nothing of Effect in it
   (Q1): `measured().box()` is a box or `undefined`. A `lifted` key raises any layout ward until it lands (Q9).
   A `drag` given as an accessor is read at each gesture's start (Q6). BV2–BV6.
2. A reorder written by hand on that contract, a few lines of plain code on `createWards` rows, reorders three
   rows by a drag (BV1). **The contract is enough for a user to write their own reorder.**
3. `createReorder(list)` gives the group and `list.item(value)`, an item's behaviour as a rune (Q3, Q10):
   rows are the app's, `createWards(each, (row) => list.item(row.item), ...)`; `rows()`, `row()` and the
   list's runes are gone. `<Reorder.*>` is rebuilt on it (Q12). Today's Reorder tests pass unedited but the two
   the grill set aside (DV6, RT1); RW1–RW3 moved to LI1–LI3.
4. `createGrip(row)`, a grip as a rune (Q14, Q26): a press on it starts its row's drag, and while one is in use
   the row drags and hears its keys from its grips alone (Q15, Q27), each grip the tab stop with the
   instructions (Q28); it writes its row's axis's `touch-action` and the row none (Q22), a server's render
   too. A ward one of whose runes gives a `drag` is a `DraggingWard` in its type, and `createGrip` refuses any
   other (Q20). `dragListener` and `dragControls` left the hooks (Q30). `<Reorder.Grip>` joins the utilities,
   a `<button type="button">` by default (Q29, Q33). GP1–GP7, LI4; DV6 and RT1 rewritten with grips.
5. The storefront: the wishlist picks a row up by `createGrip`, a labelled button; the three other Reorder
   demos make their rows with `createWards` of `list.item`. Smoke 94 of 97: every Reorder demo passes; the
   three WebGL scenes failed twice under 50–60% host CPU, and weren't run at the base.

**What the grill didn't foresee, found building:**

- **A hook row's lazy `layout` came after its `drag`,** so the drag track was made with no node to drive (#582's
  limit) and `measured()` never saw the drag. A ward that wants a node now holds its drag back until it has one.
- **The main entry can't import the hooks' `createWard`:** `make-ward.ts` sets up a default page as it loads,
  and the main entry's components worked outside any provider (three error tests). The utilities are handed
  their ward maker; the main entry passes the hooks' row maker without the page. HU1's "public names only"
  holds by name, not by module.
- **A lifted ward's raise made an effect on a server,** which took a hydration id the client's didn't (KH9).
- **`onKey` needed `tabStop`** for ADR-0037's keyboard off, and the keys' rune goes after an app's runes so its
  `tabindex` wins and its ids come first, as an item's did. `with()` now carries a row's keyboard attributes
  (HT10, edited), where a Reorder row's binding once left them out.
- **Core's `Drag.Sample` has no `"cancel"` phase,** which Q17 named: a cancel ends with an `"end"`, and only a
  drag-controls cancel sets `cancelled`, so a behaviour can't tell a pointercancel from a release. *Settled on
  main by #1042 (PR #1044, ADR-0019's Amendment (#1042)), merged in here: every end says how it ended,
  `endedBy` (`"release"`, `"cancel"`, `"lost"`, `"controls"`), and a pointercancel ends with no velocity.
  `ward.drag.onSample` hears it as core gives it (BV7).*

**The gap list** (Q13), each change outside the hooks, with its diff:

- **Core, an addition:** a drag's `listen` may be a predicate of the down (since the performance round: a press on
  one of a row's grips, any press while it has none; it was a function of nothing).

  ```diff
  -  readonly listen?: boolean | undefined
  +  readonly listen?: boolean | ((down: InputSource.PointerLikeEvent) => boolean) | undefined
  ...
  -  claims: Bool.match(listen, { onTrue: () => constTrue, onFalse: () => isAdopted }),
  +  claims: claimsOf(listen),   // module level: every down, the adopted, or those the predicate hears and the adopted
  ...
  -  Bool.match(Bool.and(listen, Predicate.isUndefined(threshold)), {
  +  Bool.match(Bool.and(listen === true, Predicate.isUndefined(threshold)), {
  ```

- **Dom, the same addition in the drag track:**

  ```diff
  -  readonly listen?: boolean | undefined
  +  readonly listen?: boolean | ((down: InputSource.PointerLikeEvent) => boolean) | undefined
  ...
  -      const listens = config.listen !== false
  +      const listens = UndefinedOr.match(config.listen, { onUndefined: (): Listen => true, onDefined: identity })
  ...
  -      const grabs = Bool.match(listens, { onTrue: () => isGrab, onFalse: () => Predicate.and(isGrab, isAdopted) })
  +      const grabs = grabsOf(listens)   // module level, as core's
  ```

- **The binding (`ward.tsx`), four:**
  - `onInput(element, input, watch, fork, runtime)`, a new internal: told once a mount, once the gestures'
    input is there (at mount, or as a lazy Feature arrives, which now also runs the recognizers' start).
  - `dragListen`, a new internal over the config's `dragListener`: which of a hooks ward's presses drag it, asked
    of each down (since the performance round; the first spike had a `dragControls` internal too, now gone).
  - A ward that wants a layout node holds its drag back until the node is made (`holdsForNode`).
  - A server ward's style is worked out at its first read, so a grip made after the row and before its
    element renders still takes the row's `touch-action` away.
- **The main entry:** `Reorder.Grip` and its props type; `<Reorder.Item>`'s props lose `dragControls` and
  `dragListener`; its components take the hooks' row maker (`rawWardOf(auto)`).
- **Focus after a keyboard move** is kept by the hooks (a key source that lost focus during its own key's
  handling gets it back), not by dom's `keepFocus`, which still focuses the row; it does nothing on a row that
  isn't a tab stop. dom is unchanged for it.

**The review** (two axes, at 3fae6417's parent): fixed at the owner's word, each verified by the suite or a
throwaway check: a later rune's `drag` now wins over a function rune's accessor (Q7); a `<Reorder.Grip>`'s own
`tabindex` and ids win; a grip's watches run in a Scope of its own, closed as it goes (Q18); reading `ward.drag`
asks for the drag Feature (Q5); core's and dom's matchers built once at module level, no calling operand in
`Bool.and`/`Bool.or`, the grip's casts replaced by guards. **Left, for the real build:**

1. Rows made by hand (`createWard(list.item(v))`, `<Reorder.Item>`) have no way to skip their entrance with the
   first list (RW3's), which `ReorderSource.initial` gave; LI3 tests `createWards`' own.
2. No cancel phase (above). *Done: #1042's `endedBy`, from main (BV7).*
3. Q19's warning fires as the ward is made, not at its first settle, so a listener added later isn't warned of.
4. A row with a grip writes an inline `touch-action: auto`, which beats a stylesheet's.
5. Every hooks ward that drags makes a site, its own drag controls and a signal for grips it may never have, and
   a single dragging rune leaves the fast path for it.
6. Smells: "a grip is in use" worked out four ways; `boolean | "x" | "y"` written out seven times; `drag.ts`
   holds six jobs; `lifted` took four lists in `rune.ts`.
7. Words: "grip", "behaviour" and "site" aren't in `CONTEXT.md`, and a grip is the "drag handle" that **Drag
   controls** lists under *Avoid*: for `/domain-modeling` before it leaves the probe.

**Size** (`bun run size --base 57f1211f`, gzip): the Reorder components' app shrinks, 181.8 → 178.4 KB (−1.8%),
its Features loading as its rows ask for them. Every other Solid 2 and hooks app grows +1.0% to +1.4% (1.5–1.9 KB):
`drag.ts` comes with every hooks ward. Reported, not gated (Q31). The budget lines that fail failed at the base.

**Timing** (`bench:solid --reorder --base 57f1211f`, 1,000 items, 11 paired reps, the bench box at 3fae6417 with
nothing else running; a first run at c6ab426f was thrown away, a full browser test run having started beside it):

| layout | task | base (ms) | head (ms) | change |
|---|---|---|---|---|
| column | mount | 72.67 | 98.24 | **+35.4%** [+21.7% – +36.5%] |
| column | drag frame | 1.84 | 2.27 | **+25.5%** [+20.1% – +27.5%] |
| grid | mount | 71.65 | 97.81 | **+36.5%** [+34.6% – +37.1%] |
| grid | drag frame | 2.14 | 2.59 | **+23.1%** [+17.8% – +25.2%] |
| retained | KB per item | 28.93 | 41.95 | **+45.0%** |

Control −0.2%. **The bar isn't met** (Q2: mount within 5% of today's components). The base here is the Reorder
round's end, itself +9.6% and +10.3% over the components before that round, so against those the spike's mount
is about half again. Not profiled: what follows is the shape of the change, not a measurement of where the time
is. Each row is now a ward of a function rune, which the hooks make as two binding wards (the rune's own, which
listens, and the finished one), with a drag site, its own drag controls, a grips signal, and an instructions memo
and effect per row where the binding's item made one each per row before; the drag frames run the behaviour's
listeners and the site's per sample. A profile (`.tmp/hooks-first/profile-hooks.ts` on the box, pointed at the
Reorder page) would say which of those is the time.

### The performance round

The owner's word on the recommendations (2026-11-30): profile, then fix what it shows. The profile is a throwaway
(`.tmp/behaviour-runes/profile-reorder.ts`): the Reorder page's rounds under V8's sampling profiler and its heap
sampling, each sample charged to the innermost Wardic function, the drag's frames apart from the rest, the head
against 57f1211f on the bench box. What the first one showed, per round of 1,000 rows:

- **Allocation +21%** (119.5 → 144.5 MB), garbage collection +18 to +20 ms. Half the rise was the rune's own binding
  ward: `wardWith` allocated twice what it had (6.0 → 11.6 MB), and its variant node and late-gesture effect too.
- **Every row's drag controls for grips it never had:** the adoptable feed, its subscription, its listeners and
  their Scope's closing, about 7 ms.
- **The drag's frames:** `measured().box()` turned the node's Option into a box, and the item turned it back into an
  Option, for every item at every sample (core's `layoutOf` allocated twice what it had), 2.9 ms of the frames' 3.8.

What was done, a commit each:

1. **Grips need no drag controls** (c58ff50c). A press on a grip reaches its row's own drag, as any press inside the
   row does, so the row's drag asks of each down whether it hears it: a press on one of its grips while it has any,
   any press while it has none. Core's and dom's `listen` may now be a predicate of the down (it was a function of
   nothing in the first spike). No ward pays for grips it never has, and a grip shown later needs nothing restarted.
   A grip is found by walking up from the down's platform target, so a grip must be inside its row.
2. **The frames** (c58ff50c, 0cffe2dc): `measured()` reads with plain guards; Wardic's own behaviour reads the node's
   Option as it is (`layoutBoxOf`, internal), while another library's reads the plain `box()`; no copy of the listeners
   at each sample.
3. **One binding ward per row, for Wardic's behaviour** (773eef73). A function rune that reads nothing of its ward
   but `ward.drag` (`dragOnly`, internal: `list.item`) is handed a stand-in: its drag its own, anything else the
   listening ward's, made then, or the finished ward's once that's made. Any other function rune is handed the
   listening ward, made at once, as before: answered by the finished ward after it was made, a plain rune's reads
   broke (RF1, HD17), so a user's behaviour still pays for the second ward. Making that free for every rune is
   `ward.tsx`'s to do: a ward's members run through its state, and the rune's body runs before the finished ward
   exists, so the lifecycle would have to be made first and adopted by `wardWith`.
4. **The rune's ward is gestureless** (0cffe2dc): it never mounts an element, so it watched for a late gesture for
   nothing.
5. **The leftovers** (c58ff50c, 773eef73): `createReorder({ initial: false })` gives the rows made by hand as the list
   mounts no entrance again (LI3 back to RW3's meaning); a row with a grip takes its `touch-action` default away
   instead of writing `auto` inline (DV6 and RT1 back to their original line); Q19's warning at the ward's first
   settle, in a browser alone. The cancel phase is left for an issue of its own, and the word "grip" for
   `/domain-modeling`.
6. **Two hydration ids found on the way** (KH9, twice): a server's effect takes a hydration id where the client's
   transparent one doesn't, so the lifted raise's effect and Q19's settled effect are made in a browser alone.
7. **The main entry's items bring their Features at once again** (be0c3b84). The full suite's DG5 found it: today's
   `<Reorder.Item>` brought its Features as it was made, the rebuilt one loaded them as each row asked, so a key
   pressed as the list mounted came before the row's input and its lift was missed. The main entry's maker brings
   them (`rawWardOf(fixed({ brings: ITEM_BRINGS }))`); a hook app's rows still load them as they ask, and a key
   pressed before they've arrived is still missed there.

**The review** of this round (two axes) found, beside what was fixed with it (a grip outside its row now told in
development, the walk from a press stopping at the row, two Boolean checks that called what they didn't need):

- A grip has to be inside its row's element: a portal's, a toolbar's, or one in a shadow root (whose events'
  targets are its host) can't reach the row's drag. Drag controls let a handle sit anywhere.
- Every ward that drags still makes a small site, a signal and a map for grips it may never have, and a `listen`
  predicate means core builds each row a fold of its own, where #539 shared one.
- The stand-in hands each function member out bound, so a member's identity changes between reads; it has no
  `ownKeys`, so a spread of it is empty; and `dragOnly` is a promise nothing checks.
- `layoutBoxOf` and `dragOnly` are Wardic's own way past the plain contract: the timing measures a path a swapped-in
  behaviour can't take, which pays for the second binding ward and an Option at each `box()` read.
- Q19's warning is the browser's alone now, so a server render never says it.
- (3), the lifted raise without an effect, wasn't done: the profile didn't show it. (4) was measured small.

The timing after each (`bench:solid --reorder --base 57f1211f`, 1,000 items, the bench box, every run clean):

| at | mount (column, grid) | drag frame (column, grid) | kept per item |
|---|---|---|---|
| 3fae6417, the spike | +35.4%, +36.5% | +25.5%, +23.1% | +45.0% |
| 0cffe2dc, grips and frames | +30.2%, +30.8% | +19.6%, +11.2% | +35.4% |
| 773eef73, one binding ward | +23.0%, +21.8% | +19.9%, +12.8% | +15.6% |
| be0c3b84, Features at once again | **+18.7%, +20.1%** | **+16.5%, +17.1%** | **+13.3%** |

**The bar isn't met.** The third profile (773eef73) says what's left: allocation +8% (120.1 → 129.8 MB), garbage
collection +13.7 ms, and per row: a behaviour is a function rune, so its row can't be read through as a plain rune's
is and takes the join path (`joined` and `wardOf`'s own closures, about 2.5 ms and 2 MB); `list.item`'s `ref` goes
through the refs machinery (`attending`, `refsAtWork`, 2.1 ms); a small site per row. In the frames, the layout box's
closure (about 0.8 ms) and the render after each reorder (+0.8 ms, not traced). The lifted raise's effect and the
keyboard attributes' `props` (0.9 MB) were measured small, and left. What's left is the hooks' cost for any function
rune, not Reorder's: reading a function rune's config through as a plain rune's, a cheaper `ref`, and the rune's ward
made first and adopted are the hooks-wide steps that would close it.

### A function rune read through (the speed step)

The owner's next step (2026-11-30): the first of the hooks-wide steps, as a prototype to be profiled before the rest.
A function rune's config, once it's called, is fixed as a plain rune's is (`fixedRunes`), so a ward of function runes
now asks `readThroughOf` of the configs they gave, and reads them through where they can be, as a ward of plain runes
does (cd785416, `hooks/ward.ts` alone, no test edited). One that follows, or gives a callback beside the source, is
joined key by key as before.

The profile (head against 57f1211f, per round of 1,000 rows): `joined` is gone from it, so a behaviour's row is read
through now; the rest of the round is +12.3 ms over the base where it was +25.9, and garbage collection +5.5 ms where
it was +13.7. The timing moved less, as a mount to its first paint is a part of what the profile's rest holds:

| at | mount (column, grid) | drag frame (column, grid) | kept per item |
|---|---|---|---|
| be0c3b84 | +18.7%, +20.1% | +16.5%, +17.1% | +13.3% |
| cd785416, read through | **+17.5%, +15.2%** | **+18.7%, +12.7%** | **+11.6%** |

What the profile has left, for the owner to choose from: `list.item`'s `ref` through the refs machinery (a settled
effect, a memo and an effect a row: `attending` and `refsAtWork`, 2.1 ms); `wardOf`'s own body (1.2 ms);
`bindingWardOf` (0.7 ms); the keyboard attributes' `props` (0.8 ms); in the frames, the layout box's closure (1.3 ms,
the projection's own read inlined into it). A cheaper `ref` can be the hooks' (a ward with no `show` and no presence
running its refs from the binding's own mount, where the refs' "on show" is that mount), or Wardic's behaviour's alone
(`list.item` taking its Subject from the drag site, as `layoutBoxOf` takes its box). The `ward.tsx` refactor that
makes a user's behaviour free of its second binding ward is still the largest, and is measured by nothing here: the
Reorder page runs Wardic's behaviour, which the stand-in already spares.

### The cheap `ref` (the next speed step)

The owner's choice (2026-11-30), after a talk through what it would run into, with an example of each: a change to
the binding is fine, and a ward's refs keep their order among the wards on their own path alone. Built at e9eba35c.

- **What it does.** A ward with no `show` has its runes' `ref`s run by its binding: `afterMount`, a slot of the
  binding's internals the hooks alone give, is called in the mount effect's apply once the mount is kept and its first
  Retarget done, outside `untrack`, so a signal a `ref` reads is still one Solid reports (HR21), and a `ref` that throws
  leaves nothing of the mount unended. What it returns is called once the binding's own end has run: at an unmount,
  before the next element's refs; at the ward's end, after its lifecycle's. Every ward with a `ref` made a settled
  effect, a memo and an effect for it before (`refsAtWork`, `attending`).
- **A presence that takes such a ward** has its refs go by its word from then. Taken in the body that made it, before
  its first mount, they begin at the settle, as before; taken later, as a leaving row takes the wards inside it (Q20),
  the refs on its element are handed to the memo and effect as they are, not run again there; taken late with nothing
  mounted, they begin at once.
- **Which wards take it.** A Reorder item (`<Reorder.Item>`, or a behaviour's row made with `createWard`), and any
  ward with no `show`. A list's rows each carry the list's `show`, and keep the memo and effect, as a `show` ward does.
- **The tests.** HR1 to HR21 pass unedited but HR19, which changed for the better: under `<Presence wait>` the next
  page's `ref` now has its Subject on the page, as the binding holds that page's mount for the boundary and runs its
  refs with it. HR19 pins that now (the owner's yes). HR22 is new: a ward inside a leaving row that turns back is undone
  as its own exit lands and run again on the same element; red with the switch at a take turned off, as HR6 and HR17
  were.
- **The review** found four things, each fixed before the commit: an undoing that throws ran inside the binding's
  unmount, before its lifecycle's end and the next element's mount (now handed back to be called last); a ward a
  component drives for `wardRef` took the given ward's `afterMount`, and its refs would have run where they never did
  (not taken now); a late take with nothing mounted waited for a settle that needn't come; and `attending`'s handover,
  a `let` written from two callbacks, is a `MutableRef` of an `Option`, with a match.
- **Left as it was, for the owner:** a hooks ward given to a component's `wardRef` runs no `ref`s, before this as now.
  Nothing gives that ward an element of its own: its binding follows the element the component's ward drives.
  **Settled (e193cd62), the owner's B:** a throwaway check found more, the same ward spread and driven: driven by
  `wardic.<tag>`, it animated, but its `ref`s never ran, its runes' `props` never reached the element, and its reads
  of its element (`focusing()`) never told anything. A ward `createWard` made isn't given to a component's `wardRef`
  to drive now: a type error (`GivenWard` refuses a ward that carries `exiting`), and an error naming its spread at
  `wardic.<tag>`'s and `wardic.create(Component)`'s drive sites, a server's too, as `w.<tag>` and `<Reorder.Item>`
  had it already (Q27, Q49, RG3). A ward `ward(config)` made still drives. DW5 pins both halves; HP31 spreads its
  ward on a component that forwards its props.

The profile (head against 57f1211f, per round of 1,000 rows): `attending` and `refsAtWork` are gone from it, the
binding's call costs about 0.6 ms, and the rest of the round is +11.2 ms over the base where it was +12.3; garbage
collection +6.4 ms (+5.5 before), allocation +8.4 MB a round. A second profile and the first timing run had another
session's run on the box beside them (its core bench, its vitest), and were thrown away. The timing:

| at | mount (column, grid) | drag frame (column, grid) | kept per item |
|---|---|---|---|
| cd785416, read through | +17.5%, +15.2% | +18.7%, +12.7% | +11.6% |
| e9eba35c, the cheap `ref` | **+11.3%, +12.5%** | **+14.8%, +6.4%** | **+9.2%** |

The mount moved more than the profile's 1.1 ms says it should, and the frames moved with nothing of a drag changed:
part of both is a run's own (the column's mount spans +4.3% to +14.5% across its reps). What's kept per item is the
sure one: three computations a row fewer, 0.7 KB. The 5% bar isn't met. What the profile has left over the base:
`elements.tsx`'s element (+2.6 ms), `wardOf`'s own body (1.4 ms), the item's `describedByOf` (1.2 ms), the keyboard
attributes' `props` (0.9 ms), and in the frames the layout box's closure (`drag.ts`, 1.3 to 2.9 ms between profiles).

**By size** (the owner's question, 2026-11-30: how many items an everyday app's list has). The column alone
(`--layouts column`, f7f60ede: the grid holds row 10's eleventh item of 40 columns, so it needs more than 415 items),
at f7f60ede, the cheap `ref` and the lint commit, against 57f1211f, each size its own clean run:

| items | mount, ms (base, head) | drag frame, ms (base, head) | kept per item, KB (base, head) | the control's spread |
|---|---|---|---|---|
| 1,000 | 73.4, 80.7: **+11.4%** | 1.86, 2.18: **+16.5%** | 28.9, 31.6: **+9.3%** | -1.7% to +0.3% |
| 100 | 13.4, 11.6: **-13.5%** (-17.3% to -7.0%) | 1.11, 1.14: **+2.9%** | 31.4, 34.7: **+10.4%** | -7.3% to +2.6% |
| 50 | 7.7, 7.6: **-0.7%** (-4.9% to +0.5%) | 1.01, 1.04: **+1.8%** | 32.5, 35.8: **+10.0%** | -13.6% to +2.0% |

At an everyday list's size the hooks' Reorder mounts at par with the components', or faster, and drags within a few
per cent, under the noise a small page has. A component's list has the larger cost that doesn't grow with its items,
and a hooks item the larger one that does, so the mount's miss is a long list's. What every size pays is memory, about
a tenth more an item (3.3 KB at 100 items, 2.7 at 1,000). What's left after an unmount reads over the gate's 1 KB an
item at 100 and 50 on both sides: a fixed few hundred KB shared among fewer items, not a leak a row; the head's is
about 50 KB more. At 1,000 items the lint commit's numbers are the cheap `ref`'s own.

**The owner's call (2026-11-30): accepted.** Behaviour runes' speed is good enough at an everyday list's size, and a
long list is the Batch pair's (`Reorder.BatchGroup`). Their speed work ends here: the 5% bar's miss at 1,000 items,
and the tenth more memory an item, are recorded, not chased. What the profile had left (`elements.tsx`'s element,
`wardOf`'s body, `describedByOf`, the keyboard attributes, the frames' layout box) is there for a later step.

**The storefront's smoke** (owed since the grip changes; on the bench box, 2026-11-30). The production build's,
at 3a20b569: **97 of 97 routes.** The dev server's (`smoke:dev`, Solid's development build): 1 of 96, at 3a20b569, at
a2027a1e and at 57f1211f alike, so from before behaviour runes. Every failure is the hooks' own development warning,
"a ward was spread on a component that never called its `ref`" (c10d8034), about 1,040 of them a run, the gallery's
cards among them, which are spread on an `<a>`: the warning misfires in Solid's development build, not a ward unforwarded.

Diagnosed and fixed (3de99373): a ward's `ref` is handed its element as the page hydrates, and the binding writes it to
a signal, but a hydration's writes land only after its owners settle, so the warning's check at the settle read no
element; a page rendered in the browser lands the write first, which is why DW1 to DW3 never saw it. The check now asks
whether the `ref` has been handed an element, noted as it's handed one (DW4, red before the fix). With it gone, the dev
smoke showed what it had hidden, three diagnostics:

- **`/gestures/wishlist`: SERVER_WRITE,** behaviour runes' own (from a2027a1e, not at 57f1211f): `createGrip` counted
  itself with a signal's setter in a component's body, on a server too. Fixed (1b6a545e): a grip count is a plain number
  on a server (GP8, red before the fix, in a file of its own, as Solid reports a code once in a module graph). The SSR
  tier gates no diagnostic, which is how GP2 passed with it.
- **`/presence/saved`: STRICT_READ_UNTRACKED,** from before behaviour runes (at 57f1211f too), two causes, found
  with the smoke's new `--only` and the stack at Solid's warning (the guess that it was the demo's `onFlush`, tried
  first, was wrong). The binding's: a ward mounted before `layout` arrived made its node in an effect's callback,
  where the node's read of a `layoutId` accessor is reported; made untracked now, as at its mount (17521c72, FLV10
  red before the fix). The example's: the cart's fly-in read its row's item as its landing was told; it reads its
  id in its row's own function now (c881e740).
- **`/library/size-guide`: STRICT_READ_UNTRACKED,** Kobalte 2.0 alpha.4's own: `Dialog.Content` reads its props in
  its body (its focus trap's `onOpenAutoFocus`), and a ward spread on it makes them a merge. The stack's top frame is
  `DialogContent`, nothing of the hooks' above it. Allowed on that example, with why, as details-tabs allows its
  others (43bec87b).

The SSR tier gates Solid's diagnostics now, as the browser projects do (6f1a29ed): GP2 fails under it with
1b6a545e's fix taken out, and the whole tier found one other, AR19's error, made on purpose and now said so.

At 43bec87b: the production build's smoke **97 of 97**, the dev server's **96 of 96** (from 1 of 96).

### The ward split: a function rune's ward is a holder

**What it was.** A function rune's body runs before its ward exists: the binding's ward (`wardWith`, `ward.tsx`) is
built from the finished config, which needs every rune's return. So `createWard` made a second binding ward a row
for the runes to hold, the listening ward, `wardWith(NO_CONFIG)`, which the finished ward then drove (#349, #398).
Wardic's `list.item` was spared it by the stand-in (`dragOnly`); a user's own behaviour always paid.

**Measured first** (the grill's Q1–Q4, 2026-12-01): the Reorder bench's pages with each row carrying BV1's
hand-written reorder, the same rows given a listening ward against the stand-in, on the bench box, the column, 11
paired reps. Both sides of a bench run copy the working tree's page files, so the two sides differed in `src`: the
base's `dragOnly` marked nothing (throwaway branch `probe/ward-split-measure`). What a second ward costs a user's
behaviour, by removing it:

| Rows | Mount | Frames while dragging | Memory kept a row |
|---|---|---|---|
| 50 | −7.7% [−14.9, −5.6] | +0.5% | −15.5% |
| 100 | −27.1% [−30.4, −26.3] | +1.1% | −17.5% |
| 1,000 | −9.0% [−14.2, −7.2] | +0.7% | −16.5% |

Past the owner's bar (Q2: 5% of mount or memory at 100 rows) on both. The first 100- and 50-row runs overlapped
another session's vitest on the box and were thrown away and rerun; memory, a heap reading, was the same in each.

**The grill's decisions** (Q5–Q11, the owner's):

- Q5: on this branch alone; `main` has no function runes.
- Q6: a light holder in `ward.tsx`, adopted through the `share` a ward given to a component already uses, not a split
  of `wardWith`. A ward's lifecycle needs no config, and `wardWith` already takes another's through its share.
- Q7: what only the finished ward has (`Provider`, the spread, `with`, `style`, the element) is that ward's; used in
  the rune's body, before it's made, development says so, once a member. `read` and `atom` as before: the finished
  ward's element's value while it drives the holder, the resting value of a ward with no config otherwise.
- Q8: made up front, under `createWard`'s owner, before any rune runs. The stand-in had been kept from plain runes
  because making the listening ward lazily broke RF1 and HD17 (inferred from the code: made inside the finished
  ward's own construction for RF1, and inside an effect that later disposed it for HD17).
- Q9: `dragOnly` and the stand-in go: `list.item` and a user's behaviour take one path.
- Q10: judged by two A/Bs on the bench box (below).
- Q11: the same holder on a server; no hydration id on either side, where each listening ward took one on both; every
  test that pins the listening ward unedited, and no new one: the bench is the evidence.

**Built** (a2c40f1c): `holderWard` and `holderFinished` in `ward.tsx` (a browser's holder is a lifecycle, a driven
`read` and `atom`, and a share, on the prototype every ward shares; a server's, a server ward's members over the same
share), the hooks making one in the listening ward's place, and `dragOnly` and `runeWardOf` removed. `WardState`'s
`target` may be missing, a holder's: `targetAgain` skips it. `wardWith` itself is unchanged.

**Checks:** lint and typecheck clean; 2,363 unit tests; the hooks' browser files (218), SSR (207), hydrate (69),
Stage (16) and the Reorder files (98), all unedited. The full browser tier on a loaded host (Windows' FL Studio and
Voicemeeter) failed the real-mouse reorders, releases and hydration timeouts it fails under load, every file passing
run alone; BV7's release half among them, which reads a real-mouse release's velocity, as HD12's does.

**The A/Bs** (Q10), against a2116cf6, on the bench box, the column, 11 paired reps:

1. A user's behaviour on each row, the listening ward against the holder (`probe/ward-split-measure2`): most of what
   removing the second ward is worth (at 100 rows, 23 of the stand-in's 27 points of mount and 15.6 of its 17.5 of
   memory).

   | Rows | Mount | Frames while dragging | Memory kept a row |
   |---|---|---|---|
   | 50 | −8.3% [−12.3, −7.7] | −0.7% | −13.8% |
   | 100 | −22.8% [−23.6, −19.9] | −0.3% | −15.6% |
   | 1,000 | −8.5% [−12.4, −5.9] | −3.1% [−5.0, −0.6] | −14.6% |

2. Wardic's own Reorder page (`list.item`), the stand-in against the holder (a2c40f1c): within the bench's gate
   (+5% with its p25 above 0) at every size, but a little slower, where Q9 asked for no slower. A row held one Proxy
   (the stand-in); it holds the holder now, an owner root, the lifecycle the finished ward adopts, a state and its
   closures: about 0.5 KB and 3 µs a row.

   | Rows | Mount | Frames while dragging | Memory kept a row |
   |---|---|---|---|
   | 50 | +2.9% [−3.1, +3.4] | −1.1% | +1.7% |
   | 100 | +6.6% [−0.4, +8.2] | −0.3% | +1.5% |
   | 1,000 | +2.9% [+1.8, +6.3] | −3.7% [−6.5, −1.3] | +1.7% |

**Q12, the owner's (c), then (b).** One round of trims first: the holder's state and its share in one class, its
constants its prototype's, each member made at its first read, and its `style` and `drag` one descriptor every
holder shares. It saved 30 bytes a row (32.29 to 32.26 KB, a heap reading, the same on this machine as on the bench
box): the cost is the holder being there, an owner root, the hooks' record, a drive at each mount, where a Reorder
row held one Proxy. The trims were dropped, and, as Q12 said for a page still measurably slower, the stand-in came
back for `list.item` alone (12bde2cd): a row whose every function rune is `dragOnly` is handed the stand-in, which
makes a holder only if something but its drag is read before the finished ward is made; every other function rune is
handed a holder up front. A user's behaviour keeps the first A/B's gain, its path unchanged; Wardic's Reorder page's
memory a row is the stand-in's again (31.59 against 31.76 KB at 1,000 rows).

The fallback's A/B 2 (12bde2cd against a2116cf6, the bench box, 11 paired reps): at par. The 1,000-row run overlapped
another session's vitest on the box, and its timings are thrown away; its memory, a heap reading, stands.

| Rows | Mount | Frames while dragging | Memory kept a row |
|---|---|---|---|
| 50 | +0.9% [−3.6, +16.0] | −1.2% | −0.5% |
| 100 | +1.2% [−2.0, +1.5] | −2.6% | −0.5% |
| 1,000 | (interfered) | (interfered) | −0.5% |

**What's left of the contract** (asked by the owner after): `createGrip` and `createReorder` still reach past
`createWard`, `createWards` and `createRune`. Speed is why for two of it alone, `list.item`'s `dragOnly` and
`layoutBoxOf`. The rest are capabilities the public contract lacks: one element starting another ward's drag, and a
ward dragging only from given elements (`createGrip` reads the row's drag site for both); a value that's a rune
beside what else it is (`carriedRune`, a Reorder list's); and the group's coordination, which is the main entry's
`reorderGroup()` over dom's `ReorderController` rather than a hook primitive. And `createPresenceScope` is
`<AnimatePresence>`'s controller under a hook, not ward machinery. Each is a design question for the owner.

### The rule: ward and rune are the language

The owner's aim (2026-12-01): whatever the Environment, an app reaches for a ward or a rune to solve a problem. The
rule that holds the hooks' API to it, against which a later feature is judged:

> **Ward and rune are the language; capabilities ship as runes; utilities are built from both.**

- **The ward and the rune stay small, and the same in every Environment.** A feature isn't made by growing them: a
  capability folded into the ward costs every app its bytes, and fills the one contract every Environment shares with
  one Environment's words (a grip's are the page's: pointer events, `touch-action`, a `MutationObserver`, tab stops,
  the server render; a Stage's would be raycasts and meshes).
- **A Utility** is built from wards and runes alone, as an app would build it, knowing nothing of an Environment's
  details. Wardic writes it as an app would.
- **A Capability rune** is a job whose hard parts are an Environment's own: Wardic makes it, for each Environment,
  as a rune an app composes onto a ward, so the app's way of working is the same either way. Each Environment can make
  its own under the same name and contract. It lives in a module of its own, so only an app that uses it pays for it.

**The test, for each new feature:** can it be built from the public ward and rune alone, without an Environment's
knowledge? Then it's a Utility, and Wardic builds it that way. Are its hard parts an Environment's own, the traps an
app would fall into (a grip's: knowing it's on the page when a `<Show>` hides it, the server's count, its order of
arrival, a watch per grip closed as it goes, `touch-action`'s precedence, its keys and focus, the warnings)? Then
it's a Capability rune, made by Wardic for each Environment. Neither answer grows the ward or the rune.

**Today's, by the test:**

| | Verdict |
|---|---|
| `w.<tag>`, `<Reorder.*>`, `<Presence>` | Utilities, built from the public hooks alone |
| `createGrip` | A Capability rune: keep it a primitive, in a rune's shape (it is one) |
| `createPresenceScope` | A capability: a component tree's boundary and its timing (`createPresence(ward, show)` is ward-level) |
| `createReorder` | Mostly a Utility: its rows are a behaviour on the public contract (BV1), and core's `Reorder` group is every Environment's; its keyboard, live-region announcements and auto-scroll are the page's capabilities |

**What's still owed by the rule:** the one gap that isn't an Environment's, a value that's a rune beside what else it
is (`carriedRune`, which makes a Reorder list spreadable), is what an app needs to build a list-like utility in
Wardic's own shape, and one concept, not a growing list. `list.item`'s two shortcuts (`dragOnly`, `layoutBoxOf`) are
speed alone, not capabilities, and an app's behaviour does without them (BV1). *Paid by `createRuneWith`, below.*

### `createRuneWith`: a rune that carries an API

The gap the rule named, opened (the rune-with grill, 2026-12-01, Q1–Q15, the owner's): `createRuneWith(rune, api)`
gives back one value that's a rune where a ward is given it and an API where an app calls it, as an app's own utility
hands one back, the way `createReorder`'s list is.

```tsx
const createCarousel = (count: number) => {
  const [index, setIndex] = createSignal(0)
  return createRuneWith(
    { get animate() { return { x: `${-index() * 100}%` } }, transition: { type: "spring", bounce: 0 } },
    { index, next: () => setIndex((i) => Math.min(i + 1, count - 1)), prev: () => setIndex((i) => Math.max(i - 1, 0)) },
  )
}
const carousel = createCarousel(slides.length)
const track = createWard({ drag: "x" }, carousel)   // a rune, beside the app's own
<button onClick={carousel.next}>Next</button>       // and its API
```

**The grill's decisions:**

- **Its shape and name** (Q1, Q5): a constructor, `createRuneWith(rune, api)`, in `createRune`'s family; not an overload of
  `createRune`, whose `createRune(config)` reads a getter once where a rune carrying an API reads it live, and no new noun.
- **What can carry an API** (Q2, Q8): a plain rune, copied into a fresh value read through it, so a rune shared between
  calls is never changed; a behaviour (`createRune(fn)`, frozen), in a new value of its own, still a function rune where a
  ward is given it; a function that's a ref carrying its props (a Reorder group), given its API as it is, so it's still a
  ref. Development refuses a second API on a value that carries one.
- **How a ward reads it** (Q3): a fixed set of keys, each read live. A ref's are the ones it has when a ward is made, as
  Q3 put it; a plain rune's are the ones it has as `createRuneWith` copies it (Q8's copy, the review found), the same
  for a rune written in place, and a key a store gains in between isn't one.
- **Its keys** (Q6, corrected while building): checked where it's written, by the types alone, as every rune's are; there
  is no runtime check of a rune's keys to add one to, and the owner chose types only. A function's keys stay its maker's:
  TypeScript can't tell a ref's rune keys from its API, and only Wardic's group is one.
- **Its API** (Q7, Q10, Q15): typed as both halves, `RuneWith<R, Api>`; a member named like a rune's key is refused in the
  types (`ApiClash`) and, where it would hide one of the rune's own keys, in development, by name.
- **Where** (Q4, Q14): this branch; the page's hooks and a Stage's (`stageHooksOf(stage).createRuneWith`, a Stage's keys,
  no behaviour, as a Stage's ward carries none).
- **Wardic's own use** (Q9): `createReorder` makes its list with it, `createRuneWith(group, { item })`; `carriedRune` is the
  internal mark it sets.
- **Words** (Q11, Q12): the glossary's Rune entry says a Rune can carry an API, with no new term; its TSDoc carries the
  carousel; no site page while the hooks are this branch's.

**A correction found while building:** a plain rune carrying an API isn't a ward, so spreading it straight onto an
element does nothing a ward does (its keys land as attributes). It's given to a ward, `createWard(carousel)`. Only a
rune whose rune half is a ref already, as the Reorder group is, spreads on its own.

**The tests** (Q13), each red first, or by a mutation where the code was already in: CW1, a plain rune with an API, a
ward of it alone and beside the app's own rune, moving live as its API says, a spread of it its rune's keys alone; CW2, a
behaviour with an API hearing `ward.drag`; CW3, development's clash, second API and a rune given twice unchanged; T19, the
types (a misspelt key where it's written, a clash, both halves typed, a Stage's); CW4 on a server. With the API made
enumerable, CW1, CW2 and CW4 go red. A ward ignores a key it doesn't take, so "its API never reaches the element" can't
fail through a ward: the value's own spread is what shows it. Every Reorder test passes unedited.

**The review** (two axes). Fixed: a bare function passed as the rune half, a behaviour written without `createRune`,
was taken as a ref and did nothing; it's refused now, in the types (the ref form needs a `ref` of its own) and in
development (CW3, T19). An API's members were writable, so `createReorder`'s `item`, read-only before, could be
reassigned; each member is read-only now (CW3). The values that carry an API are marked by a hidden symbol, as `RUNE`
and `CARRIED` mark theirs, where a module-level set held them; a plain rune's keys are read untracked, as
`createRune(config)` reads them; the predicates are named. Left as they are: `StageRuneWithApiOf`'s name, where
`StageRuneWithOf` would sit beside `StageRuneWith`, a Stage rune's config, which means something else; the test file's
own `frames`, as fifty test files have one; and the matcher's closure a call, which runs once a utility, not a frame.

After the review, HS9 (a Stage's `createRuneWith` at run time, red with the plain copy's values snapshotted) and a
behaviour's API clash in T19 (red with its API unchecked) closed the last two gaps (7908140a). The whole browser tier
at 7908140a, on the bench box with nothing else running: 3,268 passed, none failed, the load-sensitive tests among them.

### `follow` and how a leader names its states

Found building the storefront's orbit dial: a leader whose names come from a function
(`createWard({ initial: false, animate: () => ICON[String(playing())] })`) couldn't be followed. A ward made with
`{ follow: leader }` threw the main entry's error, on a server and in a browser: "ward(config, { parent }): the parent
given carries no variants … (#398)". The base ward refuses a parent that doesn't carry its variants, a **Listening ward**,
whose element builds a variant node of its own from its props, so a child joining the ward would join the wrong node. The
hooks worked round it for a leader naming its states in place, giving it an empty `variants` (`NO_VARIANTS`), and saw
names written in place alone. The dial named its two states in an empty-variants rune to get by.

**Settled in a grill, the follow grill (the owner's, Q1 to Q9):**

- **A hook ward carries its variants, whatever its runes set** (Q1). Its config is all its runes, so its own variant node
  is always the one a follower joins: it's never a Listening ward. The hooks say so through one internal flag every hook
  ward's internals carry (`carries` in `HOOK_TOLD`), and the base ward reads it where it says whether a ward carries
  (`carriesFor` in `ward.tsx`, its diff shown to the owner first). The main entry's own `ward(config, { parent })` keeps
  #398's check as it was. `NO_VARIANTS` and both places that sent a leader naming in place down the joined path to get
  it went (the review found the second, in `factsOf`), so such a leader is read through, as any plain rune is.
- **A leader that names nothing** (Q2, Q6): no `variants` or `inherit`, no `follow`, and no name, function, getter or
  Animation controls at any target key, as its runes are written, nothing called to tell; a function rune may name, and
  isn't read. A ward that follows one is made. Where it has `variants` of its own, none of which can ever be chosen,
  development says once for that leader, on a server too: "createWard({ follow }): the ward it follows names no states,
  so there's nothing to follow; give it `variants`, or name its states in `animate`." No error. A leader naming its
  states through a function, a getter or a function rune is never warned of; nor is a follower with no variants, which
  may follow only to leave with its leader (the follow grill's Q12, after the review, from the presence's Q12 and Q20).
- **The dial** names its states through its function alone (Q4).
- **Measured** (Q7): the size script alone, every app within −0.1% and +0.0% of the commit before.

**The tests** (Q5), each red first, or by a mutation (the hooks' flag set to `false`) where the code was in: FO1, a
follower of a leader naming through a function, one name and several, starting at the name it gives and following it;
FO2, the same on a server, where it threw; FO3, one warning a leader that names nothing, in the hooks' words, in a
browser and on a server, none for one naming through a function or a getter, nor for a follower with no variants of
its own following a leader that names nothing (seen to fail before Q12's narrowing); FO4, a leader made of a function rune
(`createRune(fn)`), whose ward is finished over a holder, followed with nothing said; and today's #398 tests, unedited
(`listening-ward`, `variants`, `given-ward`, the hydrated ones, `server` and `inferred-keys`).

**The review** (two axes) found a function rune's leader warned of: `createRune(fn)` is a frozen plain object, so it read
as a rune naming nothing. FO4's "nothing said" was added, seen to fail, and passes with a function rune counted as one
that may name. It asked whether dropping the empty `variants` lost Q26 for a follower naming a gesture with no
`variants` of its own: VF4 pins that shape (a card with no variants hands its `lift` to its photo), and passes with the
empty set and without it, so nothing was lost. A follower's photo never took the leader's names through such a card,
before or after. And it found a ward that follows only to leave with its leader warned of all the same when its leader
names nothing: the owner narrowed the warning to a follower with variants of its own (Q12).

**Left, and recorded** (Q9): the follower's side has the same blind spot. A follower that names a gesture of its own
keeps the name and is a Variant child by its own word (Q26), but only where the name is written in place: one behind a
function (`whileHover: () => "lift"`) isn't seen.

**The main entry's words a hook ward can still reach** (Q3), found by reading the base ward, none reproduced, none
changed:

- A Feature missing under `makeWard({ features })`: dom's `missingMessage` says to add it to a `<WardicProvider>` or a
  `<LazyWardic>` (`ward.tsx`'s layout, gesture and drag warnings).
- A ward spread on two elements at once: `secondElement("ward(config)")`, by that name.
- A ward made inside a spread (`<div {...createWard(…)} />`): `REMADE`, whose way out is written with `ward(config)`.
- A key still loading as the ward is made: `loadingAtSetup` and `STARTS_AT_PENDING`, as `ward(config)`, the latter
  with the component's `initial={false}`.

### Today's apps on the branch: the 19 KB

Measured on 2026-12-01: an app still on today's API shipped 19.0 KB gzip more on the branch than on `main` (`s2-instance-ward`,
129.0 → 147.8), and twelve of today's Solid 2 apps passed the size gate's 1%. Found by a reading of each app's bundle,
source file by source file, and settled in a grill (the size grill, the owner's, Q10 to Q15):

- **An accident** (Q10). `w.tsx`'s `export const w = withTags(wOf(SLIM), elementsOf(createWardHere))` wasn't marked pure, so
  a bundler kept the call in an app that imported the module for `createWardic`'s `wOf` alone and never used `w`, and with
  it `hookWardOf(auto)` and every hook. Marked `/*#__PURE__*/`: `s2-instance` and `s2-instance-ward` back to 129.7 and
  129.8, +0.6% over `main`'s. The size script guards it: `HOOKS_SOURCES` is `notBundled` for the six apps that use neither
  the hooks nor `w.<tag>`, and fails, naming 15 KB of `hooks/ward.ts` and 6 KB of `rune.ts`, with the marks taken out.
- **By design** (Q11). `w.<tag>` is the hooks' utility (the gap grill's Q27), so every app on it ships the hooks' ward:
  `s2-slim` +19.1%, the others +10 to +18%. Kept, and the hooks' ward made smaller where both kinds of app pay it.
- **`w.<tag>`'s Features the provider's again** (Q13): its ward is made over `fixed(SLIM)`, as today's Slim element's
  are, where `auto` loaded each Feature at first use and every `w.<tag>` app shipped its loader. `s2-slim` −5.5% (144.3 →
  136.3), its siblings −1.0 to −5.4%; today's tests pass on it (the Solid 2 browser project, hydration and server).
- **The trims on every hooks ward** (Q14, as measured): the press recognition in a first chunk is the base ward's on `main`
  too (`ward.tsx` → dom's `Press.ts` → core's `Recognizer`), not the loader's, so there was nothing to move. The drag code
  only the hooks add, `hooks/drag.ts` and `InputFeed` (5.5 KB minified, some 1.8 gzip), is imported because a dragging
  ward's grip site and a function rune's `ward.drag` are made as the ward is: **recorded for the real build**, beside a trim
  round on the hooks' core (`hooks/ward.ts` and `rune.ts`, some 21 KB minified), which is most of what a hooks app adds.
- **The bar** (Q15): each `w.<tag>` app held to its size as it ships, with 0.5 KB of room (`W_TAG_BUDGETS`, and
  `s2-slim`'s budget raised from 121.0 to 136.8), in place of the 1% gate against its base; the 1% gate stays for the
  rest. Against `origin/main` after: every app within its gate or its budget, every guard 0 B; the four budgets that fail
  (`s1-slim`, `f-slim`, `t2-stage`, `t2-features`) fail on `main` too.

Where it stands: `s2-slim` 136.3 against `main`'s 121.2 (+12.5%); the hooks' fade with nothing set up (`h2-ward`) 138.9,
20.8 KB minified over today's kept ward on the branch, most of it the hooks' core.

**Measured again on 2026-12-02,** at `25c18443`, against the merge base `4529c3f6` (`main` as the branch last merged it;
`main` is 30 commits on):

- **Today's API:** `s2-instance-ward` 128.8 → 129.8 (+0.8%) and `s2-complete` +0.7%, within the gate.
- **The hooks:** `h2-ward` 138.9, `h2-ward-made` 140.1.
- **`w.<tag>`:** `s2-slim` 136.3 against 120.9 (+12.7%); its siblings +9.1 to +12.1%, each within its budget.
- **The four budgets said above to fail on `main` too:** they don't, by this base. `s1-slim` 98.3, `f-slim` 201.5, `t2-stage` 247.5 and `t2-features` 255.4 sit at or under their budgets on the merge base, and the branch is over by 0.1 to 0.3 KB on each (98.5, 201.8, 247.6, 255.6). The "on `main` too" was `origin/main` of 2026-12-01. So, by the merge base, these four are the branch's own: a few hundred bytes from its changes to dom and core.

The discussion draft's figures are these.

### The scopes round

The last area of the gap grill's order (Q48), grilled with the owner on 2026-12-02 (Q1–Q26) and built the same day, a
commit a piece, each test seen to fail first at the seams the grill agreed. Every scope is a `create*` hook made where it's
called, whose value has `within(build)`; the config scope and the layout group are runes too (`createRuneWith`), so a ward
made in the same body takes one as a rune.

| Piece | Commit | What it is |
| --- | --- | --- |
| The colour bug (Q46), CL1 | `ed1fec04` | A colour only `colors` reads, shown by an accessor after its ward is made, asks for `colors` then: the base ward tells the hooks' `auto` each resolved target (`WardInternals.targeted`) |
| Page settings (Q41), PG1–PG5 | `c5375e69` | `setupWard` and `makeWard` take `transition`, `skipAnimations` and `transformPagePoint`, read where a `<WardicConfig>`'s are, under every config an app nests |
| `createConfigScope(...parts)` (Q42, Q43), CS1–CS6 | `c6fb34f7` | Its settings as a ward's own keys, given as a rune; `within` for a subtree; parts joined as runes join (`transition` field by field, today's `inherit`); `useConfigScope()`; `isValidProp` the scope's, read by `w.<tag>`; `<WardicConfig>` a utility |
| `createLayoutGroup(id, { inherit, layoutDependency })` (Q44), LG1–LG5 | `e9e4d09a` | A namespace for `layoutId`s, as a rune and with `within`; the value the only way into a group; `<LayoutGroup>` a utility |
| `createWardicScope(options)` (Q45), GS1–GS6 | `2ba3be9d` | A page of its own inside the page, `within` alone, `makeWard`'s options; its runtime ended with its owner; none of the page's settings; `<WardicProvider>` a utility |

Every utility passed today's tests of it unedited: the ten `<WardicConfig>` files, the five `<LayoutGroup>` files, and the
132 that use `<WardicProvider>` (at the end, every Solid 2 browser test, 982 of 982, the hydration project's 69 and the
server's 216). HU1 holds all three to the hooks' public names. The repo's whole suite once at the end: its unit tests
found three module examples of mine with a top-level `return` (site's EX6, fixed); three browser tests failed with the
projects running side by side (DG12b, HD12, the scene lab's SL7) and passed alone. The storefront, whose root's
reduced-motion switch is a config scope around every route now: the full smoke 97 of 99, the two scene routes that fail
on `main` on this machine; the attribute audit 0 on 48 routes.

What building it found, beside the grill:

- **CL1 passed without the fix** where it sat beside HY6: Features are the page's, and HY6 had loaded `colors` for the
  file. Alone in a file it failed, and failed beside HY6 with `colors` made unable to load.
- **The storefront's reduced-motion switch is no page setting,** where Q25 had it one: it's each visitor's, read per
  request, and a page setting is the module's, shared by every request on a server. It became a config scope made in
  the request's component (Q43's case). Arrange-room's `transformPagePoint` is a config scope given to each piece as a rune.
- **`layoutDependency` is the group's option** (the owner's word, reversing Q12's "id and inherit only"): no public hook
  reaches the projection system, so `<LayoutGroup layoutDependency>` had no other way to be a utility.
- **A carried rune was taken anywhere,** so a Stage's ward took a config scope in its types (piece 3's gap). Both scopes
  carry a type-only `PageOnly` mark now, which a Stage's ward refuses by name. Written as one flat conditional: nested,
  TypeScript's inference lost the rune, and the Stage took both again.
- **Fixing a ward's runes copies a carried one,** so a layout group is found among the runes as they're written.
- **A Wardic scope takes nothing from around it** (the owner's word, after the review). As built, it cut off the page
  but let a config scope around it through, as one around a provider did; the review found the page's settings came in
  that way, a config scope made on the page being worked out over them, and an outer config's `reducedMotion` beat the
  scope's own. Now each config keeps the Wardic scope it was made in (`withConfig`), and a ward under another scope
  reads none of it (GS4b, seen to fail first, on the page's transition reaching in). A scope that sets none of a
  config's settings provides no config, so `<WardicProvider>` renders as it did, hydration keys and all; today's
  `<WardicConfig>` around a `<WardicProvider>`, which no test uses, no longer reaches in.
- **`transformPagePoint` is a function, not "a value or an accessor"** (Q5): an accessor of a function is a function
  too, and the two can't be told apart. It's called at each drag or pan start, so it follows whatever it reads.
- **CS1–CS5 were first seen failing on a missing export alone;** the review asked for more. Each was then seen to fail
  on a break of its own (the scope's rune half emptied; `within` providing nothing; the scope's transition read before
  the ward's own), and CS5, which after the swap compared `within` with a utility built on it, was run once against the
  pre-round `<WardicConfig>`, restored for the run: the same markup.
- **`<WardicProvider>` built on `createConfigScope` brought a config scope's code into every app** (`s2-batch` +1.2%,
  over the gate). The scope's own config is written out with core's helpers instead: +0.4%.
- **The page warns of a tracer reading no Wardic span** too (Q45), at idle once its first ward has asked. No seam was
  agreed for it: checked once by a throwaway test and its mutation, then taken out.

**Size** (each piece against the one before; today's API is gated at 1%): today's API 0 to +0.4 KB gzip a piece, hooks
apps +0.1 to +0.5. The `w.<tag>` apps' budgets were raised once at the end, at the owner's word, to their size then with
the same 0.5 KB of room: 1.2 to 1.6 KB over the sizes they were set at, about 1.0 of it the config scope's (half on every
hooks ward, half `w.<tag>`'s read of its `isValidProp`). `s1-slim`, `f-slim`, `t2-stage` and `t2-features`, over by 0.1 to
0.3 since before the round and no `w.<tag>` app, are as they were.

**Timing** (Q26, `bench:solid --hooks` on the box, 1,000 elements, 11 paired reps, nothing else running in any run):
the round's start (`05aa91f9`) against its end, twice, the second pair the other way round (start, then `c5ef5c4e`; then
`3a7d21b7`, which adds the cut-off, then start). A run's absolute times drift (in the second pair's first run today's
side was slower too), so each run's own ratio of the hooks over today's is what's compared:

| Page | Start | End |
| --- | --- | --- |
| One ward, mount+frame | −0.2%, −0.1% | −0.3%, +0.3% |
| One ward, retarget | +1.6%, +3.0% | +3.7%, +2.7% |
| Two runes, mount+frame | +5.4%, +4.2% | +7.8%, +3.9% |
| Under a provider, mount+frame | −1.3%, −0.7% | +0.3%, +0.9% |
| Rows, enter | −16.1%, −16.6% | −13.0%, −12.3% |
| Rows, enter+frame | −16.1%, −16.5% | −13.2%, −12.1% |
| Rows, leave / until gone | −20.2%, −19.8% / +0.4%, −0.3% | −14.9%, −19.8% / +0.2%, +0.1% |

A single ward's moves are within the two or three points a ratio moves between runs on the same code. A list's rows enter
about four points nearer today's in both pairs, the one move that holds: some +4.4% on the hooks' own enter, inside the
5% bar. Each row now asks its runes for a layout group and the one-rune path for its settings, and every ward reads its
config through one more step; not profiled.

**The review** (two axes, from the round's start): fixed, the examples above, `w.<tag>` asking the app's `isValidProp` of
an `on` prop too (`Bool.and` reads both), a misplaced TSDoc, the config scope's word on a ward's own key (given as a rune,
a scope joins as any rune: a later rune's key wins), CONTEXT.md's Utility (built from the hooks' public parts, the scopes
among them), and the Wardic scope's cut-off above. Left, as judgement calls: the settings' shape written four ways
(`ConfigSettings`, `PageConfigSettings`, `PageKeys`, the settings' key lists) and the config built three ways (a config
scope's `within`, a Wardic scope's own, the page's), each for a reason of its own (a rune's keys, a page's function
`transformPagePoint`, the size a `<WardicProvider>` pays); a config scope's `Joined.read` typed `unknown`, with its casts;
a scope's `isValidProp()` member, there so `w.<tag>` reads it through public names (HU1).

**For the owner, each on its own** (Q22): deleting `<LazyWardic>`, `<AnimatePresence>`, `createWardic` and `wardic.*`, and
the three presence hooks; whether the utilities stay; and the four budgets above.

**The owner's answers** (2026-12-02, each put with what it breaks), built a commit each:

- **The four budgets** raised to their sizes with the same room (`30709cdf`).
- **The presence hooks and context** (`a92c0bf3`): `usePresence`, `useIsPresent`, `usePresenceData`, `PresenceContext`
  and `usePresenceContext` out of Solid 2's exports. A ward under a presence hears its own leave (`exiting()`, `hold()`):
  PV1 and PV2 were PW1 and PW2 already; PV3 and PV4 pinned what a ward has no form of, and went.
- **`<LazyWardic>`** (`980c0195`): out, its section context with it. Its tests load into the provider's own section
  (`features={load}`), the same loading; FW4, sections nested through it, went. Development's word on a missing
  Feature gives Solid 2's own how, through the parameter dom has (no dom change); dom's strict message still names it.
  `s2-routes`' lazy pages became a Wardic scope given the Feature: a `makeWard` in each put 0.7 KB of the hooks' instance
  code in the chunk the plain page loads, a hook ward at first use 4.4 KB of its loader.
- **`createWardic`** (`50bcef4e`): out; `makeWard({ features, elements })` gives the same instance beside its hooks, and
  `wardic.*` is marked deprecated, its removal a round of its own. With it went Solid 2's last Slim element with no hooks
  code: `s2-instance` 130.1 → 146.9 KB gzip, and `s2-instance-ward` is no longer the hooks' baseline with no hooks. Three
  of the site's demos, and the docs' snippets like them, drove a `w.ward()` through `w.<tag>`'s `wardRef`, which the
  utility doesn't (Q27): they're wards made by `createWard` now, checked in a browser.
- **`<AnimatePresence>`** (this commit): out of the exports, internal now, `<Presence>` and the presence scope built on
  it. Its 44 Solid 2 test files on `<Presence>` (`enter={false}`, `wait`, `pop`, a corner for the anchors,
  `affectsLayout`); the bench's rows baseline imports the internal component; the layout lab, solid2-start and the site
  on `<Presence>`. `s2-presence` 170.2 → 172.0.
- **The three utilities stay**, to be revisited in the `wardic.*` round.

Nothing else was deleted.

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
bun scripts/test-browser.ts --project browser hooks-first-presence           # the presence's, in a real browser
bun run size                                                                 # every size app, main against the branch
bun run bench:solid --hooks                                                  # the timing pages: on the bench box only
```

**A dev server can serve an old copy of the hooks.** On 2026-11-24 one that had run for hours on WSL went on serving `hooks/ward.ts` as it was two edits before, and three fixes read as changing nothing. Before trusting a check against a dev server, ask it what it has (`curl -s localhost:3102/@fs/<repo>/packages/solid/src/hooks/ward.ts | grep <a name the change added>`), or check on a build.

To see an example before and after side by side, serve `main` from a second worktree on another port. `git diff main -- examples/storefront/solid2` shows each one's change.

## What's next

The order is the owner's from 2026-11-24, once the aim became hooks in the components' place: what leaves first, since it decides whether `<AnimatePresence>` can go. The `unstable/` entry waits until the whole API has settled on this branch.

1. **The leaving wave.** Done: `createPresence` on one ward, `product-detail` (a leaving ward handing back the `layoutId` twins inside it), the two examples whose presence wraps the router's outlet (rows over one value, and `<Presence>`), a ward's own exits, and the presence's `custom` (`gallery`) and `propagate` (`quick-view`), which turned out to need no presence.
2. **Components an app doesn't own, and `Reorder`.** Done: the three Kobalte examples, a ward spread on each part, `createReorder` (`wishlist`), `saved` with the cart's fly-in, the two Batches under `<Presence>`, and `rearrange` on a ward's `"ready"`. Left: a hook form of a Batch's leaving members, and, if the owner wants it tried, a part that carries its element's own handlers.
3. **The new ideas** (the plan's stage 2): the scenes without `<WardicStage>`, the `frame` key, and one ward that flies for the tab indicators. State reads are done (*Reads on the ward*). The review's list is the owner's to pick from next (*A review of the whole branch*).
4. **The part API,** the owner's from 2026-11-25, a step at a time: a part's keys split in its types, and a list's rows checked by them as a ward's parts are (both done: *A part's keys: Wardic's, and each Environment's*); `ref` in a part (done: *`ref` in a part*, under the same heading); the rename to a rune (done: *A part is a rune*); the value names a target may animate, per Environment (done, in the types: *A target's values, by Environment*); `props` (done: *`props` in a rune*); then what a function rune's ward reads and hears, on the page (done: *What a function rune's ward reads*); a function rune in a scene. **To discuss with the owner before anything of a Stage's is built:** what a Stage-based ward should be in the hooks. Left out of the reads' step at their word ("I'd like to discuss what we do with stage based wards"). What's open there: a Stage's hook ward is typed as the page's and tells neither its exits nor `ready`; it carries no function rune, no `props`, and its `ref` is handed any Stage's Subject by its type. A rune has no `on` key and isn't to get one: its events are its `ref`'s (the owner's, 2026-11-26, when a grill on `on` was begun and stopped at its first round). What that round's reading found is worth a `ref`'s author knowing, and was run in a browser: a listener a `ref` adds to its Subject hears an event before every handler in the page's markup; one it adds to its Subject's document, in the bubble phase, hears it after them all, with their `preventDefault()` there to read, and not at all once one of them has called `stopPropagation()`.
5. **The timing run,** on the bench box: run once (2026-11-26, *Timing*). Profiled the same day (*Where the time is*): a row's 19 µs was mostly one line, and a list's leaving grew with the square of its rows. Both fixed, and the plain trims made (*After the two fixes*, *The trims*): a list's leaving is today's, its entering 12% over from 60%, one ward 9 to 13% over to mount and to retarget, as it was. The gate the owner set, 5%, isn't met for a mount or an enter, and what's left isn't a trim. **Owed first:** one paired run of the finished code (59539da4) with nothing else timing on the box, since the trims' numbers were taken beside another session's bench (*The trims*). **For the owner to choose:** stop here; fold a `show` ward's four effects into one and move a ward's reads and events to a prototype of the hooks' own, which might take a row to 7 or 8% and one ward to 9; one presence for a list's rows; or, for one ward, the question set aside in the grill, whether a ward says a presence will take it. The run at a commit before `ref` is dropped, at the owner's word: the profile says where the time is now.
