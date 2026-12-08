# @wardic/dom

## 1.5.0-next.8

### Patch Changes

- Updated dependencies [343f894]
  - @wardic/core@1.5.0-next.8

## 1.5.0-next.7

### Minor Changes

- d162d64: A focus feed's blur now says whether focus stays on the element or inside it, from its `focusout`'s `relatedTarget`, so core's focus within holds across a move between two elements inside. The page's config takes `whileFocusWithin` (`WardFocusConfig`), wanted through `GestureFeatures.wantsFocusWithin`, on the `focus` Feature.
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

- 89653b4: A colour only the `colors` Feature reads that an animation reads off the page as it starts, such as a Tailwind 4 class's `oklch()`, now brings `colors` to a hook ward, as one written out or given by a `var()` does (#1106). The animation that first meets such a colour on a hook ward holds it at its start while `colors` loads: it eases from where it has got to once `colors` is there, or switches after 100 ms if it isn't, where it used to switch at once. On a ward whose Features were chosen, development's `WARDIC_FEATURE_MISSING` now names such a colour too. `@wardic/dom/unstable/Feature`'s `TellUnreadColor` is told the key, the colour and the end as written, and says whether `colors` is on its way.
- 7acda54: A value that switches at the first frame because nothing reads it beside its other end now says so in development, as `WARDIC_CANT_BLEND`. Examples: `margin-left` from `auto` to `10px`, `color` from `currentColor` to a hex, a `color-mix()` beside a plain colour, or a `calc()` beside a length. The warning names the key and both ends, and says what to do: write both ends the same way, or give the key `duration: 0` where switching is meant. It's said once per key and pair on the page, for an element's animations and its exit under `<Presence>` alike. A pair neither end of which Wardic reads, such as `display` from `flex` to `grid`, switches by design and says nothing. On Solid 2, Solid 1 and Foldkit; production builds carry none of it.
- aa185b0: Under reduced motion, a leaving element no longer jumps before it fades. The keys that move or resize it (transforms, `width`, `height`, `top`, `left`, `right`, `bottom`) stay where they are while the rest of its exit plays, and land as it goes. So one `exit` such as `{ opacity: 0, y: 8 }` fades in place with the setting on or off, with no second exit variant for reduced motion. That covers:

  - an exit under `<Presence>`, on Solid 2, Solid 1 and Foldkit;
  - a `show` ward hiding, a list's row, and a `createPresence` value, with the wards that follow them;
  - a Stage's Scene object or hook ward leaving.

  An exit made only of such keys lands at once, as before. Any animation that isn't a leave still lands them at once, and `respectReducedMotion: false` still animates them. Motion's exits snap as any animation does: this is Wardic's own.

- Updated dependencies [7acda54]
- Updated dependencies [d162d64]
- Updated dependencies [aa185b0]
- Updated dependencies [89653b4]
  - @wardic/core@1.5.0-next.7

## 1.5.0-next.6

### Patch Changes

- @wardic/core@1.5.0-next.6

## 1.5.0-next.5

### Patch Changes

- 3ddf579: A colour a `var()` gives, such as a Tailwind 4 theme colour's `oklch(…)`, now asks for the `colors` Feature from a hook's ward (#1092). What the hooks ask for is read from a ward's config as written, and a `var()` names no colour space, so on a page where nothing else asked for `colors`, every such colour switched at the first frame. The ward asks for it as the animation that resolves the `var()` starts: that one may still jump while `colors` loads, and every animation after reads the colour. With it comes main's fix from 1.4.3: once the colour spaces register, every provider on the page reads them, where only the one that loaded `colors` did, and in development a `var()` resolving to a wide-gamut colour says it needs `colors` under a provider that chose its Features, as a colour written out does.
  - @wardic/core@1.5.0-next.5

## 1.5.0-next.4

### Minor Changes

- 19aea02: What a binding needs to animate one of its own values from code, a ward (solid-next, a prerelease to try): `@wardic/core/unstable/Imperative`'s `Subjects` port has `ownSubjectsOf(given)`, the Subjects such a value stands for as a run starts, or `undefined` for anything that isn't one. It's asked before `resolve`, and before a sequence reads a function as a function Segment, since a ward is a function; a Segment whose value has no Subjects animates nothing. `@wardic/dom/unstable/Imperative`'s `scopedAnimate` takes one as an optional fourth argument, and its `WardicAnimate`, `WardicAnimationSequence`, `WardicSegment` and `WardicElementSegment` take the values it stands for as a type parameter, none by default; `serverAnimate` takes any. The DOM's own ports, and `@wardic/object`'s, have none.

### Patch Changes

- 4b98c6e: Two filters now blend as CSS blends them (#1085). A filter that gains a function grows it from its identity (`grayscale(1)` → `grayscale(0) brightness(1.1)` switched at once before), and one that loses a function takes it back to its identity (the brightness dropped at once before). Two spellings of one value blend as one: `brightness(110%)` → `brightness(1.2)`, `hue-rotate(0.5turn)` → `hue-rotate(90deg)`, and a drop-shadow without a blur against one with. Filters whose functions differ, such as `blur(0px)` → `saturate(1.5)`, which blended number by number before, now switch at the first frame with a warning: name the same functions, in the same order, at both ends. The rule is `filterLists` in `@wardic/dom/DomKeyRules`, and in its `all`.
- f020c7e: `createScroll`'s values hold where they were while its `target` is off the page (#1081). A target taken off by a `<Show>`, say, sent the progress to 1, where it stayed however the container scrolled: the DOM's `ScrollSource` went on measuring the detached element. It no longer measures a target that isn't on the page, so the values hold until it's back, and a `target` given as an accessor follows the next one, as before.
- Two filters that can't blend, their functions different or a `url()` in a list that would have to take more, report `WARDIC_CANT_BLEND`, naming both lists, as every pair that can't blend does in this prerelease, in place of a plain warning. The code's page and the `wardic-diagnostics` skill say when two filters blend: the same functions in the same order, or one list the other's first functions, the shorter taking the rest at their identity.
- 32a2db8: Two numbers in a string value in different CSS units of one type blend as the browser blends them (#1086), written as a `calc()` the browser resolves: `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))` halfway, drawn as `blur(10px)`, where it switched at the first frame. Two units of different types, an angle and a length, still switch at the first frame with a warning, as does any pair of units that differ in core alone, which writes no `calc()`. An Environment writes two units together through the complex tier's new `mixUnits` option.
- a129066: A string value's numbers blend in their own units, and a colour's name blends as a colour (#1086). Two ends in different units blended as one number before: `blur(1em)` → `blur(4px)` started at `blur(1px)`, not the 16px it was. Such a pair now switches at the first frame, with a warning: give both ends in one unit. A zero takes the other end's unit, so `inset(10%)` → `inset(0px)` passes `inset(5%)`, and on the DOM so does a zero written with no unit: `inset(0)`, or Tailwind's `shadow-none` (`0 0 #0000`), animated to from a value in a CSS unit, moves on every frame, where the browser dropped the frames on the way and the value held until the end. In a shadow, a gradient or a drop-shadow, a colour's name, `red` or `transparent`, now fades into the other end's colour, where the colour switched at the first frame and the lengths blended alone. A name or a digit inside a `url()` or a quoted string stays as written. A shadow animated to one with fewer lengths, `0 0 #0000` from `0 1px 3px …`, now blends its blur and spread to 0, as the browser does, where they went at the first frame.
- Updated dependencies [19aea02]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/core@1.5.0-next.4

## 1.5.0-next.3

### Patch Changes

- @wardic/core@1.5.0-next.3

## 1.5.0-next.2

### Patch Changes

- Updated dependencies [e323e0e]
- Updated dependencies [53f83c9]
  - @wardic/core@1.5.0-next.2

## 1.5.0-next.1

### Minor Changes

- 62886c5: Coded diagnostics, what `@wardic/solid`'s are built on (solid-next, a prerelease to try), each an addition:

  - `@wardic/core/unstable/Diagnostic`: a code (`WARDIC_…`), a registry entry's shape, and `report(code, message)`, through a `Reporter` service whose default logs `[CODE] message` at Warning. A binding gives its own, as `@wardic/solid` does to put a finding on Solid's diagnostics channel.
  - `Report.failure` and `Report.failureOn` take an optional code, and `Report.callbackFailed` and `callbackFailedOn` (also `@wardic/dom/Report`'s) report an app's function that throws (a callback, a mixer, an easing, a function variant, an `onUpdate`) as `[WARDIC_CALLBACK_THREW] <what threw>`, its cause and the app's `ErrorReporter`s as before.
  - dom's warnings carry codes and say how to fix them: a `transform` string dropped beside transform keys, an item remounted with the same value in one task, `dragConstraints`' container missing at a drag's start, `animateLayout`'s callback returning a promise. A blend two values can't make names both. A Feature registry's `warnOnce` takes an optional code.

### Patch Changes

- Updated dependencies [62886c5]
  - @wardic/core@1.5.0-next.1

## 1.5.0-next.0

### Minor Changes

- af5259e: What `@wardic/solid`'s hooks build on (solid-next, a prerelease to try), each an addition:

  - A Reorder group's `key`, so a value made again is found as the same item.
  - A drag's `listen` as a function of the press, so a drag can start from some presses alone (a grip).
  - A Subject that says it's a Variant child (`variantChild`), and a presence watch told `hold` as its child leaves and `ended` once it has gone.
  - `strictMessage`'s `under`, where a binding says where its `strict` was given.
  - `@wardic/three` takes `@wardic/solid` 3's prereleases as its peer, beside 2.2 and later.

### Patch Changes

- Updated dependencies [af5259e]
  - @wardic/core@1.5.0-next.0

## 1.4.3

### Patch Changes

- 3d56969: A colour pair resolved before the `colors` Feature arrived now reads the colour spaces once they register, in every provider on the page (#1092). Registering them (`Color.registerSpaces()`, which the Feature calls) has every Wardic registry forget the pairs it had resolved, where only the registry of the provider that loaded the Feature did, so a pair another provider resolved first, `oklab(… / 0.4)` → `#f9bd09` say, kept switching at the first frame. An animation already running keeps its blend. In development, a `var()` that resolves to a wide-gamut colour, a Tailwind 4 theme variable's `oklch(…)` or a registered `<color>` the browser computes as `oklab(…)`, now says it needs the `colors` Feature, naming the variable and what it resolved to, as a colour written out does.
  - @wardic/core@1.4.3

## 1.4.2

### Patch Changes

- 4b98c6e: Two filters now blend as CSS blends them (#1085). A filter that gains a function grows it from its identity (`grayscale(1)` → `grayscale(0) brightness(1.1)` switched at once before), and one that loses a function takes it back to its identity (the brightness dropped at once before). Two spellings of one value blend as one: `brightness(110%)` → `brightness(1.2)`, `hue-rotate(0.5turn)` → `hue-rotate(90deg)`, and a drop-shadow without a blur against one with. Filters whose functions differ, such as `blur(0px)` → `saturate(1.5)`, which blended number by number before, now switch at the first frame with a warning: name the same functions, in the same order, at both ends. The rule is `filterLists` in `@wardic/dom/DomKeyRules`, and in its `all`.
- f020c7e: `createScroll`'s values hold where they were while its `target` is off the page (#1081). A target taken off by a `<Show>`, say, sent the progress to 1, where it stayed however the container scrolled: the DOM's `ScrollSource` went on measuring the detached element. It no longer measures a target that isn't on the page, so the values hold until it's back, and a `target` given as an accessor follows the next one, as before.
- 32a2db8: Two numbers in a string value in different CSS units of one type blend as the browser blends them (#1086), written as a `calc()` the browser resolves: `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))` halfway, drawn as `blur(10px)`, where it switched at the first frame. Two units of different types, an angle and a length, still switch at the first frame with a warning, as does any pair of units that differ in core alone, which writes no `calc()`. An Environment writes two units together through the complex tier's new `mixUnits` option.
- a129066: A string value's numbers blend in their own units, and a colour's name blends as a colour (#1086). Two ends in different units blended as one number before: `blur(1em)` → `blur(4px)` started at `blur(1px)`, not the 16px it was. Such a pair now switches at the first frame, with a warning: give both ends in one unit. A zero takes the other end's unit, so `inset(10%)` → `inset(0px)` passes `inset(5%)`, and on the DOM so does a zero written with no unit: `inset(0)`, or Tailwind's `shadow-none` (`0 0 #0000`), animated to from a value in a CSS unit, moves on every frame, where the browser dropped the frames on the way and the value held until the end. In a shadow, a gradient or a drop-shadow, a colour's name, `red` or `transparent`, now fades into the other end's colour, where the colour switched at the first frame and the lengths blended alone. A name or a digit inside a `url()` or a quoted string stays as written. A shadow animated to one with fewer lengths, `0 0 #0000` from `0 1px 3px …`, now blends its blur and spread to 0, as the browser does, where they went at the first frame.
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/core@1.4.2

## 1.4.1

### Patch Changes

- Updated dependencies [e452d96]
  - @wardic/core@1.4.1

## 1.4.0

### Patch Changes

- 1e43d6d: A moving element allocates far less each frame (#1030). Its frames no longer make a style patch: the DOM's Renderer gives each element a projector, whose patch is rewritten in place. Each transform function's text is made once, and a layout animation's transform is built with no array joined. In Node, an element moving `opacity` went from 136 to 48 B per frame, one moving `opacity`, `x` and `y` from 584 to 321 B, and one under a layout animation from 900 to 538 B. What it draws is unchanged, and `DomRenderer.project` returns what it did.
- 22549ff: Core's `BaseValue.TRANSFORM_IDENTITY` holds core's transform keys: the translations, scales and turns about each axis (`x`, `y`, `z`, the scales, `rotateX`/`Y`/`Z`), and `pathRotation`, a path's turn (#1002). The six no scene draws, `translateX`, `translateY`, `translateZ`, `rotate`, `skewX` and `skewY`, moved to `@wardic/dom`'s table, and `@wardic/object` names them among its own transform keys, so in both `rotate` runs as it did: on a transform's spring when it gives no transition, and landed at once under reduced motion. A `@wardic/three` scene draws none of them, so a number named so there, a uniform called `rotate`, is the scene's own key: it eases as `uProgress` does and animates under reduced motion, where it sprang and snapped. `@wardic/test`'s Test Environment, whose Positional keys are core's, no longer snaps them either. An Environment of your own that reads core's table, `ReducedMotion.isTransform`, `transformsOnly`, `DefaultTransition.byKey` or `layerByKey` adds the keys it draws, as `@wardic/dom` and `@wardic/object` do.
- cf44557: A drag's end says how it ended, and a drag the page takes away no longer flings (#1042). When the browser takes the pointer (a `pointercancel`: the page scrolling under a touch), the drag ends where it is with no velocity, where it used to fling on as if let go, and a Reorder item taken away goes to its slot unthrown, keeping the order it reached.

  Core's `Drag.Sample` has `endedBy` on every `"end"`, a `Drag.EndedBy`: `"release"` (let go, or drag controls' `stop()`), `"cancel"` (the platform took the pointer), `"lost"` (a stale gesture, its release never seen) or `"controls"` (drag controls' `cancel()`). `cancelled` is deprecated: `endedBy === "controls"` says the same. On Solid 2, the `dragEnd` and `panEnd` events carry `WardDragEndInfo`, and on Solid 1 `onDragEnd` and `onPanEnd` carry `WardicDragEndInfo`: the drag's info with `endedBy` beside it.

  ```tsx
  // Before: a drag the page took away ended as a release, and flung on.
  createEffect(card.when("dragEnd"), (info) => save(info.offset));

  // After: it stops where it was taken, and says so.
  createEffect(card.when("dragEnd"), (info) => {
    if (info.endedBy === "release") save(info.offset);
  });
  ```

- 07efbee: An animation started while others run no longer jumps by a long task's time at its first frame when it starts near the task's end (#1050). A frame a long task delayed is now told late by its gap from the frame before, however it's timestamped: one more than one and a half intervals after the frame before is late, and a new animation's first step there leaves its lateness out, taking one interval. Before, only a frame whose timestamp came well before it ran was told late, so an animation started late in the task, or between a late frame and the next, took the whole delay at once. A first step that leaves the lateness out now takes one interval, 1/30 s on 30 Hz frames, where it took 1/60 s.
- c1d3e24: The DOM now tells a frame held by a shorter long task as late (#1028): one whose callback ran more than 25 ms after its timestamp, where it was 40. On a 60 Hz display, an animation that starts in a task holding the next frame 33–40 ms no longer jumps by a frame of the task's time at its second frame; on a faster one, from 25 ms. At 60 Hz or faster nothing else changes. Below 40 Hz, an animation that starts early in a frame now takes a 1/60 s first step, landing half a frame later, and so does one started in a frame that Firefox's `resistFingerprinting` rarely reads as 33 ms late.
- 667f8c0: A layout animation that starts in a long task, while other layout animations run, takes none of the task's time (#1028), as an animation of its own has since #1026: its second frame no longer jumps by the task's length. The same holds for one that starts inside the frame such a task held, after that frame's tick, and is painted in it. Layout animations already running catch up as before, and a drag's release keeps the frame's time.
- b0bd998: An animation's Playback controls have `ended`, a promise that resolves however the animation ends, with `{ landed }` (#955). It's `landed: true` when it lands or at `complete()`, and `false` at `stop()`, at `cancel()`, or once a later animation takes one of its keys, where `finished` never resolves. It never rejects, so code after `await controls.ended`, a `finally` included, always runs. Each time it plays has its own: played again, sought or completed after it ended, it gives a new one. `finished` is unchanged. Its type is `WardicAnimationEnd`, exported beside `WardicPlaybackControls`, and Foldkit's `AnimationEnd` is now the same type.
- 8c7f631: An animation started while others run no longer takes a 1/60 s first step on time when the frames are longer than the late-frame line, as 30 Hz frames are against a 25 ms line (#1048). A run that waited past the line for its first frame begins there, a 60 Hz frame at most. The line now allows for the frames' own interval, by what a frame is longer than a 60 Hz one, up to a 30 Hz one's. At 60 Hz or faster nothing changes. Below 30 Hz, or before the Frame loop has timed two gaps between frames, an on-time run can still take a 1/60 s first step, as before. A run whose first frame a long task held still begins at it.
- Updated dependencies [2d918f6]
- Updated dependencies [264139a]
- Updated dependencies [22549ff]
- Updated dependencies [cf44557]
- Updated dependencies [4622767]
- Updated dependencies [07efbee]
- Updated dependencies [8fdbc2f]
- Updated dependencies [b0bd998]
- Updated dependencies [1e43d6d]
- Updated dependencies [5debad9]
- Updated dependencies [8c7f631]
  - @wardic/core@1.4.0

## 1.3.2

### Patch Changes

- 0306b6e: A server-rendered Appear animation now holds a transform key already at its target beside one that moves (#1004). Before, the rule left it out, and since every transform key is drawn in one `transform`, the element jumped while the CSS played, then back once the client took over:

  ```tsx
  <wardic.div initial={{ x: 10, rotate: 0 }} animate={{ x: 10, rotate: 45 }} />
  // before: the CSS animation turned it from x 0, and it jumped back to x 10 at hydration
  // now: it turns at x 10 throughout
  ```

  A still depth (`transformPerspective`) beside a moving `rotateY` no longer plays flat, and a still `scale: 2` beside a moving `y` no longer shrinks. A still key with a property of its own, such as `opacity`, was already right.

- e91fd97: A server-rendered Appear animation now holds a transform key only `initial` sets in every stop, where `initial` put it, as the client keeps it (#1022). Before, the rule's `transform` left it out, so `initial={{ x: 10, y: 0 }} animate={{ y: 50 }}` played at x 0 while the CSS ran. A key with a property of its own, such as `opacity`, was already held by the inline style.
- 739dc8d: A server-rendered Appear animation now plays a key already at its target that its transition gives a velocity, as the client does (#1018). Before, the server's rule left it out, though the client kicks it: an element whose `x` was kicked by its spring's `velocity` sat still while the CSS played, and one with nothing else to move waited for the JavaScript.

  ```tsx
  <wardic.div
    initial={{ x: 0, opacity: 0 }}
    animate={{ x: 0, opacity: 1 }}
    transition={{ x: { type: "spring", velocity: 800 } }}
  />
  // before: the CSS faded it in, x still; at hydration x was kicked
  // now: x is kicked from first paint, out and back, as the fade plays
  ```

  A mount that starts at its `animate`, and a velocity of 0, still play no kick.

- 295fb64: A server-rendered Appear animation on a Path (`transition.path`) whose target leaves one axis where it is now takes that axis along the path from its own value, as the client does (#1019). Before, the server ran it from 0 and ended it at 0, so the element jumped while the CSS played and again once the client took over:

  ```tsx
  <wardic.div
    initial={{ x: 10, y: 0 }}
    animate={{ x: 10, y: 50 }}
    transition={{ duration: 0.5, path: arc() }}
  />
  // before: the CSS arc started and ended at x 0
  // now: it starts and ends at x 10, bent along the arc between
  ```

  A still axis that isn't a number, a `var()` say, takes no path, as on the client: the other axis runs straight, the still one held.

- 4399320: One member whose write fails no longer stops its Batch (#977). Before, a member that threw while its Batch drew it ended the Batch's run, so every member stopped where it was and every call on the Batch stayed `"running"`, with nothing logged.

  ```ts
  const dots = [{ x: 0 }, { x: 0 }];
  const swarm = wardic.batch(dots);
  wardic.animate(swarm, { x: 100 });
  Object.freeze(dots[0]); // a few frames in
  // before: dots[1] stopped where it was, and the call never finished
  // now: dots[1] lands; "wardic.batch: a member's write failed" is logged once
  ```

  - **Each member's own:** a write, or a start taken over from a server's Appear animation, that throws is logged once until every member steps clean. That member moves on with the others, and lands with them.
  - **An `onComplete` runs once its call has finished.** One that throws is logged each time it lands, and the call stays `"finished"`: its `await` resolves and `play()` plays it again. Before, a throwing `onComplete` left any call `"running"` for good, and on a Batch it stopped the run.
  - **A member's landing,** a keyed exit's for one, that throws is logged, and the other members still land.
  - **On the DOM,** an element with no inline style (one of a foreign namespace) is an error naming it when it's given to a Batch, before it joins. One member's Handoff read or release that throws leaves the other members' alone.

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

- 1722a13: One element whose writes fail no longer stops the others' (#969). Before, a commit that threw ended the frame's flush, so every element after it went unwritten that frame, other animations' among them, and the error was logged every frame.

  ```ts
  const stuck = { x: 0 };
  const plain = { x: 0 };
  wardic.animate(stuck, { x: 1 });
  wardic.animate(plain, { x: 1 });
  Object.freeze(stuck); // after its animation started
  // before: plain.x stayed where it was, and "wardic.gate: a flush failed" was logged every frame
  // now: plain animates and lands; "wardic.gate: a commit failed" is logged once, for `stuck`
  ```

  - **Each element's own:** a write to it that throws, a read of its own value, or a binding's hook for it. That element commits nothing that frame, and every other element still commits, in a frame's flush and in a Measure pass's.
  - **Logged once,** naming what failed (`a commit failed`, for one), until the element commits again.
  - **Tried again:** a failed element is written again at the next flush, so it recovers by itself. Its animation runs on, and lands as before.

- 52c4821: An app's code that throws in an input listener no longer keeps the listener's other readers and watches from the event (#979).

  ```tsx
  const { scrollY } = createScroll({ container: () => box });
  createEffect(() => {
    if (scrollY() > 100) throw new Error("…");
  }); // on Solid 1
  // before: the throw came out of the box's scroll listener at every scroll, and a second createScroll of the box stopped following it
  // now: the second follows every scroll, and "wardic.scroll: its dependent failed" is logged once until a scroll sets it cleanly
  ```

  - **A scroll reader whose dependent throws** (an app's Atom, or a Solid 1 effect, over `createScroll`'s values): the container's other readers hear every scroll. Logged once as `wardic.scroll: its dependent failed`, until a clean scroll.
  - **Foldkit's `Wardic.pointer`:** a value whose dependent throws no longer leaves the rest of that event's values unset. Logged once as `wardic.pointer: its dependent failed`, with its key.
  - **A core watch with no `onDefect`** (`InputFeed.watch`, `Recognizer.watchHover` or `watchPress`, `DragRecognizer.watchDrag`, called directly): a handler's throw no longer goes up the event's dispatch, where it kept the target's other watches, the ancestors on its path and the later members from the event. It's logged once a run of throws as `wardic.input: a watch's handler failed`, on the context the watch started in, and the watch goes on. `InputFeed.switched` with none logs on Effect's default runtime.
  - **A three scene's `createBatch`:** a `whileHover` or `whileTap` function that throws, or gives a key the Batch hasn't, is logged as `createBatch: a gesture failed`, and its member stays where it is. Before, it was dropped silently, and the next `animate` change called it again and halted Solid. A gesture's function is now read as its gesture starts, as on the DOM.
  - **`createBatch`'s gesture events,** on both Solid bindings and in a three scene: a hover's or a press's start is told even when its gesture's function throws, so its end is never told alone.

- 697ea66: An animation started in a long task no longer jumps ahead on its second frame (#1026). A list's rows mounted in a task that ran on after them, as a filter's cards and their layout do, faded in from 0.06 to near a third opaque a frame later. A long task delays the frame after it, whose timestamp is the time it was due, from before the task ran on, so the next frame's dt held the task's time, and the new rows took it. In the DOM, the Frame loop now tells a frame whose callback ran more than 40 ms after its timestamp (Motion's own line for main-thread work), and a run takes none of a long task's time from before it was on the page: one made in the task leaves what its first frame was held out of its second step, one made in that frame's Late window and first stepped at the next tick leaves it out of its first, and one that waited past the line for its first frame takes at most a 60 Hz frame there. The Clock keeps the frames' timestamps, so what was running catches up as before, and an Appear animation's Handoff, whose start is read from the frame timeline, keeps its time.

  For Environment authors, `Clock.LateFrames` (a Reference, `"timestamp"` by default) says whether an Environment's Frame loop tells a late frame: `{ ranAfter: ms }` for one whose frame timestamps are on its Clock's `now()`'s timebase, as `DomLive` provides. `Machine.run`'s options take `onFrameTimeline`, for a run whose start is read from the frame timeline, which keeps the ticks' dt; their `supersede` token is optional.

- f8de6d3: A `layout` element whose ward was made outside a Solid 2 `<Loading>` no longer grows from the top left of the page as the boundary reveals it (#1024). The ward's projection node took its first measure while the boundary still held the element off the page, at 0×0 on the viewport's origin, and the next layout pass animated from that empty box. A node never measured is now left unmeasured while its element isn't on the page: its first box is the one read once it's there, which doesn't animate.

  ```tsx
  const button = ward({ layout: true });
  return (
    <Loading fallback={<p>Loading…</p>}>
      <button {...button}>{product().name}</button>
    </Loading>
  );
  ```

- f8b72f7: An app's callback that throws each time it's called is now logged once, not at every call (#979). Its first throw is logged, and its next call that returns ends the run, so a callback that throws every frame or every move logs one line. A callback Wardic calls once, such as `onSettled` or `usePresence`'s `safeToRemove`, is still logged each time.

  ```tsx
  <wardic.div
    drag
    onDrag={() => track(position())}
    onHoverStart={() => hint.show()}
  />
  // before: an onHoverStart that threw was logged at every hover, "wardic.gesture: onHoverStart failed"
  // now: logged at the first, and again only after a hover whose onHoverStart returned
  ```

  - **Logged once a run:**

    - Frame effects: `createFrameEffect`'s apply, and `afterWrites`' effects on a Stage;
    - Solid 1's `onAnimationStart` and `onAnimationComplete`, on an element and on a `createBatch`;
    - every gesture callback: `onHoverStart`, `onTap`, `onPanStart` and the others, as `onDrag` and `onPan` already were;
    - a gesture handler's failure, on Solid, Foldkit and three: a watch's own throw at each move, a `transformPagePoint`'s among them;
    - a drag's failing response, its `onMeasureDragConstraints` and its release's `modifyTarget`;
    - `onExitComplete`, and the layout callbacks (`onLayoutAnimationStart`, `onLayoutAnimationComplete`, a layout node's `onDragTransitionEnd`, `onBeforeLayoutMeasure` and `onLayoutMeasure`);
    - a Batch's exit function, once for all of a change's leavers.

    Each callback, on each element, has its own run. The messages are unchanged.

  - **A hover's or a press's start that throws on three's Stage,** and a Reorder item's `onHoldEnd` or `onReorderEnd`, are still logged once a gesture: the calls between them return.
  - **A Stage's sensors** (`createHover(mesh)`, `createDrag(mesh)` and the rest) report on the provider's runtime, so the app's logger and `ErrorReporter`s hear them. Before, they went to Effect's default logger.
  - **A `Reorder.BatchGroup` item whose `onHoldEnd` or `onReorderEnd` throws** is still let go to its place, and its next drag moves it. Before, it stayed where it was dropped, and couldn't be dragged again.
  - **A layout callback's getter that throws,** such as a `createWard` accessor config's, is that element's own failure. Before, it kept the elements after it in the same frame from hearing their `onLayoutAnimationStart`.

- 467da75: A `mode="wait"` presence's held child whose start throws no longer fails silently (#983). On Solid 1, a held element whose function variant threw as it finally started (one reading state that changed while it was held) threw out of the presence's release, with nothing logged.

  - **Reported,** as `wardic.presence: mode="wait"'s release failed`, with the error as its cause, to the console and the app's error reporters, and the presence goes on.
  - **Under `propagate`,** an inner presence is always torn down once its children have left, though the parent's release throws.
  - **Solid 2 and Foldkit** release held children later, so this throw couldn't happen there.

- 7460d44: An app's code that throws inside a layout animation no longer stops every layout animation on the page (#979).

  ```tsx
  <WardicProvider scaleCorrectors={{ borderRadius: { correct: (latest, info) => radiusFor(latest, info) } }}> {/* radiusFor throws for one element */}
  // before: every layout animation under the provider froze where it was, and the next layout change made them jump
  // now: that element's radius keeps its last value, every layout animation lands, and "wardic.projection: a scale corrector failed" is logged once until it returns
  ```

  - **A layout transition's `ease` that throws:** its element stays where its last `ease` put it, and lands on its target on time. Logged once as `wardic.projection: a layout animation's ease failed`, until it returns.
  - **An app's scale corrector that throws for an element:** that corrector's keys keep their last value, and the element's other keys and every other element go on. Logged once per element and corrector, `wardic.projection: a scale corrector failed`, annotated with its key. Before, one that threw as a layout change began also left that change's elements unanimated.
  - **A leaving element's `transformTemplate`,** while a layout animation carries it: that element keeps what it drew, and the rest go on. Logged once, `wardic.projection: a leaving node's write failed`.
  - **A `transformTemplate` that throws while Wardic measures the layout:** its element is measured as its template last drew it, and every element's transform comes back. Before, the elements measured before it were left without their own transform for good (a `rotate` lost), and the layout change wasn't animated. Logged once, `wardic.projection: a transformTemplate failed at a Measure pass`.
  - **An exit's `transformTemplate` that throws while its Measured pairs are measured** (an exit's `x` to `"100%"`, say): those keys switch, and every other element's pairs in that batch are measured. Logged each time, `wardic.presence: an exit's Measured pairs failed`. Before, the throw was uncaught, every pair in the batch jumped, and some elements were left with their targets written inline.

- d8f16fc: `transformPerspective`, Motion's key for an element's own depth, is drawn on the DOM: a `perspective()` at the head of the element's `transform`, in px for a number (#887).

  ```tsx
  <wardic.div
    style={{ transformPerspective: 600 }}
    whileHover={{ rotateY: 15 }}
  />
  // transform: perspective(600px) rotateY(15deg)
  ```

  - **Where it's drawn:** ahead of the rest of the transform, on a `layout` element too, and on a Batch's members.
  - **At 0, its identity, there's no perspective.** A depth below 0, a spring's overshoot, is left out, since CSS would drop the whole `transform` with it.
  - **It animates on a transform's spring,** `rotateY`'s, so a depth and a turn that leave together settle together. Reduced motion lands it at once.
  - **A server's Appear animation waits for the JavaScript when the depth moves:** CSS blends a depth by its inverse, not as Wardic draws it. `appear="explain"` says so.
  - **`scaleZ` is typed now,** with `transformPerspective`. #883 drew it, but `animate={{ scaleZ: 2 }}` didn't typecheck.
  - **`perspective`,** the property that gives an element's children their depth, takes a bare number, drawn in px.
  - **A bare number on a length in an element's `style` is drawn:** `style={{ width: 200 }}` is 200px, on the client and in a server's HTML. It always typechecked, but nothing was drawn: the binding wrote "200", which a browser drops.

- bbfc1ad: A dynamic variant (a function in `variants`) that throws is now its element's alone, and reported (#979). Before, the throw came out of the app's update. On Solid 1 that froze every element changed in it; Solid 2 halted; and Foldkit crashed the app if it threw at setup, and kept every leaver on the page if it threw in an exit.

  - At a change (`animate`, a `while*` gesture, an inherited name), the element keeps the target it had until the variant resolves again. It's logged once as `wardic.ward: a variant failed`, annotated with the variant's name, until then. One that throws only as its element orchestrates its Variant children (it's resolved there with no values) is logged the same way, and the children animate without that variant's orchestration.
  - In an `exit`, alone or in a list, the element leaves at once, without its exit, and the others leaving beside it exit. It's logged each time as `wardic.presence: an exit variant failed`.
  - At setup, the element starts without that variant's values, and it's logged once, not again at its first change. On a server those values are left out of the markup, and it's logged there.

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
- Updated dependencies [07cd34e]
- Updated dependencies [f8b72f7]
- Updated dependencies [7460d44]
- Updated dependencies [2a4ea78]
- Updated dependencies [feda717]
- Updated dependencies [bbfc1ad]
- Updated dependencies [8fec000]
  - @wardic/core@1.3.2

## 1.3.1

### Patch Changes

- 1f9f004: `animate(subject, target, options)` now honours its target's own `transition` and `transitionEnd` (#896), on every Environment: the DOM's elements, plain objects, and three's scenes.

  - **The target's `transition`** runs, with the options' fields laid over it: `animate(el, { x: 100, transition: { duration: 1 } }, { delay: 0.2 })` runs a 1 s tween after 0.2 s. Motion's `animate` reads the options alone.
  - **Its `transitionEnd`** is set on each subject once that subject lands, so `await animate(o, { v: 1, transitionEnd: { v: 5 } })` sees 5, as `onComplete` does. A subject stopped, cancelled or taken over before it lands never sets it; `complete()` does. A cancel, a seek before its end or a replay after it's set puts it back, unless a later animation has set the key since, and the next landing sets it again.

- fe12e9c: An animation a later one takes a key from mid-flight now ends without landing (#951), on every Environment, Batch calls and sequences included. A key taken after it landed, or one that snaps (`skipAnimations`, reduced motion), doesn't count, as in Motion.

  - **As in Motion,** its promise never resolves and its `onComplete` never comes.
  - **Once the keys it still draws have landed,** or at once when none are left, its `state` reads `"idle"`, as after a `stop()`. A scope's `settled()` stops waiting on it, `scope.animations` drops it, and a Foldkit `Wardic.animate` Command succeeds with `{ landed: false }`. Before, it landed with its other keys, or, with every key taken, stayed `"running"` for good.
  - **A seek, `complete()` or replay before its end** takes its keys back from whatever draws them, where it left the later animation drawing them too.
  - **An element's own target carrying an animation's leg on** (its new target the leg's) ends that animation without landing, where it stayed `"running"` for good.

- Updated dependencies [1f9f004]
- Updated dependencies [8ac36ae]
- Updated dependencies [fe12e9c]
  - @wardic/core@1.3.1

## 1.3.0

### Minor Changes

- 7c2c37e: Two additions for scenes, from #883:

  - **`UnitScale`:** how many of Motion's units a key counts as, so a spring's rest thresholds fit the distances it moves. It's an Environment's rule by key and distance, 1 for every key by default. A scene in metres gives `UnitScale.layer(100)` for its `x`, `y` and `z`, so a long move's spring rests within millimetres instead of snapping short. `UnitScale.relative` rests a key by its share of the distance, as a blended key's progress does, and `UnitScale.layerWith` gives a rule of an Environment's own. `Machine.springValues` and `Batch.make` take a `unitScale` rule.
  - **`scaleZ`:** core's third scale. It's a transform key, positional under reduced motion, and on a scale's spring by default. The DOM draws it as `scaleZ()`.

### Patch Changes

- e024ef6: A key a tween, keyframes or a spring's string keys move carries the speed it moved at into what takes it over, even right after a tick delivered late (#865). Its velocity was its last step over the time between its last two ticks as they were delivered, so a tick that ran late behind other work in its frame lowered it: by about half after a 16 ms delay, and a spring taking the key over started slower than the key had moved. It's over the time the step covered now, as Motion's is. For it, a `FrameLoop.Sink` is handed `dt`: the time its run was just stepped over, in seconds.
- 94f0bfa: `createBatch`'s `animate` calls run on core's new `@wardic/core/unstable/BatchCalls` (#882): an Environment's Batch, `@wardic/object`'s too, now takes its targets, transitions, stagger and sequence Segments by the same rules. Every Batch behaves as it did.
- 56195ee: Core gives every Environment what the DOM's `animate` was built on (#882):

  - **`DefaultTransition.byKey`, `KEYFRAMES_TWEEN` and `layerByKey`:** Motion's Default transition by a key's name. Transforms get a spring, a scale gets a critical spring, and any other key gets a 0.3 s ease. It was `@wardic/dom`'s, and `DomDefaultTransition` is now these same objects.
  - **`@wardic/core/unstable/Imperative`:** the Imperative animation track (`animate`, its Playback controls and sequences), with ports for an Environment's Subjects and Batches. `@wardic/dom/unstable/Imperative` fills them for elements and keeps every export it had.
  - **`@wardic/core/unstable/FrameEffects`:** an ordered list of app code an Environment runs at the end of each frame, after Wardic's writes.

  The DOM's animations, sequences and Batches behave as they did.

- Updated dependencies [e024ef6]
- Updated dependencies [94f0bfa]
- Updated dependencies [56195ee]
- Updated dependencies [7c2c37e]
- Updated dependencies [b78dded]
  - @wardic/core@1.3.0

## 1.2.0

### Patch Changes

- 69b558a: `unstable/PointerValues`: the pointer over an element as Live values, for the bindings (#833): its place in the element's pixels, its progress across the element's box, the box's size, and whether it's inside, each an Atom set within the pointer's own events, read until the Scope ends; a mouse and a pen unless `types` says.
- 8cb7917: `PresenceController.snapshot(children)` (#840): a binding whose change reaches the presence after its framework's patch (Foldkit's) measures its children where they are before the patch, and a `popLayout` leaver of the next change is pinned at that box, not where the patch has pushed it. A binding that resolves a change before its framework applies it (Solid's) is as it was.
  - @wardic/core@1.2.0

## 1.1.4

### Patch Changes

- 8c19ae6: `PagePoint` (unstable): Solid's `correctParentTransform` and `transformViewBoxPoint` moved here for every DOM binding (#795), each taking its element as a selector too, looked up in the document at each point.
  - @wardic/core@1.1.4

## 1.1.3

### Patch Changes

- b5b7a04: Three of `Imperative`'s exported for a binding whose `animate` is its own (#798): `isSequence`, whether what `animate` was given is a sequence rather than a subject; `segmentAnimates`, whether a Segment animates anything under a scope; and `alsoTold`, a watch with another told after it, which the scope's own watch is now built on.
- de02b9d: A server render's Appear sheet takes a slot's name from the binding (`Sheet.slot(name)`, through `ServerAppear.enter`, `enterServer`'s `ServerElement.slot` and `ElementSetup.appearEntryOf`), for one that names slots by the element's place; the sheet's count stays for the rest. `AppearAnimations.serverAppearUnder(appear, reducedMotion, nonce)` makes a render's Appear state from a provider's settings for every binding, and `AppearAnimations.OWN_ANIMATION` is the veto each says for a style with its own `animation` (#794).
- 42f868d: `unstable/GestureFeatures` gains the gesture teller (an element's gesture callbacks told in Motion's order, each binding saying how a handler is invoked; a throw reported by name, a per-move run of throws at its first) with the drag and pan phase tables, and `unstable/DragTrack` the track's config from an element's drag props, for every binding (#793).
- 608e434: The wanted-gesture predicates, the in-view options and a Wardic instance's Features (`unstable/GestureFeatures`, `unstable/InstanceFeatures`) for every binding, and the missing-Feature message takes how a binding adds one (#793).
- 6db0705: For every binding's Reorder (#793): `unstable/ReorderInput` (a Reorder item's keys, blurs and presses told to its driver, Solid's module moved); `ReorderController` gains `itemDragAxis`, `sameOrder` and the keyboard reorder's `keyboardOn`, `instructionsOf`, `describedByOf` and `tabStopOf`; `unstable/ElementSetup.writeUnderStyle`, a style written under an element's inline style; `unstable/DragDefaults` exports `DragInternals`.
- Updated dependencies [8169171]
- Updated dependencies [fcb08e3]
  - @wardic/core@1.1.3

## 1.1.2

### Patch Changes

- 107c9ee: Solid's own modules import core and dom from their homes (#777), with no change an app or a Solid binding author sees. The one-line re-exports the lift (#672) left at `@wardic/solid`'s old paths are gone, and both entries export the same names and types; core's and dom's comments that named them name their readers now.
- Updated dependencies [107c9ee]
  - @wardic/core@1.1.2

## 1.1.1

### Patch Changes

- 64c2b56: The lift's fifth move (#672): the Batch, `animate` and presence move out of `@wardic/solid` into `@wardic/dom`, with no change an app or a Solid binding author sees. dom gains `unstable/BatchMembers`, `unstable/MemberHold`, `unstable/Imperative`, `unstable/PresenceController` (with the DOM's presence types), `unstable/ElementSetup`, `unstable/DragDefaults`, `unstable/AppearAnimations` and `unstable/ServerInterpolators`. Core's `unstable/WardicServices` Runner gains `runSyncExit`, which a `ManagedRuntime` already has. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- ffefbe3: The lift's sixth and last move (#672): the Features move out of `@wardic/solid` into `@wardic/dom`, with no change an app or a Solid binding author sees. dom gains `unstable/Feature`, `unstable/GestureFeatures`, `unstable/Press`, `unstable/OwnerScope`, `unstable/Instant`, `unstable/DragTrack`, `unstable/DragTransition`, `unstable/LayoutMember`, `unstable/LayoutGroup` and the Features' folder, `unstable/features/<Name>`. A Feature registry runs on core's Runner. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- 9aa3e4b: The first of the lift's six moves (#672): code a second binding needs moves out of `@wardic/solid` into public `unstable/` modules of core and dom, with no change an app or a Solid binding author sees. Core gains `unstable/Report`, `unstable/Stops`, `unstable/WardicServices` (the services an Environment gives, and the Runner), `unstable/Reactivity` and `unstable/Config`; dom gains `unstable/WardConfig`, `unstable/GestureInfo`, `unstable/DragControls` and `unstable/DragConstraints`. `unstable/` modules are for Wardic's own packages: public, with no semver promise. `@wardic/dom` now depends on `csstype`, whose types its config types are built on.
- 3d1baf2: The lift's third move (#672): the spine's leaves move out of `@wardic/solid`, with no change an app or a Solid binding author sees. Core gains `unstable/PresenceRecord`, `unstable/VariantTarget`, `unstable/WardicConfigValue`, `unstable/FrameTime`, `unstable/RetargetLegs` and `unstable/Subject`; dom gains `unstable/LiveStyle`, the Live values routed through an element's `style`. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- 3d10386: The lift's second move (#672): Wardic's spine reads a Subject's own values, Measured pairs and Variable values through three new, optional Environment members, `@wardic/core/unstable/OwnValues`, `MeasuredPairs` and `VariableValues`, instead of reading the DOM itself. `DomLive` gives none: a DOM binding falls back to the DOM's (`@wardic/dom/unstable/DomValues`), so an app on `DomLive` sees no change, and an app with no Wardic element ships none of them. `@wardic/test`'s `TestLive` gives headless ones: under it the spine no longer reads the DOM, so a value keeps its own type with no units read, and no pair is measured nor `var()` resolved.
- 7b6a1a1: The lift's fourth move (#672): the spine and what it imports move out of `@wardic/solid`, with one type a binding author may see: `WardicVariantContextValue.appearGroup`, the server's Appear group a Variant child joins, is `unknown` (no export names its type). Core gains `unstable/Spine`, `unstable/FlushGate` (the gate, dom's Tier 2 `FlushGate` building it with the DOM's edges), `unstable/Timelines`, `unstable/VariantTree`, `unstable/AnimationControls` and `unstable/AppearHandoff`. dom's `unstable/LiveStyle` decides an element's will-change from the legs a Retarget starts (`started`). `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- Updated dependencies [64c2b56]
- Updated dependencies [ffefbe3]
- Updated dependencies [9aa3e4b]
- Updated dependencies [3d1baf2]
- Updated dependencies [3d10386]
- Updated dependencies [7b6a1a1]
  - @wardic/core@1.1.1

## 1.1.0

### Minor Changes

- ab745db: `@wardic/dom/Appear`'s `findIn` looks an element's own Appear animation up in a page's read (`findAll`'s), as `find` gets it, with no read of its own: elements hydrating together share one read. `findAll` reads a shadow root's Appear animations too, which a document's read doesn't reach.
- 6f8df81: Wardic's spans are now an app's to give: merge `WardicSpans`, from `@wardic/dom`, beside `DomLive` with a tracer installed (the devtools', an OpenTelemetry exporter's) to see each animation, burst of frames, gesture, layout pass and exit in its span. Without it, Wardic opens no spans, and an app ships none of Effect's span code: every app is about 1.8 KB gzipped smaller. With a tracer installed and no `WardicSpans`, each `WardicProvider` warns once in development. Core adds the `Spans` module: `Spans.layer`, which `WardicSpans` is; `Spans.withSpan`, for a binding's own spans; and `Spans.missing`, whether a tracer reads spans nothing gives.
- ff7e153: `@wardic/dom/TimelineValue` runs a scroll-derived Live value on the browser's own scroll timeline, so it moves with a scroll the browser runs off the main thread instead of a frame or more behind it. `TimelineValue.make` takes core's `LiveValue.scrollDerivationOf` and an element's key, and gives `None` wherever a timeline wouldn't draw exactly what the gate draws. The Flush gate's new `timeline(id, key, value)` runs it while the key shows its Live value: it goes on writing the key inline, starts the animation over it at the flush that commits the element, and cancels it at the flush that hands the key to anything else, so no frame shows neither. While one runs, the element's `getAnimations()` lists its scroll-driven animation, over the inline value the gate still writes.

### Patch Changes

- 647dc1d: The Frame loop and the DOM's services hold their fibers themselves: a Slim element's app, and an app with only the hover, press, focus or in-view gestures, ships none of Effect's `FiberHandle` and `FiberSet`, 0.7 KB gzipped smaller on Solid 1 and 0.8 on Solid 2. An app whose layout, drag or Live values (a follow value, `createVelocity`, `createTime`, `createAnimationFrame`) use them still ships them.
- e0bec2c: An app ships less code it never calls. A bundler kept a few of Wardic's module-level helpers and Layers in every app, whether it used them or not, among them `Renderer.applyTo`, `DefaultTransition.layerOneSpring` and `FlushGate.layerInert`; they're now marked so it drops them. A Slim element's app is 0.3 KB gzipped smaller on Solid 1 and 0.4 on Solid 2, and every app is a little smaller.
- Updated dependencies [fc5918f]
- Updated dependencies [af4239d]
- Updated dependencies [647dc1d]
- Updated dependencies [f0a53ea]
- Updated dependencies [ff7e153]
- Updated dependencies [e0bec2c]
- Updated dependencies [6f8df81]
  - @wardic/core@1.1.0

## 1.0.1

### Patch Changes

- Updated dependencies [6d7a15d]
  - @wardic/core@1.0.1

## 1.0.0

### Major Changes

- 7dce957: The Frame loop records its metrics (`wardic_frameloop_animations`, `_settled`, `_failed` and `_tick_ms`) only when an app gives them: merge `FrameLoopMetrics`, from `@wardic/dom` (core's `FrameLoop.layerMetrics`), beside `DomLive`, as the observability guide's sample does. Without it, the loop builds and updates none, and an app ships about 1 KB gzipped less. Spans are unchanged: they open when a tracer is installed.
- 21c6d2a: `Probe.pageVisible` is `Probe.visible`, and `@wardic/test`'s probe option `pageVisible` is `visible`: "page" is the web's word, and an Environment that isn't a browser has a view that's shown or hidden. `IntersectionOptions.margin` is `unknown`, the Environment's own syntax, as `ScrollOptions.offset` is: `@wardic/dom` still takes a `rootMargin` string. `prefersReducedMotion` keeps its name. The bindings' APIs don't change.
- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.
- 19c093a: Wardic 1.0: the browser Environment. An app hands `DomLive` to its `WardicProvider`; a binding builds on the framework-free pieces, each `@wardic/dom/<Module>`: the flush gate, the projection system, Reorder, styles and colours, and the DOM's implementations of core's services. Effect-typed: it moves to a new Effect major only in a Wardic major.

### Minor Changes

- 3c42ac4: `@wardic/dom/Appear` samples one rule for a Batch's members (`batchKeyframes`), each member's own values read from custom properties on its element, and a render's sheet gives them one slot (`sheet.batch`), each member its style with its own delay. At the Handoff, `matchesBatch` checks a member's animation against the client's transitions, and `findAll` reads every Appear animation on a page in one call.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- 5abbfd4: A server-rendered Batch draws each spread member's start, so a hydrated page doesn't jump: its `initial`'s values, its targets with `initial: false` or, keyed, under `<AnimatePresence initial={false}>`, else nothing, as a Wardic element's, over the element's own `style` given to its handle. A keyed Batch reads its list once on the server. The server checks what the client does, with its messages. `DomBatch.styleOf(values)` gives the `transform` and `opacity` the Batch writer draws.
- 2f034cf: A Batch with `whileTap` or a tap event mounts faster, about 0.3 ms less per 1,000 members, back within a plain Batch's mount. Each member's element is still made focusable as it arrives (`tabindex="0"` unless it takes focus of itself), but the Batch now makes it so directly, not through its lazily loaded gesture code, and the check reads only what it needs, for every Wardic element with a press too. `@wardic/dom/KeyboardPress` is new: its `makeFocusable` is `DomInput.makeFocusable`, in a module of its own, so a binding can call it without loading the DOM's input.
- 615a5af: `ReorderController.makePlaced` builds a Reorder group's controller for items placed from their index rather than measured, a Batch Reorder group's: it needs only an `Announcer`, no projection system, and its binding calls `placed()` once it has placed a new order, where `make`'s controller waits for a Measure pass; it's a `ReorderController.Placed`. An item registers a `ReorderController.ItemHandle`, its box, drag offset and version, how to raise it, and, for a placed item, its place on screen (`placeOnScreen`), which a keyboard step's reveal scrolls into view. A projection node's handle is one, so `make`'s items register as before.

### Patch Changes

- 18d6656: A layout change that Wardic sees after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its old place for one frame. That covers content that grows (seen by Wardic's own ResizeObserver), an effect that runs as Wardic writes a frame, and a change made when a layout animation ends. Its first painted step is the same one a click makes. Wardic can't tell when your own ResizeObserver callback or a later `requestAnimationFrame` callback runs, so a change made there still starts moving at the next frame.
- 2fe83eb: `Appear.find` passes over a Batch's rule: a Wardic element on a Batch member's element no longer takes its Batch's Appear animation for its own. `Appear.pending` and `Appear.release` sit in a module of their own, so code that only asks whether an element's Appear animation still runs, or lets it go, no longer bundles the Handoff's reads (`findAll`, `matchesBatch`, `elapsedOf`) with them.
- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.
- 84305f5: A `layoutId` twin's Follower now stays on its Lead when a Wardic element the Lead is inside starts moving or scaling after the shared-layout animation began, such as a `whileHover` scale, a drag, or a later `animate` change on that container. Before, the Follower drifted off by as much as the container moved. A transform that isn't Wardic's, such as CSS's own, still isn't followed during the animation.
- 4acfef6: An animation that starts after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its starting value for one frame. That covers an animation an `onAnimationComplete` callback starts, a `when: "beforeChildren"` variant's children, the child that enters after `<AnimatePresence mode="wait">`'s exit, and, on Solid 2, what an effect starts when it reacts to an animation landing. A layout change Solid 2 makes in those effects moves in that frame too. An animation started from a later `requestAnimationFrame` callback, or after an `await`, still starts moving at the next frame.
- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.
- 8bc596b: A `layoutId` element no longer flies back toward a twin that is leaving too. Going back and forth between two pages quickly, under `<AnimatePresence mode="popLayout">`, could make the previous item's photo, on the page that leaves, fly toward its twin on the page that had already gone. It now stays where it's drawn and fades out with its page: a twin hands over only to one that isn't leaving, as Motion's does.
- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.
- 9252f04: A Reorder controller built with `ReorderController.makePlaced` reveals a keyboard step's and a cancel's new place when its binding calls `placed()` within `onReorder` itself, before the reorder returns.
- 09d24ef: `Reorder.Group` and `Reorder.BatchGroup` take `values` from a store. The keyboard reorder no longer drops its item after one step, an app's own change while an item is lifted drops it at its new place, a drag goes on past its first crossover, and an app's reorder of the store in place animates, on both bindings. The Reorder controller tells the order it asked for by its items, not its array.
- 8276e4a: A layout Measure pass no longer writes the transform of each element at rest. A pass that moves nothing, which follows most changes in an app, such as one row's text, wrote every layout element's transform twice and made the browser recalculate their style. At 1,000 layout elements it now takes about half the time in Chromium and a third in Firefox, and Solid's layout benchmark measures 57–61% faster. An element is measured at `transform: none`, as Motion measures it: a stylesheet's `transform` on a layout element is left out of its measured box, as it's left out of what Wardic draws at rest.
- 6cea6fa: `SharedSource.byTarget` and `SharedSource.make` take no options: `idleTimeToLive`, which nothing passed, is gone, with the `Options` type. A shared source, `Clock.ticks` and the DOM's scroll containers fan out on Wardic's own count, `SharedSource.counted` (new, for an Environment's own per-target resources), in place of Effect's `PubSub`, `RcMap` and `RcRef`, which every app shipped: about 4 KB gzipped less. Their Streams, their sharing and how they end are unchanged.
- 4adf83e: `VERSION` is the package's own version: 1.0.0-rc.1 exported `"0.1.0-alpha.0"`.
- Updated dependencies [18d6656]
- Updated dependencies [6c32276]
- Updated dependencies [cbf7e3d]
- Updated dependencies [e507fab]
- Updated dependencies [3aa118d]
- Updated dependencies [1c8385e]
- Updated dependencies [78d2073]
- Updated dependencies [7a5ca37]
- Updated dependencies [ea365ae]
- Updated dependencies [3228bd5]
- Updated dependencies [81af468]
- Updated dependencies [18cd165]
- Updated dependencies [a6dc7c6]
- Updated dependencies [7dce957]
- Updated dependencies [4acfef6]
- Updated dependencies [b029b07]
- Updated dependencies [3aa118d]
- Updated dependencies [21c6d2a]
- Updated dependencies [9bbb98c]
- Updated dependencies [2de6a9a]
- Updated dependencies [6159db2]
- Updated dependencies [6cea6fa]
- Updated dependencies [922e993]
- Updated dependencies [19c093a]
  - @wardic/core@1.0.0

## 1.0.0-rc.11

### Patch Changes

- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.
- Updated dependencies [a6dc7c6]
  - @wardic/core@1.0.0-rc.11

## 1.0.0-rc.10

### Minor Changes

- 3c42ac4: `@wardic/dom/Appear` samples one rule for a Batch's members (`batchKeyframes`), each member's own values read from custom properties on its element, and a render's sheet gives them one slot (`sheet.batch`), each member its style with its own delay. At the Handoff, `matchesBatch` checks a member's animation against the client's transitions, and `findAll` reads every Appear animation on a page in one call.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- 5abbfd4: A server-rendered Batch draws each spread member's start, so a hydrated page doesn't jump: its `initial`'s values, its targets with `initial: false` or, keyed, under `<AnimatePresence initial={false}>`, else nothing, as a Wardic element's, over the element's own `style` given to its handle. A keyed Batch reads its list once on the server. The server checks what the client does, with its messages. `DomBatch.styleOf(values)` gives the `transform` and `opacity` the Batch writer draws.
- 2f034cf: A Batch with `whileTap` or a tap event mounts faster, about 0.3 ms less per 1,000 members, back within a plain Batch's mount. Each member's element is still made focusable as it arrives (`tabindex="0"` unless it takes focus of itself), but the Batch now makes it so directly, not through its lazily loaded gesture code, and the check reads only what it needs, for every Wardic element with a press too. `@wardic/dom/KeyboardPress` is new: its `makeFocusable` is `DomInput.makeFocusable`, in a module of its own, so a binding can call it without loading the DOM's input.
- 615a5af: `ReorderController.makePlaced` builds a Reorder group's controller for items placed from their index rather than measured, a Batch Reorder group's: it needs only an `Announcer`, no projection system, and its binding calls `placed()` once it has placed a new order, where `make`'s controller waits for a Measure pass; it's a `ReorderController.Placed`. An item registers a `ReorderController.ItemHandle`, its box, drag offset and version, how to raise it, and, for a placed item, its place on screen (`placeOnScreen`), which a keyboard step's reveal scrolls into view. A projection node's handle is one, so `make`'s items register as before.

### Patch Changes

- 2fe83eb: `Appear.find` passes over a Batch's rule: a Wardic element on a Batch member's element no longer takes its Batch's Appear animation for its own. `Appear.pending` and `Appear.release` sit in a module of their own, so code that only asks whether an element's Appear animation still runs, or lets it go, no longer bundles the Handoff's reads (`findAll`, `matchesBatch`, `elapsedOf`) with them.
- 9252f04: A Reorder controller built with `ReorderController.makePlaced` reveals a keyboard step's and a cancel's new place when its binding calls `placed()` within `onReorder` itself, before the reorder returns.
- 09d24ef: `Reorder.Group` and `Reorder.BatchGroup` take `values` from a store. The keyboard reorder no longer drops its item after one step, an app's own change while an item is lifted drops it at its new place, a drag goes on past its first crossover, and an app's reorder of the store in place animates, on both bindings. The Reorder controller tells the order it asked for by its items, not its array.
- Updated dependencies [6c32276]
- Updated dependencies [cbf7e3d]
- Updated dependencies [e507fab]
- Updated dependencies [3aa118d]
- Updated dependencies [1c8385e]
- Updated dependencies [78d2073]
- Updated dependencies [7a5ca37]
- Updated dependencies [ea365ae]
- Updated dependencies [3228bd5]
- Updated dependencies [81af468]
- Updated dependencies [18cd165]
- Updated dependencies [3aa118d]
- Updated dependencies [2de6a9a]
  - @wardic/core@1.0.0-rc.10

## 1.0.0-rc.9

### Patch Changes

- 18d6656: A layout change that Wardic sees after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its old place for one frame. That covers content that grows (seen by Wardic's own ResizeObserver), an effect that runs as Wardic writes a frame, and a change made when a layout animation ends. Its first painted step is the same one a click makes. Wardic can't tell when your own ResizeObserver callback or a later `requestAnimationFrame` callback runs, so a change made there still starts moving at the next frame.
- 84305f5: A `layoutId` twin's Follower now stays on its Lead when a Wardic element the Lead is inside starts moving or scaling after the shared-layout animation began, such as a `whileHover` scale, a drag, or a later `animate` change on that container. Before, the Follower drifted off by as much as the container moved. A transform that isn't Wardic's, such as CSS's own, still isn't followed during the animation.
- 4acfef6: An animation that starts after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its starting value for one frame. That covers an animation an `onAnimationComplete` callback starts, a `when: "beforeChildren"` variant's children, the child that enters after `<AnimatePresence mode="wait">`'s exit, and, on Solid 2, what an effect starts when it reacts to an animation landing. A layout change Solid 2 makes in those effects moves in that frame too. An animation started from a later `requestAnimationFrame` callback, or after an `await`, still starts moving at the next frame.
- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.
- 8bc596b: A `layoutId` element no longer flies back toward a twin that is leaving too. Going back and forth between two pages quickly, under `<AnimatePresence mode="popLayout">`, could make the previous item's photo, on the page that leaves, fly toward its twin on the page that had already gone. It now stays where it's drawn and fades out with its page: a twin hands over only to one that isn't leaving, as Motion's does.
- 8276e4a: A layout Measure pass no longer writes the transform of each element at rest. A pass that moves nothing, which follows most changes in an app, such as one row's text, wrote every layout element's transform twice and made the browser recalculate their style. At 1,000 layout elements it now takes about half the time in Chromium and a third in Firefox, and Solid's layout benchmark measures 57–61% faster. An element is measured at `transform: none`, as Motion measures it: a stylesheet's `transform` on a layout element is left out of its measured box, as it's left out of what Wardic draws at rest.
- Updated dependencies [18d6656]
- Updated dependencies [4acfef6]
- Updated dependencies [b029b07]
  - @wardic/core@1.0.0-rc.9

## 1.0.0-rc.8

### Patch Changes

- Updated dependencies [922e993]
  - @wardic/core@1.0.0-rc.8

## 1.0.0-rc.7

### Patch Changes

- @wardic/core@1.0.0-rc.7

## 1.0.0-rc.6

### Patch Changes

- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.
- Updated dependencies [9bbb98c]
  - @wardic/core@1.0.0-rc.6

## 1.0.0-rc.5

### Major Changes

- 7dce957: The Frame loop records its metrics (`wardic_frameloop_animations`, `_settled`, `_failed` and `_tick_ms`) only when an app gives them: merge `FrameLoopMetrics`, from `@wardic/dom` (core's `FrameLoop.layerMetrics`), beside `DomLive`, as the observability guide's sample does. Without it, the loop builds and updates none, and an app ships about 1 KB gzipped less. Spans are unchanged: they open when a tracer is installed.
- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.

### Patch Changes

- 6cea6fa: `SharedSource.byTarget` and `SharedSource.make` take no options: `idleTimeToLive`, which nothing passed, is gone, with the `Options` type. A shared source, `Clock.ticks` and the DOM's scroll containers fan out on Wardic's own count, `SharedSource.counted` (new, for an Environment's own per-target resources), in place of Effect's `PubSub`, `RcMap` and `RcRef`, which every app shipped: about 4 KB gzipped less. Their Streams, their sharing and how they end are unchanged.
- Updated dependencies [7dce957]
- Updated dependencies [6159db2]
- Updated dependencies [6cea6fa]
  - @wardic/core@1.0.0-rc.5

## 1.0.0-rc.4

### Patch Changes

- @wardic/core@1.0.0-rc.4

## 1.0.0-rc.3

### Major Changes

- 21c6d2a: `Probe.pageVisible` is `Probe.visible`, and `@wardic/test`'s probe option `pageVisible` is `visible`: "page" is the web's word, and an Environment that isn't a browser has a view that's shown or hidden. `IntersectionOptions.margin` is `unknown`, the Environment's own syntax, as `ScrollOptions.offset` is: `@wardic/dom` still takes a `rootMargin` string. `prefersReducedMotion` keeps its name. The bindings' APIs don't change.

### Patch Changes

- Updated dependencies [21c6d2a]
  - @wardic/core@1.0.0-rc.3

## 1.0.0-rc.2

### Patch Changes

- 4adf83e: `VERSION` is the package's own version: 1.0.0-rc.1 exported `"0.1.0-alpha.0"`.
  - @wardic/core@1.0.0-rc.2

## 1.0.0-rc.1

### Major Changes

- 19c093a: Wardic 1.0: the browser Environment. An app hands `DomLive` to its `WardicProvider`; a binding builds on the framework-free pieces, each `@wardic/dom/<Module>`: the flush gate, the projection system, Reorder, styles and colours, and the DOM's implementations of core's services. Effect-typed: it moves to a new Effect major only in a Wardic major.

### Patch Changes

- Updated dependencies [19c093a]
  - @wardic/core@1.0.0-rc.1
