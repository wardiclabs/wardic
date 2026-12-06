---
"@wardic/solid": patch
---

A Stage's lists no longer carry the page's pop measuring (solid-next, a prerelease to try; the Stage round's check-in). `stage.createWards` and `stage.createPresence` shared the page's list code, whose measure of a leaving row's element, as it pops, brought `@wardic/dom`'s presence controller, layout box and appear slot into a scene that never pops a row: 0.9 KB gzip less in a scene with `stageLists`. The page's lists measure as before.
