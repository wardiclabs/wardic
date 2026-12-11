---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/object": patch
"@wardic/solid": patch
---

A ward runs on the page (#1124's 3b, ADR-0078): core's `Ward` takes what each Environment gives it, and `@wardic/dom/unstable/DomWard` is the page's. Solid's hooks don't use it yet.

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
