---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/object": patch
"@wardic/three": patch
---

Core's `BaseValue.TRANSFORM_IDENTITY` holds core's transform keys: the translations, scales and turns about each axis (`x`, `y`, `z`, the scales, `rotateX`/`Y`/`Z`), and `pathRotation`, a path's turn (#1002). The six no scene draws, `translateX`, `translateY`, `translateZ`, `rotate`, `skewX` and `skewY`, moved to `@wardic/dom`'s table, and `@wardic/object` names them among its own transform keys, so in both `rotate` runs as it did: on a transform's spring when it gives no transition, and landed at once under reduced motion. A `@wardic/three` scene draws none of them, so a number named so there, a uniform called `rotate`, is the scene's own key: it eases as `uProgress` does and animates under reduced motion, where it sprang and snapped. `@wardic/test`'s Test Environment, whose Positional keys are core's, no longer snaps them either. An Environment of your own that reads core's table, `ReducedMotion.isTransform`, `transformsOnly`, `DefaultTransition.byKey` or `layerByKey` adds the keys it draws, as `@wardic/dom` and `@wardic/object` do.
