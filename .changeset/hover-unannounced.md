---
"@wardic/core": patch
"@wardic/solid": patch
---

A hover watch begun with the pointer already over its target starts at the pointer's first move. Core's hover turned on only at the pointer's coming over (`pointerenter`), so a ward given an element the pointer was already on, as a page-wide pointer's ward on the document is after hydration, heard no `hoverStart` and no `hover` until the pointer left and came back. Now a move over the target with no button pressed, while the hover is off, starts it as the coming over would, at that move's point, and is its first `hover` move too. A pressed move doesn't, as it may be a captured pointer's from elsewhere, nor a finger's, nor one while a drag is active, as no coming over would. `Recognizer.hover`, `watchHover` and `watchHoverAmong` (a Batch's members) all take it, on every binding.
