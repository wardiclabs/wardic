---
"@wardic/core": patch
---

A key only an element's `initial` sets now stays where `initial` put it through its mount, as Motion keeps it (#1022). Before, the spine's first Retarget wrote only the keys it moves and the ones already at their targets, so such a key jumped to its Own value once the element's starting values gave way to its own. A later target that sets the key, then leaves it, returns it to `initial`'s value, as before.
