---
"@wardic/solid": minor
"@wardic/three": minor
---

Development points from the page to a Stage (solid-next, a prerelease to try; the Stage round, step 8). `WARDIC_STAGE_SUBJECT_ON_THE_PAGE` is a new code. It covers the page's `createWard` handed a scene's Subject (an object with an `is…` flag, as three.js's are), as a rune or as its `subject`, which development refuses and points at `stage.createWard(mesh, …)`. It covers the page's `createPresence` and `createGrip` handed a Stage's ward, pointing at the Stage's own. And it covers the page's `animate` handed either: the run starts nothing, and development reports it once for each, pointing at `stage.animate`. A Stage's member that its features didn't bring (`createWards` and `createPresence` without `stageLists`, `createGrip` without `stageDrag`) throws `WARDIC_FEATURE_MISSING` in development, naming the feature, where before it wasn't a function. A build carries none of this.
