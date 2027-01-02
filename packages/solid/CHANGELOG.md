# @wardic/solid

## 3.0.0-next.10

### Patch Changes

- cfd37d9: A reorder of a `createWards` list no longer re-runs every row (#1186). Its rows hear the list only when an item comes, goes or is made again, keyed or not.
- Updated dependencies [95da9b0]
- Updated dependencies [2605216]
  - @wardic/dom@1.5.0-next.10
  - @wardic/core@1.5.0-next.10

## 3.0.0-next.9

### Minor Changes

- 17a0942: A grip can now sit anywhere, and carries its row's drag controls (#1129), what `createDragControls` and Motion's `useDragControls` do, for the hooks. `createGrip(row)` gives back a rune that's also `{ start, stop, cancel }`:

  - **A grip outside its row** (in a portal, a toolbar or a shadow root) starts the row's drag from its own presses, keeping its `touch-action`, tab stop and keys. While it's on the page the row drags from its grips alone, as Motion's `dragListener={false}`. Development no longer reports it (`WARDIC_GRIP_OUTSIDE_ROW` is now a scene's alone).
  - **`grip.start(event, { snapToCursor, distanceThreshold })`** starts the row's drag from a pointer pressed on another element, a scrubber's track. **`grip.stop()`** ends a drag as letting go would, and **`grip.cancel()`** where it is: no `dragEnd`, and `whileDrag` and `dragging()` off. Each does nothing where there's nothing to do: a row off the page, leaving, or already being dragged for `start`, no drag on for the others.
  - **A grip given to no ward is its controls alone:** the row still drags by its body, and `cancel()` cancels that drag, as an Escape does.
  - **A server counts a grip as it's given to a ward,** in the component's body, not as `createGrip` is called, so one made for its controls alone renders its row as one with no grips, as the browser does. One given to its ward in markup after its row comes too late for the row, and development says so (`WARDIC_GRIP_AFTER_ROW`).

  A row pays for none of it until its grip's controls are first used. New types: `GripRune`, `GripControls`, `GripStartOptions`.

### Patch Changes

- 21c85dd: A dialog that starts open, its content in a `<Presence>` inside a `<Portal>`, no longer throws `PRIMITIVE_IN_EFFECT_CALLBACK` and stops the page on Solid 2.0.6 when its ward is the first on the page (#1166). An app that made another ward first never saw it; a component test that renders the open dialog alone did. It renders and enters now, as it does when any other ward was made first.
- Updated dependencies [fcf9eaf]
  - @wardic/core@1.5.0-next.9
  - @wardic/dom@1.5.0-next.9

## 3.0.0-next.8

### Major Changes

- cacd8d3: A Stage's members and a Stage's hooks alone are gone: a scene is wards first, on `@wardic/solid/three` (solid-next, a prerelease to try; the Stage API rethink).

  - **Removed from `@wardic/solid`,** and from its deprecated alias `@wardic/solid/unstable/v2`: `stageMembersOf`, `stageListsOf` and `stageGripsOf`, with `StageMembers`, `StageListMembers`, `StageGripMembers` and `StageGripOf`; `wardOnStage`, `createHoverOnStage`, `createPressOnStage` and `createDragOnStage`; `stageSceneObject`, with `StageMembership`, `SceneWard`, `SceneObjectEvent`, `SceneObjectEvents` and `SceneObjectExit`. From `@wardic/solid/hooks`, the type `StagePresenceSource`.
  - **What a scene uses:** `@wardic/solid/three`'s `createWard` and `stage.attach(ward, subject, { parent, dispose })`, with its `createWards`, `createPresence`, `createGrip`, `createFrameEffect` and `animate`.
  - **What stays for another Environment's package:** the `Stage` interface and its types, `stageWard` and `StageWardEnvironment`, `StageGraph`, `WardicStage`, `createBatchOnStage`, `createRuneOnStage` and `createRuneWithOnStage`. What a wards-first Stage's `attach` is built from isn't exported yet, so `@wardic/solid/three` is the one Environment wards first.
  - **`@wardic/solid`'s own `ward(subject, config)`, `createHover`, `createPress`, `createDrag` and `createFrameEffect`** still take a Stage's Subject under a `<WardicStage>`, a wards-first Stage's too.
  - **Development's messages** for a scene's Subject or ward handed to the page's hooks point at the scene's own hook of the same name, and a scene's grip's say `createGrip(row)`.

### Minor Changes

- cbd3bbb: A scene's misuses have diagnostic codes, and `@wardic/solid` ships a skill for a three.js scene (solid-next, a prerelease to try; the Stage API rethink).

  - **Twelve codes,** each with a page on next.wardic.dev and a section in the `wardic-diagnostics` skill, under "Scenes": `WARDIC_NOT_A_SCENE_WARD`, `WARDIC_WARD_ATTACHED_TWICE`, `WARDIC_SUBJECT_HAS_A_WARD`, `WARDIC_SCENE_KEY_NOT_CARRIED`, `WARDIC_PRESENCE_AFTER_ATTACH`, `WARDIC_ATOM_BEFORE_ATTACH`, `WARDIC_FRAME_EFFECT_WITHOUT_STAGE`, `WARDIC_FRAME_EFFECT_TWO_STAGES`, `WARDIC_GRIP_ROW_NOT_ATTACHED`, `WARDIC_SUBJECT_IN_NO_SCENE`, `WARDIC_STAGE_DRAG_NOT_GIVEN` and `WARDIC_SUBJECT_NOWHERE_TO_JOIN`. A scene's presence given a ward with a `show` is `WARDIC_PRESENCE_WARD_HAS_SHOW`, the page's code. In development each error's message is as it was, with its code first, and it's on Solid's diagnostics channel; a production build throws the message alone, as before, so a scene's bundle is no larger.
  - **A Subject attached in no scene** is reported on Solid's diagnostics channel as the others are, where it was a bare `console.warn`.
  - **`wardic-solid-three`,** in `node_modules/@wardic/solid/skills/`: a scene's words, its rules, each with what catches it, and the steps of writing one. `wardic-migrate` gains a section mapping a 2.x scene (`@wardic/three/solid`, `ward(mesh, config)`, `createSceneObject`, a Stage's members) to it, and `wardic-solid` points at it.

- 4fe5535: `@wardic/solid/three`, a new entry: a three.js scene for Solid 2's hooks, wards first. A scene's ward is made as a page's is, with no Stage and no Subject, and its Stage's `attach` gives it both:

  ```tsx
  import { createStage, createWard } from "@wardic/solid/three";

  const vase = createWard({ whileHover: { y: 0.12 } });
  const stage = createStage({ renderer, scene, camera });
  stage.attach(vase, piece);
  ```

  - **`createWard(...runes)`** and `createRune`, as on the page. Before a ward is attached nothing moves: a read gives its runes' `initial` for that name, else the key's identity, else `undefined`; `next`, `each`, `when` and `on` wait; and `animate(ward, …)` starts nothing, resolves at once and says so once in development.
  - **`stage.attach(ward, subject, options?)`** is the only way a ward gets its Subject, what's attached first: at once, until the owner it's called under ends. One Subject a ward and one ward a Subject; the Subject may be an accessor.
  - **Coming and going:** a `show` ward's Subject is hidden (`visible = false`) once its exit has landed and shown again as it comes back; one whose `show` is off from the start is hidden at once. `visible` is otherwise the app's: it isn't written as a ward is attached, nor as its component ends. Given `parent`, it joins that object while it's on show and leaves once its exit has landed; `dispose: true` then disposes its geometries and materials.
  - **The Stage:** the ref that mounts its canvas, `attach`, `invalidate`, `wardic`, and `scene()`, `camera()` and `canvas()`.
  - **`animate(ward, target, options?)`**, or a sequence whose steps are wards.

  `@wardic/three` and `three` are optional peers: an app with no scene installs neither. `@wardic/three/solid` and its Stage's members stay as they are for now.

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

- 9d22749: A `show` view, a `createPresence` value or a `createWards` row that starts to leave before the `layout` Feature has loaded now leaves by its own exit, and its `layoutId` twins' cards stay where they are when the Feature lands (#1145). The hooks bring `layout` on first use, so a page's first open closed on a slow network or a slow device had the twins inside it join the layout as it landed: the card flew out toward the leaving view and back. The twins' wards now end as the leave starts, with or without the layout, as an element's does under a `<Presence>`.
- 034cae1: Works with Solid 2.0.4 and later, tested with 2.0.6 (#1163). On Solid 2.0.5 and later, development builds threw `REACTIVE_WRITE_IN_OWNED_SCOPE` as an `<AnimatePresence>` was torn down mid-exit, and as a ward whose `read(key)` was followed was torn down; they no longer do. On Solid 2.0.4 and later, a scene's ward hidden just as it landed left at once instead of playing its exit; it plays it now, and reports a landing that failed as a page's ward does. `when(name)` could lose an event told just after another; now it runs its effect for every `name`, each in an update of its own, where Solid before 2.0.4 could merge several told in one flush into the latest.
- c13b967: Once a ward is off its Subject, moved on or ended, the Subject is where the ward left it (#1152). A plain `animate` call after it started each key where the Subject had been before the ward, or on the page a transform's key from 0, and a call on another key drew the old values back. An `animate` running through the ward as it came off stopped where it was, and its promise never settled; a call begun before the ward mounted, which the ward took over (#1128), did the same. Now a call after the ward starts each key from the value the last ward to draw it left, and the animations that ran through it run on from where they are, landing, with their controls working as before. A `wardic.*` element or a Solid 1 ward that comes off as its exit starts under a presence ends them where they are instead, without landing, and the exit draws the element from there.
- 6fccc97: `@wardic/solid/three`'s drag and grips.

  - **A ward given `drag` drags on a Stage given `stageDrag`:** `createStage({ …, features: [stageDrag] })`, which the entry exports. A scene that drags nothing carries none of drag's code. On a Stage given none, attaching a ward that drags is an error in development, naming the feature.
  - **`createGrip(row)`** is an import: a rune for the grip's own ward. A press on its Subject starts `row`'s drag, and while it's on show `row` drags from its grips alone.

- 343f894: `@wardic/solid/three`'s `createFrameEffect`, and a Stage's Frame effects in the order they were made.

  - **`createFrameEffect(compute, apply)`** is an import, and runs in the frame of the Stage of the ward `compute` reads: `createFrameEffect(vase.read("y"), …)`, or a compute that reads one. Its wards are found once, as it's made, and any read of a ward counts, its state's too (`vase.hovering()`). One that reads no ward names its Stage first, `createFrameEffect(stage, compute, apply)`; one whose wards are on two Stages is an error, at the attach that makes it so. One whose owner has ended before its ward is attached is never made.
  - **A Stage's Frame effects run in the order they were made,** whichever wards they read and whenever each ward was attached: one made before its ward had a Stage takes its place among the others as that ward is attached.
  - **`animate`** takes a sequence whose steps are wards, and refuses a Subject as it is, as a step or alone: a mesh that's only animated gets a ward, `createWard()`, attached.

  In core, `FrameEffects` gains `addMade(effect, made)`, for an effect added later than it was made: `made` says when that was, by a count its adder keeps, and the effect runs after every one made before it and before every one made after, however late it's added. `add(effect)` is as it was, in what it takes and what it costs: its effects run after every one `addMade` took, in the order added. A Stage's Frame effects carry `addMade` beside `add` and `request` (`@wardic/object`'s Stage Environment, `@wardic/three`'s Stage, and the Stage contract in `@wardic/solid`), so a Stage of your own adds it.

- 64184d2: `@wardic/solid/three`: a scene's component hydrates.

  - **A scene rendered on a server and hydrated left what came after it dead.** Solid matches a server's element to its component by an id counted off its owner, and a memo, an effect or a root made under that owner each takes one. A server's scene makes none of them; a browser's Stage (its wait for the page to settle), a ward with a `show`, a list's rows and a presence each made some, so every element after the scene's hooks asked for an id the server never wrote: a hydration error where the Stage's renderer is a factory, and elsewhere "Hydration key miss", the scene's canvas mounted in a copy off the page and a button after it taking no clicks. What a Stage and an attach make in a browser is made under an owner that counts ids of its own, so a scene's hooks take the ids a server's do, and the page is claimed.
  - **`createFrameEffect` runs nothing on a server.** Its compute was run once there, to find its wards.

- 3a6f05c: `@wardic/solid/three`: a ward that follows the one above its Subject by variants finds that ward from the attach when its Subject comes on show later (`stage.attach(ward, subject, { parent })` with the ward's `show` off at first). It followed no one until its Subject had joined the scene, so it was drawn a frame at its own values before it moved to the name handed down, and a development build reported `EFFECT_RELAY_TEAR`.
- fc5cdb2: `@wardic/solid/three`'s lists and presence, with the page's arguments.

  - **`createWards(list, ...runes)`** makes a row's ward for each item, and **`stage.attach(rows, (row) => subject, options?)`**, the call a ward is attached by, gives each its Subject as the row is made: with `parent`, the row's Subject joins it and leaves once its exit has landed; without, a row that goes is hidden. A row's ward has its `stage()`. Before the attach the list has no rows.
  - **`createPresence(ward, value)`** shows one value at a time on one ward: the last value's Subject leaves before the next one's enters. It returns the value on show, for the ward's Subject to follow: `stage.attach(ward, () => SHAPES[shown()], { parent })`. It takes a value, or `{ value, key }`: a value made again under its key is the same value, and nothing leaves. Call it before the ward is attached, on a ward with no `show` of its own, once: anything else is an error.
  - A list's rows are attached once at a time, and again once their attach has ended. A row's ward that drags is one `createGrip(row)` takes.
  - Neither needs a feature given to `createStage`: a scene with no list carries none of the lists' code.
  - A list's rows are checked by the Subject each row is given, as a ward's runes are: a name a light doesn't take is an error on the `attach` line, on the rows.

- 50850bb: `@wardic/solid/three`'s runes, and what a ward's Subject takes checked where it's attached.

  - **A rune's `ref` is handed its Stage after its Subject:** `ref: (mesh, stage) => …`, run once its Subject is on show and undone once it isn't.
  - **`createRuneWith(rune, api)`** takes a scene's rune's keys: its `ref` is handed its Stage, and it takes no `subject`.
  - **A function rune is called as its ward is made,** with the ward itself: its `when`, `on`, `next`, `read` and `stage()` taken in its body are the ward's own once it's attached, and its `drag.onSample` and `drag.onPress` hear its Subject's drag and press. Read what it gives where it's followed (an effect, a memo, a target's accessor): a rune's body is its component's.
  - **A target's names are checked on the attach line.** A rune written alone names any scene value; `stage.attach(ward, light)` is an error when the ward's runes name a value a light doesn't take, and the error's last line is the name: `"roughness" isn't a value this Subject animates`.
  - **A function rune's names are checked too,** by the config its function gives, on a Stage's ward as on a scene's. A light given a function rune that names `roughness` was taken without a word; it's a type error now.

- 2c6c494: `@wardic/solid/three` stands on `@wardic/three`'s runtime alone, and carries a scene's Batches.

  - **Its Stage is its own.** `createStage`'s Host loop, its pointer input and its canvas, `TestStage`, and `stageDrag` are this entry's now, built on `@wardic/three`'s runtime, input, drag and test Stage; it no longer goes through `@wardic/three/solid`.
  - **A scene's Batches:** `createBatch({ object | instances, … })`, `stageBatches` and `<WardicStage value={stage}>`, as they were in `@wardic/three/solid`. A `<WardicStage>` is for a scene's Batches alone here: a scene's wards need none.
  - **Types:** `StageFeature`, `StageParts`, `StageView`, `StageOptions`, `AdoptOptions` and `RendererLike`. A feature gives a drag or Batches; a scene's lists, presence and grips are imports. Importing the entry types three's objects as a Stage's Subjects.
  - **A Subject given `parent` joins before its ward starts,** where its ward has it on show from the start. A ward with variants that follows the ward above its Subject found none there, joining after it had started, and skipped the name that ward's `initial` hands down: a child began at its own values and not at the parent's starting variant.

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

## 3.0.0-next.7

### Minor Changes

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

- e7a66ce: `ward.on(name, fn)`'s listener can write the app's state. Each call runs with no owner, as an event handler does. Solid 2's development build refuses a write under an owner (`REACTIVE_WRITE_IN_OWNED_SCOPE`), so a listener such as `ward.on("exitComplete", () => setRaised(false))` used to throw, and Wardic reported `WARDIC_CALLBACK_THREW` and dropped the write. A function the listener returns is that call's cleanup, run as the next call begins and once the listener ends. This holds for every `on`: a hooks ward's, a function rune's ward's, a Stage ward's and a Scene object's, the list `createWards` returns, `createPresence`'s value, and a presence handle or scope.

  **Breaking, for anyone on 3.0.0-next.6:** an effect or an `onCleanup` made inside a listener is no longer owned, and Solid says so (`NO_OWNER_EFFECT`, `NO_OWNER_CLEANUP`, or `PRIMITIVE_IN_EFFECT_CALLBACK` for an event told while it runs its effects). Return the cleanup instead of calling `onCleanup`. For an effect, make it in the component, over a signal the listener writes.

- 90c8e5c: `inert` on a presence: each child that leaves is inert while its exit runs. It takes no clicks, which pass to what's beneath it, takes no focus, and isn't read out, so a dismissed dialog's buttons can't be pressed again on its way out. Opt-in. Motion's `AnimatePresence` sets nothing, so this one is Wardic's own.

  - **Solid 2:**
    - `<Presence inert>`, and `createPresenceScope({ inert })`, which a `<Presence scope>` follows.
    - `createWards({ each, key, inert: true })` for its rows, and `createPresence(ward, { value, inert: true })` for its values. These are given back as they were if an item returns mid-exit, so an `inert` of the app's own stays.
  - **Solid 1:** `<AnimatePresence inert>`.
  - **Foldkit:** `w.Presence({ inert: true })`.
  - **dom:** the presence controller's `inert` option.

  Wardic moves no focus: return it yourself, as a dialog does to the button that opened it.

- d162d64: `whileFocusWithin`: where a ward animates while the keyboard's focus is on its element or on anything inside it, as `:has(:focus-visible)` matches. A chip's label can light while its checkbox is tabbed to, with no `focusin` listener of the app's own. Tabbing between two controls inside keeps it on, and `whileFocus` wins a key both set. It works on Solid 2's wards and elements and on Solid 1's `wardic.*`, on the `focus` Feature a ward brings as it uses the key.

  On Solid 2:

  - `ward.focusing(options?)` takes `{ within, visible }`: a focus inside its element too, and only one the browser shows. With no options it reads as before.
  - New events `focusStart` and `focusEnd` follow a ward's focus look: within with `whileFocusWithin`, else a visible focus on its element. Each carries `WardFocusInfo { element, within, focused }`.

  A Stage's ward refuses `whileFocusWithin`, as it does `whileFocus`.

### Patch Changes

- ca3b851: A hook ward that asks for `colors` as it first meets a colour only that Feature reads, given by a `var()` or shown later by an accessor, now loads it, whether or not anything listens to the ward (#1106). The load waited on another read of the ward's Features, such as a `when("ready")` or a gesture's, so a ward that only eased colours never loaded it, and switched them in one frame on every change.
- 89653b4: A colour only the `colors` Feature reads that an animation reads off the page as it starts, such as a Tailwind 4 class's `oklch()`, now brings `colors` to a hook ward, as one written out or given by a `var()` does (#1106). The animation that first meets such a colour on a hook ward holds it at its start while `colors` loads: it eases from where it has got to once `colors` is there, or switches after 100 ms if it isn't, where it used to switch at once. On a ward whose Features were chosen, development's `WARDIC_FEATURE_MISSING` now names such a colour too. `@wardic/dom/unstable/Feature`'s `TellUnreadColor` is told the key, the colour and the end as written, and says whether `colors` is on its way.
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

## 3.0.0-next.6

### Minor Changes

- a53bced: A Stage's `animate` takes a ward its hooks made (solid-next, a prerelease to try; the Stage round, step 3), as the page's `animate(ward, …)` does. `stageMembersOf(stage)` gives it as a member beside `createWard` and `createFrameEffect`, in the place of the Stage's own: `animate(ward, target)` moves the ward's Subject, its target checked by that Subject's values, and holds the keys it moved until the ward's own target for them changes; a sequence takes a ward as a step's subject, a list's row too. A ward that's leaving, or has no Subject on show yet, starts nothing and its controls resolve at once; development reports the second as `WARDIC_RUN_WITHOUT_SUBJECT`, once a ward. The `Stage` contract's `animate` takes the member's type.
- 78ec49f: Development points from the page to a Stage (solid-next, a prerelease to try; the Stage round, step 8). `WARDIC_STAGE_SUBJECT_ON_THE_PAGE` is a new code. It covers the page's `createWard` handed a scene's Subject (an object with an `is…` flag, as three.js's are), as a rune or as its `subject`, which development refuses and points at `stage.createWard(mesh, …)`. It covers the page's `createPresence` and `createGrip` handed a Stage's ward, pointing at the Stage's own. And it covers the page's `animate` handed either: the run starts nothing, and development reports it once for each, pointing at `stage.animate`. A Stage's member that its features didn't bring (`createWards` and `createPresence` without `stageLists`, `createGrip` without `stageDrag`) throws `WARDIC_FEATURE_MISSING` in development, naming the feature, where before it wasn't a function. A build carries none of this.
- 497f87b: A Stage's ward takes a function rune (solid-next, a prerelease to try; the Stage round, step 5): `createRune((ward) => config)` from `@wardic/three/solid` is handed the Stage's ward it's given to, read as the finished ward where it's followed (a target's accessor, a memo, an effect, a listener), so `animate: () => ({ scale: 1 + Number(ward.hovering()) / 2 })` follows its hover. Its `ward.drag` hears the two of the page's a scene's Subject has: `onSample`, each sample of its Stage's drag (`stageDrag`), and `onPress`, a press on its Subject through the scene's raycast, each until the owner it's given under ends. A list's rows and a presence take one too. A function rune is typed by the wards it's made for: the page's isn't a Stage's, whose `ward.drag` has no `onKey`, and a Stage's isn't the page's; each is a type error that says so.
- 2ae4377: A Stage has grips (solid-next, a prerelease to try; the Stage round, step 6): `stageDrag` brings `stage.createGrip(row)`, a rune for a handle's own ward, as the page's `createGrip(row)` is. A press on the grip's mesh starts `row`'s drag, and while the grip is on show `row` drags from its grips alone. The grip's mesh is `row`'s or a child of it, so `stage.createWard(handle, stage.createGrip(crate))` drags the crate by its handle. Development says so of a grip whose mesh isn't under its row's (`WARDIC_GRIP_OUTSIDE_ROW`), and of a grip of a ward that doesn't drag (`WARDIC_GRIP_ROW_DOESNT_DRAG`), which its types refuse too. A Stage's ward, list rows and presence carry the page's mark of a ward that drags. `ThreeDrag`'s handlers take a `listen` predicate, which picks the downs that start a drag, and `ThreeDrag` gives `hitOf(down)` and `within(object, ancestor)`.
- 3c65172: A ward the hooks make on a Stage has a type of its own, `StageHookWard` (solid-next, a prerelease to try; the Stage round, step 1). It's a Stage's ward, with `hovering`, `pressing`, `dragging` and `animating`, its `mounted`, `shown` and `exiting`, and `exitStart` and `exitComplete` beside its Stage's events. Its reads follow its Subject's gestures through its scene's input, where they always read `false`. Its exits are told for a ward a hook shows (`show`, a list's row, a presence's value), where they never were. It has no `focusing` or `viewing`: a scene's Subject takes no focus and has no viewport. A Stage's list rows and presence values are `StageRowWard`s.
- 0a571f2: A scene's hooks can be its Stage's own (solid-next, a prerelease to try; the Stage round, step 2). `stageMembersOf(stage)` gives an Environment's Stage its `createWard` and `createFrameEffect`, and `stageListsOf(stage)` its `createWards` and `createPresence`, each a Stage's alone, typed by `StageMembers` and `StageListMembers`. `createRuneOnStage` and `createRuneWithOnStage` are the hooks' runes typed by a Stage's Subjects, for a binding to export as its own.
- b44efc3: A ward on a Stage's Subject hears a pan (solid-next, a prerelease to try; the Stage round, step 4): `panSessionStart`, `panStart`, `pan` and `panEnd`, by `next`, `each` and `when`, as a ward on an element hears them. A pan is a press and a move on its Subject, through the scene's raycast, that moves nothing, so a dial turns by it: `stage.createFrameEffect(dial.when("pan"), (info) => …)`. Its recognizer starts only once a `next`, `each` or `when` asks for a pan.
- bd4797b: `ward.on(name, fn)`: a ward's events and its exits, each to `fn` as it's told, wherever the ward is, its component ended or not, until the stop it returns or the ward has gone. Each call runs under an owner Wardic keeps for it, so an effect or an `onCleanup` made in `fn` is owned: ended as the next call begins, and once the listener ends. A hooks ward has it, a function rune's ward (from its body too), a Stage's ward and a Scene object's, and so do the list `createWards` returns, `createPresence`'s value and a presence handle or scope. On a server it's a no-op.

  **Breaking, for anyone on 3.0.0-next.5:** a ward's `when` no longer takes its exits. An effect over `when("exitStart")` or `when("exitComplete")` ran only while its component lived, and a leave often outlasts it: under a `<Presence>`, Solid ends the component as its exit starts, and the last ward to land in a leaving row or presence value ends with it, so the effect never ran. It's a type error now, and in plain JavaScript it throws `WARDIC_EXIT_WHEN`, naming `on`. Move `createEffect(ward.when("exitStart"), fn)` to `ward.on("exitStart", fn)`. A list's and a presence's own `when` of their exits are as they were. `WARDIC_EXIT_WHEN_UNDER_PRESENCE` is gone with the case it warned of.

### Patch Changes

- a552380: A function rune's ward hears its exits under a `<Presence>` (#1098). Its `next("exitStart")` rejected with an `AbortError`, as the ward had been disposed, and an `each("exitStart")` loop ended without an event, while the component's own ward heard the leave: under a `<Presence>`, a ward hears its exits from the presence, as its component has ended by then, and only the component's ward did. A rune's `when`, `next` and `each` are now the component's ward's own, and its `next` and `each` of an exit, and its `hold()`, hear that ward even when the rune takes them in its body, before that ward is made. So a rune that makes a leaving element `inert` with `next("exitStart")` works under a `<Presence>` as it does through `show`. A ward that `createPresence` takes inside a `<Presence>` now hears its own exits too, every value's leave: its `next`, `each` and `when` waited on the `<Presence>`, which doesn't tell a leave another presence has taken, and which stopped telling it anything once its first value's element went. In development, a rune's `when` of an exit read in its body under a `<Presence>` is said, as the component's ward's is (`WARDIC_EXIT_WHEN_UNDER_PRESENCE`).
- 795f37f: A Stage's lists no longer carry the page's pop measuring (solid-next, a prerelease to try; the Stage round's check-in). `stage.createWards` and `stage.createPresence` shared the page's list code, whose measure of a leaving row's element, as it pops, brought `@wardic/dom`'s presence controller, layout box and appear slot into a scene that never pops a row: 0.9 KB gzip less in a scene with `stageLists`. The page's lists measure as before.
- eb4cb56: The Stage round's review (solid-next, a prerelease to try). Development's message for the page's `createPresence` handed a Stage's ward now names the Stage's own call as it is, `stage.createPresence(value, ...runes)`, where it said `stage.createPresence(ward, value)`. A Stage ward's `exiting()` reads its `mounted()` only once it's hidden, so a shown ward's `exiting` no longer tracks it. A sequence's step on a Stage is typed `StageSubjectSegment`, where it was `StageElementSegment`.
- bb6a8be: A ward a leaving row or presence value takes with it hears its own exits (#1099). A ward inside a `createWards` row's or a `createPresence` value's element, and a follower with an `exit` of its own, ran its exit as what took it left, but was never told it: its `next("exitStart")` and `next("exitComplete")` rejected with an `AbortError` as the row or value went, and stayed pending under a `<Presence>`. It now hears `exitStart` as what took it starts to leave, and `exitComplete` as its own exit lands, its element staying until the row or value goes, the last of them to land too. One with nowhere to leave to, with neither an `animate` nor an `exit`, hears both together.
  - @wardic/core@1.5.0-next.6
  - @wardic/dom@1.5.0-next.6

## 3.0.0-next.5

### Patch Changes

- 3ddf579: A colour a `var()` gives, such as a Tailwind 4 theme colour's `oklch(…)`, now asks for the `colors` Feature from a hook's ward (#1092). What the hooks ask for is read from a ward's config as written, and a `var()` names no colour space, so on a page where nothing else asked for `colors`, every such colour switched at the first frame. The ward asks for it as the animation that resolves the `var()` starts: that one may still jump while `colors` loads, and every animation after reads the colour. With it comes main's fix from 1.4.3: once the colour spaces register, every provider on the page reads them, where only the one that loaded `colors` did, and in development a `var()` resolving to a wide-gamut colour says it needs `colors` under a provider that chose its Features, as a colour written out does.
- Updated dependencies [3ddf579]
  - @wardic/dom@1.5.0-next.5
  - @wardic/core@1.5.0-next.5

## 3.0.0-next.4

### Minor Changes

- 19aea02: A ward is a subject wherever Wardic takes an element to animate: `createAnimate`'s `animate(ward, target, options?)`, a sequence's `[ward, target, options?]` (a `createWards` row too, though a ward is a function, which a Segment's first part otherwise makes a function Segment), and `createScroll({ target: ward })`, which follows the ward to another element. The run moves the ward's Subject, the element it's on when `animate` is called; the keys it moves stay where it leaves them until the ward's own target for them changes, and a gesture plays over it, a hover on one of its keys taking that key. A ward that's leaving starts nothing, its controls resolving at once, and so does one with no Subject on the page (not rendered yet, its `show` false, or gone), which development reports, `WARDIC_RUN_WITHOUT_SUBJECT`, once for the ward. Solid 2's `WardicAnimate`, `WardicAnimationSequence`, `WardicSegment`, `WardicElementSegment` and `WardicAnimationSubject` name the ward. The ward gains no member and a rune no key.

### Patch Changes

- f020c7e: `createScroll`'s values hold where they were while its `target` is off the page (#1081). A target taken off by a `<Show>`, say, sent the progress to 1, where it stayed however the container scrolled: the DOM's `ScrollSource` went on measuring the detached element. It no longer measures a target that isn't on the page, so the values hold until it's back, and a `target` given as an accessor follows the next one, as before.
- 778297c: Deprecated on Solid 2's main entry, going at 3.0, each naming what takes its place in `@wardic/solid/hooks`: `ward(config)`, `w.*` and `wardic.*` (`createWard`), with the types and helpers that serve them alone (`useVariantContext`, `WardicVariantContext`, `isWardicComponent`, `unwrapWardicComponent`, `isValidWardicProp`, `WardicMotionProps`); the main entry's `createPresence()` (`createPresenceRef()`); `reorderGroup`, `reorderItem`, `<Reorder.Group>`, `<Reorder.Item>` and `<Reorder.Grip>` (`createReorder`, `list.item(value)`, `createGrip(row)`); `createDragControls` (`createGrip`); and `createHover`, `createPress`, `createFocus` and `createDrag` (a ward's `hovering()`, `pressing()`, `focusing()` and `dragging()`). They work as before until then; an editor strikes them through. `<Reorder.BatchGroup>` and `<Reorder.BatchItem>` are unchanged.
- e39a742: A `createPresence` over a changing value no longer gets stuck when the value's element holds wards (#1090). The value on the page left and the next one never came. A ward inside the value with no exit of its own, taken along to leave with it, read its first run as its mount and never landed, so the value's leave held for it from then on. And what one value's leave took along, the wards inside its element and the followers with an exit of their own, was kept for every value after it, so a ward gone with an old value held each later leave. A ward a leave takes along now starts as shown, its first run its leave; the wards inside are kept for the element they were taken from, and a follower holds its leader's leaves while it follows.
- Updated dependencies [4b98c6e]
- Updated dependencies [f020c7e]
- Updated dependencies
- Updated dependencies [19aea02]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/dom@1.5.0-next.4
  - @wardic/core@1.5.0-next.4

## 3.0.0-next.3

### Minor Changes

- 6dba4e3: `@wardic/solid` and `@wardic/three` install alone (#1066): `npm install @wardic/solid@next` is the whole install, and `@wardic/three three` a three app's. `effect` is their dependency now, in the range the peer had (`^4.1.4`), so an app never installs Effect, imports it or meets it in the types it writes; `@wardic/dom` already was `@wardic/solid`'s. An app that installs `effect` itself keeps working: its copy is the packages' while its version is in that range. One outside it is a second copy, and a second Effect in the bundle: the Solid 2 Start page says how to check (`npm ls effect`), dedupe, and force one version (`overrides`, `resolutions`). `@wardic/core`, `@wardic/dom`, `@wardic/object` and `@wardic/test` keep `effect` as a peer, for binding and Environment authors.

### Patch Changes

- @wardic/core@1.5.0-next.3
- @wardic/dom@1.5.0-next.3

## 3.0.0-next.2

### Patch Changes

- e323e0e: A ward a hook shows leaves by its exit laid over its `animate`. A `show` ward, `createPresence`'s ward and a `createWards` row played their exit as a change of `animate`, so a key the exit didn't name went back to its `initial`: an exit naming opacity alone slid the element back to where it entered from as it faded, and under reduced motion jumped there first, and a toast whose exit shrank it slid down as it went. Now a key the exit doesn't name keeps its shown value, as under `<Presence>` and in Motion, on the page and on a Stage, and a follower of a leader that leaves by its `initial` keeps its own the same way. `animate`'s own rule is unchanged: a key a new `animate` leaves out still goes back to its base.

  The rule is core's, `VariantTarget.exitOver` in `@wardic/core/unstable` (`pipe(exit, VariantTarget.exitOver(shown))`), for every binding whose ward leaves while it's alive: names over names are one list, a values map over a values map one map. A name and a values map can't be laid over each other: such a ward leaves by its exit alone, as before, and development reports `WARDIC_EXIT_FORM_MIXED`, asking for the exit in its `animate`'s form.

- 53f83c9: A hover watch begun with the pointer already over its target starts at the pointer's first move. Core's hover turned on only at the pointer's coming over (`pointerenter`), so a ward given an element the pointer was already on, as a page-wide pointer's ward on the document is after hydration, heard no `hoverStart` and no `hover` until the pointer left and came back. Now a move over the target with no button pressed, while the hover is off, starts it as the coming over would, at that move's point, and is its first `hover` move too. A pressed move doesn't, as it may be a captured pointer's from elsewhere, nor a finger's, nor one while a drag is active, as no coming over would. `Recognizer.hover`, `watchHover` and `watchHoverAmong` (a Batch's members) all take it.
- 3aa8d9a: A ward under a `<Presence>` hears its own leave, and the docs and skills now say how. Solid ends the component a `<Presence>` takes away as its exit starts, before the leave is told, so an effect made there over the ward's `when("exitStart")` has ended by then and never runs. The ward's `next` and `each` of its exits outlive the component, and its `hold()` holds the leave, so that's where a page under a router's `<Presence>` does its work at the leave's start: `page.next("exitStart").then(() => { const release = page.hold(); … }, () => {})`, the second for a page that goes without leaving, its boundary unmounted with it, when `next` rejects with an `AbortError`. In development, `when` of an exit asked of such a ward reports `WARDIC_EXIT_WHEN_UNDER_PRESENCE`, pointing to `next` and `each`. A ward your own state shows (its `show`, a `createWards` row, a `createPresence`'s) keeps its component while it leaves, so an effect over its `when` runs as before. `wardic-migrate` ports `usePresence` by which of the two a ward is, and `wardic-solid`'s `from-motion.md` and `lists-and-presence.md` say the same.
- b5740e3: `WARDIC_STYLE_BESIDE_SPREAD` names `subject`. A ward called with an element (`ward(el)`), as 2.x's could be, is handed the element with nothing reading its `style`, which the check can't tell from a style beside its spread, so it was reported as a replaced style. Its message and its page now name that case too, and the fix for it: an element the app doesn't render, such as the page's root, is given with a rune's `subject` (`createWard({ subject: () => document.documentElement })`).
- 425929f: The skills say where a ward on an element the app doesn't render is made: given its Subject by `subject` (the page's root, a portal's host) and only listening, it's made in the hook that holds what it hears, which gives that as state or the ward's `when` memos, not the ward. `wardic-solid`'s rules and its finish check allow it; `wardic-migrate` ports 2.x's `ward(config)` called with such an element to it.
- Updated dependencies [e323e0e]
- Updated dependencies [53f83c9]
  - @wardic/core@1.5.0-next.2
  - @wardic/dom@1.5.0-next.2

## 3.0.0-next.1

### Minor Changes

- 62886c5: Coded diagnostics, and skills for coding agents (solid-next, a prerelease to try):

  - **The hooks' and Solid 2's elements' development warnings and misuse errors have codes,** `[WARDIC_…]`, as Solid's own do: what happened and how to fix it, the components it happened under, and on a code's first report a link to its page (https://next.wardic.dev/diagnostics) and its section in the `wardic-diagnostics` skill. They're on Solid's diagnostics channel too, where `@solidjs/diagnostics` records them. A production build drops their development text. A Stage's and a Batch's messages, and core's option errors, aren't coded yet.
  - **An app's function that throws** (a callback, a mixer, an easing, a function variant) is logged as `[WARDIC_CALLBACK_THREW]`, with its cause, at Error and to the app's `ErrorReporter`s, not on Solid's channel.
  - **Two new checks:** a ward made with no owner (`WARDIC_WARD_WITHOUT_OWNER`), and a `style` beside a ward's spread that replaces the ward's own (`WARDIC_STYLE_BESIDE_SPREAD`).
  - **Skills ship in the package,** in `node_modules/@wardic/solid/skills/`: `wardic-solid`, how to write motion with the hooks; `wardic-migrate`, porting Wardic 2.x's components to them; and `wardic-diagnostics`, the repair for each code. See the README's "For LLMs / AI assistants".
  - Solid 1's binding, `@wardic/solid/v1`, logs the codes the binding shares with it through the app's logger.

### Patch Changes

- Updated dependencies [62886c5]
  - @wardic/core@1.5.0-next.1
  - @wardic/dom@1.5.0-next.1

## 3.0.0-next.0

### Major Changes

- af5259e: The hooks, at `@wardic/solid/hooks` (solid-next, a prerelease to try): `createWard` makes one element's motion out of runes you spread on it, with nothing set up, each ward fetching the Features its own config uses the first time it asks for them. `createWards` makes a list's, `createPresence` and `<Presence>` its exits, `createReorder` and `createGrip` a reorder, and `createConfigScope`, `createLayoutGroup` and `createWardicScope` scopes. `makeWard` gives a module's wards Features at once, with the page's settings.

  Breaking, on Solid 2's main entry: `<AnimatePresence>`, `createWardic`, `<LazyWardic>`, `usePresence`, `useIsPresent`, `usePresenceData`, `PresenceContext` and `usePresenceContext` are gone, with the hooks in their place: `<Presence>` for `<AnimatePresence>`, `makeWard` for `createWardic` and for a lazy load of Features, and a ward's own `exiting()` and `hold()` for the presence hooks. `wardic.*` is deprecated. Solid 1's binding, `@wardic/solid/v1`, is unchanged.

### Patch Changes

- Updated dependencies [af5259e]
  - @wardic/core@1.5.0-next.0
  - @wardic/dom@1.5.0-next.0

## 2.2.4

### Patch Changes

- e2bdefd: Works with Solid 2.0.4 and later, tested with 2.0.6 (#1163). On Solid 2.0.5 and later, development builds threw `REACTIVE_WRITE_IN_OWNED_SCOPE` as an `<AnimatePresence>` was torn down mid-exit, and as a ward whose `read(key)` was followed was torn down; they no longer do. `when(name)` could lose an event told just after another; now it runs its effect for every `name`, each in an update of its own, where Solid before 2.0.4 could merge several told in one flush into the latest.
- ce51bcc: Once a ward is off its Subject, moved on or ended, the Subject is where the ward left it (#1152). A plain `animate` call after it started each key where the Subject had been before the ward, or on the page a transform's key from 0, and a call on another key drew the old values back. An `animate` running through the ward as it came off stopped where it was, and its promise never settled; a call begun before the ward mounted, which the ward took over (#1128), did the same. Now a call after the ward starts each key from the value the last ward to draw it left, and the animations that ran through it run on from where they are, landing, with their controls working as before. A `wardic.*` element or a Solid 1 ward that comes off as its exit starts under `<AnimatePresence>` ends them where they are instead, without landing, and the exit draws the element from there.
- Updated dependencies [ea9e97d]
- Updated dependencies [f21b2e1]
- Updated dependencies [ce51bcc]
- Updated dependencies [6b3cf63]
- Updated dependencies [b0d236d]
  - @wardic/core@1.4.4
  - @wardic/dom@1.4.4

## 2.2.3

### Patch Changes

- 3d56969: A colour pair resolved before the `colors` Feature arrived now reads the colour spaces once they register, in every provider on the page (#1092). Registering them (`Color.registerSpaces()`, which the Feature calls) has every Wardic registry forget the pairs it had resolved, where only the registry of the provider that loaded the Feature did, so a pair another provider resolved first, `oklab(… / 0.4)` → `#f9bd09` say, kept switching at the first frame. An animation already running keeps its blend. In development, a `var()` that resolves to a wide-gamut colour, a Tailwind 4 theme variable's `oklch(…)` or a registered `<color>` the browser computes as `oklab(…)`, now says it needs the `colors` Feature, naming the variable and what it resolved to, as a colour written out does.
- Updated dependencies [3d56969]
  - @wardic/dom@1.4.3
  - @wardic/core@1.4.3

## 2.2.2

### Patch Changes

- f020c7e: `createScroll`'s values hold where they were while its `target` is off the page (#1081). A target taken off by a `<Show>`, say, sent the progress to 1, where it stayed however the container scrolled: the DOM's `ScrollSource` went on measuring the detached element. It no longer measures a target that isn't on the page, so the values hold until it's back, and a `target` given as an accessor follows the next one, as before.
- Updated dependencies [4b98c6e]
- Updated dependencies [f020c7e]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/dom@1.4.2
  - @wardic/core@1.4.2

## 2.2.1

### Patch Changes

- e452d96: A hover watch begun with the pointer already over its target starts at the pointer's first move. Core's hover turned on only at the pointer's coming over (`pointerenter`), so a ward given an element the pointer was already on, as a page-wide pointer's ward on the document is after hydration, heard no `hoverStart` and no `hover` until the pointer left and came back. Now a move over the target with no button pressed, while the hover is off, starts it as the coming over would, at that move's point, and is its first `hover` move too. A pressed move doesn't, as it may be a captured pointer's from elsewhere, nor a finger's, nor one while a drag is active, as no coming over would. `Recognizer.hover`, `watchHover` and `watchHoverAmong` (a Batch's members) all take it, on every binding.
- Updated dependencies [e452d96]
  - @wardic/core@1.4.1
  - @wardic/dom@1.4.1

## 2.2.0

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

## 2.1.2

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

- 6b1e4a6: Under `<AnimatePresence mode="wait">` on Solid 2, a leaving child with no `exit` no longer trips Solid's dev checks (#987). Before, it went at once, and the presence put the held child on the page by writing a signal inside the effect that reads it: `EFFECT_WRITES_OWN_SOURCE` and `EFFECT_RELAY_TEAR` were reported, and a strict dev setup failed on them.

  - **A child released as the presence updates goes on the page a microtask later,** still before the next paint. One released as a leaver's exit animation ends goes on at once, as before.

- e5a6b71: A Scene object whose leave throws (an app's `removed` or `dispose` listener) now leaves all the same (#981). Before, `exitComplete` was never told, so `next("exitComplete")` never resolved and its exit waits never ended. With no `exit`, the throw came out of its owner's end.

  ```ts
  mesh.addEventListener("removed", () => {
    throw new Error("a cache's listener broke");
  });
  const card = createSceneObject(mesh, { animate: { x: 1 }, exit: { x: 0 } });
  // … its owner ends, and its exit plays and lands
  await card.next("exitComplete");
  // before: never resolved
  // now: resolves, and "wardic.stage: a Subject's leave failed" is logged
  ```

  - **However it lands,** with no `exit` as its owner ends, as its exit lands, or at the Stage's end, `exitComplete` is told, and the throw is logged once as `wardic.stage: a Subject's leave failed`.
  - **With `dispose: true`,** every geometry and material is still disposed, though a listener on one of them throws.
  - **A scene Batch** (`createBatch` on a Stage) removes every member leaving in one change, though one's `removed` listener throws, and disposes it with `dispose: true`. It's logged the same way.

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

## 2.1.1

### Patch Changes

- Updated dependencies [1f9f004]
- Updated dependencies [8ac36ae]
- Updated dependencies [fe12e9c]
  - @wardic/core@1.3.1
  - @wardic/dom@1.3.1

## 2.1.0

### Minor Changes

- b78dded: `createFrameEffect(compute, apply)` (#884): your own code in Wardic's frame, after its writes and before paint. The compute reads Live values and signals, tracked; the apply runs in the frame that moved what the compute read, given its value, and what it returns runs before the next apply and when its owner is disposed. Frame effects run in the order they were made. Solid's own `createEffect` runs after the frame is painted, so a write there shows a frame late. Solid 2 only.

  Core's `@wardic/core/unstable/FrameEffects` gains `onFrameLoop`: an Environment's Frame effects on core's Frame loop, run at the end of each tick after the Flush gate's flush, and on a Refresh frame of their own when nothing animates.

- 0ca0f70: The gesture sensors take what they read first (#884): `createHover(element)`, `createPress`, `createFocus` and `createDrag(element, options?)` read an element you already have, and give back their reading alone. Given a ward, `createHover(card)`, `createPress(card)` and `createDrag(card)` read the ward's own hover, press and drag, which its `when` would start, so nothing listens to its element twice; `createFocus(card)` follows the element the ward is on. The call form, a sensor given to a `ref`, is unchanged. Solid 2 only.
- 34fe6bd: `createBatch` in a scene (#885): under a `<WardicStage>`, a config with `object` (a three.js object per member) or `instances` (an `InstancedMesh`) goes to the Stage's **`batch`**, which adds, moves and removes its members as one run.

  - **Its forms:** keyed (`each` and `key`) or by `count`, with `initial`, `animate`, `transition` (`stagger()` counting the members a change moves), `whileHover`, `whileTap`, and, keyed, `exit` and `dispose`.
  - **Its handle,** a **`StageBatch`**, has `settled`, `next` and `when`, as a page's Batch's. Its members' hovers and presses carry `{ i, item, element }`.
  - **The types:** `StageKeyedBatchConfig`, `StageCountBatchConfig` and the rest. An Environment's side is `StageBatchBinding` and `StageBatchHooks`.

  A scene config with no Stage that makes Batches is an error in development, and so is a ward's `drag` on a Stage that drags nothing. Each names the Stage feature to give: with `@wardic/three/solid`, `createStage({ …, features: [stageBatches] })` or `[stageDrag]`. Solid 2 only.

- 192d912: Drag on a scene (#885): a ward on a Stage's Subject takes `drag` and `whileDrag`, and its Stage drags it.

  - **`StageDragConfig`:** `drag` (`true`, or `"x"`, `"y"` or `"z"`), `dragConstraints` per axis as `[min, max]`, `dragElastic`, `dragMomentum`, `dragTransition` and `dragSnapToOrigin`, in the page's drag keys' place. An Environment adds its own by declaration merging (`@wardic/three/solid` adds `dragPlane`).
  - **The Stage drags:** a Stage gives a **`StageDrag`** (`Stage.drag`, and the Stage ward's environment's `drag`), which moves the Subject. A `drag` on a Stage with none is an error in development.
  - **Events:** the ward tells `dragStart`, `drag`, `dragEnd` and `dragTransitionEnd` with the pointer's samples, as a ward on an element does, and `createDrag(card)` reads them.
  - **`createDrag(mesh)`** reads a Stage's Subject's drags through the scene's input. A plain object first is still the sensor's options.
  - **`StageWardConfig`** types a ward's config on a Stage's Subject. `ward<C>` for a page's `C` still instantiates.

  Solid 2 only.

- befdb96: Variants down a scene's graph (#885): a Stage whose Environment gives its ward a **`StageGraph`** (a Subject's parent, its moves, its place among an ancestor's children, and its descendants) hands variants down that graph, not Solid's component tree.

  - A ward on a Stage's Subject with `variants` and no names of its own follows the nearest ward above its Subject: it starts at the name that ward's `initial` hands down, and moves with its `animate`.
  - Its stagger slot is its place among that ward's Subject's children, whatever order the wards mounted in.
  - Moved to another parent, it follows the ward above it there; a ward above it that starts later is followed then.
  - A material, a uniforms object, a ward with names of its own, and one with `inherit: false` follow no one.

  `StageMembership` gains `parentOf`, the parent a Scene object will join, where it looks for the ward it follows before it has joined. A Stage with no graph is as before; the page's wards are unchanged. Solid 2 only.

- f00549b: A Stage's hooks alone (#927): `wardOnStage`, `createBatchOnStage`, `createHoverOnStage`, `createPressOnStage` and `createDragOnStage` are `ward`, `createBatch` and the sensors for a Stage's Subjects only, with none of the page's code. An Environment's binding re-exports them under the hooks' own names. A three.js scene importing `ward` from `@wardic/three/solid` no longer carries the page's ward and every Feature: 243.1 KB gzipped, against 300.5 through `ward` from `@wardic/solid`, which still takes a scene's object too.
- 788f7b6: A Stage ward's `read` takes its Subject's keys at their types (#939). `StageWard` carries its Subject, and `StageReads`, a generic interface an Environment adds to by declaration merging, says what each of the Subject's keys reads as. With `@wardic/three/solid`, these are each an `Accessor<number>`:

  - `ward(kiln, {}).read("heat")`, a number on a `Group` of your own;
  - `ward(light, {}).read("intensity")`;
  - `ward(mesh, {}).read("roughness")`.

  `undefined` is among it only while an accessor gives no Subject. A key the ward hasn't moved reads what its Subject holds, where it read `undefined` until something animated it, on the server too. `StageRead`, `StageReadKey`, `StageValueOf` and `StageSubjectOf` are its types.

- 3fb4189: A Scene object's ward (#885): **`stageSceneObject(environment)`**, beside `stageWard`, is the ward an Environment's `createSceneObject` builds on. Given a **`StageMembership`** (what joins its Subject to the scene, and what takes it out):

  - it joins its Subject once the ward can start, every key still loading landed, its `initial` drawn in its first frame;
  - it takes `exit`, which plays on its own spine past its owner, from where its Subject is, before its Subject leaves: as its owner ends, or as an accessor gives `undefined` or another Subject, the next entering as the last exits;
  - a Subject given again while its exit plays is taken back: its exit stops, and it returns from where it is;
  - its handle, **`SceneWard`**, tells `exitStart` and `exitComplete` through `next`, `each` and `when`.

  `ward(subject, { exit })` on a Stage's Subject is an error in development naming `createSceneObject`. Solid 2 only.

- 34488ad: `StageValues` (#934): the values a Stage's Subjects take beyond an element's, for a ward's config on one, which an Environment adds to by declaration merging, as it adds its Subjects to `StageSubjects`. With `@wardic/three/solid`, `ward(mesh, { animate: { roughness: 0.2, clearcoat: 1, emissive: "#ff6a00" } })` typechecks: a material's, a light's and a camera's numbers and colours, as three's `animate` takes them. A name in neither is still an error naming it. `StageValueKey` is their names.
- 224641f: A ward on a scene's Subject, and the sensors on one (#884):

  - **`stageWard(environment)`** is the `ward` a Stage hands out: under a `<WardicStage>`, `ward(mesh, config)` moves its Subject as a ward moves an element, with `initial`, `animate` (one still loading held with `held`), `transition`, its own `variants`, `whileHover` and `whileTap` through the Stage's input, its events, `read` and `atom`. Given an accessor, it follows each Subject the accessor gives, with no exit. Other keys are an error in development, naming them.
  - **`createHover(mesh)`** and **`createPress(mesh)`** read the pointer over a Stage's Subject, and pressed on it, through the Stage's input.
  - **`StageWard`** gains `tapped` and `atom`; its events are typed `StageEvents`, each with the Subject as its `element`.

  `@wardic/three/solid`'s `createStage` builds on it. Solid 2 only.

- 82c4147: `ward` takes its element first, and finds a scene's Stage (#884):

  - **`ward(element, config)`** is `ward(config)(element)`, for an element you already have, with `held`: it renders nothing, and while the ward's config is still loading it holds its component's `<Loading>`, so the fallback shows and `<Reveal>` orders it. `w.ward` and a typed instance's `w.ward` take the same form.
  - **`WardicStage`**, a Solid context a scene's Stage is given through (`<WardicStage value={stage}>`), and the `Stage` interface, which names no three.js code. Under one, `ward(subject, config)` hands the Stage a Subject that's its own, or any accessor of one, and `createFrameEffect` runs in the Stage's Host loop. An Environment types its Subjects by adding them to `StageSubjects`. `@wardic/three/solid`'s `createStage` makes a Stage for three.js.

  A config first keeps its meaning, so `ward(config, { parent })` is unchanged. Solid 2 only.

### Patch Changes

- 6f45583: A `WardicConfig` prop from a signal no longer makes Solid 2 report STRICT_READ_UNTRACKED. Its `reducedMotion` and `skipAnimations` are read as each animation starts, an exit's in its presence's effect, and its `transition` at each change of a `createBatch` or a `Reorder.BatchGroup`; an `isValidProp` that reads a signal is read once, as each element is made. Each read is untracked now, which is what it always was: a change applies to the next animation, or to the next element made. `useIsPresent`'s example binds it to an event handler, not to an attribute, which the child's leave disposes before it turns `false`.
- Updated dependencies [e024ef6]
- Updated dependencies [94f0bfa]
- Updated dependencies [56195ee]
- Updated dependencies [7c2c37e]
- Updated dependencies [b78dded]
  - @wardic/core@1.3.0
  - @wardic/dom@1.3.0

## 2.0.1

### Patch Changes

- Updated dependencies [69b558a]
- Updated dependencies [8cb7917]
  - @wardic/dom@1.2.0
  - @wardic/core@1.2.0

## 2.0.0

### Major Changes

- 85f8015: Solid 2's binding is `@wardic/solid`'s root (#566). Solid 2 is stable, so its binding leaves `unstable/`, its API under semver as it was. Solid 1's binding moves to `@wardic/solid/v1`, deprecated and frozen for features: a Solid 1 app changes its imports from `@wardic/solid` to `@wardic/solid/v1`, and it's removed at Wardic's next major. `@wardic/solid/unstable/v2` re-exports the root, deprecated, until then. Every name both deprecated entries export is marked `@deprecated`, so an editor flags the import. `@wardic/solid` now versions on its own, apart from `@wardic/core`, `@wardic/dom` and `@wardic/test`, and depends on the exact `@wardic/core` and `@wardic/dom` it's built with.

### Patch Changes

- 8c19ae6: `correctParentTransform` and `transformViewBoxPoint` are dom's `PagePoint` now, re-exported as before (#795); each takes its element as a selector too. Nothing rendered changes.
- Updated dependencies [8c19ae6]
  - @wardic/dom@1.1.4
  - @wardic/core@1.1.4

## 1.1.3

### Patch Changes

- 42f868d: The gesture callbacks are `@wardic/dom`'s gesture teller, and the drag track's config its builder; no change in behaviour (#793).
- 608e434: The gesture callbacks read the wanted-gesture predicates and a Wardic instance's Features from `@wardic/dom`; no change in behaviour (#793).
- 6db0705: The Reorder items' input, their drag axis and the keyboard reorder's settings and attributes come from `@wardic/dom`; no change in behaviour (#793).
- 5adf533: The Solid 2 binding (`@wardic/solid/unstable/v2`) on Solid's stable 2.0.1 (#566): its peers are `solid-js` `^1.9.13 || ^2.0.0` and `@solidjs/web` `^2.0.0`, and a ward's `read`, `atom`, `settled` and `tapped` work when first called inside a ref, which Solid 2.0 made an owned scope.
- 8169171: Both bindings read an element's Animation controls through core's `controlsOf`; nothing rendered changes (#798).
- f830165: Both providers make a server render's Appear state through dom's `serverAppearUnder`, and both server wards say dom's `OWN_ANIMATION` veto; nothing rendered changes (#794).
- Updated dependencies [8169171]
- Updated dependencies [b5b7a04]
- Updated dependencies [de02b9d]
- Updated dependencies [fcb08e3]
- Updated dependencies [42f868d]
- Updated dependencies [608e434]
- Updated dependencies [6db0705]
  - @wardic/core@1.1.3
  - @wardic/dom@1.1.3

## 1.1.2

### Patch Changes

- 107c9ee: Solid's own modules import core and dom from their homes (#777), with no change an app or a Solid binding author sees. The one-line re-exports the lift (#672) left at `@wardic/solid`'s old paths are gone, and both entries export the same names and types; core's and dom's comments that named them name their readers now.
- Updated dependencies [107c9ee]
  - @wardic/core@1.1.2
  - @wardic/dom@1.1.2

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
  - @wardic/dom@1.1.1

## 1.1.0

### Minor Changes

- efc2c8a: `Reorder.BatchGroup` takes items of different sizes (#714): `itemSize` can be a function, `(item, i) => ({ width, height })`, giving each item its own size. Each item is placed after the sizes before it: below them in a column, beside them in a row, and in a grid (`"xy"`) on rows that break where the next item doesn't fit the group's width, each item at its row's top. The function is called for every item at each change of the list and is tracked, so a size it reads that changes moves the items after it on the group's transition. The server places every item, and a grid lays its items out with `flex-wrap` until its width is read. `columns` with a function is a type error.

  In a column, a size can leave out `width`, as an object (`itemSize={{ height: 48 }}`) or a function's: each item is as wide as the group's content box, with its padding and border inside, so a list fills a responsive container. The group sets no width of its own: each such item is as wide as the group's padding box less the group's padding, read as it mounts, and on the server, until then, `100cqi` in a CSS size container (`container-type: inline-size`), exact there too.

- a0e1a86: `Reorder.BatchGroup` reads its items' sizes from the page when `itemSize` is left out (#714): rows as tall as their text, cards as large as their content. One observer reads every item's size, always on. Until the first sizes are read, on the server and on the client alike, the items are laid out in flow (a flex column, a flex row, or `flex-wrap` rows, the group's `gap` as CSS's), and then each is placed where flow had it, so nothing moves as it hydrates. A size that changes later, from an image loading or text wrapping again, moves the items after it on the group's transition, and the group's own size follows a frame later. In a column, each item is as wide as the group's content box. `columns` with no `itemSize` is a type error. Space the items with `gap`: an item's margins count in flow but not in its place.
- edc9765: `createWardic(features)` makes a Wardic instance (#516): a `w` whose elements, and on Solid 2 whose wards, bring those Features wherever they render, beside the Features their `WardicProvider` and any `LazyWardic` give, and take only their props. Give it Features, presets and lists of them, or a load, `() => import("./drag-feature").then((m) => m.drag)`, which starts on the client the first time one of its elements or wards is made, or a hook is called, and takes effect as it arrives; a failed load is tried again by the next provider that asks. With `layout`, it also returns `useAnimateLayout`, `createInstantLayoutTransition` and `createResetProjection`, which bring it. Its elements render under a `strict` provider.
- 6f8df81: Wardic's spans are now an app's to give: merge `WardicSpans`, from `@wardic/dom`, beside `DomLive` with a tracer installed (the devtools', an OpenTelemetry exporter's) to see each animation, burst of frames, gesture, layout pass and exit in its span. Without it, Wardic opens no spans, and an app ships none of Effect's span code: every app is about 1.8 KB gzipped smaller. With a tracer installed and no `WardicSpans`, each `WardicProvider` warns once in development. Core adds the `Spans` module: `Spans.layer`, which `WardicSpans` is; `Spans.withSpan`, for a binding's own spans; and `Spans.missing`, whether a tracer reads spans nothing gives.
- 0a6c56a: A scroll value from `createScroll`, or a `createTransform` of one through ranges, given to an element's `opacity`, `filter`, `clipPath`, `transform` or a transform key alone in it, is now drawn by the browser with the scroll itself where it has native scroll timelines (Chrome and Edge 115+, Safari 26+, Firefox 159+), so it no longer trails a touch fling or a busy page by a frame or more. It's automatic, and everywhere else, and for a function, a spring or a velocity of a scroll, Wardic draws the value as before. An `animate` target or a gesture that sets the key takes it back while it sets it, and an `animate()` call keeps it where it leaves it. The element's inline style is still written, its `onUpdate` still told, and `getAnimations()` lists the scroll-driven animation. Solid 1's `createScroll` values now carry an Atom each, as Solid 2's do, and `createTransform` through ranges over a value that carries one derives on it, in both bindings.
- 5c1c7ad: The types of a Wardic instance (#516): `WardicInstance<F>`, a `w` whose elements take only the props of Features `F`, and `WardConfigOf<F>`, those props for a component that hands them on. A prop of a Feature the list lacks is typed `NeedsFeature<"name">`, so giving it is a type error that names the Feature; on Solid 2, so is listening for its event on a ward. Each Feature carries its name as a type (`Feature<I, S, N>`), and `domAnimation` and `domMax` are typed as tuples of their Features. `WardicComponent<Tag, F>` and `W<F>`, and on Solid 2 `Ward<C, F>` and `WardicWrapped<P, F>`, take an instance's Features as a parameter whose default, every Feature, leaves them as they were.

  On Solid 2, `ward()` and `w.ward()` reject a key no ward takes beside one it does, as they did alone: `ward({ animate: { opacity: 1 }, whilHover: { scale: 1.1 } })` compiled (#756).

### Patch Changes

- b9ef3be: Hydrating elements look their Appear animations up in one read of the page each time it hydrates, where each element read its own. In Chromium, each element's read cost about as much as the whole page's, so a server-rendered list of a few hundred entering items took hundreds of milliseconds to hydrate. An element the server gave no Appear animation reads nothing, and an element in a shadow root, or a Batch's member there, reads its shadow root's.
- 86639ec: An app with no Batch ships none of a Batch member's hold: what the hold works a Wardic element's spine with is built by the hold, which only `createBatch` brings. A Slim element's app is 0.1 KB gzipped smaller.
- a0e1a86: A `Reorder.BatchGroup` under `box-sizing: border-box`, as a CSS reset makes it, holds its padding and border in the size it writes on itself, read as it mounts and as it's resized: a padded group's items stayed inside it no more. On Solid 1, the first change of the style a group gives its items removes the keys it drops, as every change after it did.
- 1fb7a88: A `Reorder.BatchGroup` works out its items' shared style once, in a memo each item reads, not once an item: what it reads of its element as it mounts and as it's resized re-runs its items only when that style changes. At 400 items on Solid 2, the read at mount re-ran 3 computations, not 402, and its `HUGE_FAN_OUT` warning is gone.
- a3370d6: A production build leaves out development's notes: the `wardic.base` and `wardic.hydration` Debug logs and the `wardic.style` warning are written in development alone, and the errors an app can hit (a `WardicProvider` whose `env` waits as it builds, a `wardic.create` component that doesn't forward its ref) throw one line in production and the full fix in development. A Slim element's app is 1.1 KB gzipped smaller on both bindings.
- 2a3c8c1: An app that never animates imperatively ships none of the code that does: an Imperative animation's track (`createAnimate`'s `animate`, and the Playback controls it returns) is built by the module that runs it, not by every Wardic element. Every app with a Wardic element and no `createAnimate` is 0.5–0.9% smaller: a Slim element's app 0.8 KB gzipped on Solid 1, 0.7 on Solid 2. An app that uses `createAnimate` is 0.4 KB larger.
- 970df9d: On Solid 2, a Wardic instance's ward is still a `Ward`: an app's `Array<Ward>`, or a helper's `(card: Ward) => …`, takes one from the instance's `w.ward()` or from a `wardRef` callback, and the instance's own `next`, `each` and `when` still reject another Feature's event, naming it.
- c20b166: An app without the `layout` Feature ships none of the code that makes a layout node: a Wardic element's layout options and registration now come with `layout`, beside the projection system. A Slim element's app is 1.1 KB gzipped smaller on Solid 1 and 1.2 on Solid 2; an app with `layout` is unchanged.
- 7c7b7ae: The README's quick start makes a Wardic instance, `createWardic(domAnimation)`, under a provider given no Features.
- 25ef8ee: `Reorder.Item` takes a value of any type on both bindings, an object too, as Motion's does: its props no longer meet its value with the `value` attribute of the element it renders, whose type, a string or a number, rejected an object value (#748). The item never handed `value` to its element, so nothing changes at runtime.
- e0bec2c: An app ships less code it never calls. A bundler kept a few of Wardic's module-level helpers and Layers in every app, whether it used them or not, among them `Renderer.applyTo`, `DefaultTransition.layerOneSpring` and `FlushGate.layerInert`; they're now marked so it drops them. A Slim element's app is 0.3 KB gzipped smaller on Solid 1 and 0.4 on Solid 2, and every app is a little smaller.
- 523fe2d: `<AnimatePresence>` keeps SVG children through their exits: a Wardic SVG element directly under it (`wardic.circle`, `w.rect`), a plain `<g>` with one inside, or a keyed `createBatch` member drawn on an SVG element. Each left at once, with no exit, as the presence counted only HTML elements. Under `mode="wait"`, an entering SVG child waits for the leavers, as an HTML one does. Under `mode="popLayout"`, an `<svg>` root is popped out of the flow as an HTML leaver is, beyond Motion's, which pops only HTML elements: in an icon swap, the leaving icon exits over the new one rather than beside it. The SVG elements inside an `<svg>` exit where they are.
- Updated dependencies [ab745db]
- Updated dependencies [fc5918f]
- Updated dependencies [af4239d]
- Updated dependencies [647dc1d]
- Updated dependencies [f0a53ea]
- Updated dependencies [ff7e153]
- Updated dependencies [e0bec2c]
- Updated dependencies [6f8df81]
- Updated dependencies [ff7e153]
  - @wardic/dom@1.1.0
  - @wardic/core@1.1.0

## 1.0.1

### Patch Changes

- Updated dependencies [6d7a15d]
  - @wardic/core@1.0.1
  - @wardic/dom@1.0.1

## 1.0.0

### Major Changes

- 19c093a: Wardic 1.0: Motion for React's API on Solid. The elements (`w.div` and the rest) take Motion's props: `initial`, `animate`, `exit` and `transition`, variants that pass down the tree, hover, press, focus, in view, drag and pan, layout and shared-element animations, and presence. Motion's components keep their names (`AnimatePresence`, `LayoutGroup`, `Reorder`), and its hooks are Solid's `create*` primitives. On Solid 1 at the root; on Solid 2 under `@wardic/solid/unstable/v2`, outside semver until Solid 2 is stable. The docs are at https://wardic.dev.

### Minor Changes

- 6c32276: `createAnimate`'s `animate` takes a Batch, or one member's handle, and returns the same Playback controls an element's call returns: `await` it, pause it, seek its `time`, change its `speed`, `complete`, `cancel` or `stop` it. Each key takes a number for every member, two stops (its first and its target), or a function of the member's index and the Batch's count that gives one or two, so `animate(grid, { x: (i) => colX(i) }, { delay: stagger(0.002) })` moves a thousand members as one call. A later change of a member's key takes it, as a Wardic element's does: that member goes the later change's way, and the call it left doesn't finish. Core's Batch gains `animate`, `play`, `stop`, `cancel` and `durationOf`: a change driven by a Playhead, which lands frame for frame as the change would, backwards too.
- 9acbf07: A Batch's entrance can play from the first paint of a server-rendered page: `appear: true` on `createBatch` (both forms) or on `Reorder.BatchGroup` writes one CSS animation for its members on one set of transitions, each member's own values on its element, and hydration takes each member over where its CSS has got to, at its speed there. Off by default: a Batch that doesn't ask renders its start, as before. A `Reorder.BatchGroup` item's `initial` keys other than `x` and `y` now move to their identity as it enters, so `initial={{ opacity: 0 }}` fades it in; before, it held there.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 78d2073: A keyed `createBatch`'s members exit under `<AnimatePresence>`: `exit: { opacity: 0, transition: { duration: 0.2, delay: stagger(0.03) } }`, or `(item, i, custom) => values`, each leaving element kept on the page until its own exit lands, the members leaving together staggered by their rank among them. An item back while it exits takes its member over where it was, at its speed, its old element gone at once, and `initial={false}` starts the presence's first members at their targets. Core's Batch gains `onMemberLanded`, a driven change's landing member by member; a presence hook's `release(false)` lets its child go at once, uncompleted.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- 27e4ee2: `createBatch` takes a list: `createBatch({ each: () => todos(), key: "id", initial: { opacity: 0 }, animate: (todo, i) => ({ y: i * 48, opacity: 1 }) })`, with `list.member(todo.id)` spread onto each item's element. An item's member enters as its element arrives, from `initial`; a change of the list, or of its order, turns every member once, toward `animate(item, i)` at its index now, each keeping its speed; an item that leaves takes its member with it. `key` is a property's name or a function of the item; `keys` fixes the Batch's keys for a list that starts empty. `createAnimate`'s `animate` takes a keyed Batch and its members' handles.
- e216bb7: `createAnimate`'s `animate` of a Batch member's element moves the member: the Batch's keys in the Batch, as `animate(grid.at(i), …)` does, and every other key as on any element, under one set of controls, so the Batch's next change goes on from where the call left it. A selector or a list of members moves them as one call over them, in the list's order, and its `stagger()` counts the members that move; a plain element in the same list keeps its own delay by its place in it. Through an element, a Batch's key takes a number or two stops, and a transform the Batch draws without having it as a key, such as `rotate` on a Batch of `x` and `y`, is an error naming the key. A member's handle made without its own `style` gives none, so a `style` the element sets before the spread stays on Solid 2.
- ea365ae: A Batch can be a sequence's Segment: `animate([[grid, { y: (i) => [rowY(i) - 40, rowY(i)] }, { delay: stagger(0.01) }], [grid, { x: (i) => colX(order[i]) }, { at: "+0.2" }]])` moves each member through its own stops in the Batch, under the sequence's controls with its other Segments. A key takes a number, `null`, stops, or a function of the member's index and the Batch's count; a Segment's `stagger()` counts its members. A member's element in a Segment of elements moves its Batch keys in the Batch and the rest as any element's. Core's Batch gains `keyframes`, a driven change whose keys each run their own stops as `Machine.keyframes` runs them, and a Sequence's value can be a function of each subject's index and count. A driven change played from partway through now lands its first step there, as a driven machine does, and a tween's or a spring set by its duration's `durationOf` counts the frames its steps take. A driven change played back to its start rests there: a later change of another key no longer moves it.
- 5abbfd4: A server-rendered Batch draws each spread member's start, so a hydrated page doesn't jump: its `initial`'s values, its targets with `initial: false` or, keyed, under `<AnimatePresence initial={false}>`, else nothing, as a Wardic element's, over the element's own `style` given to its handle. A keyed Batch reads its list once on the server. The server checks what the client does, with its messages. `DomBatch.styleOf(values)` gives the `transform` and `opacity` the Batch writer draws.
- 3aa118d: `Reorder.BatchGroup` takes `whileHover` and `whileTap`, its items' Enter and Space pressing them only while the keyboard reorder is off; `exit`, for items leaving under `<AnimatePresence>`; `direction`, a row's and a grid's places mirrored right to left, read from the group's element when it's left out; and a grid's `columns` left out, as many as the group's width holds, read again as it's resized. On a server each item renders at its place, a grid with no `columns` by CSS grid, so hydrating moves nothing. A `Reorder.BatchItem` renders `draggable="false"`, as a `Reorder.Item` does.
- 87ed932: `Reorder.BatchGroup` and `Reorder.BatchItem`, on both bindings, reorder a long list of items of one size as one keyed Batch: each item is a member of the group's Batch, at the place its index gives (`axis`, a column, a row or a grid of `columns`; `itemSize`; `gap`), never measured, so a list of thousands mounts and drags at a Batch's cost. Items reorder by dragging and from the keyboard as a `Reorder.Group`'s do, with the same crossover, announcements, Auto-scroll and events; the DOM follows the order. The item in hand follows the pointer and flies back to its place at its release speed, raised while it's held, and the group's `whileDrag` lays its values over it while it's dragged or lifted. No item listens for input until it's pressed or focused. On Solid 2, `groupRef` hands out the group: `next`, `each` and `when` of its events, `move` and its axis.
- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.

### Patch Changes

- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.
- 85d48bb: A `WardicProvider` whose `env` waits as it builds, such as one with Effect's `DevTools.layer()` in it, fails its first element with an error naming the fix, where it failed with Effect's `AsyncFiberError` and, on Solid 2, halted the reactive system unexplained. A provider builds its `env` at once, so a Layer that waits goes in built: the observability guide's sample now builds the devtools before the app renders, in development alone.
- 2f034cf: A Batch with `whileTap` or a tap event mounts faster, about 0.3 ms less per 1,000 members, back within a plain Batch's mount. Each member's element is still made focusable as it arrives (`tabindex="0"` unless it takes focus of itself), but the Batch now makes it so directly, not through its lazily loaded gesture code, and the check reads only what it needs, for every Wardic element with a press too. `@wardic/dom/KeyboardPress` is new: its `makeFocusable` is `DomInput.makeFocusable`, in a module of its own, so a binding can call it without loading the DOM's input.
- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.
- 822a709: On Solid 2, a keyboard lift and drop no longer re-run a `Reorder.Item`'s target when the item has no `whileDrag` of its own: it resolved the same either way, and Solid's development build could report the wasted work (`WASTED_RECOMPUTE`).
- 046e352: A child exiting in an `<AnimatePresence>` keeps its place in Motion's order when the list is reordered during its exit. It used to stay where it was, between the moved items, until its exit ended: `[a, b, c]` to `[a, c]`, then `[c, a]` while b fades out, drew `c b a`, where Motion draws `c a b`. On Solid 1 one exiting child was enough. On Solid 2 it took two. Under `mode="popLayout"` too. A list emptied beside a sibling element, such as a footer item after the presence, also keeps its exiting children before that sibling now, where they could land after it.
- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.
- 831e46b: A `Reorder.BatchItem` mounts in less time. On Solid 1 its element is made as `<Dynamic>` makes one, without its props merged, and its style, tab stop and `aria-describedby` are the group's, written once as it's made and again by the group when they change; an item with its own keeps them, over the group's. On both bindings the keyboard instructions' id is the group's, once for every item.
- 09d24ef: `Reorder.Group` and `Reorder.BatchGroup` take `values` from a store. The keyboard reorder no longer drops its item after one step, an app's own change while an item is lifted drops it at its new place, a drag goes on past its first crossover, and an app's reorder of the store in place animates, on both bindings. The Reorder controller tells the order it asked for by its items, not its array.
- 05bbb5f: The `solid` export condition points at JSX entries, `dist/solid/index.jsx` and `dist/solid/unstable/v2/index.jsx`, as other Solid libraries' do: every module that imports or re-exports a component is a `.tsx` module, so it ships as `.jsx` for the app's Solid compiler. The `browser`, `server` and `types` entries are unchanged.
- 5cba5dc: A Solid 2 app's client bundle no longer carries the server render's code: about 8 KB gzipped less in every app (the Slim element's, 132.3 → 123.9 KB). The provider chose its server or client side through a call a bundler can't see through, so both shipped.
- c4b2dc4: An element's spring legs write its values in place instead of copying them every frame, and a `createAnimate` scope keeps its animations in flight in a set instead of copying its list at every start and end. On 1,000 elements, all retargeted at once through `createAnimate`, starting them takes 26–52% less time, a frame 7–19% less, and a frame allocates 64% fewer bytes. Nothing an animation draws changes.
- 922e993: An element's spring animation stops copying its velocities every frame, and reads them only when a new animation, a handoff or an exit needs them. On 1,000 elements springing at once, a frame allocates about a third fewer bytes. `Machine.springValues` gives its Frame's keys by index too (`keys`, `positions`, `velocities`, typed `Frame.SpringValues`), and takes `records: "value"` to skip writing its velocity record. `Machine.toStream` emits a `springValues` Frame's records alone.
- 4adf83e: `VERSION` is the package's own version: 1.0.0-rc.1 exported `"0.1.0-alpha.0"`.
- Updated dependencies [18d6656]
- Updated dependencies [2fe83eb]
- Updated dependencies [6c32276]
- Updated dependencies [cbf7e3d]
- Updated dependencies [3c42ac4]
- Updated dependencies [e507fab]
- Updated dependencies [3aa118d]
- Updated dependencies [1c8385e]
- Updated dependencies [78d2073]
- Updated dependencies [7a5ca37]
- Updated dependencies [ea365ae]
- Updated dependencies [5abbfd4]
- Updated dependencies [3228bd5]
- Updated dependencies [81af468]
- Updated dependencies [18cd165]
- Updated dependencies [a6dc7c6]
- Updated dependencies [84305f5]
- Updated dependencies [7dce957]
- Updated dependencies [2f034cf]
- Updated dependencies [4acfef6]
- Updated dependencies [b029b07]
- Updated dependencies [8bc596b]
- Updated dependencies [3aa118d]
- Updated dependencies [21c6d2a]
- Updated dependencies [9bbb98c]
- Updated dependencies [2de6a9a]
- Updated dependencies [615a5af]
- Updated dependencies [9252f04]
- Updated dependencies [09d24ef]
- Updated dependencies [8276e4a]
- Updated dependencies [6159db2]
- Updated dependencies [6cea6fa]
- Updated dependencies [922e993]
- Updated dependencies [4adf83e]
- Updated dependencies [19c093a]
- Updated dependencies [19c093a]
  - @wardic/core@1.0.0
  - @wardic/dom@1.0.0

## 1.0.0-rc.11

### Patch Changes

- a6dc7c6: Tested on Effect 4.1.4 and Solid 2.0.0-rc.21: each package's `effect` peer is `^4.1.4`, and `@wardic/solid`'s `solid-js` and `@solidjs/web` peers take Solid 2 from `^2.0.0-rc.21` (Solid 1's is unchanged, `^1.9.13`). On `@wardic/solid/unstable/v2`, an element renders under a root in place of `createOwner`, which rc.21 took out of `solid-js`'s types.
- Updated dependencies [a6dc7c6]
  - @wardic/core@1.0.0-rc.11
  - @wardic/dom@1.0.0-rc.11

## 1.0.0-rc.10

### Minor Changes

- 6c32276: `createAnimate`'s `animate` takes a Batch, or one member's handle, and returns the same Playback controls an element's call returns: `await` it, pause it, seek its `time`, change its `speed`, `complete`, `cancel` or `stop` it. Each key takes a number for every member, two stops (its first and its target), or a function of the member's index and the Batch's count that gives one or two, so `animate(grid, { x: (i) => colX(i) }, { delay: stagger(0.002) })` moves a thousand members as one call. A later change of a member's key takes it, as a Wardic element's does: that member goes the later change's way, and the call it left doesn't finish. Core's Batch gains `animate`, `play`, `stop`, `cancel` and `durationOf`: a change driven by a Playhead, which lands frame for frame as the change would, backwards too.
- 9acbf07: A Batch's entrance can play from the first paint of a server-rendered page: `appear: true` on `createBatch` (both forms) or on `Reorder.BatchGroup` writes one CSS animation for its members on one set of transitions, each member's own values on its element, and hydration takes each member over where its CSS has got to, at its speed there. Off by default: a Batch that doesn't ask renders its start, as before. A `Reorder.BatchGroup` item's `initial` keys other than `x` and `y` now move to their identity as it enters, so `initial={{ opacity: 0 }}` fades it in; before, it held there.
- e507fab: `createBatch` animates many elements on the same keys as one Batch, on Solid 1 and Solid 2: a list, a grid or a chart's points that move together. Give it a `count`, each member's targets as `animate(i)` (tracked, so a change turns every member at once, from where it is and at the speed it has), an optional `initial` and a `transition`, then spread `grid.at(i)` onto each element. A change of a thousand members costs about what one element's does, and `delay: stagger()` counts the members a change moves. Its keys are the transforms and `opacity`, as numbers, and its transitions are a Wardic element's: each key's own, the Default transition, reduced motion and `skipAnimations`. On Solid 2, `grid.settled()` is pending while members move; on Solid 1, `onAnimationStart` and `onAnimationComplete` say so. `@wardic/dom` gains `DomBatch`, which draws a Batch's members as Wardic's renderer draws the same values, and `@wardic/core`'s Batch gains `replace` (a member drawn on a new Subject, its state kept) and `isMoving`, and its changes can give each member its own transition and say how many members they set off.
- 1c8385e: A Batch member's element can be a Wardic element, `<w.div {...grid.at(i)} drag whileTap={{ scale: 0.95 }} />`: the latest driver takes a key. As one of its legs starts on a transform key, or its drag starts, it takes the member's `transform` (or `opacity`) from the Batch at its value and speed, and the Batch takes it back, from there, toward its targets, as its last leg on it ends or its drag's release rests, or at the Batch's next change that moves it. An element given two Batches' handles, and `layout` or `layoutId` on a member's Wardic element, are errors naming the element. Core's `Batch.retarget` takes `from` and `velocity`, starting keys there at that speed onto the targets they have, and `Batch.target` reads a member's target; the Flush gate's `release` takes `keep`, properties another writer draws next.
- 78d2073: A keyed `createBatch`'s members exit under `<AnimatePresence>`: `exit: { opacity: 0, transition: { duration: 0.2, delay: stagger(0.03) } }`, or `(item, i, custom) => values`, each leaving element kept on the page until its own exit lands, the members leaving together staggered by their rank among them. An item back while it exits takes its member over where it was, at its speed, its old element gone at once, and `initial={false}` starts the presence's first members at their targets. Core's Batch gains `onMemberLanded`, a driven change's landing member by member; a presence hook's `release(false)` lets its child go at once, uncompleted.
- 7a5ca37: A Batch's members hover and press: `createBatch`'s `whileHover` and `whileTap` take values with a `transition`, or a function of a member's index (keyed: its item and index), each member's layered over `animate`'s targets as a Wardic element's Override stack is, a Batch change mid-gesture moving only the keys the gesture doesn't hold. Enter and Space press a focused member, whose element takes `tabindex="0"`. Solid 1 has `onHoverStart`, `onHoverEnd`, `onTapStart`, `onTap` and `onTapCancel`; Solid 2 `next` and `when` of `hoverStart`, `hoverEnd`, `pressStart`, `tap` and `tapCancel`, each with the member's `i` and `item`. A Batch listens from one source each, its gesture code loaded at its first need. Core's `InputSource` gains optional `pointerAmong` and `focusAmong` feeds over many targets, which the DOM's input gives, and `Recognizer.watchHoverAmong` and `watchPressAmong` watch them; `TestInput.pushable`'s `pushTo` and `pushFocusTo` feed them.
- 27e4ee2: `createBatch` takes a list: `createBatch({ each: () => todos(), key: "id", initial: { opacity: 0 }, animate: (todo, i) => ({ y: i * 48, opacity: 1 }) })`, with `list.member(todo.id)` spread onto each item's element. An item's member enters as its element arrives, from `initial`; a change of the list, or of its order, turns every member once, toward `animate(item, i)` at its index now, each keeping its speed; an item that leaves takes its member with it. `key` is a property's name or a function of the item; `keys` fixes the Batch's keys for a list that starts empty. `createAnimate`'s `animate` takes a keyed Batch and its members' handles.
- e216bb7: `createAnimate`'s `animate` of a Batch member's element moves the member: the Batch's keys in the Batch, as `animate(grid.at(i), …)` does, and every other key as on any element, under one set of controls, so the Batch's next change goes on from where the call left it. A selector or a list of members moves them as one call over them, in the list's order, and its `stagger()` counts the members that move; a plain element in the same list keeps its own delay by its place in it. Through an element, a Batch's key takes a number or two stops, and a transform the Batch draws without having it as a key, such as `rotate` on a Batch of `x` and `y`, is an error naming the key. A member's handle made without its own `style` gives none, so a `style` the element sets before the spread stays on Solid 2.
- ea365ae: A Batch can be a sequence's Segment: `animate([[grid, { y: (i) => [rowY(i) - 40, rowY(i)] }, { delay: stagger(0.01) }], [grid, { x: (i) => colX(order[i]) }, { at: "+0.2" }]])` moves each member through its own stops in the Batch, under the sequence's controls with its other Segments. A key takes a number, `null`, stops, or a function of the member's index and the Batch's count; a Segment's `stagger()` counts its members. A member's element in a Segment of elements moves its Batch keys in the Batch and the rest as any element's. Core's Batch gains `keyframes`, a driven change whose keys each run their own stops as `Machine.keyframes` runs them, and a Sequence's value can be a function of each subject's index and count. A driven change played from partway through now lands its first step there, as a driven machine does, and a tween's or a spring set by its duration's `durationOf` counts the frames its steps take. A driven change played back to its start rests there: a later change of another key no longer moves it.
- 5abbfd4: A server-rendered Batch draws each spread member's start, so a hydrated page doesn't jump: its `initial`'s values, its targets with `initial: false` or, keyed, under `<AnimatePresence initial={false}>`, else nothing, as a Wardic element's, over the element's own `style` given to its handle. A keyed Batch reads its list once on the server. The server checks what the client does, with its messages. `DomBatch.styleOf(values)` gives the `transform` and `opacity` the Batch writer draws.
- 3aa118d: `Reorder.BatchGroup` takes `whileHover` and `whileTap`, its items' Enter and Space pressing them only while the keyboard reorder is off; `exit`, for items leaving under `<AnimatePresence>`; `direction`, a row's and a grid's places mirrored right to left, read from the group's element when it's left out; and a grid's `columns` left out, as many as the group's width holds, read again as it's resized. On a server each item renders at its place, a grid with no `columns` by CSS grid, so hydrating moves nothing. A `Reorder.BatchItem` renders `draggable="false"`, as a `Reorder.Item` does.
- 87ed932: `Reorder.BatchGroup` and `Reorder.BatchItem`, on both bindings, reorder a long list of items of one size as one keyed Batch: each item is a member of the group's Batch, at the place its index gives (`axis`, a column, a row or a grid of `columns`; `itemSize`; `gap`), never measured, so a list of thousands mounts and drags at a Batch's cost. Items reorder by dragging and from the keyboard as a `Reorder.Group`'s do, with the same crossover, announcements, Auto-scroll and events; the DOM follows the order. The item in hand follows the pointer and flies back to its place at its release speed, raised while it's held, and the group's `whileDrag` lays its values over it while it's dragged or lifted. No item listens for input until it's pressed or focused. On Solid 2, `groupRef` hands out the group: `next`, `each` and `when` of its events, `move` and its axis.

### Patch Changes

- 2f034cf: A Batch with `whileTap` or a tap event mounts faster, about 0.3 ms less per 1,000 members, back within a plain Batch's mount. Each member's element is still made focusable as it arrives (`tabindex="0"` unless it takes focus of itself), but the Batch now makes it so directly, not through its lazily loaded gesture code, and the check reads only what it needs, for every Wardic element with a press too. `@wardic/dom/KeyboardPress` is new: its `makeFocusable` is `DomInput.makeFocusable`, in a module of its own, so a binding can call it without loading the DOM's input.
- 831e46b: A `Reorder.BatchItem` mounts in less time. On Solid 1 its element is made as `<Dynamic>` makes one, without its props merged, and its style, tab stop and `aria-describedby` are the group's, written once as it's made and again by the group when they change; an item with its own keeps them, over the group's. On both bindings the keyboard instructions' id is the group's, once for every item.
- 09d24ef: `Reorder.Group` and `Reorder.BatchGroup` take `values` from a store. The keyboard reorder no longer drops its item after one step, an app's own change while an item is lifted drops it at its new place, a drag goes on past its first crossover, and an app's reorder of the store in place animates, on both bindings. The Reorder controller tells the order it asked for by its items, not its array.
- 05bbb5f: The `solid` export condition points at JSX entries, `dist/solid/index.jsx` and `dist/solid/unstable/v2/index.jsx`, as other Solid libraries' do: every module that imports or re-exports a component is a `.tsx` module, so it ships as `.jsx` for the app's Solid compiler. The `browser`, `server` and `types` entries are unchanged.
- Updated dependencies [2fe83eb]
- Updated dependencies [6c32276]
- Updated dependencies [cbf7e3d]
- Updated dependencies [3c42ac4]
- Updated dependencies [e507fab]
- Updated dependencies [3aa118d]
- Updated dependencies [1c8385e]
- Updated dependencies [78d2073]
- Updated dependencies [7a5ca37]
- Updated dependencies [ea365ae]
- Updated dependencies [5abbfd4]
- Updated dependencies [3228bd5]
- Updated dependencies [81af468]
- Updated dependencies [18cd165]
- Updated dependencies [2f034cf]
- Updated dependencies [3aa118d]
- Updated dependencies [2de6a9a]
- Updated dependencies [615a5af]
- Updated dependencies [9252f04]
- Updated dependencies [09d24ef]
  - @wardic/dom@1.0.0-rc.10
  - @wardic/core@1.0.0-rc.10

## 1.0.0-rc.9

### Patch Changes

- b029b07: An element with `layoutRoot` or `layoutScroll` but no `layout` or `layoutId` no longer animates its own layout, as with Motion. A `layoutRoot` alone now moves with a parent's layout animation instead of holding its new place, while still being the frame its children's layout animations are measured against. A `layoutScroll` alone moves to its new place at once instead of animating there, and still keeps its scroll out of its children's layout animations. Add `layout` to either for the previous behaviour: a `layout layoutRoot` stays at its new place while its parent animates. `Projection.LayoutMode` gains `false` for a node with no layout animation of its own. A keyed presence child that takes over from its leaving element starts no layout animation when its `layout` mode leaves nothing to move, as with Motion.
- 046e352: A child exiting in an `<AnimatePresence>` keeps its place in Motion's order when the list is reordered during its exit. It used to stay where it was, between the moved items, until its exit ended: `[a, b, c]` to `[a, c]`, then `[c, a]` while b fades out, drew `c b a`, where Motion draws `c a b`. On Solid 1 one exiting child was enough. On Solid 2 it took two. Under `mode="popLayout"` too. A list emptied beside a sibling element, such as a footer item after the presence, also keeps its exiting children before that sibling now, where they could land after it.
- Updated dependencies [18d6656]
- Updated dependencies [84305f5]
- Updated dependencies [4acfef6]
- Updated dependencies [b029b07]
- Updated dependencies [8bc596b]
- Updated dependencies [8276e4a]
  - @wardic/core@1.0.0-rc.9
  - @wardic/dom@1.0.0-rc.9

## 1.0.0-rc.8

### Patch Changes

- 822a709: On Solid 2, a keyboard lift and drop no longer re-run a `Reorder.Item`'s target when the item has no `whileDrag` of its own: it resolved the same either way, and Solid's development build could report the wasted work (`WASTED_RECOMPUTE`).
- 922e993: An element's spring animation stops copying its velocities every frame, and reads them only when a new animation, a handoff or an exit needs them. On 1,000 elements springing at once, a frame allocates about a third fewer bytes. `Machine.springValues` gives its Frame's keys by index too (`keys`, `positions`, `velocities`, typed `Frame.SpringValues`), and takes `records: "value"` to skip writing its velocity record. `Machine.toStream` emits a `springValues` Frame's records alone.
- Updated dependencies [922e993]
  - @wardic/core@1.0.0-rc.8
  - @wardic/dom@1.0.0-rc.8

## 1.0.0-rc.7

### Patch Changes

- c4b2dc4: An element's spring legs write its values in place instead of copying them every frame, and a `createAnimate` scope keeps its animations in flight in a set instead of copying its list at every start and end. On 1,000 elements, all retargeted at once through `createAnimate`, starting them takes 26–52% less time, a frame 7–19% less, and a frame allocates 64% fewer bytes. Nothing an animation draws changes.
  - @wardic/core@1.0.0-rc.7
  - @wardic/dom@1.0.0-rc.7

## 1.0.0-rc.6

### Patch Changes

- 9bbb98c: Wardic imports Effect's `Atom` and `AtomRegistry` by their own paths, not through the `effect/reactivity` barrel. A dev server pre-bundles dependencies without tree-shaking, so the barrel carried Effect's HTTP and RPC code into every app's development build: about 0.5 MB less there now (Vite's pre-bundled chunk for a Solid 2 app with `domMax`, 2.0 → 1.5 MB). A production build ships the same code as before.
- Updated dependencies [9bbb98c]
  - @wardic/core@1.0.0-rc.6
  - @wardic/dom@1.0.0-rc.6

## 1.0.0-rc.5

### Minor Changes

- 6159db2: A container's scroll leaves the Probe: core's `ScrollSource` service holds it, with its types: `ScrollSource.Options`, `Scroll` and `Axis`, which were `Probe.ScrollOptions`, `Scroll` and `ScrollAxis`, the DOM's is `DomScrollSource.layer`, and `@wardic/test`'s Probe layers give one beside the Probe. `LiveValue.scroll` needs a `ScrollSource`. In the Solid bindings, the new `scroll` Feature builds it, the Environment's when it gives one, else the DOM's, and `createScroll` brings it itself, so app code doesn't change and an app that reads no scroll ships none of its code: about 1.7 KB gzipped less.

### Patch Changes

- 5cba5dc: A Solid 2 app's client bundle no longer carries the server render's code: about 8 KB gzipped less in every app (the Slim element's, 132.3 → 123.9 KB). The provider chose its server or client side through a call a bundler can't see through, so both shipped.
- Updated dependencies [7dce957]
- Updated dependencies [6159db2]
- Updated dependencies [6cea6fa]
  - @wardic/core@1.0.0-rc.5
  - @wardic/dom@1.0.0-rc.5

## 1.0.0-rc.4

### Patch Changes

- 85d48bb: A `WardicProvider` whose `env` waits as it builds, such as one with Effect's `DevTools.layer()` in it, fails its first element with an error naming the fix, where it failed with Effect's `AsyncFiberError` and, on Solid 2, halted the reactive system unexplained. A provider builds its `env` at once, so a Layer that waits goes in built: the observability guide's sample now builds the devtools before the app renders, in development alone.
  - @wardic/core@1.0.0-rc.4
  - @wardic/dom@1.0.0-rc.4

## 1.0.0-rc.3

### Patch Changes

- Updated dependencies [21c6d2a]
  - @wardic/core@1.0.0-rc.3
  - @wardic/dom@1.0.0-rc.3

## 1.0.0-rc.2

### Patch Changes

- 4adf83e: `VERSION` is the package's own version: 1.0.0-rc.1 exported `"0.1.0-alpha.0"`.
- Updated dependencies [4adf83e]
  - @wardic/dom@1.0.0-rc.2
  - @wardic/core@1.0.0-rc.2

## 1.0.0-rc.1

### Major Changes

- 19c093a: Wardic 1.0: Motion for React's API on Solid. The elements (`w.div` and the rest) take Motion's props: `initial`, `animate`, `exit` and `transition`, variants that pass down the tree, hover, press, focus, in view, drag and pan, layout and shared-element animations, and presence. Motion's components keep their names (`AnimatePresence`, `LayoutGroup`, `Reorder`), and its hooks are Solid's `create*` primitives. On Solid 1 at the root; on Solid 2 under `@wardic/solid/unstable/v2`, outside semver until Solid 2 is stable. The docs are at https://wardic.dev.

### Patch Changes

- Updated dependencies [19c093a]
- Updated dependencies [19c093a]
  - @wardic/core@1.0.0-rc.1
  - @wardic/dom@1.0.0-rc.1
