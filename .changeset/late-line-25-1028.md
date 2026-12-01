---
"@wardic/dom": patch
---

The DOM now tells a frame held by a shorter long task as late (#1028): one whose callback ran more than 25 ms after its timestamp, where it was 40. On a 60 Hz display, an animation that starts in a task holding the next frame 33–40 ms no longer jumps by a frame of the task's time at its second frame; on a faster one, from 25 ms. At 60 Hz or faster nothing else changes. Below 40 Hz, an animation that starts early in a frame now takes a 1/60 s first step, landing half a frame later, and so does one started in a frame that Firefox's `resistFingerprinting` rarely reads as 33 ms late.
