# @wardic/core

## 1.5.0-next.10

## 1.5.0-next.9

### Patch Changes

- fcf9eaf: For a binding's drag controls made at their first use (#1129), unstable:

  - **core:** `DragStart.startEndable` and `DragStart.watchEndable` start a drag whose gesture `DragStart.endsOf` ends from outside its pointer, its ends made when they're asked for. `Ward.rewatch(ward, word)` starts a gesture's watch on a ward's Subject again, for a binding once something its watcher reads as it starts has changed.
  - **dom:** a drag track asked to (`keepsOwn`, from a ward's `controllable`) keeps what its own controls are made of, `DragTrack.own`; `DomWard.ownDragOf(element)` reads it, and `DragTrackControls.controlledDragOf(element)` makes the controls from it at their first use, in a module of its own.

  A drag's ends from outside now stop as its Scope starts closing, read from the Scope's state rather than a flag a finalizer set: one less allocation for a drag given Drag controls.

## 1.5.0-next.8

### Patch Changes

- b97e5b1: Runes are core's (#1124, ADR-0078): `@wardic/core/unstable/Rune`, re-exported as `Rune` from `@wardic/solid/hooks`. A rune is a value whose keys are its own fields and which pipes (`fadesIn.pipe(Rune.join(lifts))`), and `createRune(config)` gives one. Runes join as a monoid, a joined rune keeping its parts, so a ward reads `Rune.join(a, b)` as `a, b` given apart, a function rune among them too: `Rune.join`, `Rune.joinAll`, `Rune.empty` and `Rune.Reducer`, with `Rune.transition`, `Rune.named` and `Rune.withApi` (`createRuneWith` in core, whose refusals, `WARDIC_RUNE_WITH_INVALID`, now hold in every build). How each key joins is core's for its words and the DOM's for the page's, in `@wardic/dom/unstable/DomWords`. On the hooks the rune type is now `AnyRune`, where it was `Rune`.
- cd23e40: A ward is core's (#1124's 3a, ADR-0078): `@wardic/core/unstable/Ward`, made from a rune before it has a Subject (`Ward.make`, or `Ward.makeUnsafe` with `Ward.endUnsafe`) and attached to one at a time (`Ward.attach`, `Ward.attachUnsafe`), its motion carried to the next unless `fresh`. Its reads are members tracked by the binding's reactivity (`shown`, `exiting`, `mounted`, `animating`, `read`, `atom`); its events are Input feeds (`Ward.on`, `Ward.listen`, `Ward.events`: `settled`, `exitStart`, `exitComplete`, `error`); `show` leaves by its exit laid over where it was shown; `Ward.animate` plays it from code; a binding's own runes fill their places with `Ward.fill`, and `Rune.behaviour` fills its own as it returns. Development's checks are an input, `@wardic/core/unstable/WardDiagnostics` (`WARDIC_SUBJECT_HAS_A_WARD`), never a flag. `@wardic/object/ObjectWard` is its Environment over a runtime's plain objects. A binding provides its pieces once for every Environment it runs, as services: `Reactivity.Reactivity`, and `WardDiagnostics.layer()` in development, which an Environment's layer (`ObjectWard.layer`) reads as it builds. `WARDIC_SUBJECT_HAS_A_WARD`'s entry is core's now, a scene's attach and core's ward both telling it, and the Stage's ward reads each key's Own value once through core's `Spine.heldOnce`.
- 87d949a: A ward runs on the page (#1124's 3b, ADR-0078): core's `Ward` takes what each Environment gives it, and `@wardic/dom/unstable/DomWard` is the page's. Solid's hooks don't use it yet.

  - **`@wardic/core`:**
    - An Environment gives each Subject a setup as it's attached (`setup(subject, at)`): where its keys start, what its frames are written through, what its spine takes of the Environment's own, and what it does as its ward leaves, or as a lift holds it (`lifted`, which keeps `whileDrag` on).
    - It gives a watcher for each gesture it takes (`gesture(word, given, config)`), whose code may arrive after the ward starts and is taken as it lands, and which may wait on the ward's config, read live. It also names its callback words, which the ward calls from its runes as each event is told, and it's told each target as it's resolved (`targeted`).
    - A ward is typed by what its Environment takes (`Ward<Takes>`, `Ward.typed`). Its gesture reads are `hovering()`, `pressing()`, `focusing({ within, visible })`, `viewing()` and `dragging()`, each but `dragging()` asking for its gesture at its first read. A listener of a gesture's event asks for its gesture too, a drag's aside: a ward drags by its own keys, so `dragStart`'s listener brings no drag to a ward that never drags.
    - Its gestures' events (`hoverStart`, `tap`, `dragEnd`, `focusMove`…) carry its `subject`, where a pointer was on it (`within`) and the Environment's own fields. `settled` tells what landed (`definition`, `target`, `gestures`), and a press a drag took over ends with no tap or cancel (`Ward.PRESS_TAKEN_OVER`). A drag its controls cancel is over with no `dragEnd` told, its `whileDrag` off and `dragging()` false (`Ward.DRAG_CANCELLED`).
    - Its leave holds for `Ward.hold`, for its Environment and for its followers' leaves.
    - Its maker gives it the ward it follows (`follow`) or its tree's `parent`, its `presence` (one that holds its first render starts it at `animate`), its `reducedMotion` and `skipAnimations`, and what its binding gives its Environment (`given`).
    - Its place in variant orchestration is `@wardic/core/unstable/VariantNode` (`Ward.provided`), and Animation controls given as its `animate` drive it and its followers.
    - `Reactivity` gains optional `memo` and `signal`; `Reactivity.signalOf`'s own signal skips a write of the value it holds.
    - A leader's `followers` times its followers (`Rune.Followers`, read into `transition` by `Rune.acrossConfig`), and a `when` gate that opens starts the Retarget it held.
    - A behaviour is handed a ward typed by what its Environment takes (`Rune.behaviour<T>`), and what one gives as the ward is made, `variants` or Animation controls among them, is read by its start, its controls and its variant node (`VariantNode.plain` until it's made).
    - A setup is told its ward's `reducedMotion` and `skipAnimations`, and a callback whose read throws is reported as one whose call does, the rest still called.
  - **`@wardic/dom`:** `@wardic/dom/unstable/DomWard`, the page's Environment.
    - `DomWard.layer(page, { commits })` is built over a `DomWard.Page` a binding fills from its provider, and `DomWard.make` and `makeUnsafe` give a ward typed with what the page takes.
    - Each element's setup gives its Live values, where its keys start, its writes with `onUpdate` and its Appear handoff.
    - Hover, press, focus, in view, pan and drag run through dom's Features: the ward's own first (`given.features`), then the provider's, else each brought from inside the ward the first time one needs it. A wide-gamut colour brings `colors`. Drag comes with `drag` alone: a `whileDrag` on an element that doesn't drag brings none, and a `drag` that turns on later brings it then and drags.
    - A rune's gesture callbacks (`onHoverStart`, `onTap`, `onDragStart`…) hear their events, read as they're told; one that throws is reported.
    - Its layout node and its drag's release read its ward's own reduced motion and skipped animations.
    - Its layout node joins as the `layout` Feature arrives, in its layout group, taking the transition of the ward it follows. It's measured again at each commit its binding tells and at each `layoutDependency` change.
    - A Reorder item joins its group through what its binding gives it, its rune's `lifted` raising its node and holding its `whileDrag` on.
    - Off show an element is `display: none`. One whose `pop` says so is pinned out of the flow while it leaves (`DomWard.popAnchorsOf`).
    - `DomWard.starting` is the look an element starts with on a server, with its Appear entry, under its presence.
    - `@wardic/dom/unstable/ElementStyle` is `@wardic/solid`'s element style, moved, which a binding hands each ward (`given.elementStyle`). `DomWords` declares every gesture callback given, drag's too.
  - **`@wardic/object`:** `ObjectWard` gives core's setup each Subject's held Own values.
  - **`@wardic/solid`:** Solid 2's reactivity gives core's `memo` and `signal`, and both bindings read their element style from `@wardic/dom`. Solid 2's variant node is core's, its exports unchanged, and the hooks read `followers` through core's translation. Each runtime resolves, once, what core's wards will run on: the page its provider reads, Solid's reactivity, and in development the ward's checks, warned on Solid's channel. Nothing uses it until the hooks move.

- d5ad6a3: Solid's hooks on core's ward mount, end and keep no more than they did on `wardWith` (#1124's PR 4, its speed pass), with nothing they do changing but one: a callback key, which a hooks ward never calls, asks for no gesture.

  - **`@wardic/core`:** a spine's drag reads (`Spine.SubjectSpineOptions`' `projected`, `dragAxis` and `drag`) are functions, read where they're used, which each binding gives (`Spine.fixedRead` for one that never changes as its Subject is made), where they were values an Environment laid getters over. A ward lays its Environment's spine options into one record. `Rune.partsOnly(runes)` is runes as one for a ward alone: their parts, with no getter made for each key. A ward watches its asks only where they can change, a slot or a behaviour to fill or a key that asks given with its word not asked yet (an Environment names its own in `EnvironmentShape.wantsKeys`), and its gestures' code in one watch a Subject. A setup is told whether a slot fills later (`SetupAt.fillsLater`). A ward reads its keys by the keys its parts give, read once at its make and at each fill (`Rune.keysGiven`, `Rune.configGives`): a part's keys are its own as it's made, each value read live, as a store's are. A key read across a ward's runes asks whether each gives it with `Object.hasOwn` first, so a ward of many runes reads each key faster. A ward makes its fills and its trackable reads at their first, and shares its Environment's callback words with the Environment's other wards. A maker's `enter` (`MakeOptions.enter`) may be a function, called at the ward's first need. `Reactivity.watchScoped` is a new optional member: a watch with no stop and no root of its own, ended as the scope its reactivity is made under ends, which `Reactivity.watchScopedOf` makes of `watch` where a binding gives none. A ward made with a reactivity of its own watches its `show` and its asks with it. A ward works a Subject's first target out once at its attach, where its binding's watch reads it as it's made, and keeps an event's one listener with no Set made for it. A `Reactivity.Trigger`'s `track` and `notify` are called on the trigger, so a binding's may be methods. A watch on an Input feed (`InputFeed.watch`, `InputFeed.watchWith`, and every recognizer's watch) adds its finish to its Scope itself, with no context of its own merged in as the Scope closes, so ending a gesture's watch costs less and keeps less. A recognizer's watch with no attributes of its own (a hover's) annotates its logs with nothing, no context updated for it. `Ward.EnvironmentShape.gestureSettled` is a new optional member: whether a gesture's code for a ward is settled, so a ward whose every word's code is makes no watch of it. A press's watch (`Recognizer.watchPress`) finishes its feeds with one finalizer of its Scope, so the Scope closes as a hover's does. `@wardic/core/unstable/WatchStart` starts a recognizer's watch now in a Scope given, with no Effect run, over the services given (`startHover`, `startPress`, `startFocus` and `startInView`, and `@wardic/core/unstable/DragStart`'s `startPan`, each one's options before its handlers): where a runtime is quiet, which `@wardic/core/unstable/Quiet`'s `quietOn(context)` says (the app gives no `Spans.layer`, so no span of Wardic's opens, and its debug logs are off), each does all its watch does. `Recognizer`'s, `DragRecognizer`'s, `InputFeed`'s and `Spans`' own exports are as they were. A pan's watch gives its count in the Drag activity back as its Scope closes with no context of its own. `DragStart.startDrag` and `WatchStart.startFeed` start a drag's watch and a plain feed's watch so too, and a drag's watch gives its claim back as its Scope closes with no context of its own. A run on the Frame loop waits on one `Effect.callback`, traced or not, its entry made as its fiber parks, where it waited on a `Deferred` inside an `acquireUseRelease`: `Supersede.Run`'s `settled`, that `Deferred`, is `resume`, a function the loop, or a token's `end`, calls once with how the run ended. A ward's listeners go as it ends (`Ward.endUnsafe`), all at once, before it's taken off its Subject: nothing is told past its end. `Ward.MakeOptions.start` is a new optional member: the start a ward's binding drew its Subject at, which its first need takes as its start, worked out afresh where a behaviour fills a slot later, under Animation controls, or off show. A variant node works its name and its orchestration out at each of its ward's Retargets with its `animate` read once and nothing made for it, and `VariantTree.namesOwnVariants` reads a config's `animate` once.
  - **`@wardic/dom`:** `DomWard`'s spine options give its drag's reads as functions over the element's drag record. `DomWard.Given.hydrated` says whether a ward's elements may be ones a server rendered: a server's Appear animation is looked for on them only then, and on every element where it isn't given. `DomWard.Given.rendersStart` says a ward's binding draws its start itself, in a server's markup or in the style it renders its element with until the first commit: its ward writes none of its own as it's attached, as none writes one where a server's Appear animation draws it. A ward's `ready` takes a Feature its page's wards brought as there once its load is over, with nothing read again. `OwnerScope.close` runs no fiber for a Scope whose finalizers, one or many, are done as they return: it calls them as `Scope.close` does, last added first. `DomWard`'s Environment says a gesture's code is settled where neither a ward's own Features nor the page's are on their way and its code is there, or the load its wards brought for it is over. An element whose runes give no layout key, nor may once a slot fills, watches nothing for a layout node, and one with no `layoutDependency` nothing for it. Each gesture Feature's service (`HoverGesture`, `PressGesture`, `FocusGesture`, `InViewGesture`, `PanGesture`) has a `start` beside its `watch`, which a service built by hand now gives too, and `Press.startPressOn` is `Press.watchPressOn`'s: `DomWard` starts a gesture's watch through it where its page's runtime is quiet, read once a runtime, and runs it as before, its span and its log made, where it isn't. A drag's track starts so too where its binding gives it a `start` (`DragTrack.DragTrackOptions.start`, the drag Feature's `DragRun.start`), which `DomWard` gives over its page's quiet; a binding that gives none runs it as before. The fiber handles a track's responses run in are made at their first run. A key's start read against its target's shape (`OwnValues.valueLike`, at each start and a Follow leg's every step) makes no pair and runs no matcher. On a layer built with `callbacks: false`, a callback (`onTap`, `onHoverStart` and the rest) asks for no gesture, since nothing calls it: no watch starts for it and no code is brought; a ward's `drag`, its `while` keys, its reads and its listeners ask as before. A ward's target, told at each Retarget, is read for a colour only the `colors` Feature reads before the page and the ward are asked whether they have that Feature.
  - **`@wardic/solid`** and **`@wardic/foldkit`:** each element's spine reads its drag through functions, as before. A hooks ward hands core's ward its runes' parts alone. Solid's reactivity gives `watchScoped` as an effect under the ward's owner itself, and its trigger's `notify` is a method, with no closure made for each trigger. A hooks ward looks for a server's Appear animation only while the page hydrates, as `wardWith`'s did, and writes no start of its own as it's attached, its spread having drawn it, as `wardWith`'s wrote none. One whose settings are its page's reads the page's reduced motion and skipped animations with nothing of its own between. A hooks ward's callback keys, which it never calls, start no gesture and bring no code. A hooks ward takes none of its listeners off core's ward one by one as it ends: they go with core's ward. A hooks ward gives core's ward the start its Starting style draws, so its start is worked out once.

- 7f7cd50: Solid's hooks move onto core's ward and `DomWard` (#1124's PR 4, ADR-0078): every ward `createWard` and `createWards` make runs there, and none on `wardWith`, which the 2.x forms (`ward()`, `w.<tag>`, the components' Reorder) keep. What they do is as it was, but where a line below says it changed.

  - **`@wardic/solid`:** a `makeWard` given no `elements` ships none of `wardWith`, which only its `w.<tag>` elements' wards run (`Elements` is handed the `makeWard`'s own begin). An app whose wards are all core's (`createWard`, `createWards`, a `makeWard`'s with no `elements`) ships none of what the hooks do with a `w.<tag>` element's or a Reorder item's ward inside a leaving row or value or following a leader, nor the members those wards share; one of `w.<tag>` elements alone ships none of what they do with a `createWard`'s, each half given as a maker of its wards is made. A ward the hooks didn't make (`ward()`, a component's) has the hooks' reads, `mounted`, `shown` and `exiting` on it, which its type never named, only in an app that makes a `w.<tag>` element or a Reorder item. A `makeWard`'s wards and rows have only the Features it was given, and a provider's above them, as before: a key whose Feature they lack (`drag`, `layout`, a gesture's `while` key or event, a wide-gamut colour written out or given by a `var()`) does nothing, nothing is loaded for it, and development says so once a provider, `WARDIC_FEATURE_MISSING`, naming the Feature and `makeWard({ features })`. So a `makeWard` app ships none of the loads the hooks' `createWard` brings its Features by, nor Vite's preload helper. The hooks' `createWard`, with nothing set up, brings what a ward uses the first time one does, as before. A `createWard` with a `show` of its own, made of written runes of its look, its gestures, its `ref`s, the ward it follows, how it pops, its `props`, its Subject and tag, its own settings, its layout, layout group and measures, its scroll, root, anchor and crossfade, its `appear`, its `propagate`, its presence's `key`, its drag, grips and lift, whether it inherits, its `onUpdate` and `transformTemplate`, and whether it enters, runs on core's ward: its spread, its reads, its events and its exits as before. One with `enter: false` whose element the page draws again once it has left enters that element from its `initial`, as its doc says. As it starts to leave, the `layoutId` twins inside it are handed home, as before. A sensor (`createHover`, `createPress`, `createFocus`, `createDrag`) or `createScroll`'s `target` given one reads it as it read one before. A `w.<tag>` element's ward runs as it did, whatever its runes. A `createWard` with no `show`, made of the same runes, runs on core's ward too: a `createPresence` given one moves it from each value's element to the next, entered afresh, once the last value's exit has landed, and a leaving row or value takes one inside it to leave by its own exit, as before. Made under a `<Presence>`, it leaves by its exit as its child goes, and still reads `exiting()`, hears its exits and holds its leave by `hold()` once its component has ended; inside `<Presence wait>`, its `ref`s run once the boundary has put it on the page, as before. One that follows a ward and has an `exit` of its own runs it as its leader leaves, its leader staying until it has landed, and a leaving row or value leaves it to its leader, as before. A `createWard` with function runes (`createRune(fn)`) runs on core's ward too, where its written runes would: the ward is made first, each function rune is called with it and its config takes the rune's place, so what a function rune gives (its `show`, `enter`, settings, drag and `ward.drag`, Subject, tag, `props`, `ref`s, look and exit) counts as a written rune's does; one that gives a `show` comes and goes by it, and no presence takes it. One whose function rune gives it a `layoutId` is a twin as a written one is: a ward it's inside that leaves hands it home. A `createWards` row runs on core's ward too, one with function runes among its runes, a `createReorder`'s row (`list.item`) and one that follows a ward among them: it pops where the list measured it, is inert while it leaves and tells the layout as it comes and goes where its list says so, takes the wards inside it to leave by their own exits, goes on out on its own exit once its item has a row of its own, and leaves the list once its exit lands, as before. A row whose item leaves before it's ever on an element leaves at once, as a ward with nothing to move: its `exitStart` and then its `exitComplete` are told, so a `next("exitComplete")` lands, and its ward ends with it, where it was kept among the list's rows as leaving until the list's owner ended. A `show` ward leaves by the `custom` it started to leave with, as before. A ward on core's ward that follows another reads its own `initial`, `animate` and `exit`, where they name its states, as those states' values, and is a Variant child by its own word where it names a gesture's state, as before: it takes its leader's names, an `exit` it names among them. Each of these renders on a server, and hydrates, on core's ward too: its markup's look is `DomWard.starting`'s (its Starting style, its Appear slot under its own style, its drag's defaults, an SVG element's attribute keys, behind a page's `noscript` switch, hidden at rest where its `show` is off, at its `animate` with `enter: false`), as before, and the browser's ward takes over the server's element and that look with no flash, a `show` ward hidden as the page opened coming on as it's shown. The components' Reorder (`<Reorder.Item>`, `<Reorder.Grip>`) runs as it did. A `createWard` whose `while` key or `whilePress` reads a value still loading as it's made renders at once, and is attached once the value lands, its gesture working then, where its `<Loading>` waited for it; one whose `drag` is still loading waits for it and then drags, where it was refused (`WARDIC_KEY_LOADING_AT_SETUP`), and a follower whose leader's name is still loading waits for it. A `while` key or `whilePress` given with no value asks for its gesture all the same: its code is fetched. A press's tab stop follows its look: an element that takes no focus of itself gets `tabindex="0"` while its `whilePress` or `whileTap` gives a look, and loses it once neither does, an app's own `tabindex` winning, so a card whose press look is none (`whilePress: () => (interactive ? look : undefined)`) is no empty tab stop. A ward that gives neither key has its tab stop from its press, as before. A `createWard` whose `exit` reads a value still loading renders and enters at once; turned off by its `show`, or by a `createPresence`, it stays until the value lands and then leaves by it, where Solid halted (an `exit` still loading as it was made was refused, `WARDIC_KEY_LOADING_AT_SETUP`). One a `<Presence>` takes leaves at once with no exit where its `exit` is still loading, as its component ends then, and development says so, `WARDIC_EXIT_STILL_LOADING`. A ward whose only name is an `exit` given as a function hands it to its followers as it leaves. One with no names of its own whose `exit` is a function leads its followers itself: they default to its transition and stagger, and its leader's gestures no longer reach them through it. A `createWard` whose `viewport` reads a value still loading renders at once, once, and its in-view watch starts once the value lands, with what landed, where Solid halted (refused as it was made, `WARDIC_KEY_LOADING_AT_SETUP`).
  - **`@wardic/core`:** a ward's `show` state and its motion are told apart from its config's changes, so a binding's watch of either never runs again on its own write. A presence's record of a ward resolves its exit untracked, as the presence starts the leave in an effect's apply. A ward with a `show` of its own gives a presence above it no exit of its own: it leaves by its `show` alone. Its `animate`, read off show, is heard as its `show` turns, so its followers take the name it leaves by. A slot filled before the ward's first need gives the `show` it starts with, off there with no leave, and its maker's `enter` is read at that first need, so one a binding works out from what fills its slots counts.
  - **`@wardic/dom`:** `DomWard` brings a Feature a ward needs, and neither its own Features nor the provider's give, only where its binding gives it the loads (`Given.loads`, `DomWard.LOADS`); one given none brings none, and is ready once nothing that could give it is on its way. `LayerOptions.missing` is told, in development, each Feature such a ward lacks (`DomWard.Missing`, a colour's with it): the binding's to word, so an app ships none of the words. A drag's track comes with the `drag` Feature alone: `DomWard` reads a track's config from a module of its own, so an app whose wards drag nothing ships none of it, as before. `DomWard.layerUndriven` is the page's layer for a binding that never animates its wards' elements from code: `Ward.animate` moves nothing there and lands at once, and its app ships none of the page's animation from code. Solid's hooks are built on it, so a hooks app ships none of it, as before; `createAnimate` animates a hooks ward's element as it did. An element `DomWard` shows again tells the page's layout, so a `layout` element beside it moves out of its way by animation. `DomWard.starting` gives an SVG element's attribute keys (`attrs`) and the values it starts at (`values`) beside its style, takes `enter: false` for an element with no entrance, starting it at its `animate`, and gives a follower that names states of its own none of its leader's `initial` name, as the page's own server render does.

- 29b15c2: A Batch member turned while it moves now leaves a long task's time out of its first steps, as a Ward's Retarget in the same task does (#1101). Across a Late frame the member caught up by the task's time and the Ward's new Leg didn't, so a Batch and the Wards beside it, a keyed member back mid-exit included, drew a frame or two apart until they landed. A member started from a value handed back while it moves does the same. A member set off from rest, a change that lands its keys at once (a Batch Reorder group's item in hand), and a Batch's run are as they were.
- c13b967: Once a ward is off its Subject, moved on or ended, the Subject is where the ward left it (#1152). A plain `animate` call after it started each key where the Subject had been before the ward, or on the page a transform's key from 0, and a call on another key drew the old values back. An `animate` running through the ward as it came off stopped where it was, and its promise never settled; a call begun before the ward mounted, which the ward took over (#1128), did the same. Now a call after the ward starts each key from the value the last ward to draw it left, and the animations that ran through it run on from where they are, landing, with their controls working as before. A `wardic.*` element or a Solid 1 ward that comes off as its exit starts under a presence ends them where they are instead, without landing, and the exit draws the element from there.
- c5dc2c1: A ward mounting on an element now keeps the transform earlier `animate` calls and wards left on it (#1153). The element's `transform` is one value the page can't read back key by key, so a ward put on an element a call had moved, or another ward had drawn, wrote its `transform` from its own keys alone: the element lost the earlier `x`, and a transform key the ward then animated started from 0. Now each transform key they left that the ward has none of is the ward's as it mounts, at rest: its transform keeps it, and a key it animates starts from it. Every other key, which the element tells as it is, the ward reads from the element as before, so a value your app changed since is kept. A ward's own `initial` still wins for its keys, and a Batch member's keys stay its Batch's.
- 11e5748: An `animate` call made on a Subject before its ward has mounted now behaves as one made after the mount: a later `animate` takes the keys it draws, and they hold (#1128). The earlier call ran on a spine of its own, which a later call through the ward's never stopped, so the earlier animation came back each frame. Turn the vase's spin, started in its component's body right after `stage.attach`, did this to every drag. A ward mounting on a Subject now takes over the animations already running on it: they run on through its spine from where they are, with the keys each still draws, their controls working as before, and a key the ward's own target names stays theirs until that target changes. One played again after the mount, sought or completed, runs through the ward's spine too.
- 343f894: `@wardic/solid/three`'s `createFrameEffect`, and a Stage's Frame effects in the order they were made.

  - **`createFrameEffect(compute, apply)`** is an import, and runs in the frame of the Stage of the ward `compute` reads: `createFrameEffect(vase.read("y"), …)`, or a compute that reads one. Its wards are found once, as it's made, and any read of a ward counts, its state's too (`vase.hovering()`). One that reads no ward names its Stage first, `createFrameEffect(stage, compute, apply)`; one whose wards are on two Stages is an error, at the attach that makes it so. One whose owner has ended before its ward is attached is never made.
  - **A Stage's Frame effects run in the order they were made,** whichever wards they read and whenever each ward was attached: one made before its ward had a Stage takes its place among the others as that ward is attached.
  - **`animate`** takes a sequence whose steps are wards, and refuses a Subject as it is, as a step or alone: a mesh that's only animated gets a ward, `createWard()`, attached.

  In core, `FrameEffects` gains `addMade(effect, made)`, for an effect added later than it was made: `made` says when that was, by a count its adder keeps, and the effect runs after every one made before it and before every one made after, however late it's added. `add(effect)` is as it was, in what it takes and what it costs: its effects run after every one `addMade` took, in the order added. A Stage's Frame effects carry `addMade` beside `add` and `request` (`@wardic/object`'s Stage Environment, `@wardic/three`'s Stage, and the Stage contract in `@wardic/solid`), so a Stage of your own adds it.

- 99fe9b4: What Solid's hooks need of core's ward before they move onto it (#1124's PR 4, ADR-0078).

  - **`@wardic/core`:**
    - A Subject's setup is told the gestures its ward asks for (`SetupAt.asked`), its runes', its reads' and its listeners'.
    - A ward's maker may say it has no entrance (`MakeOptions.enter: false`): its first Subject starts where its `animate` is, as under a presence that holds its first render, and a `fresh` attach starts from its `initial`.
    - A ward under a presence tells it its `key` as it's attached, as an element's ref does, so a child back under that key takes over from its leaver.
    - A ward's maker may give it a reactivity of its own (`MakeOptions.reactivity`), which its triggers, memos, signals and watches are made with, its setups' too (`SetupAt.reactivity`).
    - A read before anything is drawn gives, past its `initial`, what its Environment gives at rest (`restOf(key, config)`), else the key's identity.
    - A ward's start, its variant node and its Animation controls are worked out at their first need, its first read, its first attach or the first ward to follow it, so a slot filled before then is part of them. A follower takes its place with its leader as it's made (`VariantNode.join`).
    - What an attach reads of its ward is read untracked, and its `ref`s run as the binding's reactivity finds them, so a read in one is its author's to say.
    - An Environment may tell a Subject's own focus beside a focus within it (`Ward.OWN_FOCUS`): it turns `whileFocus`'s entry and reaches no listener.
    - A ward with no entrance hands its followers none: they start where its `animate` names.
    - A ward asks for a gesture by the keys its runes give, its value unread as it's made, a key given with no value among them; `DomWard`'s `drag` too, its drag answered only where it drags. A follower with no `variants` reads none of its names to take its place. A binding may read what a ward's first need decides on where it tracks it, in the computation that attaches it (`Ward.readsAtAttach`: its `while` keys, and a Variant child's place with its leader, taken there where its maker says so, `MakeOptions.readsTracked`), so a value still loading holds that computation, never the render it's made in. A ward's first need reads its node's values before it makes anything, and works it out at its next need where one is still loading; a follower's leader's context is read where it's needed. A ward works its `exit` out where its `show`'s watch tracks it, as it's turned off, and its config reads an `exit` given as a function as none, so one still loading holds its leave, never its attach; a ward whose `exit` is given as a function leads its followers from its first need (`VariantNode` `Options.namesAsItLeaves`), handing them the name it leaves by. A presence's leave reads a ward's `exit` where a watch tracks it, and leaves with none where it's still loading, the binding's checks told (`WardDiagnostics.Options.exitStillLoading`), which say so in the binding's words.
  - **`@wardic/dom`:** a page ward tells `ready` once every Feature it asks for is on the page: the gestures it asks for, its layout's, and the Features its binding gave it. A ward that asks for none is ready as it's attached. A binding that renders `style` hands a ward the Live style it feeds (`given.live`), which its element follows, its setup making none of its own. Each element's setup watches with its ward's reactivity, and loads with the page's. A page ward's read at rest is its `style`'s. `DomWard.layer(page, { callbacks: false })` builds a layer whose wards call no rune's callbacks, their events still told. A ward with `whileFocus` and `whileFocusWithin` draws the first while the focus is on it and the second while it's inside, its `focusStart` and `focusEnd` told once a change and naming what had the focus. A ward whose own Features are still on their way waits for them, bringing none of its own meanwhile. A ward given `affectsLayout` false (`given.affectsLayout`) tells the page's layout nothing as it pops and goes. A ward whose runes give `whilePress` or `whileTap` has its element's tab stop while either gives a look, given and taken off where its watch tracks it; dom's press (`Press.watchPressOn`, `startPressOn`, the `press` Feature's `watch` and `start`) takes `focusable`, whether its watch makes the element focusable itself, `false` there.

## 1.5.0-next.7

### Minor Changes

- d162d64: Focus within. `Recognizer.focus` takes `within: true`, which counts a focus on the target or on anything inside it. A move between two elements inside it stays focused: the feed's blur says so (`FocusLikeEvent.staysWithin`), and the focus after it decides. A new gesture layer, `whileFocusWithin` (`VariantTree.GestureLayer`'s `focusedWithin`), sits just under `whileFocus`, which wins a key both set. Variant children take its label as they take `whileFocus`'s. Motion has no focus within: it's Wardic's own.

### Patch Changes

- 7acda54: `@wardic/core/unstable/DiscretePairs`, a binding's teller of a key's Discrete pair: a pair no kind reads both ends of, which switches to its target at the first frame. A leg's planner and a Key rule's `next` tell it, with the key and the registry's `resolve`, so the teller can ask which ends a kind reads on its own (`DiscretePairs.isDiscrete`). It has no teller by default, so a binding gives one in development alone. The spine passes on the one its `diagnostics` hold (`SpineDiagnostics.discretePairs`), and so does a presence record's exit (`PresenceRecord.discretePairs`). `WARDIC_CANT_BLEND`'s entry in the diagnostics reference now covers both of its causes: units or shapes that differ, and no interpolator that reads both ends.
- aa185b0: Under reduced motion, a leave can hold its positional keys where they are. A reduced-motion snap leg now says where it lands (`RetargetLegs.Snap.reducedEnd`), and `RetargetLegs.heldOnLeave` splits a leave's legs into those snaps and the legs that move the rest. The spine's new `leaving` option, read at each Retarget, holds the snaps and lands them as the leave's other keys land, so the run still ends where its target says. A variant context's new `leaving` tells a Variant child its parent is leaving (`VariantTree.leavingWith`), so a child that takes the parent's names holds its keys too. A leave of positional keys alone lands at once, as before. Motion's exits snap as any run does: this is Wardic's own.
- 89653b4: `@wardic/core/unstable/VariableValues` takes an Environment's `isUnread`: a value it can't read yet, but will once something it loads arrives. A change with such a value at either end runs through its Subject's Key rule, as one with a Variable value does (#1106).

## 1.5.0-next.6

## 1.5.0-next.5

## 1.5.0-next.4

### Minor Changes

- 19aea02: What a binding needs to animate one of its own values from code, a ward (solid-next, a prerelease to try): `@wardic/core/unstable/Imperative`'s `Subjects` port has `ownSubjectsOf(given)`, the Subjects such a value stands for as a run starts, or `undefined` for anything that isn't one. It's asked before `resolve`, and before a sequence reads a function as a function Segment, since a ward is a function; a Segment whose value has no Subjects animates nothing. `@wardic/dom/unstable/Imperative`'s `scopedAnimate` takes one as an optional fourth argument, and its `WardicAnimate`, `WardicAnimationSequence`, `WardicSegment` and `WardicElementSegment` take the values it stands for as a type parameter, none by default; `serverAnimate` takes any. The DOM's own ports, and `@wardic/object`'s, have none.

### Patch Changes

- 32a2db8: Two numbers in a string value in different CSS units of one type blend as the browser blends them (#1086), written as a `calc()` the browser resolves: `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))` halfway, drawn as `blur(10px)`, where it switched at the first frame. Two units of different types, an angle and a length, still switch at the first frame with a warning, as does any pair of units that differ in core alone, which writes no `calc()`. An Environment writes two units together through the complex tier's new `mixUnits` option.
- a129066: A string value's numbers blend in their own units, and a colour's name blends as a colour (#1086). Two ends in different units blended as one number before: `blur(1em)` → `blur(4px)` started at `blur(1px)`, not the 16px it was. Such a pair now switches at the first frame, with a warning: give both ends in one unit. A zero takes the other end's unit, so `inset(10%)` → `inset(0px)` passes `inset(5%)`, and on the DOM so does a zero written with no unit: `inset(0)`, or Tailwind's `shadow-none` (`0 0 #0000`), animated to from a value in a CSS unit, moves on every frame, where the browser dropped the frames on the way and the value held until the end. In a shadow, a gradient or a drop-shadow, a colour's name, `red` or `transparent`, now fades into the other end's colour, where the colour switched at the first frame and the lengths blended alone. A name or a digit inside a `url()` or a quoted string stays as written. A shadow animated to one with fewer lengths, `0 0 #0000` from `0 1px 3px …`, now blends its blur and spread to 0, as the browser does, where they went at the first frame.

## 1.5.0-next.3

## 1.5.0-next.2

### Patch Changes

- e323e0e: A ward a hook shows leaves by its exit laid over its `animate`. A `show` ward, `createPresence`'s ward and a `createWards` row played their exit as a change of `animate`, so a key the exit didn't name went back to its `initial`: an exit naming opacity alone slid the element back to where it entered from as it faded, and under reduced motion jumped there first, and a toast whose exit shrank it slid down as it went. Now a key the exit doesn't name keeps its shown value, as under `<Presence>` and in Motion, on the page and on a Stage, and a follower of a leader that leaves by its `initial` keeps its own the same way. `animate`'s own rule is unchanged: a key a new `animate` leaves out still goes back to its base.

  The rule is core's, `VariantTarget.exitOver` in `@wardic/core/unstable` (`pipe(exit, VariantTarget.exitOver(shown))`), for every binding whose ward leaves while it's alive: names over names are one list, a values map over a values map one map. A name and a values map can't be laid over each other: such a ward leaves by its exit alone, as before, and development reports `WARDIC_EXIT_FORM_MIXED`, asking for the exit in its `animate`'s form.

- 53f83c9: A hover watch begun with the pointer already over its target starts at the pointer's first move. Core's hover turned on only at the pointer's coming over (`pointerenter`), so a ward given an element the pointer was already on, as a page-wide pointer's ward on the document is after hydration, heard no `hoverStart` and no `hover` until the pointer left and came back. Now a move over the target with no button pressed, while the hover is off, starts it as the coming over would, at that move's point, and is its first `hover` move too. A pressed move doesn't, as it may be a captured pointer's from elsewhere, nor a finger's, nor one while a drag is active, as no coming over would. `Recognizer.hover`, `watchHover` and `watchHoverAmong` (a Batch's members) all take it.

## 1.5.0-next.1

### Minor Changes

- 62886c5: Coded diagnostics, what `@wardic/solid`'s are built on (solid-next, a prerelease to try), each an addition:

  - `@wardic/core/unstable/Diagnostic`: a code (`WARDIC_…`), a registry entry's shape, and `report(code, message)`, through a `Reporter` service whose default logs `[CODE] message` at Warning. A binding gives its own, as `@wardic/solid` does to put a finding on Solid's diagnostics channel.
  - `Report.failure` and `Report.failureOn` take an optional code, and `Report.callbackFailed` and `callbackFailedOn` (also `@wardic/dom/Report`'s) report an app's function that throws (a callback, a mixer, an easing, a function variant, an `onUpdate`) as `[WARDIC_CALLBACK_THREW] <what threw>`, its cause and the app's `ErrorReporter`s as before.
  - dom's warnings carry codes and say how to fix them: a `transform` string dropped beside transform keys, an item remounted with the same value in one task, `dragConstraints`' container missing at a drag's start, `animateLayout`'s callback returning a promise. A blend two values can't make names both. A Feature registry's `warnOnce` takes an optional code.

## 1.5.0-next.0

### Minor Changes

- af5259e: What `@wardic/solid`'s hooks build on (solid-next, a prerelease to try), each an addition:

  - A Reorder group's `key`, so a value made again is found as the same item.
  - A drag's `listen` as a function of the press, so a drag can start from some presses alone (a grip).
  - A Subject that says it's a Variant child (`variantChild`), and a presence watch told `hold` as its child leaves and `ended` once it has gone.
  - `strictMessage`'s `under`, where a binding says where its `strict` was given.
  - `@wardic/three` takes `@wardic/solid` 3's prereleases as its peer, beside 2.2 and later.

## 1.4.4

### Patch Changes

- ea9e97d: A Batch member turned while it moves now leaves a long task's time out of its first steps, as a Ward's Retarget in the same task does (#1101). Across a Late frame the member caught up by the task's time and the Ward's new Leg didn't, so a Batch and the Wards beside it, a keyed member back mid-exit included, drew a frame or two apart until they landed. A member started from a value handed back while it moves does the same. A member set off from rest, a change that lands its keys at once (a Batch Reorder group's item in hand), and a Batch's run are as they were.
- ce51bcc: Once a ward is off its Subject, moved on or ended, the Subject is where the ward left it (#1152). A plain `animate` call after it started each key where the Subject had been before the ward, or on the page a transform's key from 0, and a call on another key drew the old values back. An `animate` running through the ward as it came off stopped where it was, and its promise never settled; a call begun before the ward mounted, which the ward took over (#1128), did the same. Now a call after the ward starts each key from the value the last ward to draw it left, and the animations that ran through it run on from where they are, landing, with their controls working as before. A `wardic.*` element or a Solid 1 ward that comes off as its exit starts under `<AnimatePresence>` ends them where they are instead, without landing, and the exit draws the element from there.
- 6b3cf63: A ward mounting on an element now keeps the transform earlier `animate` calls and wards left on it (#1153). The element's `transform` is one value the page can't read back key by key, so a ward put on an element a call had moved, or another ward had drawn, wrote its `transform` from its own keys alone: the element lost the earlier `x`, and a transform key the ward then animated started from 0. Now each transform key they left that the ward has none of is the ward's as it mounts, at rest: its transform keeps it, and a key it animates starts from it. Every other key, which the element tells as it is, the ward reads from the element as before, so a value your app changed since is kept. A ward's own `initial` still wins for its keys, and a Batch member's keys stay its Batch's.
- b0d236d: An `animate` call made on a Subject before its ward has mounted now behaves as one made after the mount: a later `animate` takes the keys it draws, and they hold (#1128). The earlier call ran on a spine of its own, which a later call through the ward's never stopped, so the earlier animation came back each frame: a Stage's `animate` in a ward's component's body, or one begun from a ward's element's `ref`, which a later call couldn't stop. A ward mounting on a Subject now takes over the animations already running on it: they run on through its spine from where they are, with the keys each still draws, their controls working as before, and a key the ward's own target names stays theirs until that target changes. One played again after the mount, sought or completed, runs through the ward's spine too.

## 1.4.3

## 1.4.2

### Patch Changes

- 32a2db8: Two numbers in a string value in different CSS units of one type blend as the browser blends them (#1086), written as a `calc()` the browser resolves: `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))` halfway, drawn as `blur(10px)`, where it switched at the first frame. Two units of different types, an angle and a length, still switch at the first frame with a warning, as does any pair of units that differ in core alone, which writes no `calc()`. An Environment writes two units together through the complex tier's new `mixUnits` option.
- a129066: A string value's numbers blend in their own units, and a colour's name blends as a colour (#1086). Two ends in different units blended as one number before: `blur(1em)` → `blur(4px)` started at `blur(1px)`, not the 16px it was. Such a pair now switches at the first frame, with a warning: give both ends in one unit. A zero takes the other end's unit, so `inset(10%)` → `inset(0px)` passes `inset(5%)`, and on the DOM so does a zero written with no unit: `inset(0)`, or Tailwind's `shadow-none` (`0 0 #0000`), animated to from a value in a CSS unit, moves on every frame, where the browser dropped the frames on the way and the value held until the end. In a shadow, a gradient or a drop-shadow, a colour's name, `red` or `transparent`, now fades into the other end's colour, where the colour switched at the first frame and the lengths blended alone. A name or a digit inside a `url()` or a quoted string stays as written. A shadow animated to one with fewer lengths, `0 0 #0000` from `0 1px 3px …`, now blends its blur and spread to 0, as the browser does, where they went at the first frame.

## 1.4.1

### Patch Changes

- e452d96: A hover watch begun with the pointer already over its target starts at the pointer's first move. Core's hover turned on only at the pointer's coming over (`pointerenter`), so a ward given an element the pointer was already on, as a page-wide pointer's ward on the document is after hydration, heard no `hoverStart` and no `hover` until the pointer left and came back. Now a move over the target with no button pressed, while the hover is off, starts it as the coming over would, at that move's point, and is its first `hover` move too. A pressed move doesn't, as it may be a captured pointer's from elsewhere, nor a finger's, nor one while a drag is active, as no coming over would. `Recognizer.hover`, `watchHover` and `watchHoverAmong` (a Batch's members) all take it, on every binding.

## 1.4.0

### Minor Changes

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

### Patch Changes

- 2d918f6: A Batch's member that starts moving in a long task, while the Batch's run goes on, takes none of the task's time (#1028), as an animation of its own has since #1026: its second frame no longer jumps by the task's length. Members already moving catch up as before, and a member taking over its Appear animation keeps the frame timeline's time. A member that takes over nothing, in a run that takes others over, now takes none of a long task's time either.
- 264139a: A moving animation allocates less each frame (#1031). A tween no longer allocates for its number each frame, and a blend's numbers are no longer allocated again each time the record that holds them is copied. `keyframesValues` makes nothing per frame: its Frame, its record and its time belong to its run, rewritten each tick, as `animateValues`' already were. At normal speed, a run driven by a Playhead no longer allocates for its tick each frame. A Subject moving one numeric key went from about 37 to 21 B per frame, and one moving through keyframes from about 133 to 21 B. A Frame belongs to its run only until the run's next step, so a sink, or a caller stepping a machine by hand, that keeps one copies it. `Machine.toStream` still emits a copy each frame.
- 22549ff: Core's `BaseValue.TRANSFORM_IDENTITY` holds core's transform keys: the translations, scales and turns about each axis (`x`, `y`, `z`, the scales, `rotateX`/`Y`/`Z`), and `pathRotation`, a path's turn (#1002). The six no scene draws, `translateX`, `translateY`, `translateZ`, `rotate`, `skewX` and `skewY`, moved to `@wardic/dom`'s table, and `@wardic/object` names them among its own transform keys, so in both `rotate` runs as it did: on a transform's spring when it gives no transition, and landed at once under reduced motion. A `@wardic/three` scene draws none of them, so a number named so there, a uniform called `rotate`, is the scene's own key: it eases as `uProgress` does and animates under reduced motion, where it sprang and snapped. `@wardic/test`'s Test Environment, whose Positional keys are core's, no longer snaps them either. An Environment of your own that reads core's table, `ReducedMotion.isTransform`, `transformsOnly`, `DefaultTransition.byKey` or `layerByKey` adds the keys it draws, as `@wardic/dom` and `@wardic/object` do.
- 4622767: `@wardic/core/unstable/FirstSteps` (#1028) gives Wardic's own packages the Frame loop's reader of its ticks, which a run uses to keep the late-frame rule for each thing it moves, as a Batch does for its members: `readerOf` reads it from the loop. A step a run takes itself after a tick, in that tick's Late window, now counts as a Late step, as the loop's own does.
- 07efbee: An animation started while others run no longer jumps by a long task's time at its first frame when it starts near the task's end (#1050). A frame a long task delayed is now told late by its gap from the frame before, however it's timestamped: one more than one and a half intervals after the frame before is late, and a new animation's first step there leaves its lateness out, taking one interval. Before, only a frame whose timestamp came well before it ran was told late, so an animation started late in the task, or between a late frame and the next, took the whole delay at once. A first step that leaves the lateness out now takes one interval, 1/30 s on 30 Hz frames, where it took 1/60 s.
- 8fdbc2f: A blend of plain numbers is faster each frame (#1036). Where a pair of numbers blends with core's number interpolator, `animateValues`, `springBlend` and `keyframesValues` now compute it in their own loop, with no blend function to call, and make no blend for it when they're built. What they draw is unchanged, value for value. A kind an app registers ahead of core's, and a Key rule, keep the pairs they take.
- b0bd998: An animation's Playback controls have `ended`, a promise that resolves however the animation ends, with `{ landed }` (#955). It's `landed: true` when it lands or at `complete()`, and `false` at `stop()`, at `cancel()`, or once a later animation takes one of its keys, where `finished` never resolves. It never rejects, so code after `await controls.ended`, a `finally` included, always runs. Each time it plays has its own: played again, sought or completed after it ended, it gives a new one. `finished` is unchanged. Its type is `WardicAnimationEnd`, exported beside `WardicPlaybackControls`, and Foldkit's `AnimationEnd` is now the same type.
- 1e43d6d: A Renderer can carry a projector (#1030): `@wardic/core/unstable/Projector`'s `attach` puts one on a Renderer's value, and `makerOf` reads it. A projector is one target's own `project`, which projects as the Renderer's does into a patch it keeps and rewrites at its next call. The Flush gate makes one for each target it registers and projects through it, so a target moving every frame is given no new patch. A Renderer without one, such as a Renderer provided in place of an Environment's own, is projected with its `project`, as before.
- 5debad9: `LiveValue.time`, `eachFrame` and `velocity` (Solid's `createTime`, `createAnimationFrame` and `createVelocity`) keep a late frame's time (#1046). Made while a long task delayed the frames, a time value fell behind the frame timeline by that frame's lateness for as long as it ran, and `createAnimationFrame`'s callback got a time and a delta short of it. They now count the frames' own time, as a Handoff's legs and a Batch's run already did. A velocity reads a change over the time it took, the time between its reads, where it could read a change made during the task several times too fast; it now requires the Clock, which any Environment with a Frame loop provides. An animation started in a long task still leaves that time out of its first step.
- 8c7f631: An animation started while others run no longer takes a 1/60 s first step on time when the frames are longer than the late-frame line, as 30 Hz frames are against a 25 ms line (#1048). A run that waited past the line for its first frame begins there, a 60 Hz frame at most. The line now allows for the frames' own interval, by what a frame is longer than a 60 Hz one, up to a 30 Hz one's. At 60 Hz or faster nothing changes. Below 30 Hz, or before the Frame loop has timed two gaps between frames, an on-time run can still take a 1/60 s first step, as before. A run whose first frame a long task held still begins at it.

## 1.3.2

### Patch Changes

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

- f18c362: A sequence's function Segment that throws no longer leaves its call stuck, and a call's `delay` that throws takes nothing (#979).

  ```ts
  const sequence = wardic.animate([
    [ball, { x: 10 }],
    [(value) => draw(value), [0, 1], { at: 0 }], // draw throws for a frame or two
  ]);
  // before: the sequence stayed "running" for good, and its callback was told nothing more
  // now: it's told each later frame's value, the sequence finishes, and "wardic.animate: a function Segment failed" is logged once
  ```

  - **A function Segment's callback that throws** is logged once until it returns, and is still told each later frame's value: its sequence lands as its stops do. One that throws at its last frame isn't told that value again.
  - **On `cancel()`,** a callback that throws as it's told its first stop is logged, and the rest of the call is still cancelled: nothing comes out of `cancel()`.
  - **A `delay(i, n)` that throws** for a later Subject, or for a Batch's member, is an error at the call that takes nothing, as a key a Subject can't take is, and its scope isn't left waiting on it. Before, the earlier Subjects had already taken their keys from the animations running them.

- 739dc8d: `RetargetLegs.givesVelocity` (unstable) is exported: whether a transition gives a key a velocity of its own, which kicks the key though it's already at its target (#1018). The spine reads it as before, and an Environment's own mount animations can now read the same.
- e91fd97: A key only an element's `initial` sets now stays where `initial` put it through its mount, as Motion keeps it (#1022). Before, the spine's first Retarget wrote only the keys it moves and the ones already at their targets, so such a key jumped to its Own value once the element's starting values gave way to its own. A later target that sets the key, then leaves it, returns it to `initial`'s value, as before.
- 0306b6e: `AppearHandoff.MountAnimation` (unstable) gains `held`: the keys a mount animation leaves where they are, already at their targets, at their values, which its Environment may draw together with the moving keys (#1004). The spine gives its own to its development check.
- 42b8294: A drag or pan whose point mapping throws at its release now ends there (#1000). That's `DragOptions`' and `PanOptions`' `mapPoint`, which a binding's `transformPagePoint` gives. Before, the gesture stayed active, holding its claim, until the next press on its target: no hover started meanwhile, and the gesture told no `end`.

  - **It ends as a cancelled pointer's does:** at its last point, with its moves' velocity. The throw is reported once, as before.
  - **`mapPoint` maps a gesture's own points only:** its press's, its moves' and its release's. A cancel and a move with no button pressed are no longer mapped, so a mapping that throws there can't keep a gesture going.
  - **A press whose mapping throws** still starts nothing, and now ends a gesture of its pointer's that a lost release had left open.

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

- 555511b: A moving animation allocates far less each frame (#895). On the Imperative track, a Subject moving one numeric key went from about 354 to 37 B per frame. A tween's Frame, and `animateValues`' and `springBlend`'s Frame and record, belong to their run, rewritten in place each tick, as `springValues`' already were. The per-frame path's other records are gone too. `Machine.toStream` still emits a copy each frame. A sink, or a caller stepping a machine by hand, that keeps a Frame copies it: a Frame belongs to its run only until the run's next step.
- 02f3789: A function Segment takes a value with no options (#975), as its docs said and as Motion's motion value Segments take one.

  ```ts
  animate([[(v: number) => draw(v), 5]]);
  // before: the 5 was dropped, and the callback was told 0 to 1
  // now: 0 to 5, on the default transition
  animate([[(v: number) => draw(v), [0, 1, 0]]]);
  // before: TypeError: self.startsWith is not a function
  // now: through its stops
  ```

  - **Value or options:** a two-part function Segment's second part is its value when it's a number, a string or a list of stops, and its options otherwise, as before.
  - **Types:** `[callback, value, options?]`, a number's or a string's, with its options optional.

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

- 07cd34e: A Live value whose transform throws no longer freezes (#979). Before, a `createTransform` function or `mixer` that threw over a `createFollowValue`, `createSpring`, `createVelocity` or `createTime` value ended that value's run for good, with nothing logged, and every other consumer of it stopped too.

  ```tsx
  const followed = createFollowValue(target, { type: "tween", duration: 0.3 });
  const label = createTransform(followed, (x) => formatter.format(x)); // a formatter that throws for some values
  // before: the follow stopped where it was, for good, and nothing said why
  // now: the follow lands; `label` keeps the last value it gave, and "wardic.transform: its function failed" is logged once until it returns
  ```

  - **A transform's function or `mixer` that throws** keeps the value it gave last, logged once until it returns, on both bindings and in core's `LiveValue.transform`. One that throws for its first value still throws, to whatever reads it first.
  - **On Solid 1,** the rest of the update it ran in goes on: before, Solid dropped it, and what read the transform stopped following it.
  - **A Live value's run** (a follow or spring, a velocity, time) goes on past an Atom over it that throws, and past a source that throws as it's read: a spring steers toward its source's last read, and a velocity reads as still. Each is logged once until it's clean.
  - **The Frame loop:** a hook at the end of a tick that throws no longer ends every run on the loop. A velocity over a failing source did.
  - **A ward's `read(key)`:** an Atom over it that throws no longer ends the ward's own animation.
  - **A ward's `atom(key)`:** an Atom over it that can't take `undefined`, held past the ward's owner, no longer throws out of that owner's disposal. Its throw is logged once, `wardic.gate: an output failed`, and every output still ends. Before, it came out of the app's own update, and on Solid 1 the cleanups left in that disposal were skipped.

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

- 2a4ea78: A call refused at the call takes nothing (#973). Before, a key a Subject can't take was refused only after the keys before it were taken. That's a later key of the same Subject, or any key of a list's or a sequence's later Subject. The animations drawing those keys ended where they were, never landing, and the new call never ran.

  ```ts
  const ball = { x: 0 };
  const pinned: { readonly x: number } = Object.freeze({ x: 0 });
  const rolling = wardic.animate(ball, { x: 10 });
  wardic.animate([ball, pinned], { x: 1 }); // throws: the object's "x" can't be written …
  // before: ball stopped where it was, and `rolling` read "idle", never resolving
  // now: ball rolls on to 10, and `rolling` lands
  ```

  - **Every Environment, through core:** each Subject's keys, its target's and its Transition end's, are read before any is taken. A ward's mesh on a Stage keeps its own animation too.
  - **Unchanged:** the error, at the call and naming the key; Batches, which take nothing until they play; the DOM, whose reads never throw.

- feda717: `animate` refuses a Transition end's key the Subject lacks or can't write at the call, naming it, as it refuses a key the target animates (#970). Before, it failed only when the call landed. The end's later keys weren't set, `await` never resolved, and `state` stayed `"running"`.

  ```ts
  const sprite: { x: number; y?: number; z: number } = { x: 0, z: 0 };
  wardic.animate(sprite, { x: 1, transitionEnd: { y: 2, z: 3 } });
  // before: at the landing, "wardic.gate: an afterFlush call failed", and the call never finished
  // now, at the call: wardic.animate: the object has no "y" to animate. …
  ```

  - **Where:** every `animate` call of a Subject, in each Environment: `@wardic/object`'s, `@wardic/three`'s (a mesh's `id`, a frozen uniform) and the DOM's, whose own value for the key is read at the call, as a ward's is. A ward's Transition end was refused as its leg starts already. A Segment takes no Transition end.
  - **A key that can't be set by the landing:** one made read-only or deleted after the call. It's reported at each landing, `wardic.animate: a Transition end's "y" couldn't be set, the rest of it set and the animation landed`, with the Environment's error as its cause. The rest of the end is set, and the call lands: `await` resolves and `state` reads `"finished"`.

- bbfc1ad: A dynamic variant (a function in `variants`) that throws is now its element's alone, and reported (#979). Before, the throw came out of the app's update. On Solid 1 that froze every element changed in it; Solid 2 halted; and Foldkit crashed the app if it threw at setup, and kept every leaver on the page if it threw in an exit.

  - At a change (`animate`, a `while*` gesture, an inherited name), the element keeps the target it had until the variant resolves again. It's logged once as `wardic.ward: a variant failed`, annotated with the variant's name, until then. One that throws only as its element orchestrates its Variant children (it's resolved there with no values) is logged the same way, and the children animate without that variant's orchestration.
  - In an `exit`, alone or in a list, the element leaves at once, without its exit, and the others leaving beside it exit. It's logged each time as `wardic.presence: an exit variant failed`.
  - At setup, the element starts without that variant's values, and it's logged once, not again at its first change. On a server those values are left out of the markup, and it's logged there.

- 8fec000: A velocity over a value that moves on its own, a `follow`, a `spring` or another velocity, now reads its speed (#991). Before, it read 0 on every frame its source moved, while one over a value an app sets read the right speed.

  ```ts
  const followed =
    yield *
    LiveValue.follow(source, { type: "tween", duration: 0.5, ease: "linear" });
  const speed = yield * LiveValue.velocity(followed);
  registry.set(source, 100);
  // before: speed 0, 0, 0, …
  // now: 200 a second each frame it moves, then 0 once it rests
  ```

  - **The same for every binding's velocity:** Solid's `createVelocity` over `createFollowValue` or `createSpring`, and a velocity of a velocity (acceleration), which read 0 too.

## 1.3.1

### Patch Changes

- 1f9f004: `animate(subject, target, options)` now honours its target's own `transition` and `transitionEnd` (#896), on every Environment: the DOM's elements, plain objects, and three's scenes.

  - **The target's `transition`** runs, with the options' fields laid over it: `animate(el, { x: 100, transition: { duration: 1 } }, { delay: 0.2 })` runs a 1 s tween after 0.2 s. Motion's `animate` reads the options alone.
  - **Its `transitionEnd`** is set on each subject once that subject lands, so `await animate(o, { v: 1, transitionEnd: { v: 5 } })` sees 5, as `onComplete` does. A subject stopped, cancelled or taken over before it lands never sets it; `complete()` does. A cancel, a seek before its end or a replay after it's set puts it back, unless a later animation has set the key since, and the next landing sets it again.

- 8ac36ae: A transition's entry under one of an object's or a scene's own keys now types (#952). It always ran; TypeScript rejected it, so typed code fell back to `default`, a variable or a cast.

  ```ts
  wardic.animate(
    { a: 0, b: 0 },
    { a: 1, b: 1 },
    { duration: 1, a: { duration: 0.1 } }
  );
  three.animate(mesh, {
    x: 2,
    color: "#00f",
    transition: { duration: 1, color: { duration: 0.2 } },
  });
  ```

  - **`@wardic/object`:** `animate`'s options and a target's own `transition` take an entry under any of the Subject's keys, and a Batch call's under its keys.
  - **`@wardic/three`:** the same for a scene's Subject, a uniforms object and a Batch, under a colour (`color`) or any of its channels (`colorR`).
  - **A colour's entry now runs a target written by its channels:** `animate(mesh, { colorR: 0.5 }, { color: { duration: 0.2 } })` ran `colorR` on the transition's own fields, and now runs it on the entry. A channel's own entry runs it in place of its colour's, so `{ color: a, colorR: b }` runs red on `b`, green and blue on `a`, where the colour's took all three. A ward's transition already gave a colour's entry to a target written by channels; the channel's own entry now wins there too.
  - **What no longer types:** an entry under a key the Subject hasn't, or under `layout`, which objects and scenes have no animations for. A key named like a transition field (`duration`, `type`) takes no entry, since that name is the field's.
  - **`@wardic/core`**'s unstable `Config` and `Imperative` modules add `WardicTransitionFor<K>` and `WardicAnimateOptionsFor<K>`, for an Environment whose keys are its Subject's. `@wardic/dom` keeps `WardicTransition` and `WardicAnimateOptions`.

- fe12e9c: An animation a later one takes a key from mid-flight now ends without landing (#951), on every Environment, Batch calls and sequences included. A key taken after it landed, or one that snaps (`skipAnimations`, reduced motion), doesn't count, as in Motion.

  - **As in Motion,** its promise never resolves and its `onComplete` never comes.
  - **Once the keys it still draws have landed,** or at once when none are left, its `state` reads `"idle"`, as after a `stop()`. A scope's `settled()` stops waiting on it, `scope.animations` drops it, and a Foldkit `Wardic.animate` Command succeeds with `{ landed: false }`. Before, it landed with its other keys, or, with every key taken, stayed `"running"` for good.
  - **A seek, `complete()` or replay before its end** takes its keys back from whatever draws them, where it left the later animation drawing them too.
  - **An element's own target carrying an animation's leg on** (its new target the leg's) ends that animation without landing, where it stayed `"running"` for good.

## 1.3.0

### Minor Changes

- 56195ee: Core gives every Environment what the DOM's `animate` was built on (#882):

  - **`DefaultTransition.byKey`, `KEYFRAMES_TWEEN` and `layerByKey`:** Motion's Default transition by a key's name. Transforms get a spring, a scale gets a critical spring, and any other key gets a 0.3 s ease. It was `@wardic/dom`'s, and `DomDefaultTransition` is now these same objects.
  - **`@wardic/core/unstable/Imperative`:** the Imperative animation track (`animate`, its Playback controls and sequences), with ports for an Environment's Subjects and Batches. `@wardic/dom/unstable/Imperative` fills them for elements and keeps every export it had.
  - **`@wardic/core/unstable/FrameEffects`:** an ordered list of app code an Environment runs at the end of each frame, after Wardic's writes.

  The DOM's animations, sequences and Batches behave as they did.

- 7c2c37e: Two additions for scenes, from #883:

  - **`UnitScale`:** how many of Motion's units a key counts as, so a spring's rest thresholds fit the distances it moves. It's an Environment's rule by key and distance, 1 for every key by default. A scene in metres gives `UnitScale.layer(100)` for its `x`, `y` and `z`, so a long move's spring rests within millimetres instead of snapping short. `UnitScale.relative` rests a key by its share of the distance, as a blended key's progress does, and `UnitScale.layerWith` gives a rule of an Environment's own. `Machine.springValues` and `Batch.make` take a `unitScale` rule.
  - **`scaleZ`:** core's third scale. It's a transform key, positional under reduced motion, and on a scale's spring by default. The DOM draws it as `scaleZ()`.

### Patch Changes

- e024ef6: A key a tween, keyframes or a spring's string keys move carries the speed it moved at into what takes it over, even right after a tick delivered late (#865). Its velocity was its last step over the time between its last two ticks as they were delivered, so a tick that ran late behind other work in its frame lowered it: by about half after a 16 ms delay, and a spring taking the key over started slower than the key had moved. It's over the time the step covered now, as Motion's is. For it, a `FrameLoop.Sink` is handed `dt`: the time its run was just stepped over, in seconds.
- 94f0bfa: `createBatch`'s `animate` calls run on core's new `@wardic/core/unstable/BatchCalls` (#882): an Environment's Batch, `@wardic/object`'s too, now takes its targets, transitions, stagger and sequence Segments by the same rules. Every Batch behaves as it did.
- b78dded: `createFrameEffect(compute, apply)` (#884): your own code in Wardic's frame, after its writes and before paint. The compute reads Live values and signals, tracked; the apply runs in the frame that moved what the compute read, given its value, and what it returns runs before the next apply and when its owner is disposed. Frame effects run in the order they were made. Solid's own `createEffect` runs after the frame is painted, so a write there shows a frame late. Solid 2 only.

  Core's `@wardic/core/unstable/FrameEffects` gains `onFrameLoop`: an Environment's Frame effects on core's Frame loop, run at the end of each tick after the Flush gate's flush, and on a Refresh frame of their own when nothing animates.

## 1.2.0

## 1.1.4

## 1.1.3

### Patch Changes

- 8169171: `AnimationControls.controlsOf(animate)` reads an element's `animate` as Animation controls, or none: the one read each binding makes at an element's mount (#798).
- fcb08e3: The Frame loop takes a binding's hint (`FrameLoop`'s `hint(frameTime)`, ADR-0071 decision 32): a binding whose code runs inside a Refresh frame after the frame's tick, rendering in a frame callback of its own, says so, and the runs it then adds take their first step in that frame instead of the next. For it, the Clock exposes the last tick's Refresh frame time (`frameAt`), on every Clock the packages ship.

## 1.1.2

### Patch Changes

- 107c9ee: Solid's own modules import core and dom from their homes (#777), with no change an app or a Solid binding author sees. The one-line re-exports the lift (#672) left at `@wardic/solid`'s old paths are gone, and both entries export the same names and types; core's and dom's comments that named them name their readers now.

## 1.1.1

### Patch Changes

- 64c2b56: The lift's fifth move (#672): the Batch, `animate` and presence move out of `@wardic/solid` into `@wardic/dom`, with no change an app or a Solid binding author sees. dom gains `unstable/BatchMembers`, `unstable/MemberHold`, `unstable/Imperative`, `unstable/PresenceController` (with the DOM's presence types), `unstable/ElementSetup`, `unstable/DragDefaults`, `unstable/AppearAnimations` and `unstable/ServerInterpolators`. Core's `unstable/WardicServices` Runner gains `runSyncExit`, which a `ManagedRuntime` already has. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- ffefbe3: The lift's sixth and last move (#672): the Features move out of `@wardic/solid` into `@wardic/dom`, with no change an app or a Solid binding author sees. dom gains `unstable/Feature`, `unstable/GestureFeatures`, `unstable/Press`, `unstable/OwnerScope`, `unstable/Instant`, `unstable/DragTrack`, `unstable/DragTransition`, `unstable/LayoutMember`, `unstable/LayoutGroup` and the Features' folder, `unstable/features/<Name>`. A Feature registry runs on core's Runner. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- 9aa3e4b: The first of the lift's six moves (#672): code a second binding needs moves out of `@wardic/solid` into public `unstable/` modules of core and dom, with no change an app or a Solid binding author sees. Core gains `unstable/Report`, `unstable/Stops`, `unstable/WardicServices` (the services an Environment gives, and the Runner), `unstable/Reactivity` and `unstable/Config`; dom gains `unstable/WardConfig`, `unstable/GestureInfo`, `unstable/DragControls` and `unstable/DragConstraints`. `unstable/` modules are for Wardic's own packages: public, with no semver promise. `@wardic/dom` now depends on `csstype`, whose types its config types are built on.
- 3d1baf2: The lift's third move (#672): the spine's leaves move out of `@wardic/solid`, with no change an app or a Solid binding author sees. Core gains `unstable/PresenceRecord`, `unstable/VariantTarget`, `unstable/WardicConfigValue`, `unstable/FrameTime`, `unstable/RetargetLegs` and `unstable/Subject`; dom gains `unstable/LiveStyle`, the Live values routed through an element's `style`. `unstable/` modules are for Wardic's own packages: public, with no semver promise.
- 3d10386: The lift's second move (#672): Wardic's spine reads a Subject's own values, Measured pairs and Variable values through three new, optional Environment members, `@wardic/core/unstable/OwnValues`, `MeasuredPairs` and `VariableValues`, instead of reading the DOM itself. `DomLive` gives none: a DOM binding falls back to the DOM's (`@wardic/dom/unstable/DomValues`), so an app on `DomLive` sees no change, and an app with no Wardic element ships none of them. `@wardic/test`'s `TestLive` gives headless ones: under it the spine no longer reads the DOM, so a value keeps its own type with no units read, and no pair is measured nor `var()` resolved.
- 7b6a1a1: The lift's fourth move (#672): the spine and what it imports move out of `@wardic/solid`, with one type a binding author may see: `WardicVariantContextValue.appearGroup`, the server's Appear group a Variant child joins, is `unknown` (no export names its type). Core gains `unstable/Spine`, `unstable/FlushGate` (the gate, dom's Tier 2 `FlushGate` building it with the DOM's edges), `unstable/Timelines`, `unstable/VariantTree`, `unstable/AnimationControls` and `unstable/AppearHandoff`. dom's `unstable/LiveStyle` decides an element's will-change from the legs a Retarget starts (`started`). `unstable/` modules are for Wardic's own packages: public, with no semver promise.

## 1.1.0

### Minor Changes

- f0a53ea: `LiveValue.derivesAs(atom, source)` describes an Atom a binding keeps and sets from `source` as deriving from a container's scroll as `source` does, so a Timeline value finds it, and a `transform` made over it before then derives through it too. `scrollDerivationOf` now reads a value's derivation when it's asked for: a `transform` made before its source was described, or a source pointed somewhere new, is described as its source is now.
- ff7e153: `LiveValue.scrollDerivationOf(atom)` describes how a Live value derives from a container's scroll: the scroll's options, whether it reads how far the container is scrolled or its progress, on which axis, and each `transform` it went through, with its ranges as given. `scroll`'s four values carry one, and so does each `transform` over them; a `spring` or a `velocity` of one doesn't. An Environment reads it to run the value on a native scroll timeline, a Timeline value, where it can.
- 6f8df81: Wardic's spans are now an app's to give: merge `WardicSpans`, from `@wardic/dom`, beside `DomLive` with a tracer installed (the devtools', an OpenTelemetry exporter's) to see each animation, burst of frames, gesture, layout pass and exit in its span. Without it, Wardic opens no spans, and an app ships none of Effect's span code: every app is about 1.8 KB gzipped smaller. With a tracer installed and no `WardicSpans`, each `WardicProvider` warns once in development. Core adds the `Spans` module: `Spans.layer`, which `WardicSpans` is; `Spans.withSpan`, for a binding's own spans; and `Spans.missing`, whether a tracer reads spans nothing gives.

### Patch Changes

- fc5918f: A Batch's step writes only the members it moves, and those whose values a change outside a step set (one entering, a new Subject, a start from a given value, a play, seek, stop or cancel). A member waiting out a stagger's delay, or held by a paused Playhead, is no longer written each frame: on the DOM, a frame of 1,000 staggered members costs about a third less, and a paused one about three quarters less.
- af4239d: An internal `Machine.nextFrame`, for the bindings: it succeeds at the Frame loop's next tick, once. `@wardic/solid` writes a Batch Reorder group's own size with it.
- 647dc1d: The Frame loop and the DOM's services hold their fibers themselves: a Slim element's app, and an app with only the hover, press, focus or in-view gestures, ships none of Effect's `FiberHandle` and `FiberSet`, 0.7 KB gzipped smaller on Solid 1 and 0.8 on Solid 2. An app whose layout, drag or Live values (a follow value, `createVelocity`, `createTime`, `createAnimationFrame`) use them still ships them.
- e0bec2c: An app ships less code it never calls. A bundler kept a few of Wardic's module-level helpers and Layers in every app, whether it used them or not, among them `Renderer.applyTo`, `DefaultTransition.layerOneSpring` and `FlushGate.layerInert`; they're now marked so it drops them. A Slim element's app is 0.3 KB gzipped smaller on Solid 1 and 0.4 on Solid 2, and every app is a little smaller.

## 1.0.1

### Patch Changes

- 6d7a15d: A single-axis Reorder group's Crossover keeps up with the dragged item: a drag sample that carries it past several items' centres, as Auto-scroll past a scroller's edge does, moves it past them all. Held past the edge, then brought back and let go, an item lands where it's let go, not back where the order had trailed it.

## 1.0.0

### Major Changes

- 7dce957: The Frame loop records its metrics (`wardic_frameloop_animations`, `_settled`, `_failed` and `_tick_ms`) only when an app gives them: merge `FrameLoopMetrics`, from `@wardic/dom` (core's `FrameLoop.layerMetrics`), beside `DomLive`, as the observability guide's sample does. Without it, the loop builds and updates none, and an app ships about 1 KB gzipped less. Spans are unchanged: they open when a tracer is installed.
- 21c6d2a: `Probe.pageVisible` is `Probe.visible`, and `@wardic/test`'s probe option `pageVisible` is `visible`: "page" is the web's word, and an Environment that isn't a browser has a view that's shown or hidden. `IntersectionOptions.margin` is `unknown`, the Environment's own syntax, as `ScrollOptions.offset` is: `@wardic/dom` still takes a `rootMargin` string. `prefersReducedMotion` keeps its name. The bindings' APIs don't change.
- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.
- 6cea6fa: `SharedSource.byTarget` and `SharedSource.make` take no options: `idleTimeToLive`, which nothing passed, is gone, with the `Options` type. A shared source, `Clock.ticks` and the DOM's scroll containers fan out on Wardic's own count, `SharedSource.counted` (new, for an Environment's own per-target resources), in place of Effect's `PubSub`, `RcMap` and `RcRef`, which every app shipped: about 4 KB gzipped less. Their Streams, their sharing and how they end are unchanged.
- 19c093a: Wardic 1.0: the engine, free of any framework or platform. Springs, tweens, keyframes and inertia, variants and their orchestration, the recognizers behind gestures, the projection geometry behind layout animations, and the services an Environment provides, each `@wardic/core/<Module>`. Effect-typed: it moves to a new Effect major only in a Wardic major.

### Minor Changes

- 6c32276: `createAnimate`'s `animate` takes a Batch, or one member's handle, and returns the same Playback controls an element's call returns: `await` it, pause it, seek its `time`, change its `speed`, `complete`, `cancel` or `stop` it. Each key takes a number for every member, two stops (its first and its target), or a function of the member's index and the Batch's count that gives one or two, so `animate(grid, { x: (i) => colX(i) }, { delay: stagger(0.002) })` moves a thousand members as one call. A later change of a member's key takes it, as a Wardic element's does: that member goes the later change's way, and the call it left doesn't finish. Core's Batch gains `animate`, `play`, `stop`, `cancel` and `durationOf`: a change driven by a Playhead, which lands frame for frame as the change would, backwards too.
- cbf7e3d: A Batch's change can start its members partway: `Batch.retarget`'s `startAt` gives how far each member's change has run, read at its first step, which draws it there at the speed it has there (a spring by its closed form, a tween by its curve), as an Appear animation taken over has it. A step of 0 s no longer lands every spring of a member whose keys run transitions of their own on its target.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 3aa118d: `Batch.draw` writes every member where it is now, with no step, and flushes the writer: a change that starts its members from their targets is drawn at once, before the page paints. And `Batch.enter` starts each key's origin at its start, so a member moved on a tween no longer draws its other keys from 0 (or from a reused slot's last): a keyed `createBatch` whose members moved while one left under `<AnimatePresence>` drew the leaver's position and the others' `opacity` from 0.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 78d2073: A keyed `createBatch`'s members exit under `<AnimatePresence>`: `exit: { opacity: 0, transition: { duration: 0.2, delay: stagger(0.03) } }`, or `(item, i, custom) => values`, each leaving element kept on the page until its own exit lands, the members leaving together staggered by their rank among them. An item back while it exits takes its member over where it was, at its speed, its old element gone at once, and `initial={false}` starts the presence's first members at their targets. Core's Batch gains `onMemberLanded`, a driven change's landing member by member; a presence hook's `release(false)` lets its child go at once, uncompleted.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- ea365ae: A Batch can be a sequence's Segment: `animate([[grid, { y: (i) => [rowY(i) - 40, rowY(i)] }, { delay: stagger(0.01) }], [grid, { x: (i) => colX(order[i]) }, { at: "+0.2" }]])` moves each member through its own stops in the Batch, under the sequence's controls with its other Segments. A key takes a number, `null`, stops, or a function of the member's index and the Batch's count; a Segment's `stagger()` counts its members. A member's element in a Segment of elements moves its Batch keys in the Batch and the rest as any element's. Core's Batch gains `keyframes`, a driven change whose keys each run their own stops as `Machine.keyframes` runs them, and a Sequence's value can be a function of each subject's index and count. A driven change played from partway through now lands its first step there, as a driven machine does, and a tween's or a spring set by its duration's `durationOf` counts the frames its steps take. A driven change played back to its start rests there: a later change of another key no longer moves it.
- 81af468: A new `Batch` module animates many subjects on the same keys as one run on the Frame loop, for a list, a grid or a chart's points that move together. Each member's values, velocities and targets are kept by index, so a new target turns every member toward it at the speed it already has, and a change costs an array write per member rather than an animation each. A Batch runs springs and tweens, one transition for all or one per key, with a delay that staggers the members a change moves. Members enter and leave as the collection changes, and an Environment's writer draws each one as it moves. It's for binding and Environment authors: the bindings' `createBatch` comes next.
- 18cd165: `DragRecognizer.watchDragAmong(memberOf, options, handlers)` watches drags among many members from one feed over them, as `Recognizer.watchHoverAmong` and `watchPressAmong` watch hovers and presses: a member's press starts a drag of that member alone, with `watchDrag`'s threshold, claim, samples and velocity, and no member listens until it's pressed. A member's watch ends with its gesture, at its own end, so a real pointer's release, which the browser tells the feed over the members first, still ends it.
- 3aa118d: `Recognizer.watchPress`'s and `watchPressAmong`'s `keys` option takes a function too, read at each key's down: a target whose Enter and Space are someone else's only some of the time presses from its next key once the function says so. A key's up always ends the press its down started.

### Patch Changes

- 18d6656: A layout change that Wardic sees after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its old place for one frame. That covers content that grows (seen by Wardic's own ResizeObserver), an effect that runs as Wardic writes a frame, and a change made when a layout animation ends. Its first painted step is the same one a click makes. Wardic can't tell when your own ResizeObserver callback or a later `requestAnimationFrame` callback runs, so a change made there still starts moving at the next frame.
- 3228bd5: A Batch's 0 s tween lands as its delay ends, at that very time, not a step after: a skipped change, and reduced motion's Snap, are at their targets from their first frame.
- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.
- 4acfef6: An animation that starts after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its starting value for one frame. That covers an animation an `onAnimationComplete` callback starts, a `when: "beforeChildren"` variant's children, the child that enters after `<AnimatePresence mode="wait">`'s exit, and, on Solid 2, what an effect starts when it reacts to an animation landing. A layout change Solid 2 makes in those effects moves in that frame too. An animation started from a later `requestAnimationFrame` callback, or after an `await`, still starts moving at the next frame.
- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.
- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.
- 2de6a9a: A Reorder group with no `axis` finds its axis from its items' boxes in linear time. It used to make every pair of boxes first, so a long list stalled at each crossover of a drag: with 5,000 items, for up to 1.8 s. The axis it finds is the same as before, as Motion's: `"y"` for a column, `"x"` for a row, `"xy"` for a grid that wraps.
- 922e993: An element's spring animation stops copying its velocities every frame, and reads them only when a new animation, a handoff or an exit needs them. On 1,000 elements springing at once, a frame allocates about a third fewer bytes. `Machine.springValues` gives its Frame's keys by index too (`keys`, `positions`, `velocities`, typed `Frame.SpringValues`), and takes `records: "value"` to skip writing its velocity record. `Machine.toStream` emits a `springValues` Frame's records alone.

## 1.0.0-rc.11

### Patch Changes

- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.

## 1.0.0-rc.10

### Minor Changes

- 6c32276: `createAnimate`'s `animate` takes a Batch, or one member's handle, and returns the same Playback controls an element's call returns: `await` it, pause it, seek its `time`, change its `speed`, `complete`, `cancel` or `stop` it. Each key takes a number for every member, two stops (its first and its target), or a function of the member's index and the Batch's count that gives one or two, so `animate(grid, { x: (i) => colX(i) }, { delay: stagger(0.002) })` moves a thousand members as one call. A later change of a member's key takes it, as a Wardic element's does: that member goes the later change's way, and the call it left doesn't finish. Core's Batch gains `animate`, `play`, `stop`, `cancel` and `durationOf`: a change driven by a Playhead, which lands frame for frame as the change would, backwards too.
- cbf7e3d: A Batch's change can start its members partway: `Batch.retarget`'s `startAt` gives how far each member's change has run, read at its first step, which draws it there at the speed it has there (a spring by its closed form, a tween by its curve), as an Appear animation taken over has it. A step of 0 s no longer lands every spring of a member whose keys run transitions of their own on its target.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 3aa118d: `Batch.draw` writes every member where it is now, with no step, and flushes the writer: a change that starts its members from their targets is drawn at once, before the page paints. And `Batch.enter` starts each key's origin at its start, so a member moved on a tween no longer draws its other keys from 0 (or from a reused slot's last): a keyed `createBatch` whose members moved while one left under `<AnimatePresence>` drew the leaver's position and the others' `opacity` from 0.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 78d2073: A keyed `createBatch`'s members exit under `<AnimatePresence>`: `exit: { opacity: 0, transition: { duration: 0.2, delay: stagger(0.03) } }`, or `(item, i, custom) => values`, each leaving element kept on the page until its own exit lands, the members leaving together staggered by their rank among them. An item back while it exits takes its member over where it was, at its speed, its old element gone at once, and `initial={false}` starts the presence's first members at their targets. Core's Batch gains `onMemberLanded`, a driven change's landing member by member; a presence hook's `release(false)` lets its child go at once, uncompleted.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- ea365ae: A Batch can be a sequence's Segment: `animate([[grid, { y: (i) => [rowY(i) - 40, rowY(i)] }, { delay: stagger(0.01) }], [grid, { x: (i) => colX(order[i]) }, { at: "+0.2" }]])` moves each member through its own stops in the Batch, under the sequence's controls with its other Segments. A key takes a number, `null`, stops, or a function of the member's index and the Batch's count; a Segment's `stagger()` counts its members. A member's element in a Segment of elements moves its Batch keys in the Batch and the rest as any element's. Core's Batch gains `keyframes`, a driven change whose keys each run their own stops as `Machine.keyframes` runs them, and a Sequence's value can be a function of each subject's index and count. A driven change played from partway through now lands its first step there, as a driven machine does, and a tween's or a spring set by its duration's `durationOf` counts the frames its steps take. A driven change played back to its start rests there: a later change of another key no longer moves it.
- 81af468: A new `Batch` module animates many subjects on the same keys as one run on the Frame loop, for a list, a grid or a chart's points that move together. Each member's values, velocities and targets are kept by index, so a new target turns every member toward it at the speed it already has, and a change costs an array write per member rather than an animation each. A Batch runs springs and tweens, one transition for all or one per key, with a delay that staggers the members a change moves. Members enter and leave as the collection changes, and an Environment's writer draws each one as it moves. It's for binding and Environment authors: the bindings' `createBatch` comes next.
- 18cd165: `DragRecognizer.watchDragAmong(memberOf, options, handlers)` watches drags among many members from one feed over them, as `Recognizer.watchHoverAmong` and `watchPressAmong` watch hovers and presses: a member's press starts a drag of that member alone, with `watchDrag`'s threshold, claim, samples and velocity, and no member listens until it's pressed. A member's watch ends with its gesture, at its own end, so a real pointer's release, which the browser tells the feed over the members first, still ends it.
- 3aa118d: `Recognizer.watchPress`'s and `watchPressAmong`'s `keys` option takes a function too, read at each key's down: a target whose Enter and Space are someone else's only some of the time presses from its next key once the function says so. A key's up always ends the press its down started.

### Patch Changes

- 3228bd5: A Batch's 0 s tween lands as its delay ends, at that very time, not a step after: a skipped change, and reduced motion's Snap, are at their targets from their first frame.
- 2de6a9a: A Reorder group with no `axis` finds its axis from its items' boxes in linear time. It used to make every pair of boxes first, so a long list stalled at each crossover of a drag: with 5,000 items, for up to 1.8 s. The axis it finds is the same as before, as Motion's: `"y"` for a column, `"x"` for a row, `"xy"` for a grid that wraps.

## 1.0.0-rc.9

### Patch Changes

- 18d6656: A layout change that Wardic sees after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its old place for one frame. That covers content that grows (seen by Wardic's own ResizeObserver), an effect that runs as Wardic writes a frame, and a change made when a layout animation ends. Its first painted step is the same one a click makes. Wardic can't tell when your own ResizeObserver callback or a later `requestAnimationFrame` callback runs, so a change made there still starts moving at the next frame.
- 4acfef6: An animation that starts after a frame's animation tick, but before that frame paints, now moves in that frame instead of holding its starting value for one frame. That covers an animation an `onAnimationComplete` callback starts, a `when: "beforeChildren"` variant's children, the child that enters after `<AnimatePresence mode="wait">`'s exit, and, on Solid 2, what an effect starts when it reacts to an animation landing. A layout change Solid 2 makes in those effects moves in that frame too. An animation started from a later `requestAnimationFrame` callback, or after an `await`, still starts moving at the next frame.
- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.

## 1.0.0-rc.8

### Patch Changes

- 922e993: An element's spring animation stops copying its velocities every frame, and reads them only when a new animation, a handoff or an exit needs them. On 1,000 elements springing at once, a frame allocates about a third fewer bytes. `Machine.springValues` gives its Frame's keys by index too (`keys`, `positions`, `velocities`, typed `Frame.SpringValues`), and takes `records: "value"` to skip writing its velocity record. `Machine.toStream` emits a `springValues` Frame's records alone.

## 1.0.0-rc.7

## 1.0.0-rc.6

### Patch Changes

- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.

## 1.0.0-rc.5

### Major Changes

- 7dce957: The Frame loop records its metrics (`wardic_frameloop_animations`, `_settled`, `_failed` and `_tick_ms`) only when an app gives them: merge `FrameLoopMetrics`, from `@wardic/dom` (core's `FrameLoop.layerMetrics`), beside `DomLive`, as the observability guide's sample does. Without it, the loop builds and updates none, and an app ships about 1 KB gzipped less. Spans are unchanged: they open when a tracer is installed.
- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.
- 6cea6fa: `SharedSource.byTarget` and `SharedSource.make` take no options: `idleTimeToLive`, which nothing passed, is gone, with the `Options` type. A shared source, `Clock.ticks` and the DOM's scroll containers fan out on Wardic's own count, `SharedSource.counted` (new, for an Environment's own per-target resources), in place of Effect's `PubSub`, `RcMap` and `RcRef`, which every app shipped: about 4 KB gzipped less. Their Streams, their sharing and how they end are unchanged.

## 1.0.0-rc.4

## 1.0.0-rc.3

### Major Changes

- 21c6d2a: `Probe.pageVisible` is `Probe.visible`, and `@wardic/test`'s probe option `pageVisible` is `visible`: "page" is the web's word, and an Environment that isn't a browser has a view that's shown or hidden. `IntersectionOptions.margin` is `unknown`, the Environment's own syntax, as `ScrollOptions.offset` is: `@wardic/dom` still takes a `rootMargin` string. `prefersReducedMotion` keeps its name. The bindings' APIs don't change.

## 1.0.0-rc.2

## 1.0.0-rc.1

### Major Changes

- 19c093a: Wardic 1.0: the engine, free of any framework or platform. Springs, tweens, keyframes and inertia, variants and their orchestration, the recognizers behind gestures, the projection geometry behind layout animations, and the services an Environment provides, each `@wardic/core/<Module>`. Effect-typed: it moves to a new Effect major only in a Wardic major.
