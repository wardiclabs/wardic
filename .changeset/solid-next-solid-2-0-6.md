---
"@wardic/solid": patch
---

Works with Solid 2.0.4 and later, tested with 2.0.6 (#1163). On Solid 2.0.5 and later, development builds threw `REACTIVE_WRITE_IN_OWNED_SCOPE` as an `<AnimatePresence>` was torn down mid-exit, and as a ward whose `read(key)` was followed was torn down. On Solid 2.0.4 and later, `when(name)` could lose an event told just after another, and a scene's ward hidden just as it landed left at once instead of playing its exit. Each now behaves as it did on Solid 2.0.3.
