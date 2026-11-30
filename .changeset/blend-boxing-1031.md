---
"@wardic/core": patch
---

A moving animation allocates less each frame (#1031). A tween no longer allocates for its number each frame, and a blend's numbers are no longer allocated again each time the record that holds them is copied. `keyframesValues` makes nothing per frame: its Frame, its record and its time belong to its run, rewritten each tick, as `animateValues`' already were. At normal speed, a run driven by a Playhead no longer allocates for its tick each frame. A Subject moving one numeric key went from about 37 to 21 B per frame, and one moving through keyframes from about 133 to 21 B. A Frame belongs to its run only until the run's next step, so a sink, or a caller stepping a machine by hand, that keeps one copies it. `Machine.toStream` still emits a copy each frame.
