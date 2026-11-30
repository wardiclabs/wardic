---
"@wardic/core": patch
---

A blend of plain numbers is faster each frame (#1036). Where a pair of numbers blends with core's number interpolator, `animateValues`, `springBlend` and `keyframesValues` now compute it in their own loop, with no blend function to call, and make no blend for it when they're built. What they draw is unchanged, value for value. A kind an app registers ahead of core's, and a Key rule, keep the pairs they take.
