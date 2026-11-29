---
"@wardic/dom": patch
---

A server-rendered Appear animation now holds a transform key only `initial` sets in every stop, where `initial` put it, as the client keeps it (#1022). Before, the rule's `transform` left it out, so `initial={{ x: 10, y: 0 }} animate={{ y: 50 }}` played at x 0 while the CSS ran. A key with a property of its own, such as `opacity`, was already held by the inline style.
