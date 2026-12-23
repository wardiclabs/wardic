---
"@wardic/solid": minor
---

A grip can now sit anywhere, and carries its row's drag controls (#1129), what `createDragControls` and Motion's `useDragControls` do, for the hooks. `createGrip(row)` gives back a rune that's also `{ start, stop, cancel }`:

- **A grip outside its row** (in a portal, a toolbar or a shadow root) starts the row's drag from its own presses, keeping its `touch-action`, tab stop and keys. While it's on the page the row drags from its grips alone, as Motion's `dragListener={false}`. Development no longer reports it (`WARDIC_GRIP_OUTSIDE_ROW` is now a scene's alone).
- **`grip.start(event, { snapToCursor, distanceThreshold })`** starts the row's drag from a pointer pressed on another element, a scrubber's track. **`grip.stop()`** ends a drag as letting go would, and **`grip.cancel()`** where it is: no `dragEnd`, and `whileDrag` and `dragging()` off. Each does nothing where there's nothing to do: a row off the page, leaving, or already being dragged for `start`, no drag on for the others.
- **A grip given to no ward is its controls alone:** the row still drags by its body, and `cancel()` cancels that drag, as an Escape does.
- **A server counts a grip as it's given to a ward,** in the component's body, not as `createGrip` is called, so one made for its controls alone renders its row as one with no grips, as the browser does. One given to its ward in markup after its row comes too late for the row, and development says so (`WARDIC_GRIP_AFTER_ROW`).

A row pays for none of it until its grip's controls are first used. New types: `GripRune`, `GripControls`, `GripStartOptions`.
