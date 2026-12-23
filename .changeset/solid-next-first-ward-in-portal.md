---
"@wardic/solid": patch
---

A dialog that starts open, its content in a `<Presence>` inside a `<Portal>`, no longer throws `PRIMITIVE_IN_EFFECT_CALLBACK` and stops the page on Solid 2.0.6 when its ward is the first on the page (#1166). An app that made another ward first never saw it; a component test that renders the open dialog alone did. It renders and enters now, as it does when any other ward was made first.
