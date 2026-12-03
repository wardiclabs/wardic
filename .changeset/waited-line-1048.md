---
"@wardic/core": patch
"@wardic/dom": patch
---

An animation started while others run no longer takes a 1/60 s first step on time when the frames are longer than the late-frame line, as 30 Hz frames are against a 25 ms line (#1048). A run that waited past the line for its first frame begins there, a 60 Hz frame at most. The line now allows for the frames' own interval, by what a frame is longer than a 60 Hz one, up to a 30 Hz one's. At 60 Hz or faster nothing changes. Below 30 Hz, or before the Frame loop has timed two gaps between frames, an on-time run can still take a 1/60 s first step, as before. A run whose first frame a long task held still begins at it.
