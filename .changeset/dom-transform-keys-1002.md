---
"@wardic/core": patch
"@wardic/dom": patch
"@wardic/object": patch
---

Core's `BaseValue.TRANSFORM_IDENTITY` holds the transform keys every Environment draws: `x`, `y`, `z`, the scales, `rotateX`/`Y`/`Z` and `pathRotation` (#1002). The six no scene draws, `translateX`, `translateY`, `translateZ`, `rotate`, `skewX` and `skewY`, moved to `@wardic/dom`'s table, and `@wardic/object` names them among its own transform keys, so in both `rotate` runs as it did: on a transform's spring when it gives no transition, and landed at once under reduced motion. Only an Environment of your own that reads core's table, `ReducedMotion.isTransform`, `transformsOnly`, `DefaultTransition.byKey` or `layerByKey` sees a change: it adds the keys it draws, as `@wardic/dom` and `@wardic/object` do.
