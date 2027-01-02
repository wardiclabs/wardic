# @wardic/foldkit

## 1.5.0-next.10

### Patch Changes

- Updated dependencies [95da9b0]
- Updated dependencies [2605216]
  - @wardic/dom@1.5.0-next.10
  - @wardic/core@1.5.0-next.10

## 1.5.0-next.9

### Patch Changes

- Updated dependencies [fcf9eaf]
  - @wardic/core@1.5.0-next.9
  - @wardic/dom@1.5.0-next.9

## 1.5.0-next.8

### Patch Changes

- d5ad6a3: Solid's hooks on core's ward mount, end and keep no more than they did on `wardWith` (#1124's PR 4, its speed pass), with nothing they do changing but one: a callback key, which a hooks ward never calls, asks for no gesture.

  - **`@wardic/core`:** a spine's drag reads (`Spine.SubjectSpineOptions`' `projected`, `dragAxis` and `drag`) are functions, read where they're used, which each binding gives (`Spine.fixedRead` for one that never changes as its Subject is made), where they were values an Environment laid getters over. A ward lays its Environment's spine options into one record. `Rune.partsOnly(runes)` is runes as one for a ward alone: their parts, with no getter made for each key. A ward watches its asks only where they can change, a slot or a behaviour to fill or a key that asks given with its word not asked yet (an Environment names its own in `EnvironmentShape.wantsKeys`), and its gestures' code in one watch a Subject. A setup is told whether a slot fills later (`SetupAt.fillsLater`). A ward reads its keys by the keys its parts give, read once at its make and at each fill (`Rune.keysGiven`, `Rune.configGives`): a part's keys are its own as it's made, each value read live, as a store's are. A key read across a ward's runes asks whether each gives it with `Object.hasOwn` first, so a ward of many runes reads each key faster. A ward makes its fills and its trackable reads at their first, and shares its Environment's callback words with the Environment's other wards. A maker's `enter` (`MakeOptions.enter`) may be a function, called at the ward's first need. `Reactivity.watchScoped` is a new optional member: a watch with no stop and no root of its own, ended as the scope its reactivity is made under ends, which `Reactivity.watchScopedOf` makes of `watch` where a binding gives none. A ward made with a reactivity of its own watches its `show` and its asks with it. A ward works a Subject's first target out once at its attach, where its binding's watch reads it as it's made, and keeps an event's one listener with no Set made for it. A `Reactivity.Trigger`'s `track` and `notify` are called on the trigger, so a binding's may be methods. A watch on an Input feed (`InputFeed.watch`, `InputFeed.watchWith`, and every recognizer's watch) adds its finish to its Scope itself, with no context of its own merged in as the Scope closes, so ending a gesture's watch costs less and keeps less. A recognizer's watch with no attributes of its own (a hover's) annotates its logs with nothing, no context updated for it. `Ward.EnvironmentShape.gestureSettled` is a new optional member: whether a gesture's code for a ward is settled, so a ward whose every word's code is makes no watch of it. A press's watch (`Recognizer.watchPress`) finishes its feeds with one finalizer of its Scope, so the Scope closes as a hover's does. `@wardic/core/unstable/WatchStart` starts a recognizer's watch now in a Scope given, with no Effect run, over the services given (`startHover`, `startPress`, `startFocus` and `startInView`, and `@wardic/core/unstable/DragStart`'s `startPan`, each one's options before its handlers): where a runtime is quiet, which `@wardic/core/unstable/Quiet`'s `quietOn(context)` says (the app gives no `Spans.layer`, so no span of Wardic's opens, and its debug logs are off), each does all its watch does. `Recognizer`'s, `DragRecognizer`'s, `InputFeed`'s and `Spans`' own exports are as they were. A pan's watch gives its count in the Drag activity back as its Scope closes with no context of its own. `DragStart.startDrag` and `WatchStart.startFeed` start a drag's watch and a plain feed's watch so too, and a drag's watch gives its claim back as its Scope closes with no context of its own. A run on the Frame loop waits on one `Effect.callback`, traced or not, its entry made as its fiber parks, where it waited on a `Deferred` inside an `acquireUseRelease`: `Supersede.Run`'s `settled`, that `Deferred`, is `resume`, a function the loop, or a token's `end`, calls once with how the run ended. A ward's listeners go as it ends (`Ward.endUnsafe`), all at once, before it's taken off its Subject: nothing is told past its end. `Ward.MakeOptions.start` is a new optional member: the start a ward's binding drew its Subject at, which its first need takes as its start, worked out afresh where a behaviour fills a slot later, under Animation controls, or off show. A variant node works its name and its orchestration out at each of its ward's Retargets with its `animate` read once and nothing made for it, and `VariantTree.namesOwnVariants` reads a config's `animate` once.
  - **`@wardic/dom`:** `DomWard`'s spine options give its drag's reads as functions over the element's drag record. `DomWard.Given.hydrated` says whether a ward's elements may be ones a server rendered: a server's Appear animation is looked for on them only then, and on every element where it isn't given. `DomWard.Given.rendersStart` says a ward's binding draws its start itself, in a server's markup or in the style it renders its element with until the first commit: its ward writes none of its own as it's attached, as none writes one where a server's Appear animation draws it. A ward's `ready` takes a Feature its page's wards brought as there once its load is over, with nothing read again. `OwnerScope.close` runs no fiber for a Scope whose finalizers, one or many, are done as they return: it calls them as `Scope.close` does, last added first. `DomWard`'s Environment says a gesture's code is settled where neither a ward's own Features nor the page's are on their way and its code is there, or the load its wards brought for it is over. An element whose runes give no layout key, nor may once a slot fills, watches nothing for a layout node, and one with no `layoutDependency` nothing for it. Each gesture Feature's service (`HoverGesture`, `PressGesture`, `FocusGesture`, `InViewGesture`, `PanGesture`) has a `start` beside its `watch`, which a service built by hand now gives too, and `Press.startPressOn` is `Press.watchPressOn`'s: `DomWard` starts a gesture's watch through it where its page's runtime is quiet, read once a runtime, and runs it as before, its span and its log made, where it isn't. A drag's track starts so too where its binding gives it a `start` (`DragTrack.DragTrackOptions.start`, the drag Feature's `DragRun.start`), which `DomWard` gives over its page's quiet; a binding that gives none runs it as before. The fiber handles a track's responses run in are made at their first run. A key's start read against its target's shape (`OwnValues.valueLike`, at each start and a Follow leg's every step) makes no pair and runs no matcher. On a layer built with `callbacks: false`, a callback (`onTap`, `onHoverStart` and the rest) asks for no gesture, since nothing calls it: no watch starts for it and no code is brought; a ward's `drag`, its `while` keys, its reads and its listeners ask as before. A ward's target, told at each Retarget, is read for a colour only the `colors` Feature reads before the page and the ward are asked whether they have that Feature.
  - **`@wardic/solid`** and **`@wardic/foldkit`:** each element's spine reads its drag through functions, as before. A hooks ward hands core's ward its runes' parts alone. Solid's reactivity gives `watchScoped` as an effect under the ward's owner itself, and its trigger's `notify` is a method, with no closure made for each trigger. A hooks ward looks for a server's Appear animation only while the page hydrates, as `wardWith`'s did, and writes no start of its own as it's attached, its spread having drawn it, as `wardWith`'s wrote none. One whose settings are its page's reads the page's reduced motion and skipped animations with nothing of its own between. A hooks ward's callback keys, which it never calls, start no gesture and bring no code. A hooks ward takes none of its listeners off core's ward one by one as it ends: they go with core's ward. A hooks ward gives core's ward the start its Starting style draws, so its start is worked out once.

- Updated dependencies [b97e5b1]
- Updated dependencies [cd23e40]
- Updated dependencies [87d949a]
- Updated dependencies [d5ad6a3]
- Updated dependencies [7f7cd50]
- Updated dependencies [29b15c2]
- Updated dependencies [6398613]
- Updated dependencies [c13b967]
- Updated dependencies [c5dc2c1]
- Updated dependencies [11e5748]
- Updated dependencies [343f894]
- Updated dependencies [99fe9b4]
  - @wardic/core@1.5.0-next.8
  - @wardic/dom@1.5.0-next.8

## 1.5.0-next.7

### Minor Changes

- d162d64: `w.WhileFocusWithin`: where an element animates while the keyboard's focus is on it or on anything inside it, as `:has(:focus-visible)` matches. A move between two elements inside keeps it on, and `w.WhileFocus` wins a key both set. Needs `Features.focus`.
- 76abf88: `noscript: "css"`: a server-rendered page without JavaScript shows what its CSS gives each element, not the element's starting look, which nothing takes over with no script. A switch's thumb follows its checkbox's `:checked` style, and an entrance that waits for the JavaScript shows as the CSS draws it. With JavaScript, the page is the same either way. Opt-in: `"starting"`, today's, is the default.

  - **Where:**
    - Solid 2: the page's `setupWard` and `makeWard`, `createWardicScope` and `<WardicProvider>`;
    - Solid 1: `<WardicProvider noscript>`;
    - Foldkit: `Wardic.make({ noscript })`.
  - **How:** each key Wardic draws reads its value through a switch, which one rule in the page's head turns off under `@media (scripting: none)`. The key then falls back to the app's classes, layered or not. The rule carries the page's `nonce`. The app's own `style` keys stay as written. A Batch's members are switched too.
  - **Appear animations** still play with no script. Through a stagger's delay, they show their first frame.
  - **Not covered:**
    - a custom property Wardic animates, which keeps its starting value (Firefox can't give a class's back);
    - a page whose script fails before it hydrates;
    - a browser without the `scripting` media feature, which shows the starting look as before.
  - **dom:** `Style.forNoscript`, `Style.NOSCRIPT_RULE`, `Style.NOSCRIPT_ATTRIBUTE` and the `Style.Noscript` type, for binding authors; `LiveStyle.isRouted`; and a server Batch's `noscript`.

- 90c8e5c: `inert` on a presence: each child that leaves is inert while its exit runs. It takes no clicks, which pass to what's beneath it, takes no focus, and isn't read out, so a dismissed dialog's buttons can't be pressed again on its way out. Opt-in. Motion's `AnimatePresence` sets nothing, so this one is Wardic's own.

  - **Solid 2:**
    - `<Presence inert>`, and `createPresenceScope({ inert })`, which a `<Presence scope>` follows.
    - `createWards({ each, key, inert: true })` for its rows, and `createPresence(ward, { value, inert: true })` for its values. These are given back as they were if an item returns mid-exit, so an `inert` of the app's own stays.
  - **Solid 1:** `<AnimatePresence inert>`.
  - **Foldkit:** `w.Presence({ inert: true })`.
  - **dom:** the presence controller's `inert` option.

  Wardic moves no focus: return it yourself, as a dialog does to the button that opened it.

### Patch Changes

- 7acda54: A value that switches at the first frame because nothing reads it beside its other end now says so in development, as `WARDIC_CANT_BLEND`. Examples: `margin-left` from `auto` to `10px`, `color` from `currentColor` to a hex, a `color-mix()` beside a plain colour, or a `calc()` beside a length. The warning names the key and both ends, and says what to do: write both ends the same way, or give the key `duration: 0` where switching is meant. It's said once per key and pair on the page, for an element's animations and its exit under `<Presence>` alike. A pair neither end of which Wardic reads, such as `display` from `flex` to `grid`, switches by design and says nothing. On Solid 2, Solid 1 and Foldkit; production builds carry none of it.
- aa185b0: Under reduced motion, a leaving element no longer jumps before it fades. The keys that move or resize it (transforms, `width`, `height`, `top`, `left`, `right`, `bottom`) stay where they are while the rest of its exit plays, and land as it goes. So one `exit` such as `{ opacity: 0, y: 8 }` fades in place with the setting on or off, with no second exit variant for reduced motion. That covers:

  - an exit under `<Presence>`, on Solid 2, Solid 1 and Foldkit;
  - a `show` ward hiding, a list's row, and a `createPresence` value, with the wards that follow them;
  - a Stage's Scene object or hook ward leaving.

  An exit made only of such keys lands at once, as before. Any animation that isn't a leave still lands them at once, and `respectReducedMotion: false` still animates them. Motion's exits snap as any animation does: this is Wardic's own.

- Updated dependencies [89653b4]
- Updated dependencies [7acda54]
- Updated dependencies [d162d64]
- Updated dependencies [aa185b0]
- Updated dependencies [89653b4]
- Updated dependencies [7acda54]
- Updated dependencies [d162d64]
- Updated dependencies [76abf88]
- Updated dependencies [90c8e5c]
- Updated dependencies [aa185b0]
  - @wardic/dom@1.5.0-next.7
  - @wardic/core@1.5.0-next.7

## 1.5.0-next.6

### Patch Changes

- @wardic/core@1.5.0-next.6
- @wardic/dom@1.5.0-next.6

## 1.5.0-next.5

### Patch Changes

- Updated dependencies [3ddf579]
  - @wardic/dom@1.5.0-next.5
  - @wardic/core@1.5.0-next.5

## 1.5.0-next.4

### Patch Changes

- Updated dependencies [4b98c6e]
- Updated dependencies [f020c7e]
- Updated dependencies
- Updated dependencies [19aea02]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/dom@1.5.0-next.4
  - @wardic/core@1.5.0-next.4

## 1.5.0-next.3

### Patch Changes

- @wardic/core@1.5.0-next.3
- @wardic/dom@1.5.0-next.3

## 1.5.0-next.2

### Patch Changes

- Updated dependencies [e323e0e]
- Updated dependencies [53f83c9]
  - @wardic/core@1.5.0-next.2
  - @wardic/dom@1.5.0-next.2

## 1.5.0-next.1

### Patch Changes

- Updated dependencies [62886c5]
  - @wardic/core@1.5.0-next.1
  - @wardic/dom@1.5.0-next.1

## 1.5.0-next.0

### Patch Changes

- Updated dependencies [af5259e]
  - @wardic/core@1.5.0-next.0
  - @wardic/dom@1.5.0-next.0

## 1.4.4

### Patch Changes

- Updated dependencies [ea9e97d]
- Updated dependencies [f21b2e1]
- Updated dependencies [ce51bcc]
- Updated dependencies [6b3cf63]
- Updated dependencies [b0d236d]
  - @wardic/core@1.4.4
  - @wardic/dom@1.4.4

## 1.4.3

### Patch Changes

- Updated dependencies [3d56969]
  - @wardic/dom@1.4.3
  - @wardic/core@1.4.3

## 1.4.2

### Patch Changes

- Updated dependencies [4b98c6e]
- Updated dependencies [f020c7e]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/dom@1.4.2
  - @wardic/core@1.4.2

## 1.4.1

### Patch Changes

- Updated dependencies [e452d96]
  - @wardic/core@1.4.1
  - @wardic/dom@1.4.1

## 1.4.0

### Patch Changes

- b0bd998: An animation's Playback controls have `ended`, a promise that resolves however the animation ends, with `{ landed }` (#955). It's `landed: true` when it lands or at `complete()`, and `false` at `stop()`, at `cancel()`, or once a later animation takes one of its keys, where `finished` never resolves. It never rejects, so code after `await controls.ended`, a `finally` included, always runs. Each time it plays has its own: played again, sought or completed after it ended, it gives a new one. `finished` is unchanged. Its type is `WardicAnimationEnd`, exported beside `WardicPlaybackControls`, and Foldkit's `AnimationEnd` is now the same type.
- Updated dependencies [2d918f6]
- Updated dependencies [264139a]
- Updated dependencies [1e43d6d]
- Updated dependencies [22549ff]
- Updated dependencies [cf44557]
- Updated dependencies [4622767]
- Updated dependencies [07efbee]
- Updated dependencies [c1d3e24]
- Updated dependencies [667f8c0]
- Updated dependencies [8fdbc2f]
- Updated dependencies [b0bd998]
- Updated dependencies [1e43d6d]
- Updated dependencies [5debad9]
- Updated dependencies [8c7f631]
  - @wardic/core@1.4.0
  - @wardic/dom@1.4.0

## 1.3.2

### Patch Changes

- 2a1c243: An app's function that throws in a few more of the bindings' paths is now its own element's or its own call's (#979).

  ```tsx
  <wardic.ul
    initial="closed"
    animate="open"
    variants={list}
    transition={{ delayChildren: (i) => delays[i].seconds }}
  >
    <For each={items()}>{() => <wardic.li variants={item} />}</For>
  </wardic.ul>
  // before: a `delayChildren` function that threw for one child halted Solid 2 at the change
  // now: that child starts with no delay, the others with theirs, and "wardic.stagger: a delayChildren function failed" is logged once
  ```

  - **A `delayChildren` function that throws** for one child, on every binding: that child starts with no delay and the others with theirs. Logged once a run of throws as `wardic.stagger: a delayChildren function failed`, with the child's index, and once for a presence's exit or a server render. Before, it halted Solid 2, came out of Solid 1's setter, and on Foldkit kept the later elements from that patch.
  - **Animation controls' `start(fn)` and `set(fn)`:** a function that throws for one element refuses the call, as before, but no element has changed. Before, the earlier elements had already started. Foldkit's `AnimationControls.start` Command dies with the throw.
  - **A scroll transform whose `ease` throws** where its native scroll animation's keyframes sample it runs no native animation: Wardic draws its key each frame instead. Logged once as `wardic.timeline: a Timeline value failed`, with its key. Before, it halted Solid 2, broke Solid 1's mount, and failed a Foldkit element's mount.
  - **Solid 1's `createBatch` `onAnimationStart` and `onAnimationComplete`:** a callback that throws is logged each time as `createBatch: onAnimationStart failed` or `createBatch: onAnimationComplete failed`, and the members still move and land. Before, a start that threw kept them from moving at that change, and dropped the rest of Solid 1's update; a landing's throw was swallowed.

- dbc15e6: A `w.*` element whose mount fails now stays at its Starting style, as its report says (#997). Before, it was left half-mounted: the next render still animated it, and what it had registered was never released.

  ```ts
  // a w.Text whose Atom throws as it's read
  w.div([w.Initial({ x: 0 }), w.Animate({ x: on ? 80 : 50 }), w.Text(broken)]);
  // before: reported, then a render moved it to 80
  // now: reported once, and it stays at x 0 until it leaves
  ```

  - **Inside another `w.*` element or a `w.Presence`,** the failure is now reported on the app's reporters, as at the top. Before, it was thrown into the page as an uncaught error, unreported.
  - **Its leaving counts it out of the Provider,** as any element's does: a `w.Provider()` element whose mount failed gives up the root when it leaves, so a later `w.Provider()` isn't refused as a second.

- bbfc1ad: A dynamic variant (a function in `variants`) that throws is now its element's alone, and reported (#979). Before, the throw came out of the app's update. On Solid 1 that froze every element changed in it; Solid 2 halted; and Foldkit crashed the app if it threw at setup, and kept every leaver on the page if it threw in an exit.

  - At a change (`animate`, a `while*` gesture, an inherited name), the element keeps the target it had until the variant resolves again. It's logged once as `wardic.ward: a variant failed`, annotated with the variant's name, until then. One that throws only as its element orchestrates its Variant children (it's resolved there with no values) is logged the same way, and the children animate without that variant's orchestration.
  - In an `exit`, alone or in a list, the element leaves at once, without its exit, and the others leaving beside it exit. It's logged each time as `wardic.presence: an exit variant failed`.
  - At setup, the element starts without that variant's values, and it's logged once, not again at its first change. On a server those values are left out of the markup, and it's logged there.

- Updated dependencies [0306b6e]
- Updated dependencies [e91fd97]
- Updated dependencies [739dc8d]
- Updated dependencies [295fb64]
- Updated dependencies [4399320]
- Updated dependencies [2a1c243]
- Updated dependencies [f18c362]
- Updated dependencies [739dc8d]
- Updated dependencies [e91fd97]
- Updated dependencies [0306b6e]
- Updated dependencies [42b8294]
- Updated dependencies [1722a13]
- Updated dependencies [555511b]
- Updated dependencies [02f3789]
- Updated dependencies [52c4821]
- Updated dependencies [697ea66]
- Updated dependencies [f8de6d3]
- Updated dependencies [07cd34e]
- Updated dependencies [f8b72f7]
- Updated dependencies [467da75]
- Updated dependencies [7460d44]
- Updated dependencies [2a4ea78]
- Updated dependencies [d8f16fc]
- Updated dependencies [feda717]
- Updated dependencies [bbfc1ad]
- Updated dependencies [8fec000]
  - @wardic/dom@1.3.2
  - @wardic/core@1.3.2

## 1.3.1

### Patch Changes

- fe12e9c: An animation a later one takes a key from mid-flight now ends without landing (#951), on every Environment, Batch calls and sequences included. A key taken after it landed, or one that snaps (`skipAnimations`, reduced motion), doesn't count, as in Motion.

  - **As in Motion,** its promise never resolves and its `onComplete` never comes.
  - **Once the keys it still draws have landed,** or at once when none are left, its `state` reads `"idle"`, as after a `stop()`. A scope's `settled()` stops waiting on it, `scope.animations` drops it, and a Foldkit `Wardic.animate` Command succeeds with `{ landed: false }`. Before, it landed with its other keys, or, with every key taken, stayed `"running"` for good.
  - **A seek, `complete()` or replay before its end** takes its keys back from whatever draws them, where it left the later animation drawing them too.
  - **An element's own target carrying an animation's leg on** (its new target the leg's) ends that animation without landing, where it stayed `"running"` for good.

- Updated dependencies [1f9f004]
- Updated dependencies [8ac36ae]
- Updated dependencies [fe12e9c]
  - @wardic/core@1.3.1
  - @wardic/dom@1.3.1

## 1.3.0

### Patch Changes

- 270d439: `w.*` elements mount and unmount for less (#849). On the bench, a thousand `w.div`s mount in 23.0 ms instead of 27.5 and unmount in 5.4 instead of 7.4, with 5% less allocated. Three changes:

  - An element's Mount no longer makes a queue for Messages it may never send.
  - Its Stream is a single step.
  - Once the provider is up, an element mounts without waiting on it.

  Nothing an app sees changes: Messages, the release when an element is removed, DevTools replay and the Scene test names are as they were.

- 0fd3ff8: Unmounting `w.*` elements costs less (#849): on the bench, a thousand `w.div`s unmount in 7.5 ms instead of 13.4, and mount in 27.7 instead of 29.6, with 7% less allocated. Each element's Mount forked a fiber to follow DevTools' view state and another to run its setup. Now the provider follows the view state once for every element, and the setup runs on the Mount's own fiber. Nothing an app sees changes: Messages, the release when an element is removed, DevTools replay and the Scene test names are as they were.
- Updated dependencies [e024ef6]
- Updated dependencies [94f0bfa]
- Updated dependencies [56195ee]
- Updated dependencies [7c2c37e]
- Updated dependencies [b78dded]
  - @wardic/core@1.3.0
  - @wardic/dom@1.3.0

## 1.2.0

### Minor Changes

- 9476e68: `@wardic/foldkit`, Wardic's binding for [Foldkit](https://www.npmjs.com/package/foldkit), ships (#561, ADR-0071): Motion's animations on Foldkit's views, as Effect. One Handle a program, `Wardic.make({ env, features })`, whose `html(h)` gives a view the `w.*` elements, with Motion's props as attributes: `w.Initial`, `w.Animate`, `w.Transition` and `w.Variants`, the gestures (`w.WhileHover`, `w.WhileTap`, `w.WhileFocus`, `w.WhileInView`), `w.Drag` and its options, `w.Layout`, `w.LayoutId` and `w.LayoutGroup`, `w.Presence` and `w.Exit`, `w.ReorderGroup` and `w.ReorderItem`; Messages where Motion has callbacks; Atoms for the Live values (`w.Style`, `w.Text`, `w.OnUpdate`, `Wardic.scroll`, `Wardic.pointer`); `Wardic.animate` and `Wardic.animateLayout` as Effects for Commands, with Animation controls, Animation scopes and Drag controls made apart from any element; the Features a Handle names or loads; server rendering through Foldkit's `renderToString`, the Appear animations playing from the first paint and `wardic.hydrate` taking them over; and Scene tests resolving its Mounts by name. See [Start on Foldkit](https://wardic.dev/start/foldkit) and the [Foldkit reference](https://wardic.dev/reference/foldkit).

### Patch Changes

- 93a40be: Foldkit 0.171.0 (#795): the peer range widened to `~0.170.0 || ~0.171.0`, the suites passing on it.
- 8c19ae6: What the storefront's Foldkit app asked of the binding (#795): `w.LayoutCrossfade(false)`, so a `LayoutId` handover flies one element instead of blending two; `arc()`, `correctParentTransform` and `transformViewBoxPoint` from the root and from `Wardic`, the last two given an element as a selector, since a Foldkit view has no refs.
- d4539b8: `Wardic.scroll(options)`: a container's scroll as Live values (Motion's `useScroll`), on the Handle's `scroll` Feature, now exported as `Features.scroll`; without the Feature it fails with `ScrollFailed`. Core's `LiveValue.scroll` under `Wardic.provide` had no way to that Feature's service (#795).
- 69b558a: `Wardic.pointer(element, options?)`: the pointer over an element as Live values, on the Handle's registry (#833): its place in the element's pixels, its progress across the element's box from 0 to 1 each way, the box's size, and whether it's inside, each an Atom a view binds, set within the pointer's own events and held while the caller's Scope lives; a mouse and a pen unless `types` says. Plain pointer events, not the hover gesture: no Feature to name, nothing to fail.
- 8cb7917: A `popLayout` leaver is pinned where it was before the patch (#840): a child swapped for another in one patch, a page under `w.Presence({ mode: "popLayout" })` for the next, was measured after Foldkit had put the entering child in above it, so it was pinned that much lower and a `layoutId` photo flew up from there. The binding now measures each `popLayout` presence's children as a view renders such a presence, before the render's patch; a presence pins its leavers before it starts the children of the change; every `w.*` element's Mount lets the presences deliver before it registers anything; and the layout observer asks for its pass once they have. So a `layoutId` twin entering in the same patch takes over from where its leaver was pinned, not where the patch pushed it.
- 6024e95: A tree mounted by one patch starts top-down (#848): a `w.*` element not under a `w.Presence` now starts once its nearest `w.*` ancestor has, where it started at its own Mount, which Foldkit runs before the parent's. Variant children under a parent with `staggerChildren` mounted in the same patch started together, each reading a stagger slot set with itself alone registered; they now read it with every sibling known, and the storefront's product grid staggers on a client-side navigation and a Replay as it did on a hard load.
- Updated dependencies [69b558a]
- Updated dependencies [8cb7917]
  - @wardic/dom@1.2.0
  - @wardic/core@1.2.0
