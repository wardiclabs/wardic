---
"@wardic/dom": patch
---

A layout animation that starts in a long task, while other layout animations run, takes none of the task's time (#1028), as an animation of its own has since #1026: its second frame no longer jumps by the task's length. The same holds for one that starts inside the frame such a task held, after that frame's tick, and is painted in it. Layout animations already running catch up as before, and a drag's release keeps the frame's time.
