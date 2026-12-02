---
"@wardic/core": patch
---

`LiveValue.time`, `eachFrame` and `velocity` (Solid's `createTime`, `createAnimationFrame` and `createVelocity`) keep a late frame's time (#1046). Made while a long task delayed the frames, a time value fell behind the frame timeline by that frame's lateness for as long as it ran, and `createAnimationFrame`'s callback got a time and a delta short of it. They now count the frames' own time, as a Handoff's legs and a Batch's run already did. A velocity reads a change over the time it took, the time between its reads, where it could read a change made during the task several times too fast; it now requires the Clock, which any Environment with a Frame loop provides. An animation started in a long task still leaves that time out of its first step.
