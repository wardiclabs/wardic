---
"@wardic/core": patch
"@wardic/dom": patch
---

An animation started in a long task no longer jumps ahead on its second frame (#1026). A list's rows mounted in a task that ran on after them, as a filter's cards and their layout do, faded in from 0.06 to near a third opaque a frame later. A long task delays the frame after it, whose timestamp is the time it was due, from before the task ran on, so the next frame's dt held the task's time, and the new rows took it. In the DOM, the Frame loop now tells a frame whose callback ran more than 40 ms after its timestamp (Motion's own line for main-thread work), and a run takes none of a long task's time from before it was on the page: one made in the task leaves what its first frame was held out of its second step, one made in that frame's Late window and first stepped at the next tick leaves it out of its first, and one that waited past the line for its first frame takes at most a 60 Hz frame there. The Clock keeps the frames' timestamps, so what was running catches up as before, and an Appear animation's Handoff, whose start is read from the frame timeline, keeps its time.

For Environment authors, `Clock.LateFrames` (a Reference, `"timestamp"` by default) says whether an Environment's Frame loop tells a late frame: `{ ranAfter: ms }` for one whose frame timestamps are on its Clock's `now()`'s timebase, as `DomLive` provides. `Machine.run`'s options take `onFrameTimeline`, for a run whose start is read from the frame timeline, which keeps the ticks' dt; their `supersede` token is optional.
