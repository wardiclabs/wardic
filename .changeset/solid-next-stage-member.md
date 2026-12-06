---
"@wardic/three": minor
---

A Stage has a membership rune (solid-next, a prerelease to try; the Stage round, step 7): `stage.member({ parent?, dispose? })`, on every Stage and TestStage. A ward given it puts its object in the scene once it's on show, drawn from its `initial` in its first frame. The object joins the `parent` given, else the one it has, else the Stage's scene. It leaves once it's off show: its `show` has hidden it and its exit has landed, a list's row has gone, or its owner has ended. Shown again, it joins where it was. With `dispose: true`, its geometries and materials, and its descendants', are disposed once it has left. A ward without it moves its object where it is, and nothing joins, leaves or hides it. A material's ward given it joins nothing. `createSceneObject` and `stage.member` share how the parent is found.
