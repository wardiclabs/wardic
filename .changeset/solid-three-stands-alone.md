---
"@wardic/solid": patch
---

`@wardic/solid/three` stands on `@wardic/three`'s runtime alone, and carries a scene's Batches.

- **Its Stage is its own.** `createStage`'s Host loop, its pointer input and its canvas, `TestStage`, and `stageDrag` are this entry's now, built on `@wardic/three`'s runtime, input, drag and test Stage; it no longer goes through `@wardic/three/solid`.
- **A scene's Batches:** `createBatch({ object | instances, … })`, `stageBatches` and `<WardicStage value={stage}>`, as they were in `@wardic/three/solid`. A `<WardicStage>` is for a scene's Batches alone here: a scene's wards need none.
- **Types:** `StageFeature`, `StageParts`, `StageView`, `StageOptions`, `AdoptOptions` and `RendererLike`. A feature gives a drag or Batches; a scene's lists, presence and grips are imports. Importing the entry types three's objects as a Stage's Subjects.
- **A Subject given `parent` joins before its ward starts,** where its ward has it on show from the start. A ward with variants that follows the ward above its Subject found none there, joining after it had started, and skipped the name that ward's `initial` hands down: a child began at its own values and not at the parent's starting variant.
