# Wardic on Effect UI: a ward is a headless component, its events are Messages, and playing it is a Command

Foldkit's frontend moved into the Effect organisation as **Effect UI** (`@effect/ui`), in public preview and not yet on npm. Foldkit 0.x gets critical fixes only. #1038 asked what that means for `@wardic/foldkit` (ADR-0071) and what a binding for Effect UI looks like.

The binding is built on the language ADR-0075 gives every binding: a **rune** is a plain value that says one thing about an animation, and a **ward** joins runes and drives one Subject. This ADR records what only Effect UI's binding decides.

**What the grill read:**
- Effect UI's source at `Effect-TS/ui@9a74c82` (2026-12-01);
- probes P0 to P9, run on that commit's pkg.pr.new snapshot, kept on [`probe/1038-effect-ui`](https://github.com/wardiclabs/wardic/tree/probe/1038-effect-ui/.tmp/1038/probes);
- discussion #1063, which put the API to Effect's community first (Q30).

The facts are in [`effect-ui-binding.md`](../research/effect-ui-binding.md).

**What shaped the binding:**
- **A view isn't tracked.** Effect UI re-runs a component's view after its Model changes, and can't tell which values it read.
- **Props are Schema codecs, compared by value.** A function prop is compared by identity, so a closure made in a view is new on every render.
- **Each headless part adds a mount of its own.** An element still takes one `onMount`, but two parts on one element both run (P2a).
- **Effect UI removes a node as soon as the view stops rendering it,** with no hook to delay it. ui-kit plays its exits by keeping a `mounted` flag in its Model.
- **The flush runs on a microtask,** and there's no public hook between `update` and the DOM patch (P1, P3).
- **The server host runs `init`, views and parts,** but no mounts, Commands or Subscriptions (P4a, P6d).
- **A headless component can't take `Component.provide`** (P6), so whatever a ward needs from its surroundings comes through the component that places it, or as a service with a default.

## Decisions (grilled 2026-12-03, #1038)

This ADR records Q3 to Q6, Q12 to Q18 and Q20 to Q44 of #1038's grill. ADR-0075 records Q1, Q2, Q7 to Q11 and Q19.

### The package

1. **`@wardic/foldkit` is frozen on Foldkit 0.x, and a new package is built** (Q3).
   - `@wardic/foldkit` stays on Foldkit `~0.170 || ~0.171`, with critical fixes only, for as long as Foldkit 0.x gets them. It's deprecated on npm once the new package ships.
   - Foldkit-only work has stopped: #815, #850 and #873 were closed as not planned.
   - **Rejected:** pointing `@wardic/foldkit` at Effect UI. Every Foldkit 0.x app would break in a release it didn't ask for, and the name would describe a framework it no longer targets.

2. **The new package is `@wardic/effect-ui`** (Q13, Q14).
   - **It stays `private: true` until `@effect/ui` is on npm.** A published package can't peer on a pkg.pr.new URL. Until then it's built against one pinned snapshot SHA, bumped on purpose, and each bump re-runs the probes.
   - **It versions on its own, at 0.x, outside the fixed group,** so Effect UI's breaking changes don't move the group's 1.x versions.
   - **Its `effect` peer is `^4.1.4`,** as core's and the DOM's are. Effect UI peers on the same range (ui-kit on `^4.1.6`).
   - **It serves Foldkit apps too,** since Foldkit becomes a framework built on Effect UI.

3. **One entry per host, and the entry decides the Environment** (Q15).
   - **`@wardic/effect-ui/html` comes first:** the browser host, the server render and hydration, on the DOM Environment.
   - **Nothing is detected at run time.** OpenTUI and React Native would each be an Environment and an entry of their own, later; neither has a frame source today.
   - **The binding's own tests run in a real browser,** since Effect UI's test host records mounts and never runs them.

4. **No component API** (Q4, Q5).
   - No `w.*` builders, no Motion props in PascalCase, no `w.Presence` or `w.Provider`. Utilities are built from the public ward and rune only (decision 13).
   - **TEA's own surface:** a ward's discrete events reach `update` as Messages, state that `update` decides lives in the Model, and playing an animation from `update` is a Command (decision 18). Live values stay inside behaviours (decision 17).

### The ward

5. **A ward is a headless component, defined once from runes and placed per key** (Q12).

   ```ts
   const Card = Ward.make("Card", growIn, states)

   Card(h, {
     key: product.id,
     props: { animate: { opacity: 0.5 } },
     onEmit: { HoverStart: () => ShopMessage.HoveredCard({ id: product.id }) },
     view: (card) => card.subject(h.article).children(product.name),
   })
   ```

   - **`Ward.make(name, ...runes)` returns a headless component definition,** made once at module scope. Each keyed call is one ward, kept by Effect UI's runtime as any child is.
   - **The elements are the consumer's.** A ward renders nothing. Its `subject` part goes on the consumer's own element and carries the ward's mount, which hands Wardic the element. The consumer's own `onMount` on that element is still free, and runs first (P2b).
   - **Its state is in its own Model,** so a change to it re-renders that ward alone (decision 8).
   - **Its part merges its `style` through `forward`,** as ui-kit's Dialog does. The last writer of `style` replaces the whole attribute, so a part that didn't merge would overwrite the consumer's style or be overwritten by it (P2d).
   - **Measured (P7),** 1,000 rows on a production build, per row over plain markup: 1.89 KB and 10.0 µs for single wards, 1.54 KB and 10.7 µs for one list, against 1.07 KB and 6.3 µs for Effect UI's mount alone.

6. **`props` is a rune from the consumer's Model, data only, joined last** (Q12, Q32, Q41).
   - **It's joined after the definition's runes on every render.** The ward starts a new animation only when its targets come out differently.
   - **It's data only, typed as `Rune.Data`:** numbers, strings, arrays, variant names, named easings. A function (an `ease`, a variant function, a `ref`, a behaviour) goes in the definition's runes, which are made once. The same rule holds for a Command's args (decision 18).
     - **Why:** Effect UI compares props by value. A closure made in a view would be new on every render and restart the ward's mount each time, and it couldn't be logged or replayed.
   - **A key given `undefined` counts as left out** (`Schema.optional`), so a target written with a key that's sometimes absent typechecks under `exactOptionalPropertyTypes`.
   - **The key keeps the name `props`** (Q32), beside the component's own `props`. ADR-0075 makes `props` the DOM's word for markup attributes, and the docs steer attributes to the element or the definition.
   - **Rejected:** functions in `props`.

7. **A ward's discrete events are Messages; values that change every frame never are** (Q21).
   - **The events:** `HoverStart`, `HoverEnd`, `TapStart`, `Tap`, `TapCancel`, `FocusStart`, `FocusEnd`, `ViewEnter`, `ViewLeave`, `DragStart`, `DragEnd`, `Settled`, `ExitStart`, `ExitComplete` and `Ready`, as tagged events through `onEmit`. Their payloads are plain data, and a list's rows carry their key.
   - They wrap ADR-0075's Input feeds (decision 5 there).
   - **A pointer's position, a drag's samples and a scroll stay in behaviours** (decision 15). Each would cost an `update` and a render every frame.
   - **One ward's state reaches another through the Model,** as everything does in TEA.

8. **A ward keeps the state of its own Subject: some always, the rest on request** (Q38, Q38b).
   - **Always in its parts:** `shown`, `exiting` and `mounted`, which a view needs to render at all.
   - **On request:** `hovering`, `pressing`, `focusing`, `viewing`, `dragging` and `animating`, asked for with `Ward.make({ name, reads }, ...runes)`.
     - **The `Reads` catalogue:** `Reads.hovering` and the rest. Each value brings the Feature it needs, so a read that isn't asked for costs nothing in bytes or renders.
     - **Two presets:** `Reads.gestures` (the first four, domAnimation's set) and `Reads.all`. They're arrays, so `[...Reads.gestures, Reads.animating]` mixes them.
     - **The types follow the request:** `card.dragging` is a type error on a ward that didn't ask for it.
   - **Why on request:** a view isn't tracked, so a ward that kept every read would re-render on every hover of every ward, whether its view read it or not.
   - **A read's change re-renders that ward alone.** At 1,000 wards, a ward's own hover re-ran one row's view in about 0.1 ms, where the same change kept in the consumer's Model re-ran all 1,000 in about 1.9 ms (P8, indicative). On `Ward.list`, a row's read is the list's state and re-renders the list.

9. **Coming and going is decided where the value is chosen; the ward holds whatever waits for an exit** (Q17, Q18, Q37, Q29).
   - **`show`:** as Solid's. The ward plays its exit, then hides its element. A view that would rather drop the element waits for `mounted` to turn false.
   - **`present`:** one thing at a time. The ward keeps the old value on the page until its exit lands, then the new one enters. `view` renders the ward's `value`, never the consumer's.
   - **`Ward.list({ name, key }, ...runes)` is one headless instance whose rows are its parts.**
     - A row that leaves `each` stays in `rows` until its exit lands, so the consumer's Model never keeps leaving items. Row state is kept by key.
     - **The key is a function, so it's in the definition,** and its parameter types `row.item`.
     - **The `{ value }` form** gives a row for the value now and one for the value it replaced, on the page together: a page transition under Effect UI's Router is a list of one value, keyed by its path.
   - **Motion's three presence modes, each said where the value is chosen:** together is `Ward.list` with `{ value }`; popped out of the flow is the same with `pop: true`; one after the other is `present`.
   - **There's no presence component.** A component handed an opaque slot (an `Outlet`) can't keep old content on the page, so it can only move a wrapper around the slot.
   - **An element the consumer didn't render** takes a wrapper of the consumer's own: `row.subject(h.div).children(page)` (Q29).
   - **`exit` defaults to `initial`,** as ADR-0075's baseline has it.
   - **Rejected:** a `Presence` component wrapped around content. Effect UI removes nodes at once, and the Model would have to keep "the old one, still leaving".

10. **Following is the leader ward itself, as a value** (Q16).
    - **`follow: panel.ward`** in a follower's props. It's plain data that flows down, so there's no registry of names, and two panels on one page don't collide.
    - **A follower in a child component** gets it through that component's props.
    - **It works on a server:** `panel.ward` carries the leader's instance path and variant names, so a follower's starting style matches the leader's with no runtime.
    - **Rejected:** following through the Model. A stagger is timed to the frame, not to a round trip through `update`.
    - **Rejected:** the name "handle" for `panel.ward`. The glossary's **Handle** is Foldkit's.

11. **Wrapping another component depends on how much of its element it lets the consumer touch** (Q29).
    - **A headless component** (ui-kit's, or the app's): its part and a ward's part go on the same element, and each keeps its own mount, handlers and attributes (P2a, P2c). ui-kit's `holdExit` holds a component's removal while the ward's exit plays.
    - **A part that renders nothing,** such as a closed portal, passes through the ward's `subject` as nothing, through `View.wrapPart`, and the ward has no Subject until it renders again (P2e).
    - **A component that takes its animation** is made by a factory given runes once, which gives them to a ward of its own (`makeProductCard(...runes)`). Animation chosen per instance comes through a `Rune.Data` prop.
    - **A component that does neither** gets an element of the consumer's own around what it renders.

12. **A part written for any element is narrowed at run time.** Effect UI types its node as `unknown`, and its builder has no `.style()` (P0, P2e). Asking upstream for an `HTMLElement` node type is in the research note.

### Utilities

13. **A utility is a headless component built on a ward with `p.child`; Wardic adds no primitive for it** (Q31).
    - Its API is its parts and its Messages. `p.child(Ward, { props, onEmit, parts: (ward) => ({ ...ward, ...own }) })` passes the ward's parts through and adds the utility's own.
    - **The consumer's runes go in through a factory,** `makeCarousel("Hero", ...runes)`, since a ward's runes are given once.
    - **Checked (P8):** the ward's mount runs and ends under `p.child`; a rune the utility changes reaches the mount before the next frame; `...track` keeps the part types under strict settings, factory included; the utility's own part composes on the ward's element; the server renders it with no mount run.
    - **Solid's `createRuneWith`,** a rune that carries an API, is Solid's own. On Effect UI the component carries it.
    - **Left open:** a `Ward.extend`, until the storefront's port shows whether utilities repeat themselves.

14. **A grip on any ward that drags, and Wardic's own Reorder** (Q33, Q34).
    - **`grip` is a part only when one of the definition's runes names `drag`,** and its type follows. A press on the grip starts the drag; while a grip is on the page, nothing else in the Subject starts one, so a touch on the rest still scrolls. The grip is the tab stop. Slice 3.
    - **`Reorder.make({ name, key }, ...runes)` is a utility over `Ward.list`** (decision 13), with ui-kit `SortableList`'s event and parts: `Reordered { from, to }`, `list`, `item`, `handle`, `status` and `announcement`, so an `update` is the same for both. `item` and `handle` take `{ element, id: row.key }`, as ui-kit's do. A row follows the pointer on a spring, its neighbours make room, and a row that leaves plays its exit. Slice 4.
    - **The docs carry a recipe** for animating ui-kit's `SortableList` itself, which uses the browser's own drag and drop.
    - **Rejected:** only the recipe. A reorder that follows the pointer needs Wardic's drag.

### Behaviour

15. **A behaviour runs from a Subscription that lives as long as its ward** (Q19's Effect UI half, P6).
    - ADR-0075 decision 6 defines the behaviour. On Effect UI, its `R` joins the ward's requirements, and from there those of the component that places it. A missing service is a type error where the app mounts.
    - **It never runs on a server,** since the server host runs no Subscriptions.
    - The Subscription and the part's mount share the ward's services and a token in its Model. The mount restarts on each new element; the Subscription doesn't.

16. **On Effect UI, a rune's `ref` may return an Effect** (Q44).
    - **One key, two endings.** A function returned is the undo, as ADR-0075 has it. An Effect returned runs inline in a Scope that lasts as long as its Subject is on show, a child of the mount's Scope. Whatever it acquires is released when the Subject goes, and it runs again the next time the Subject is shown.
    - **It returns once it's set up,** so it still runs before the first paint. Long-running work is forked into the Scope with `Effect.forkScoped`. Development warns when it hasn't returned by its first frame.
    - **Its `R` joins the ward's,** and its error channel is `never`. A defect is that Subject's own failure (ADR-0074).
    - **A `ref` can't send a Message,** since Effect UI has no dispatch outside a handler. What the app should hear comes as the ward's events.
    - **This form is Effect UI's own,** under ADR-0075 decision 2: an Effect UI app already runs on Effect, but a Solid app may not use Effect at all. Solid's `ref` stays a callback, and a rune with an Effect `ref` is a type error there. ADR-0075 isn't amended.

17. **Values that change every frame live in behaviours, and a shared one is an app service** (Q43).
    - Core's Live values (scroll-linked values, springs that follow a value, a value mapped from another) are what a behaviour returns, never part of the Model.
    - **One value several wards read** is the app's own `Context.Service`, built over core's `ScrollSource` (or another source) and given with `Component.provide`. The behaviours that read it make it a requirement of the component that places them.
    - **Rejected:** a Subscription that sends the scroll to `update`. It would re-render something every frame.

### Playing from `update`

18. **Playing an animation from `update` is a Command; the plain Effect stays for chains and behaviours** (Q24, Q39).
    - **`Ward.Animate` is a `Command.make` definition:** args `{ target, values, options }`, grouped by `target`, mode `concurrent`, ending with `{ landed }` and no typed error. `landed` is `false` when something took over its keys or it was stopped.
      - `Command.map` turns `{ landed }` into the consumer's Message.
      - `Command.interrupt(Ward.Animate, { target })` stops it, and `h.isRunning(Ward.Animate, { target })` tells a view whether it's running.
      - A target that isn't on the page ends at once with `landed: false`, and development warns.
    - **A target is `Cards.at(key)`,** a ward named by its definition and key, or an Effect UI ref for a plain element.
    - **Its args are data** (decision 6), so a Story can log and replay them.
    - **`Ward.animate(target, values, options)`, the plain Effect,** ends with `{ landed }` and stops when interrupted. It's for an app's own Command that chains steps, and for behaviours.
    - **Rejected:** playing through Atoms in the Model. `update` returning a Command keeps the play as data, which a Story can see without running it.

19. **Layout: automatic in a list, a Command for any other change** (Q23, Q36).
    - **In `Ward.list`, layout is automatic.** The list measures its rows before Effect UI's patch: a reorder or an insert in its `parts`, which see the old DOM, and a removal in the leaving row's finalizer (P3).
    - **Any other change** is said with a Command beside it: `$.evolve(…).run(Ward.AnimateLayout.make())`. A Command's body starts in `update`'s own task, before the patch.
    - **`Ward.InstantLayout`** makes a change land at once, and **`Ward.ResetLayout`** starts layout afresh: Motion's `useInstantLayoutTransition` and `useResetProjection`.
    - **`WardicHtml.layoutGroup(id)`,** given with `Component.provide`, groups `layoutId` names for a part of the page.
    - **With a public hook before the flush** (#1063, question 7), any change would animate by itself, and only the instant and reset Commands would stay.
    - Required before the first publish, with `pop` and Reorder (slice 4).

### The runtime

20. **Nothing to set up: the runtime is a `Context.Reference` with a default** (Q20, Q35).
    - An app that provides nothing gets the browser's own runtime, shared by every ward, and each Feature is fetched the first time a ward needs it. A headless component can't take `Component.provide`, so a plain service would add a requirement to every app (P6).
    - **`WardicHtml.config({ … })`,** given with `Component.provide`, sets defaults for every ward inside, with Solid's join rules: a config inside another lays its settings over the outer one's, and a ward's own keys win over both.
    - **`WardicHtml.layer({ … })`** goes further, for a part of the page with its own Environment or Features.

21. **Frames from Wardic's own clock; reduced motion from `MediaQueries`; a test layer runs frames from `TestAnimationFrames`** (Q40, revised).
    - **In the browser, Wardic draws on `DomClock`,** the clock every binding uses, which keeps the browser's frame rules by construction.
    - **Reduced motion** comes from Effect UI's `MediaQueries`, so a test sets it with `TestMediaQueries`.
    - **`WardicHtml.layerTest`** runs Wardic's frames from Effect UI's `TestAnimationFrames`, through an adapter over `AnimationFrames.listen`, so a test steps a ward's animation with the same control that steps the rest of the component.
    - **What P9 measured:**
      - The adapter costs the same as `DomClock` at 1,000 elements (paired medians +0.4% to +1.7% over 21 quiet runs), and never drew a start later than `DomClock` in Chromium, Firefox or WebKit.
      - It can't keep the browser's third rule across separate rAF chains: an ask made in another chain's callback earlier in the same frame runs in that frame, a frame early.
      - Stamping each ask with `document.timeline.currentTime`, the fix first proposed, drew 173 of 600 task-started starts a frame late in Chromium (on idle pages) and 296 of 600 in Firefox, every start in Firefox's repeated-timestamp frame among them. WebKit's rAF timestamps are whole milliseconds, so the two clocks never agree there.
      - A stamp plus a `window.event` check matched `DomClock` everywhere, but depends on a legacy API, and wasn't checked through Effect UI's own dispatch.
    - **So the adapter runs only in tests,** where frames are synthetic and its early-frame edge doesn't matter.
    - **Rejected:** taking the browser's frames from `AnimationFrames`. It gains nothing on the frame path and costs the browser's own rules.

22. **Effect's own forms throughout** (Q42).
    - Internal Effect functions use `Effect.fnUntraced`.
    - Services are `Context.Service`, and defaults `Context.Reference`, each with its `layer`.
    - Outcomes are values (`{ landed }`), not typed errors.
    - Command definitions are PascalCase (`Ward.Animate`), and the plain Effects camelCase (`Ward.animate`).
    - **Schema only where Effect UI needs it:** the codecs for a ward's props, Model and events, and `Rune.Data`. That's an exception to `docs/agents/effect-first.md`'s rule of no Schema in a package's `src` (#511): the rule is about Schema's bytes, and every Effect UI app already ships Schema.

### The server

23. **The starting style is in the server's HTML from slice 1; Appear before the first publish** (Q22, Q25).
    - **On the server, a ward's part writes `initial` as its element's `style`** (P4a), so the first paint shows where each entrance starts. Hydration adopts the node and keeps that style (P4d), and the mounts start the entrances from there.
    - **Appear,** an entrance played before the script loads, needs `@keyframes` rules in the page. `HtmlHead` takes no `<style>` (P4b), which #1063's question 6 asks Effect UI about. Without it, `h.el("style")` placed once in the body works on the server. Appear is required before the first publish (slice 5).
    - **No user Schema for a ward's state.** A list's leaving rows and `present`'s old value stay out of the encoded state through a codec that encodes them to `null`, and they're rebuilt from props after hydration (P4c). `Schema.declare` or `Redacted` would take the whole ward out, with everything under its path.

### Delivery

24. **The slices, the storefront and the docs** (Q26, Q27, Q28, Q30).
    - **Slices,** under the "Effect UI" milestone, with a roadmap entry outside 1.x's minors:
      0. the probes (done: P0 to P9);
      1. the ward: data runes, `show`, `present`, its events and the starting style;
      2. lists, following and behaviours;
      3. gestures, and the grip;
      4. layout, `pop` and Reorder;
      5. Appear;
      6. the storefront, the bench, size and docs.
    - **The storefront is ported before the first publish.** `foldkit.wardic.dev` stays on Foldkit 0.x until the port replaces it.
    - **Out of the first publish:** Batch, 3D, the OpenTUI and Native hosts, and DevTools' time-travel paint.
    - **Upstream asks** (a public hook before the flush, a head `<style>` with a `nonce`, and the smaller ones in the research note) are drafted and posted one at a time, each with the owner's approval.

## Consequences

- **`@wardic/effect-ui` starts as a private workspace package** on the pinned snapshot once ADR-0075's shared layer has landed (its decision 7). Slice 1 is built on it.
- **ADR-0071** gets a status line: frozen with Foldkit 0.x, and replaced by this ADR for Effect UI.
- **`CONTEXT.md`:** **Ward** gains Effect UI's form, **Behaviour** its Effect `ref`, and **Grip** is new.
- **Each Effect upgrade note covers Effect UI too,** once Effect UI is released in lockstep with Effect.

**Not decided here:**
- the names, which #1063's question 10 puts to the community;
- `Ward.extend` (decision 13);
- the Appear mechanism, until Effect UI answers about a head `<style>`;
- whether `@wardic/effect-ui`'s modules start under `unstable/` (#957).

## Amendment (#1124, 2026-12-08): Effect UI in `effect@4.2.1`, and core's Ward

Effect UI moved into `effect` itself: `effect/ui`, `effect/ui/html`, `effect/ui/kit` and `effect/ui/testing`, marked experimental, since `effect@4.2.0`. Both of the upstream asks decisions 19 and 23 waited on landed in `effect@4.2.1` (2026-12-06):
- `Renderer.onFlush({ before, after }): Effect<void, never, Scope>` (Effect-TS/effect#11577, for #11538). It works per tree: `before` runs before the first renderer write since the last commit, and `after` after the commit and the mounts it starts. A registration joins the next flush.
- `HtmlHead.style(css, { key })`, with `HtmlServer.Nonce` and `renderToHtml({ nonce })` (Effect-TS/effect#11582, for #11541). One tag per key, adopted on hydration.

#1124's grill (2026-12-08) took them in (Q6, Q7), and moved the ward under the binding into core (ADR-0078):

- **Decision 2:**
  - **Imports:** the package imports `effect/ui`, `effect/ui/html` and `effect/ui/testing`, with no snapshot or pkg.pr.new.
  - **Peer:** `effect ^4.2.1`, the release with both hooks. Core and dom keep `^4.1.4`.
  - **Releases:** still 0.x outside the fixed group, and `private: true` until the first publish, which waits on this ADR's "before the first publish" list (Appear, layout, `pop`, Reorder, the storefront), not on npm.
  - **Probes:** P0 to P9 ran on the pre-move snapshot `9a74c82`, so they re-run on 4.2.1 as slice 1 starts.
  - **Rejected:** a `~4.2.1` peer, against an experimental module's breaks, which would hold apps back from Effect's next minor until the package's next release.
- **Decisions 5 and 15:**
  - **The ward:** Effect UI's headless component is its binding's form of core's `Ward`. Its mount makes core's ward from its runes joined with `Rune.joinAll` (`CoreWard.make`, ADR-0078 decision 9) and attaches it to its `subject` part's element (`CoreWard.attach`).
  - **Behaviours** fill their places in the join from the ward's Subscription, after the first render (ADR-0078 decision 6).
- **Decision 18:** `Ward.animate` is core's (ADR-0078 decision 12), and the `Ward.Animate` Command wraps it.
- **Decision 19:**
  - **Every layout ward measures itself.** A ward whose rune says `layout` or `layoutId` registers `Renderer.onFlush` in its Scope: `before` measures its Subject and `after` plays from the measured box. Any change then animates by itself, a list's or not.
  - **What goes:** `Ward.AnimateLayout` and the list's measurement in its `parts` and in a leaving row's finalizer (P3). `Ward.InstantLayout` and `Ward.ResetLayout` stay.
  - **Cost:** each flush measures every such ward, as Motion does on each React commit.
  - **The first render:** a ward's first render isn't measured, since its registration joins the next flush, and there's no earlier box to measure.
- **Decision 23:**
  - **The rules:** Appear's `@keyframes` rules go in `HtmlHead.style(css, { key })`, keyed so that wards writing the same rules write one tag.
  - **The nonce:** from `HtmlServer.Nonce` or `renderToHtml({ nonce })`.
  - **What goes:** the `h.el("style")` fallback in the body.

The consequence "once ADR-0075's shared layer has landed" reads "once #1124 has landed", and the Appear mechanism is no longer left open.
