---
"@wardic/solid": patch
---

A hook ward that asks for `colors` as it first meets a colour only that Feature reads, given by a `var()` or shown later by an accessor, now loads it, whether or not anything listens to the ward (#1106). The load waited on another read of the ward's Features, such as a `when("ready")` or a gesture's, so a ward that only eased colours never loaded it, and switched them in one frame on every change.
