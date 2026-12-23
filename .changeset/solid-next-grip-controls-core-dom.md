---
"@wardic/core": patch
"@wardic/dom": patch
---

For a binding's drag controls made at their first use (#1129), unstable:

- **core:** `DragStart.startEndable` and `DragStart.watchEndable` start a drag whose gesture `DragStart.endsOf` ends from outside its pointer, its ends made when they're asked for. `Ward.rewatch(ward, word)` starts a gesture's watch on a ward's Subject again, for a binding once something its watcher reads as it starts has changed.
- **dom:** a drag track asked to (`keepsOwn`, from a ward's `controllable`) keeps what its own controls are made of, `DragTrack.own`; `DomWard.ownDragOf(element)` reads it, and `DragTrackControls.controlledDragOf(element)` makes the controls from it at their first use, in a module of its own.

A drag's ends from outside now stop as its Scope starts closing, read from the Scope's state rather than a flag a finalizer set: one less allocation for a drag given Drag controls.
