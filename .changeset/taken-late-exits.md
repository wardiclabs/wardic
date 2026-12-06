---
"@wardic/solid": patch
---

A ward a leaving row or presence value takes with it hears its own exits (#1099). A ward inside a `createWards` row's or a `createPresence` value's element, and a follower with an `exit` of its own, ran its exit as what took it left, but was never told it: its `next("exitStart")` and `next("exitComplete")` rejected with an `AbortError` as the row or value went, and stayed pending under a `<Presence>`. It now hears `exitStart` as what took it starts to leave, and `exitComplete` as its own exit lands, its element staying until the row or value goes, the last of them to land too. One with nowhere to leave to, with neither an `animate` nor an `exit`, hears both together.
