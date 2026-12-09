---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/object": patch
"@wardic/solid": patch
---

A ward runs on the page (#1124's 3b, ADR-0078): `@wardic/dom/unstable/DomWard`, core's `Ward` over the DOM, its layer built from a binding's provider (`DomWard.Page`) and the binding's reactivity and checks. Each element's setup gives its Live values, where its keys start, its writes with `onUpdate` and its Appear handoff; hover, press, focus, in view and pan run through dom's Features, each brought from inside the ward the first time one needs it where the provider gives none; a rune's gesture callbacks (`onHoverStart`, `onTap`…) hear their events, one that throws reported; off show an element is `display: none`; `DomWard.starting` is the look an element starts with on a server. Core's ward takes each Subject's setup, its gestures' watchers and code that arrives late, a presence's record, its place in variant orchestration (`@wardic/core/unstable/VariantNode`, `follow`), and what its tree gives it (`reducedMotion`, `skipAnimations`, `given`); `Reactivity` gains optional `memo` and `signal`.
