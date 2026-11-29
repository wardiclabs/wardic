---
"@wardic/core": patch
---

`RetargetLegs.givesVelocity` (unstable) is exported: whether a transition gives a key a velocity of its own, which kicks the key though it's already at its target (#1018). The spine reads it as before, and an Environment's own mount animations can now read the same.
