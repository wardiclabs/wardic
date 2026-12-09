---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/solid": patch
---

Solid's hooks move onto core's ward and `DomWard` (#1124's PR 4, ADR-0078), step by step, with nothing they do changing.

- **`@wardic/solid`:** a `createWard` with a `show` of its own, made of written runes of its look, its gestures, its `ref`s, the ward it follows, how it pops, its `props`, its Subject and tag, its own settings, its layout, layout group and measures, its scroll, root, anchor and crossfade, its `appear`, its `propagate`, its presence's `key`, its drag, grips and lift, whether it inherits, its `onUpdate` and `transformTemplate`, and whether it enters, runs on core's ward: its spread, its reads, its events and its exits as before. One with `enter: false` whose element the page draws again once it has left enters that element from its `initial`, as its doc says. As it starts to leave, the `layoutId` twins inside it are handed home, as before. A sensor (`createHover`, `createPress`, `createFocus`, `createDrag`) or `createScroll`'s `target` given one reads it as it read one before. A `w.<tag>` element's ward runs as it did, whatever its runes. A `createWard` with no `show`, made of the same runes outside a `<Presence>` and following no ward, runs on core's ward too: a `createPresence` given one moves it from each value's element to the next, entered afresh, once the last value's exit has landed, and a leaving row or value takes one inside it to leave by its own exit, as before. Every other ward runs as it did until its step moves it.
- **`@wardic/core`:** a ward's `show` state and its motion are told apart from its config's changes, so a binding's watch of either never runs again on its own write. A ward with a `show` of its own gives a presence above it no exit of its own: it leaves by its `show` alone. Its `animate`, read off show, is heard as its `show` turns, so its followers take the name it leaves by.
- **`@wardic/dom`:** an element `DomWard` shows again tells the page's layout, so a `layout` element beside it moves out of its way by animation.
