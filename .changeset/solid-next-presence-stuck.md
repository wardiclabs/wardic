---
"@wardic/solid": patch
---

A `createPresence` over a changing value no longer gets stuck when the value's element holds wards (#1090). The value on the page left and the next one never came. A ward inside the value with no exit of its own, taken along to leave with it, read its first run as its mount and never landed, so the value's leave held for it from then on. And what one value's leave took along, the wards inside its element and the followers with an exit of their own, was kept for every value after it, so a ward gone with an old value held each later leave. A ward a leave takes along now starts as shown, its first run its leave; the wards inside are kept for the element they were taken from, and a follower holds its leader's leaves while it follows.
