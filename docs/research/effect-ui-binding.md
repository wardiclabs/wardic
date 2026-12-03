# A Wardic binding for Effect UI (#1038): Effect UI at `9a74c82`, our seams, hosts, and the probes

> **Read at:** 2026-12-03 (UTC). **Sources:**
> - **Effect UI:** `Effect-TS/ui` at `9a74c8278e18ceea2ef0aa153d1b78fb69a8694a` (main, committed 2026-12-01), read without being built or run.
>   - The probes ran on its pkg.pr.new snapshot (`@effect/ui@9a74c82`, `@effect/ui-kit@9a74c82`). The snapshot's `src/` matches the commit's apart from the publish step's formatting and JSDoc.
>   - Citations are `path:line` at that commit, under `packages/ui/src/` unless another package is named.
> - **Effect:** `effect@4.1.6`, the version Effect UI's lockfile resolves.
> - **Browsers and tools:**
>   - Chromium (Playwright's headless shell, revision 1217), driven by Playwright 1.59.1;
>   - for P9's frame timing, also Chromium 147.0.7727.15, Firefox 148.0.2 and WebKit 26.4 (Playwright's builds, headless; WebKit in software);
>   - Bun 1.3.13 and Node 22.22.3;
>   - TypeScript 6.0.3, with `strict` and `exactOptionalPropertyTypes`.
> - **Where:** on `wardic-bench`. The benches (P7, P9) ran alone, after `wardic-quiet` passed.
> - **The probes:** P0 to P9, each rerunnable with one command, with its own `FINDINGS.md`. They're kept on the throwaway branch [`probe/1038-effect-ui`](https://github.com/wardiclabs/wardic/tree/probe/1038-effect-ui/.tmp/1038/probes), whose README has the verdict table. Its `source-facts.md` is the full source read, with citations.
> - **The design they test** was grilled the same day:
>   - ADR-0075, "Wards and runes", covers the layer both bindings share;
>   - ADR-0076, "Wardic on Effect UI", covers the binding's own decisions;
>   - discussion #1063 puts the API to Effect's community.
>
>   This note gives the facts behind them.

## Summary

#1038 asked five questions. Two more came up in the grill: how a utility is built on a ward (P8), and where Wardic's frames come from (P9).

1. **Our seams.** All four Foldkit 0.x traps are gone or have a public answer.
   - **A mount can now require services:** a mount's requirements become the component's (`Mount.ts:415-416`).
   - **Patching is no longer inside rAF:** the flush runs on a microtask, so a change caused by the Model loses no frame (P1).
   - **Context exists:** `Component.provide` gives Layers to a subtree, and `shares` and `reads` share state.
   - **A ward doesn't need to fuse its mount with the consumer's:** an element takes one `onMount`, but every headless part adds its own (P2).
   - **What's still missing:** removal is still synchronous, and there's no public hook before the flush.
2. **Hosts and Environments.**
   - The host is a Layer (`Renderer.Renderer`). The browser host can't be wrapped.
   - Each host gets a Wardic entry of its own:
     - `@wardic/effect-ui/html` runs on the DOM Environment, for the browser host, server render and hydration;
     - OpenTUI and React Native (Fabric) would each need an Environment of their own, and neither has a frame source yet.
3. **Runes and wards.**
   - **A ward is a headless component,** defined once from runes and placed by a consumer per key. Its state lives in its own Model, its events reach the consumer as Messages, and its part's mount hands Wardic the element.
   - **A list is one headless instance** whose rows are its parts.
   - **Behaviours run from a Subscription.**
   - **Everything checked runs,** and it costs 1.5 to 1.9 KB a row at 1,000 rows (P7).
4. **The package.** `@wardic/foldkit` is frozen on Foldkit 0.x, and a new package, `@wardic/effect-ui`, is built. It stays private until `@effect/ui` is on npm, and versions on its own, at 0.x.
5. **Effect.** Effect UI peers on `effect ^4.1.4` (ui-kit on `^4.1.6`), as Wardic does, so no Effect upgrade is needed.
6. **Utilities (P8).** A headless component built on a ward with `p.child` works: the ward's mount runs under it, the utility's runes reach it before the next frame, and the part types pass through. A ward's own state re-renders only its own row.
7. **Frames (P9).** Wardic keeps its own `DomClock` in the browser. An adapter over Effect UI's `AnimationFrames` costs the same and is never later than `DomClock`, but it can't keep the browser's frame rule across rAF chains, so it serves tests only.

## 1. Our seams, one by one

ADR-0071's Foldkit binding stood on these seams, and the traps `foldkit-binding.md` found around them:

| Foldkit 0.x | Effect UI | What the binding does |
|---|---|---|
| snabbdom's `OnMount`, which `w.*` fused with the user's, since an element takes one | `onMount(Mount.make(name, { args }, (node, args, changes) => Effect))` (`Mount.ts:384-463`). Still one per element (`View.ts:1779-1781`), **but each headless part adds a mount of its own**, run in the part owner's Scope (`partsRun.ts:42-96`) | The ward's mount rides on its part. The consumer's own `onMount` on the same element runs too, first (P2b), and so does a second headless part's (P2a) |
| `foldkit/brand`'s identity stamp, so a `w.*` element replacing a plain one is made again | Identity is the tag and the key (`kernel.ts:1446-1454`). A changed prop never makes a node again (`Renderer.ts:156-159`) | Nothing to stamp. A ward is a headless instance; its part's mount stops and starts again when its element is replaced, a new key or tag, while the instance lives on (P6c) |
| A `CustomElement.define` property factory, so a re-render's config reaches the element (the **Delivery**) | The ward's `props`. A running mount's `changes` publishes each render's args inline, in the commit (`mountRun.ts:121-129`, `mountArgs.ts:41-61`) | The props are a rune taken from the Model, joined last. The mount reads `changes` in its own body, since a forked reader gets its first value only after the first frame (P1c) |
| `foldkit/runtime`: hydration, view transitions | `HtmlHydrate.hydrate`, under which `onMount` fires as each node is adopted (`HtmlHydrate.ts:823`); `$.viewTransition` | Hydration adopts the server's node, keeping its starting style (P4d) |
| `foldkit/render`: Commands | `Command.make`, `Command.Service`. A Command starts in the task of the `update` that issued it (`Command.ts:40-50`) | Imperative play is an Effect run in a Command (ADR-0076) |
| `foldkit/html`, `foldkit/mount` | `h` builders (`View.ts`); `BrowserHost.mount` as a Layer | |

**Foldkit's traps (`foldkit-binding.md`), now:**
- **"A Mount can't reach `resources`" is gone.** A mount's and a Subscription's requirements become the component's, and a missing one is a type error where the app mounts (P6a).
- **"The patch runs inside Foldkit's rAF" is gone.**
  - **A Model change made outside rAF** reaches the ward's mount, with the DOM already patched, before the next frame, all inside the causing task and its microtasks. That holds for a click, a Command's result and a Subscription's message: click 266.9 → `changes` 267.9 → rAF 278.9 (P1a). The flush is queued with `Promise.resolve().then` (`internal/executor.ts:20-25`).
  - **The exception:** a Model change from `HtmlSubscription.onAnimationFrame` reaches a rAF loop registered *before* Effect UI's one frame late. Its `update` runs inside Effect UI's rAF callback, and the render comes in the microtask checkpoint after it (P1b).
- **"No context" is gone.** `Component.provide` gives Layers to a component and everything under it, built once for each Env and Layer and ref-counted (`Component.ts:4969-5033`). `shares` and `reads` share an owner's state down the tree.
- **"Removal is synchronous" still holds.** The kernel closes each mount's Scope, inline and not awaited, then removes the node at once (`kernel.ts:1145-1149`, `mountRun.ts:130-139`). There's no hook to delay it, and core has no presence primitive. ui-kit plays its exits by keeping a `mounted` flag in the Model (`ui-kit/src/internal/presence.ts:33-117`), and offers `holdExit` for "an exit the kit can't see, such as one run by an animation library" (`ui-kit/src/Dialog.ts`).
- **"A second `OnMount` throws" still holds, per element, but parts are the way round it** (P2).

## 2. Hosts and Environments

- **A host is chosen by a Layer:** the `Renderer.Renderer` service, `Renderer.layer(host)`.
  - The public `Renderer.Host<Node>` interface is at `Renderer.ts:134-291`.
  - `BrowserHost.mount` always uses an internal DOM host, so it can't be wrapped (`BrowserHost.ts:595-642`). Only a public `Host` given through `Renderer.layer` and `Renderer.mount` can be.
- **Host markers** (`Html.Host`, `OpenTui.Host`, `Native.Host`) are in the context of Commands.
- **The browser host → `@wardic/effect-ui/html`, on the DOM Environment.** The entry decides the Environment; there's no detection at run time (ADR-0076).
- **The server host runs no mounts, no Commands and no Subscriptions** (`internal/serverHost.ts:1-29`, `Renderer.ts:921-944`; P4a, P6d).
  - It does run `init`, the views and the headless parts, so the ward's part writes its starting style into the HTML: `style="opacity:0;transform:translateY(12px)"` (P4a).
  - `head` takes no `<style>` entry (`HtmlHead.ts:68-79`; P4b). Two things work instead: a stylesheet `<link>` (with no `nonce`), and `h.el("style")` in the body.
- **The test host** records mounts and never runs them (`testing/TestHost.ts:359-380`), so the binding's own tests run in a real browser.
- **In a consumer's tests:**
  - a consumer's `Scene` counts only the mounts of parts it owns itself, so it needs no acknowledgement of a ward's mounts and can't assert on them (`internal/scene.ts:347`; P5);
  - a `Play` sees them and never fails on them.
- **OpenTUI:**
  - A node is an `@opentui/core` renderable, written to as JS properties, `opacity` among them (`ui-opentui/src/OpenTuiHost.ts:692-760`).
  - A render is asked for at commit (`:907-933`).
  - There's no frame source. A mount that writes a renderable's properties would probably have to ask for the render itself; that's inferred, not probed.
- **Native (Fabric):**
  - A node is a public `NativeNode`. `ViewHost.set(node, prop, value)` and `ViewHost.commit()` commit "outside a render" (`ui-native/src/Native.ts:1289-1323`).
  - There's no frame source in JS.
  - ui-kit's native animation driver uses internal registries.
- **So each of those hosts would need an Environment of its own:** a frame source, a Renderer and its Subjects, with the same runes, as ADR-0075 lets an Environment declare.

## 3. Runes and wards in Effect UI

**A rune** is data (ADR-0075). On Effect UI it's what a ward is made from, and what the consumer's Model gives a ward's props.

**A ward** is a headless component (`Component.ts:1655-1700`):
- It's defined once from runes, and a consumer places it per key with a `view` closure that applies its part to an element of the consumer's.
- Its state is in its own Model. Its parts hand back plain values (`mounted`, `exiting`…) and the part that carries its mount.
- Its events reach the consumer as Messages, through `onEmit`. Only discrete events: per-frame data stays in behaviours (ADR-0076).

**What the probes found:**
- **Composition (P2).**
  - A ward's part shares its element with another headless part, with the consumer's own `onMount`, and with ui-kit Dialog's popup, in either order. Both mounts run, on the same node, innermost first, and end in the same order.
  - Dialog's `holdExit` keeps the popup in the DOM, still mounted, while the ward's exit plays (300 and 800 ms after Escape). Turning it off ends the hold.
- **`style`: the last writer wins.**
  - A part's attributes overwrite what was set before it (`View.ts:1262-1269`), and `style` isn't a token list, so the last writer replaces the whole attribute. A ward's part must merge its style through `forward`, as ui-kit's Dialog does (`ui-kit/src/Dialog.ts:1544-1571`), or it would overwrite the consumer's style, or be overwritten by it (P2d).
  - Inline styles a mount writes survive later view patches and win property by property until the mount removes them (`html/internal/dom.ts:850-877`).
- **Types.**
  - A part written for any element (`p.part((b) => …)`) gives its mount an `unknown` node, and its builder has no `.style()`, so the ward narrows the node at run time (P0, P2e).
  - A part that returns `undefined`, such as a closed portal, needs the ward's `subject` to take `undefined` through `View.wrapPart`. A plain `undefined` is a type error, and throws at run time (P2e).
- **Behaviours from a Subscription (P6).**
  - The Subscription's `R` becomes the ward's and the consumer's, and mounting without it is a type error.
  - It starts once and runs for as long as the ward does, while the part's mount restarts on each new element.
  - It never runs on a server.
  - **A headless component can't take `Component.provide`** (TS2769: it isn't `Mountable`), and a service a part's mount needs shows up in the ward's requirements too. So Wardic's runtime has to reach a ward as a `Context.Reference` with a default (ADR-0076); a plain service would add a requirement to every app.
  - The mount and the Subscription share the ward's services and a Model token made in `init`. `p.id` reaches the mount only.
- **State kept out of `state` (P4c).**
  - A ward's Model is encoded into the server's `state`.
  - A field held only for the moment, such as a list's leaving rows, stays out when its codec encodes it to `null` and decodes it to empty.
  - `Schema.declare` or `Schema.Redacted` would take the whole ward out, and everything under its path with it.
- **Cost (P7),** 1,000 rows on a production build, per row over plain markup:

  | cell | per-row cost |
  |---|---|
  | Effect UI's mount alone, no headless component | 1.07 KB, 6.3 µs |
  | single wards | 1.89 KB, 10.0 µs |
  | one list ward | 1.54 KB, 10.7 µs |

  A consumer re-render that changes nothing the wards read takes 2.1 ms with single wards and 1.5 ms with the list. A headless child's closure runs again whenever its consumer renders (`kernel.ts:1544-1548`).

**Layout and `pop` (P3) need each element's box *before* the change that moves it.** There's no public hook between a consumer's `update` and the DOM patch. The flush runs on an internal executor (`internal/executor.ts:20-33`), and `committing` and `committed` are internal and run after the patch. What a ward can do without the consumer's help:
- **Its `parts`** see the old DOM for a reorder and an insert, but the new DOM for rows after a removed row. The keyed diff removes rows before it patches the suffix (`kernel.ts:1748-1855`).
- **A removed row's mount finalizer** sees the old DOM, connected, until its first wait.
- **The rest don't help:**
  - a Subscription keyed on props is rebuilt in a forked fiber, after the next rAF;
  - `beforeCommit` applies only when a mount starts;
  - a Command needs the consumer's `update`;
  - `$.viewTransition` needs the consumer to ask for it;
  - `MessageLog.record` runs before the patch, but it's a development and test hook (`MessageLog.ts:1-11`).
- **An inference, not yet probed:** a list ward's `parts` run before its rows are diffed, so they may see every row's old box.
- **A single element moved by a change elsewhere has no point before the patch at all.**

## 4. The package

- **`@wardic/foldkit` is frozen, not re-pointed.**
  - Pointing it at Effect UI would break every Foldkit 0.x user in a release they didn't ask for, and its name would describe a framework it no longer targets.
  - It stays on Foldkit `~0.170 || ~0.171`, with critical fixes only for as long as Foldkit 0.x gets them, and is deprecated on npm once the new package ships.
- **`@wardic/effect-ui` is the new package,** named after `@effect/ui`. It also serves Foldkit apps, since Foldkit becomes a framework built on Effect UI.
  - **Wards and runes only:** no `w.*` builders, no Motion props in PascalCase, no provider attributes.
- **It stays `private: true` until `@effect/ui` is on npm.**
  - A published package can't peer on a pkg.pr.new URL.
  - Effect UI is 0.0.0 and "experimental and not yet on npm" (`README.md:7`). Changesets will publish its first release as 0.1.0 (`.changeset/initial-release.md`).
  - Until then the binding develops against one snapshot SHA, bumped on purpose, and each bump re-runs these probes.
- **It versions on its own, at 0.x, outside the fixed group**, as `@wardic/solid` does. Effect UI's breaking changes then don't move the group's 1.x versions.

## 5. Effect versions

- **Effect UI:**
  - `@effect/ui`, `-devtools`, `-opentui` and `-native` peer on `effect ^4.1.4`, and `@effect/ui-kit` on `^4.1.6` (`packages/*/package.json`).
  - Its lockfile resolves `effect@4.1.6`, a stable 4.x.
- **Wardic:** `@wardic/core` and `@wardic/dom` peer on `^4.1.4` (`@wardic/foldkit` on `^4.1.1`). So no Effect upgrade is needed.
  - An app using ui-kit needs `effect@4.1.6` or later anyway, and every probe ran on 4.1.6.
- **Lockstep:** Effect UI will move into the Effect monorepo and be released in lockstep with Effect. From then on, `@wardic/effect-ui`'s Effect peer follows Effect UI's, and each Effect upgrade note (as `effect-4-1-4-upgrade.md`) also covers Effect UI.

## 6. Utilities built on a ward (P8)

Solid's binding gives a utility (a carousel, a sortable list) an API through `createRuneWith`, a rune that carries one. Effect UI already has a way for one headless component to build on another: `p.child(Headless, { props, onEmit, parts: (child) => ({ ...child, ...own }) })` (`Component.ts:2110`), as ui-kit's drawer builds on its dialog. P8 built a carousel that way, from a factory, `makeCarousel(name, ...runes)`, over a ward of its own:

- **The ward's mount runs under `p.child`,** in the first commit, with its node connected and its first args, and ends when the carousel is removed.
- **A rune the carousel changes reaches the ward's mount before the next frame,** with the DOM already patched, as P1a found for a consumer's.
- **The types hold under strict settings:** `...track` keeps the ward's part types, the factory form included. A part's mount makes the part's `R` `Scope`, and the component's stays `never`.
- **The carousel's own part composes on the ward's element** (keys, through `View.wrapPart`), with a mount of its own beside the ward's.
- **The server renders it** with the ward's starting style, the ward's own state encoded at its own path, and no mount run.
- **A ward's own state re-renders only its own row.** At 1,000 wards, a ward's own hover message re-ran one view, in about 0.1 ms; the same change kept in the consumer's Model re-ran all 1,000, in about 1.9 ms (a 0.1 ms timer, so indicative).
- **A headless child that has a view re-runs it on every parent render** (`kernel.ts:1546`).
- **Not checked:** hydrating the composed carousel.

## 7. Where Wardic's frames come from (P9)

Effect UI has a frame service, `HtmlSubscription.AnimationFrames { now, listen }`. Each `listen` is its own rAF chain, which asks for the next frame before it calls its listener (`html/internal/documentServices.ts:93-108`), and tests replace it with `TestAnimationFrames`. Core's Clock runs on a `RefreshFrameSource`: one-shot asks with handles, under three rules (never call back inside the ask; run a frame's callbacks in the order asked; an ask made during a frame waits for the next).

P9 built an adapter, `fromAnimationFrames`, that keeps one `listen` open while any ask is waiting, and measured it against `DomClock`:

- **Cost:** the same at 1,000 elements × 2 keys (paired medians +0.4% to +1.7%, each with its 25th percentile below 1, over 21 quiet runs in Chromium). The adapter's own work is about 85 ns a frame, less than the native request and cancel `DomClock`'s gate makes each frame.
- **Never late:** no task-started Cold start drawn later than `DomClock`'s, in Chromium, Firefox or WebKit: clicks, moves, presses and press+moves, on pages with a rAF loop running and on idle ones (600 starts and 160 press+moves per browser).
- **Rules 1 and 2 and the flush gate hold** in all three.
- **Rule 3 doesn't hold across chains.** An ask made in another rAF chain's callback earlier in the same frame runs in that frame, a frame early.
- **No timestamp fixes it.** Stamping each ask with `document.timeline.currentTime` drew 173 of 600 starts a frame late in Chromium and 296 of 600 in Firefox:
  - on an idle page, Chromium and Firefox dispatch input after the timeline has moved to the next frame's time;
  - Firefox dispatches a move inside the next frame, with the timeline already there;
  - Firefox runs an extra frame after a press with the previous frame's timestamp (ADR-0017 *Amendment (#2)*), and the stamp drew every start in it late (31 of 31);
  - WebKit's rAF timestamps are whole milliseconds, and its timeline has 20 µs steps, so the two never agree (98% of frames differ, by up to 0.56 ms).
- **A stamp plus a `window.event` check matched `DomClock` everywhere,** but it reads a legacy API on every ask and wasn't checked through Effect UI's own dispatch, where a ward would start Wardic.

**So Wardic keeps `DomClock` in the browser, and the adapter runs only in tests** (ADR-0076 decision 21), where frames are synthetic.

## Recommendation

- **`@wardic/foldkit`:** frozen on Foldkit 0.x, with critical fixes only, and deprecated on npm once `@wardic/effect-ui` ships. Foldkit-only work has stopped (#815, #850 and #873 were closed as not planned).
- **A new binding, `@wardic/effect-ui`, built now, published later.**
  - It's built on ADR-0075's shared layer, in parallel with the Solid 2 rework, in slices:
    0. these probes;
    1. the ward, with data runes, `show`, `present`, its events and the starting style;
    2. lists, following and behaviours;
    3. gestures, and the grip;
    4. layout, `pop` and Reorder;
    5. Appear;
    6. the storefront, the bench, size and docs.
  - It's published once `@effect/ui` is on npm, with layout and Appear in.
- **What to ask Effect UI upstream for,** each posted only with the owner's approval:
  1. **A public hook that runs after `update` and before the DOM patch,** for layout's measurements. P3 found none a ward can use alone. Asked in #1063, question 7.
  2. **A `<style>` entry in the head, taking a `nonce`,** so entrances play before the script loads. `HtmlHead` has none (P4b). Asked in #1063, question 6. Without it, `h.el("style")` placed in the body works on the server.
  3. **Smaller ones, not yet asked:**
     - a node type for a part written for any HTML element (an `HTMLElement`, with `.style()`), in place of `unknown` (P0, P2e);
     - the instance's identity in a Subscription's `$`, as `p.id` is in `parts` (P6e).
