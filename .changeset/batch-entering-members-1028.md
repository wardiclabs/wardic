---
"@wardic/core": patch
---

A Batch's member that starts moving in a long task, while the Batch's run goes on, takes none of the task's time (#1028), as an animation of its own has since #1026: its second frame no longer jumps by the task's length. Members already moving catch up as before, and a member taking over its Appear animation keeps the frame timeline's time. A member that takes over nothing, in a run that takes others over, now takes none of a long task's time either.
