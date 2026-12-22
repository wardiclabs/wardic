---
"@wardic/solid": patch
---

Works with Solid 2.0.4 and later, tested with 2.0.6 (#1163). On Solid 2.0.5 and later, development builds threw `REACTIVE_WRITE_IN_OWNED_SCOPE` as an `<AnimatePresence>` was torn down mid-exit, and as a ward whose `read(key)` was followed was torn down; they no longer do. On Solid 2.0.4 and later, a scene's ward hidden just as it landed left at once instead of playing its exit; it plays it now, and reports a landing that failed as a page's ward does. `when(name)` could lose an event told just after another; now it runs its effect for every `name`, each in an update of its own, where Solid before 2.0.4 could merge several told in one flush into the latest.
