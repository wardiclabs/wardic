# @wardic/three

## 2.0.0-next.10

### Patch Changes

- @wardic/core@1.5.0-next.10
- @wardic/object@1.5.0-next.10

## 2.0.0-next.9

### Patch Changes

- Updated dependencies [fcf9eaf]
  - @wardic/core@1.5.0-next.9
  - @wardic/object@1.5.0-next.9

## 2.0.0-next.8

### Major Changes

- cacd8d3: `@wardic/three/solid` is gone: a scene's Solid hooks are `@wardic/solid/three`, wards first (solid-next, a prerelease to try; the Stage API rethink).

  - **Removed:** the `./solid` entry and everything it exported: `createStage` and its Stage's members (`stage.createWard`, `createFrameEffect`, `animate`, `member`, `createWards`, `createPresence`, `createGrip`), `ward`, `createHover`, `createPress`, `createDrag`, `createSceneObject`, `createBatch`, `createFrameEffect`, `createRune`, `createRuneWith`, `stageDrag`, `stageBatches`, `stageLists`, `<WardicStage>` and `TestStage`. With it go the package's optional peers on `@wardic/solid`, `solid-js` and `@solidjs/web`.
  - **In its place,** from `@wardic/solid/three`, which takes this package as a peer: `createStage`, `createWard` and `stage.attach(ward, subject, { parent, dispose })`, `createWards`, `createPresence`, `createGrip`, `createFrameEffect`, `animate`, `createRune`, `createRuneWith`, `createBatch`, `stageDrag`, `stageBatches`, `<WardicStage>` and `TestStage`.
  - **Its own version from here.** `@wardic/three` is three.js's Environment alone (`WardicThree`, `ThreeInput`, `ThreeDrag`, `ThreeInstances`, `ThreeRenderer`, `ThreeValues`, `ThreeColours` and `TestStage`), and is no longer versioned with `@wardic/core`, `@wardic/dom`, `@wardic/test`, `@wardic/foldkit` and `@wardic/object`.

### Patch Changes

- 343f894: `@wardic/solid/three`'s `createFrameEffect`, and a Stage's Frame effects in the order they were made.

  - **`createFrameEffect(compute, apply)`** is an import, and runs in the frame of the Stage of the ward `compute` reads: `createFrameEffect(vase.read("y"), …)`, or a compute that reads one. Its wards are found once, as it's made, and any read of a ward counts, its state's too (`vase.hovering()`). One that reads no ward names its Stage first, `createFrameEffect(stage, compute, apply)`; one whose wards are on two Stages is an error, at the attach that makes it so. One whose owner has ended before its ward is attached is never made.
  - **A Stage's Frame effects run in the order they were made,** whichever wards they read and whenever each ward was attached: one made before its ward had a Stage takes its place among the others as that ward is attached.
  - **`animate`** takes a sequence whose steps are wards, and refuses a Subject as it is, as a step or alone: a mesh that's only animated gets a ward, `createWard()`, attached.

  In core, `FrameEffects` gains `addMade(effect, made)`, for an effect added later than it was made: `made` says when that was, by a count its adder keeps, and the effect runs after every one made before it and before every one made after, however late it's added. `add(effect)` is as it was, in what it takes and what it costs: its effects run after every one `addMade` took, in the order added. A Stage's Frame effects carry `addMade` beside `add` and `request` (`@wardic/object`'s Stage Environment, `@wardic/three`'s Stage, and the Stage contract in `@wardic/solid`), so a Stage of your own adds it.

- Updated dependencies [b97e5b1]
- Updated dependencies [cd23e40]
- Updated dependencies [87d949a]
- Updated dependencies [d5ad6a3]
- Updated dependencies [7f7cd50]
- Updated dependencies [29b15c2]
- Updated dependencies [c13b967]
- Updated dependencies [c5dc2c1]
- Updated dependencies [11e5748]
- Updated dependencies [343f894]
- Updated dependencies [99fe9b4]
  - @wardic/core@1.5.0-next.8
  - @wardic/object@1.5.0-next.8

## 1.5.0-next.7

### Patch Changes

- Updated dependencies [7acda54]
- Updated dependencies [d162d64]
- Updated dependencies [aa185b0]
- Updated dependencies [89653b4]
  - @wardic/core@1.5.0-next.7
  - @wardic/object@1.5.0-next.7

## 1.5.0-next.6

### Minor Changes

- a53bced: `stage.animate` takes a ward the Stage's hooks made (solid-next, a prerelease to try; the Stage round, step 3): `stage.animate(crate, { y: 2 })` moves the ward's mesh and holds `y` until the ward's own target for it changes, and `stage.animate([[crate, { y: 2 }], [row, { y: 3 }]])` plays a sequence of them. A ward that's leaving, or whose accessor gives no Subject yet, starts nothing. Its target is checked by the Subject's values, so a misspelt key is an error. A `TestStage`'s `animate` is the Stage's too.
- 78ec49f: Development points from the page to a Stage (solid-next, a prerelease to try; the Stage round, step 8). `WARDIC_STAGE_SUBJECT_ON_THE_PAGE` is a new code. It covers the page's `createWard` handed a scene's Subject (an object with an `is…` flag, as three.js's are), as a rune or as its `subject`, which development refuses and points at `stage.createWard(mesh, …)`. It covers the page's `createPresence` and `createGrip` handed a Stage's ward, pointing at the Stage's own. And it covers the page's `animate` handed either: the run starts nothing, and development reports it once for each, pointing at `stage.animate`. A Stage's member that its features didn't bring (`createWards` and `createPresence` without `stageLists`, `createGrip` without `stageDrag`) throws `WARDIC_FEATURE_MISSING` in development, naming the feature, where before it wasn't a function. A build carries none of this.
- 497f87b: A Stage's ward takes a function rune (solid-next, a prerelease to try; the Stage round, step 5): `createRune((ward) => config)` from `@wardic/three/solid` is handed the Stage's ward it's given to, read as the finished ward where it's followed (a target's accessor, a memo, an effect, a listener), so `animate: () => ({ scale: 1 + Number(ward.hovering()) / 2 })` follows its hover. Its `ward.drag` hears the two of the page's a scene's Subject has: `onSample`, each sample of its Stage's drag (`stageDrag`), and `onPress`, a press on its Subject through the scene's raycast, each until the owner it's given under ends. A list's rows and a presence take one too. A function rune is typed by the wards it's made for: the page's isn't a Stage's, whose `ward.drag` has no `onKey`, and a Stage's isn't the page's; each is a type error that says so.
- 2ae4377: A Stage has grips (solid-next, a prerelease to try; the Stage round, step 6): `stageDrag` brings `stage.createGrip(row)`, a rune for a handle's own ward, as the page's `createGrip(row)` is. A press on the grip's mesh starts `row`'s drag, and while the grip is on show `row` drags from its grips alone. The grip's mesh is `row`'s or a child of it, so `stage.createWard(handle, stage.createGrip(crate))` drags the crate by its handle. Development says so of a grip whose mesh isn't under its row's (`WARDIC_GRIP_OUTSIDE_ROW`), and of a grip of a ward that doesn't drag (`WARDIC_GRIP_ROW_DOESNT_DRAG`), which its types refuse too. A Stage's ward, list rows and presence carry the page's mark of a ward that drags. `ThreeDrag`'s handlers take a `listen` predicate, which picks the downs that start a drag, and `ThreeDrag` gives `hitOf(down)` and `within(object, ancestor)`.
- 4a66a36: A Stage has a membership rune (solid-next, a prerelease to try; the Stage round, step 7): `stage.member({ parent?, dispose? })`, on every Stage and TestStage. A ward given it puts its object in the scene once it's on show, drawn from its `initial` in its first frame. The object joins the `parent` given, else the one it has, else the Stage's scene. It leaves once it's off show: its `show` has hidden it and its exit has landed, a list's row has gone, or its owner has ended. Shown again, it joins where it was. With `dispose: true`, its geometries and materials, and its descendants', are disposed once it has left. A ward without it moves its object where it is, and nothing joins, leaves or hides it. A material's ward given it joins nothing. `createSceneObject` and `stage.member` share how the parent is found.
- 0a571f2: `createStage` gives its Stage the hooks as its own (solid-next, a prerelease to try; the Stage round, step 2): `stage.createWard` and `stage.createFrameEffect` are always there, and `stage.createWards` and `stage.createPresence` come with the new `stageLists` feature, so the Stage's type follows its features and an app that doesn't list one carries none of it. Each member still works taken off the Stage (`const { createWard } = stage`). A `TestStage` takes the same features. `@wardic/three/solid` exports `createRune` and `createRuneWith`, typed by a Stage's Subjects, and the types `StageHookWard`, `StageRowWard`, `StageMembers` and `StageListMembers`.
- b44efc3: A ward on a Stage's Subject hears a pan (solid-next, a prerelease to try; the Stage round, step 4): `panSessionStart`, `panStart`, `pan` and `panEnd`, by `next`, `each` and `when`, as a ward on an element hears them. A pan is a press and a move on its Subject, through the scene's raycast, that moves nothing, so a dial turns by it: `stage.createFrameEffect(dial.when("pan"), (info) => …)`. Its recognizer starts only once a `next`, `each` or `when` asks for a pan.

### Patch Changes

- 3c65172: A ward the hooks make on a three.js Stage now keeps its config live (solid-next, a prerelease to try; the Stage round, step 1). The colour split copied the config, which read each of the hooks' getters once. So a `show` ward on a scene never left for its exit, and a list's rows and a presence's values never left either. A key given by a getter now stays a getter, split as it's read.
- bd4797b: `ward.on(name, fn)`: a ward's events and its exits, each to `fn` as it's told, wherever the ward is, its component ended or not, until the stop it returns or the ward has gone. Each call runs under an owner Wardic keeps for it, so an effect or an `onCleanup` made in `fn` is owned: ended as the next call begins, and once the listener ends. A hooks ward has it, a function rune's ward (from its body too), a Stage's ward and a Scene object's, and so do the list `createWards` returns, `createPresence`'s value and a presence handle or scope. On a server it's a no-op.

  **Breaking, for anyone on 3.0.0-next.5:** a ward's `when` no longer takes its exits. An effect over `when("exitStart")` or `when("exitComplete")` ran only while its component lived, and a leave often outlasts it: under a `<Presence>`, Solid ends the component as its exit starts, and the last ward to land in a leaving row or presence value ends with it, so the effect never ran. It's a type error now, and in plain JavaScript it throws `WARDIC_EXIT_WHEN`, naming `on`. Move `createEffect(ward.when("exitStart"), fn)` to `ward.on("exitStart", fn)`. A list's and a presence's own `when` of their exits are as they were. `WARDIC_EXIT_WHEN_UNDER_PRESENCE` is gone with the case it warned of.

  - @wardic/core@1.5.0-next.6
  - @wardic/object@1.5.0-next.6

## 1.5.0-next.5

### Patch Changes

- @wardic/core@1.5.0-next.5
- @wardic/object@1.5.0-next.5

## 1.5.0-next.4

### Patch Changes

- Updated dependencies [19aea02]
- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/core@1.5.0-next.4
  - @wardic/object@1.5.0-next.4

## 1.5.0-next.3

### Minor Changes

- 6dba4e3: `@wardic/solid` and `@wardic/three` install alone (#1066): `npm install @wardic/solid@next` is the whole install, and `@wardic/three three` a three app's. `effect` is their dependency now, in the range the peer had (`^4.1.4`), so an app never installs Effect, imports it or meets it in the types it writes; `@wardic/dom` already was `@wardic/solid`'s. An app that installs `effect` itself keeps working: its copy is the packages' while its version is in that range. One outside it is a second copy, and a second Effect in the bundle: the Solid 2 Start page says how to check (`npm ls effect`), dedupe, and force one version (`overrides`, `resolutions`). `@wardic/core`, `@wardic/dom`, `@wardic/object` and `@wardic/test` keep `effect` as a peer, for binding and Environment authors.

### Patch Changes

- @wardic/core@1.5.0-next.3
- @wardic/object@1.5.0-next.3

## 1.5.0-next.2

### Patch Changes

- Updated dependencies [e323e0e]
- Updated dependencies [53f83c9]
  - @wardic/core@1.5.0-next.2
  - @wardic/object@1.5.0-next.2

## 1.5.0-next.1

### Patch Changes

- Updated dependencies [62886c5]
  - @wardic/core@1.5.0-next.1
  - @wardic/object@1.5.0-next.1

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
  - @wardic/object@1.5.0-next.0

## 1.4.4

### Patch Changes

- Updated dependencies [ea9e97d]
- Updated dependencies [ce51bcc]
- Updated dependencies [6b3cf63]
- Updated dependencies [b0d236d]
  - @wardic/core@1.4.4
  - @wardic/object@1.4.4

## 1.4.3

### Patch Changes

- @wardic/core@1.4.3
- @wardic/object@1.4.3

## 1.4.2

### Patch Changes

- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/core@1.4.2
  - @wardic/object@1.4.2

## 1.4.1

### Patch Changes

- Updated dependencies [e452d96]
  - @wardic/core@1.4.1
  - @wardic/object@1.4.1

## 1.4.0

### Patch Changes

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

- Updated dependencies [2d918f6]
- Updated dependencies [264139a]
- Updated dependencies [22549ff]
- Updated dependencies [cf44557]
- Updated dependencies [4622767]
- Updated dependencies [07efbee]
- Updated dependencies [8fdbc2f]
- Updated dependencies [c0d7b1e]
- Updated dependencies [b0bd998]
- Updated dependencies [1e43d6d]
- Updated dependencies [5debad9]
- Updated dependencies [8c7f631]
  - @wardic/core@1.4.0
  - @wardic/object@1.4.0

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

- 141c274: `animate` types a Subject's optional keys and its numeric keys (#964): `{ a?: number }`, a `Partial<Record<string, number>>`, a key that may hold `undefined`, a typed array's elements and a number index. Each always ran; TypeScript rejected it.

  ```ts
  const weights = new Float32Array(4);
  wardic.animate(weights, { 0: 1, transition: { 0: { duration: 0.2 } } });
  const sprite: { a?: number; b: number } = { a: 0, b: 0 };
  wardic.animate(sprite, { a: 1, transitionEnd: { a: 0 } });
  ```

  - **An optional key** takes its value without `undefined`, and its entry and its end as any key's. If the object lacks it when `animate` is called, `animate` throws, naming the key, as it always has. A key that only ever holds `undefined` still isn't one.
  - **A numeric key** is checked as any key: `{ 0: "x" }` on a `Float32Array` is an error, and so is a misspelt key beside its index. An index past the end throws when called. `AnimatableKey<T>` gives it by name, `"0"`, or `` `${number}` `` for a number index, so its keys stay strings.
  - **`@wardic/three`:** any other object, a typed array among them, as `@wardic/object`'s.

- c77040f: `animate` now types a Subject whose type is only an index signature, a `Record<string, number>` or a ShaderMaterial's `uniforms` (#959). Its type was inferred as `object`, so no key typed, though the call ran.

  ```ts
  const levels: Record<string, number> = { bass: 0, treble: 0 };
  wardic.animate(levels, { bass: 1, transition: { duration: 1 } });
  three.animate(shader.uniforms, { uProgress: 1 });
  ```

  Its target is checked as any Subject's whose keys are any name: a misspelt key isn't caught, while each value, its own `transition` and its `transitionEnd` are. Other Subjects (meshes, materials, objects of known keys, lists of them) type as before.

  A misspelt key in a Subject's target now names the key under TypeScript 7 too (`'rotatY' does not exist in type …`), where it said only that the call isn't a sequence.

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

- 8f8bcfe: A sequence written inline in `animate` now has its options and its Segments type-checked (#963). Given options, TypeScript took the sequence for a list of Subjects, each Segment an array. It accepted whatever options fit an array's target (wrongly typed, misspelt, `{}`, a `transition`) and stopped checking the Segments. A sequence declared as an `ObjectSequence` or `ThreeSequence`, or one called without options, was checked.

  ```ts
  wardic.animate([[mesh, { x: 1 }]], { duration: "slow" });
  // 'duration' does not exist in type '{ readonly "an array isn't one Subject: a list of them, or a sequence, whose options are WardicSequenceOptions": never }'
  ```

  `animate` reads an array as a list of Subjects, or a sequence, never as one Subject, and the types now agree. `ObjectTarget<T>` and `ThreeTarget<T>` for an array are a type nothing fits, and `AnimatableKey<T>` for one is `never`. Lists of Subjects type as before, a mixed list taking the keys its Subjects share.

- a819a0a: A raycast, a render or an exit's landing that throws no longer stops a scene (#979). Before, a `hitTest`, a camera function or an object's `raycast` that threw came out of `frame(t)` before Wardic's writes, so nothing on the scene animated, every frame, with nothing logged.

  ```ts
  const wardic = WardicThree.make({
    canvas,
    camera,
    scene,
    hitTest: (raycaster) => bvh.cast(raycaster),
  });
  wardic.hover(crate, onHover);
  // a hitTest that throws
  // before: wardic.frame(t) threw every frame, and no animation moved
  // now: every animation runs and lands; "wardic.input: a raycast failed" is logged once, until a raycast succeeds
  ```

  - **A raycast that throws,** each frame's or a press's, is logged once until one succeeds. A pointer keeps what it was over, and a down or a release hits nothing.
  - **A Stage's render that throws** (an object's `onBeforeRender`, say) is logged once, `wardic.stage: a render failed`, until a render draws, and the loop goes on.
  - **A Stage's end** lands every exit still in flight, even when one's landing throws (an app's `removed` listener, say), which is logged. The loop, the canvas, the input and the runtime still stop. `TestStage`'s `dispose` does the same.

- feda717: `animate` refuses a Transition end's key the Subject lacks or can't write at the call, naming it, as it refuses a key the target animates (#970). Before, it failed only when the call landed. The end's later keys weren't set, `await` never resolved, and `state` stayed `"running"`.

  ```ts
  const sprite: { x: number; y?: number; z: number } = { x: 0, z: 0 };
  wardic.animate(sprite, { x: 1, transitionEnd: { y: 2, z: 3 } });
  // before: at the landing, "wardic.gate: an afterFlush call failed", and the call never finished
  // now, at the call: wardic.animate: the object has no "y" to animate. …
  ```

  - **Where:** every `animate` call of a Subject, in each Environment: `@wardic/object`'s, `@wardic/three`'s (a mesh's `id`, a frozen uniform) and the DOM's, whose own value for the key is read at the call, as a ward's is. A ward's Transition end was refused as its leg starts already. A Segment takes no Transition end.
  - **A key that can't be set by the landing:** one made read-only or deleted after the call. It's reported at each landing, `wardic.animate: a Transition end's "y" couldn't be set, the rest of it set and the animation landed`, with the Environment's error as its cause. The rest of the end is set, and the call lands: `await` resolves and `state` reads `"finished"`.

- b463eb7: `animate` refuses a key it can't write, naming it, as it refuses a key the object lacks (#968). Before, each frame's write threw, and the error was logged once a frame. The flush stopped there, so every write after it that frame was lost, a separate animation's among them.

  ```ts
  wardic.animate(Object.freeze({ x: 0 }), { x: 1 });
  // wardic.animate: the object's "x" can't be written (it's read-only, or a getter with no setter), so Wardic can't animate it. Give a key it can write.
  ```

  - **What can't be written:**

    - a read-only property: a frozen object's, one defined without `writable`, three's `id`;
    - a getter with no setter: a typed array's `length`, a class's;
    - an inherited property where the object can't take one of its own (frozen, sealed, or kept from extending).

    The property can be the object's own or inherited. A getter with a setter, and a sealed object's own key, animate as any key.

  - **When:** at the call for `animate` and a sequence, a later Segment's included. For a ward, when its leg starts, as for a key it lacks.
  - **`@wardic/three`** checks every place a key is written: a mesh, its material, a uniform, a transform's vector. A frozen uniform or a frozen `position` is refused too.
  - **The types** leave out the keys that can never be written: a typed array's `length`, `byteLength`, `byteOffset` and `BYTES_PER_ELEMENT`, and a scene object's or a material's `id`. `readonly` isn't read as unwritable otherwise, since a `Readonly<…>` object is writable. A Batch of meshes loses `id` as well. A plain object's own `id` and `length` stay keys.

- bbfc1ad: A dynamic variant (a function in `variants`) that throws is now its element's alone, and reported (#979). Before, the throw came out of the app's update. On Solid 1 that froze every element changed in it; Solid 2 halted; and Foldkit crashed the app if it threw at setup, and kept every leaver on the page if it threw in an exit.

  - At a change (`animate`, a `while*` gesture, an inherited name), the element keeps the target it had until the variant resolves again. It's logged once as `wardic.ward: a variant failed`, annotated with the variant's name, until then. One that throws only as its element orchestrates its Variant children (it's resolved there with no values) is logged the same way, and the children animate without that variant's orchestration.
  - In an `exit`, alone or in a list, the element leaves at once, without its exit, and the others leaving beside it exit. It's logged each time as `wardic.presence: an exit variant failed`.
  - At setup, the element starts without that variant's values, and it's logged once, not again at its first change. On a server those values are left out of the markup, and it's logged there.

- aa1c095: A target can carry its own `transition` and `transitionEnd` when its Subject's keys are any name (#958): a `ShaderMaterial`'s or a `RawShaderMaterial`'s, whose `uniforms` three types as any name, a mesh drawn with one, and an object with an index signature. It always ran; TypeScript rejected it.

  ```ts
  wardic.animate(shader, {
    uProgress: 1,
    transition: { duration: 1 },
    transitionEnd: { uProgress: 0 },
  });
  ```

  - **How it's checked:** each key the target gives. `transition` is checked as a transition, which can have an entry under any name; `transitionEnd` as its values; any other key as a value, of the same type as before. So an object given as a value, or a misspelt transition field, is still an error.
  - **What it can't check:** since any name is one of such a Subject's keys, a misspelt key isn't caught, even a mesh's own (`rotatY`).
  - **Subjects with known keys** keep their types. A call that names its Subject's type, `animate<T>(…)`, keeps the target it had: values only.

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
- Updated dependencies [141c274]
- Updated dependencies [7460d44]
- Updated dependencies [c77040f]
- Updated dependencies [2a4ea78]
- Updated dependencies [8f8bcfe]
- Updated dependencies [feda717]
- Updated dependencies [b463eb7]
- Updated dependencies [bbfc1ad]
- Updated dependencies [8fec000]
- Updated dependencies [aa1c095]
  - @wardic/core@1.3.2
  - @wardic/object@1.3.2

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

- Updated dependencies [1f9f004]
- Updated dependencies [8ac36ae]
- Updated dependencies [fe12e9c]
  - @wardic/core@1.3.1
  - @wardic/object@1.3.1

## 1.3.0

### Minor Changes

- 0511be1: `@wardic/three`, Wardic for three.js, ships (#564, ADR-0068, ADR-0069, ADR-0073): Motion's `animate` on a scene's meshes, materials, cameras, lights and uniforms, by Motion's key names in three's own types, on frames the Host loop pumps (`WardicThree.make()`, `frame(t)`). The transforms in metres and degrees, written in one call per vector; a material's keys, a uniform's and a TSL node's; colours blended in linear light, as three draws them; a Batch of meshes, or of an `InstancedMesh`'s instances, writing only the matrices that moved and keeping its bounds; `hover` and `press` through the scene's raycast, once a frame; and `TestStage`, a scene with no renderer and no page, in Node. `@wardic/three/solid` runs a scene for a Solid 2 component: `createStage` and `<WardicStage>`, `ward(mesh, config)` with a `read` typed by its object, `createSceneObject` for objects that enter and leave, `createBatch`, `createHover`, `createPress`, `createDrag` and `createFrameEffect`, drag and Batches as the Stage features `stageDrag` and `stageBatches`, and a `TestStage` that is a Stage. It runs on the app's own `@wardic/solid`, 2.1 or a later 2.x. See the [3D guide](https://wardic.dev/guides/3d) and the [three.js reference](https://wardic.dev/reference/three).

### Patch Changes

- Updated dependencies [e024ef6]
- Updated dependencies [94f0bfa]
- Updated dependencies [56195ee]
- Updated dependencies [7c2c37e]
- Updated dependencies [0511be1]
- Updated dependencies [b78dded]
  - @wardic/core@1.3.0
  - @wardic/object@1.3.0
