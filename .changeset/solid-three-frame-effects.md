---
"@wardic/core": patch
"@wardic/solid": patch
---

`@wardic/solid/three`'s `createFrameEffect`, and a Stage's Frame effects in the order they were made.

- **`createFrameEffect(compute, apply)`** is an import, and runs in the frame of the Stage of the ward `compute` reads: `createFrameEffect(vase.read("y"), …)`, or a compute that reads one. Its ward is found once, as it's made. One that reads no ward names its Stage first, `createFrameEffect(stage, compute, apply)`; one that reads wards of two Stages is an error.
- **A Stage's Frame effects run in the order they were made,** whichever wards they read and whenever each ward was attached: one made before its ward had a Stage takes its place among the others as that ward is attached.
- **`animate`** takes a sequence whose steps are wards.

In core, `FrameEffects.add(effect, made?)` takes when the effect was made, by a count its adder keeps: it runs after every effect made before it and before every one made after, however late it's added. One told nothing runs after every one that was, in the order added, as before.
