---
"@wardic/solid": minor
"@wardic/three": minor
---

A ward on a Stage's Subject hears a pan (solid-next, a prerelease to try; the Stage round, step 4): `panSessionStart`, `panStart`, `pan` and `panEnd`, by `next`, `each` and `when`, as a ward on an element hears them. A pan is a press and a move on its Subject, through the scene's raycast, that moves nothing, so a dial turns by it: `stage.createFrameEffect(dial.when("pan"), (info) => …)`. Its recognizer starts only once a `next`, `each` or `when` asks for a pan.
