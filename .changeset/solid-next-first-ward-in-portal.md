---
"@wardic/solid": patch
---

A page's first ward made inside a `<Portal>` that renders at once, a dialog that starts open with its content in a `<Presence>`, no longer throws `PRIMITIVE_IN_EFFECT_CALLBACK` and halts the page on Solid 2.0.6 (#1166). Solid's `Portal` puts its children on the page from an effect's callback, where Solid refuses a root with no owner, and a page's first ward makes its runtime's own owner as one. It's now made under a standing owner of Wardic's own, made in a browser as Wardic loads; a server's is made as before.
