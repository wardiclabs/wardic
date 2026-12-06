---
"@wardic/solid": minor
---

A ward the hooks make on a Stage has a type of its own, `StageHookWard` (solid-next, a prerelease to try; the Stage round, step 1). It's a Stage's ward, with `hovering`, `pressing`, `dragging` and `animating`, its `mounted`, `shown` and `exiting`, and `exitStart` and `exitComplete` beside its Stage's events. Its reads follow its Subject's gestures through its scene's input, where they always read `false`. Its exits are told for a ward a hook shows (`show`, a list's row, a presence's value), where they never were. It has no `focusing` or `viewing`: a scene's Subject takes no focus and has no viewport. A Stage's list rows and presence values are `StageRowWard`s.
