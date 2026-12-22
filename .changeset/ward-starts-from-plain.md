---
"@wardic/core": patch
"@wardic/dom": patch
---

A ward mounting on an element now keeps the transform earlier `animate` calls and wards left on it (#1153). The element's `transform` is one value the page can't read back key by key, so a ward put on an element a call had moved, or another ward had drawn, wrote its `transform` from its own keys alone: the element lost the earlier `x`, and a transform key the ward then animated started from 0. Now each transform key they left that the ward has none of is the ward's as it mounts, at rest: its transform keeps it, and a key it animates starts from it. Every other key, which the element tells as it is, the ward reads from the element as before, so a value your app changed since is kept. A ward's own `initial` still wins for its keys, and a Batch member's keys stay its Batch's.
