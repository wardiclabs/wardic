---
"@wardic/solid": major
---

A Stage's members and a Stage's hooks alone are gone: a scene is wards first, on `@wardic/solid/three` (solid-next, a prerelease to try; the Stage API rethink).

- **Removed from `@wardic/solid`,** and from its deprecated alias `@wardic/solid/unstable/v2`: `stageMembersOf`, `stageListsOf` and `stageGripsOf`, with `StageMembers`, `StageListMembers`, `StageGripMembers` and `StageGripOf`; `wardOnStage`, `createHoverOnStage`, `createPressOnStage` and `createDragOnStage`; `stageSceneObject`, with `StageMembership`, `SceneWard`, `SceneObjectEvent`, `SceneObjectEvents` and `SceneObjectExit`. From `@wardic/solid/hooks`, the type `StagePresenceSource`.
- **What a scene uses:** `@wardic/solid/three`'s `createWard` and `stage.attach(ward, subject, { parent, dispose })`, with its `createWards`, `createPresence`, `createGrip`, `createFrameEffect` and `animate`.
- **What stays for another Environment's package:** the `Stage` interface and its types, `stageWard` and `StageWardEnvironment`, `StageGraph`, `WardicStage`, `createBatchOnStage`, `createRuneOnStage` and `createRuneWithOnStage`. What a wards-first Stage's `attach` is built from isn't exported yet, so `@wardic/solid/three` is the one Environment wards first.
- **`@wardic/solid`'s own `ward(subject, config)`, `createHover`, `createPress`, `createDrag` and `createFrameEffect`** still take a Stage's Subject under a `<WardicStage>`, a wards-first Stage's too.
- **Development's messages** for a scene's Subject or ward handed to the page's hooks point at the scene's own hook of the same name, and a scene's grip's say `createGrip(row)`.
