---
"@wardic/dom": patch
---

A ward in a web component's shadow root, or with content slotted into it, hears its gestures as a ward in the page does (#1172). A press released on it, or on what's slotted into it, is a tap, where it was a `tapCancel`. A focus that moves between two elements in one shadow root is heard, so a ward tabbed to from a button beside it gets its focus look and its keys press it, and a Reorder row or a Batch member there moves or presses by the keys. A focus on content slotted into a ward is a focus within it, and a Batch's hover moves from one member to the next inside a shadow root. A closed shadow root's inside isn't seen.
