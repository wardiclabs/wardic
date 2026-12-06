---
"@wardic/three": minor
---

`createStage` gives its Stage the hooks as its own (solid-next, a prerelease to try; the Stage round, step 2): `stage.createWard` and `stage.createFrameEffect` are always there, and `stage.createWards` and `stage.createPresence` come with the new `stageLists` feature, so the Stage's type follows its features and an app that doesn't list one carries none of it. Each member still works taken off the Stage (`const { createWard } = stage`). A `TestStage` takes the same features. `@wardic/three/solid` exports `createRune` and `createRuneWith`, typed by a Stage's Subjects, and the types `StageHookWard`, `StageRowWard`, `StageMembers` and `StageListMembers`.
