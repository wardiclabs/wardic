---
"@wardic/core": patch
"@wardic/dom": patch
---

An animation started while others run no longer jumps by a long task's time at its first frame when it starts near the task's end (#1050). A frame a long task delayed is now told late by its gap from the frame before, however it's timestamped: one more than one and a half intervals after the frame before is late, and a new animation's first step there leaves its lateness out, taking one interval. Before, only a frame whose timestamp came well before it ran was told late, so an animation started late in the task, or between a late frame and the next, took the whole delay at once. A first step that leaves the lateness out now takes one interval, 1/30 s on 30 Hz frames, where it took 1/60 s.
