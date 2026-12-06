---
"@wardic/three": minor
---

`stage.animate` takes a ward the Stage's hooks made (solid-next, a prerelease to try; the Stage round, step 3): `stage.animate(crate, { y: 2 })` moves the ward's mesh and holds `y` until the ward's own target for it changes, and `stage.animate([[crate, { y: 2 }], [row, { y: 3 }]])` plays a sequence of them. A ward that's leaving, or whose accessor gives no Subject yet, starts nothing. Its target is checked by the Subject's values, so a misspelt key is an error. A `TestStage`'s `animate` is the Stage's too.
