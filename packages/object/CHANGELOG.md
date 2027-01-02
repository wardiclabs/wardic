# @wardic/object

## 1.5.0-next.10

### Patch Changes

- @wardic/core@1.5.0-next.10

## 1.5.0-next.9

### Patch Changes

- Updated dependencies [fcf9eaf]
  - @wardic/core@1.5.0-next.9

## 1.5.0-next.8

### Patch Changes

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

## 1.5.0-next.7

### Patch Changes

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

- @wardic/core@1.5.0-next.5

## 1.5.0-next.4

### Patch Changes

- 19aea02: What a binding needs to animate one of its own values from code, a ward (solid-next, a prerelease to try): `@wardic/core/unstable/Imperative`'s `Subjects` port has `ownSubjectsOf(given)`, the Subjects such a value stands for as a run starts, or `undefined` for anything that isn't one. It's asked before `resolve`, and before a sequence reads a function as a function Segment, since a ward is a function; a Segment whose value has no Subjects animates nothing. `@wardic/dom/unstable/Imperative`'s `scopedAnimate` takes one as an optional fourth argument, and its `WardicAnimate`, `WardicAnimationSequence`, `WardicSegment` and `WardicElementSegment` take the values it stands for as a type parameter, none by default; `serverAnimate` takes any. The DOM's own ports, and `@wardic/object`'s, have none.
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

### Patch Changes

- Updated dependencies [62886c5]
  - @wardic/core@1.5.0-next.1

## 1.5.0-next.0

### Patch Changes

- Updated dependencies [af5259e]
  - @wardic/core@1.5.0-next.0

## 1.4.4

### Patch Changes

- Updated dependencies [ea9e97d]
- Updated dependencies [ce51bcc]
- Updated dependencies [6b3cf63]
- Updated dependencies [b0d236d]
  - @wardic/core@1.4.4

## 1.4.3

### Patch Changes

- @wardic/core@1.4.3

## 1.4.2

### Patch Changes

- Updated dependencies [32a2db8]
- Updated dependencies [a129066]
  - @wardic/core@1.4.2

## 1.4.1

### Patch Changes

- Updated dependencies [e452d96]
  - @wardic/core@1.4.1

## 1.4.0

### Patch Changes

- 22549ff: Core's `BaseValue.TRANSFORM_IDENTITY` holds core's transform keys: the translations, scales and turns about each axis (`x`, `y`, `z`, the scales, `rotateX`/`Y`/`Z`), and `pathRotation`, a path's turn (#1002). The six no scene draws, `translateX`, `translateY`, `translateZ`, `rotate`, `skewX` and `skewY`, moved to `@wardic/dom`'s table, and `@wardic/object` names them among its own transform keys, so in both `rotate` runs as it did: on a transform's spring when it gives no transition, and landed at once under reduced motion. A `@wardic/three` scene draws none of them, so a number named so there, a uniform called `rotate`, is the scene's own key: it eases as `uProgress` does and animates under reduced motion, where it sprang and snapped. `@wardic/test`'s Test Environment, whose Positional keys are core's, no longer snaps them either. An Environment of your own that reads core's table, `ReducedMotion.isTransform`, `transformsOnly`, `DefaultTransition.byKey` or `layerByKey` adds the keys it draws, as `@wardic/dom` and `@wardic/object` do.
- c0d7b1e: An app that builds its runtime with `WardicObject.makeWith`, given an Environment of its own, no longer bundles plain objects' renderer, gate and own-value read (#972): `@wardic/three`'s apps are 0.4 KB smaller gzipped. `layer` and `make` work as they did.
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

- 8f8bcfe: A sequence written inline in `animate` now has its options and its Segments type-checked (#963). Given options, TypeScript took the sequence for a list of Subjects, each Segment an array. It accepted whatever options fit an array's target (wrongly typed, misspelt, `{}`, a `transition`) and stopped checking the Segments. A sequence declared as an `ObjectSequence` or `ThreeSequence`, or one called without options, was checked.

  ```ts
  wardic.animate([[mesh, { x: 1 }]], { duration: "slow" });
  // 'duration' does not exist in type '{ readonly "an array isn't one Subject: a list of them, or a sequence, whose options are WardicSequenceOptions": never }'
  ```

  `animate` reads an array as a list of Subjects, or a sequence, never as one Subject, and the types now agree. `ObjectTarget<T>` and `ThreeTarget<T>` for an array are a type nothing fits, and `AnimatableKey<T>` for one is `never`. Lists of Subjects type as before, a mixed list taking the keys its Subjects share.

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

- Updated dependencies [1f9f004]
- Updated dependencies [8ac36ae]
- Updated dependencies [fe12e9c]
  - @wardic/core@1.3.1

## 1.3.0

### Minor Changes

- 0511be1: `@wardic/object`, Wardic for any object's own properties, ships (#564, #882, ADR-0068, ADR-0073): Motion's `animate` on plain objects, on frames the host pumps, the base for canvas and WebGL under any library that draws them. `WardicObject.make()` is a runtime whose `frame(t)` writes a frame's values before the draw; `afterWrites(fn)` runs code of your own after them, and `wantsFrame()` tells a loop that draws on demand whether to draw. Its `animate` takes an object's own keys by name (numbers, and strings with a unit or of numbers), Motion's transitions by a key's name, and gives awaitable controls. `wardic.batch(objects)` moves many on the same keys as one run, a value a function of a member's index, and a sequence takes a Segment of a Batch or of a member. `WardicObject.makeWith(environment)` builds another Environment's runtime on it, as `@wardic/three` does, its `batchSource` making a Batch of anything that holds members, such as an `InstancedMesh`'s instances. See the [Object reference](https://wardic.dev/reference/object).

### Patch Changes

- Updated dependencies [e024ef6]
- Updated dependencies [94f0bfa]
- Updated dependencies [56195ee]
- Updated dependencies [7c2c37e]
- Updated dependencies [b78dded]
  - @wardic/core@1.3.0
