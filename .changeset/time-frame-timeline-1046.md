---
"@wardic/core": patch
---

A Time value (`createTime`), `createAnimationFrame` and a velocity count a late frame's whole time (#1046). Made while a long task delayed the frames, a Time value fell behind the frame timeline by that frame's lateness for as long as it ran, an animation frame callback's time and delta came short, and a velocity read a change made during the task as faster than it was. They now keep the frames' own time, as an Appear animation's handoff already did; an animation started in a long task still leaves that time out of its first step.
