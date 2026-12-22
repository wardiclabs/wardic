---
"@wardic/core": patch
"@wardic/dom": patch
---

For a binding's drag controls made at their first use (#1129), unstable: core's `DragStart.startEndable` and `DragStart.watchEndable` start a drag whose gesture `DragStart.endsOf` ends from outside its pointer, its ends made when they're asked for; dom's drag track's `controlled()` and `DomWard.controlledDragOf(element)` give an element's own drag controls, their watch of the presses handed to it started at the first `start`. A drag's ends from outside now stop as its Scope starts closing, read from the Scope's state rather than a flag a finalizer set, one less allocation for a drag given Drag controls.
