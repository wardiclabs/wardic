---
"@wardic/core": patch
---

A moving animation allocates far less each frame (#895). On the Imperative track, a Subject moving one numeric key went from about 354 to 37 B per frame. A tween's Frame, and `animateValues`' and `springBlend`'s Frame and record, belong to their run, rewritten in place each tick, as `springValues`' already were. The per-frame path's other records are gone too. `Machine.toStream` still emits a copy each frame. A sink, or a caller stepping a machine by hand, that keeps a Frame copies it: a Frame belongs to its run only until the run's next step.
