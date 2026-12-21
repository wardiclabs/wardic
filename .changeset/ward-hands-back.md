---
"@wardic/core": patch
"@wardic/solid": patch
---

Once a ward is off its Subject, moved on or ended, the Subject is where the ward left it (#1152). A plain `animate` call after it started each key where the Subject had been before the ward, or on the page a transform's key from 0, and a call on another key drew the old values back. An `animate` running through the ward as it came off stopped where it was, and its promise never settled; a call begun before the ward mounted, which the ward took over (#1128), did the same. Now a call after the ward starts each key from the value the last ward to draw it left, and the animations that ran through it run on from where they are, landing, with their controls working as before. A `wardic.*` element or a Solid 1 ward that comes off as its exit starts under `<AnimatePresence>` ends them where they are instead, without landing, and the exit draws the element from there.
