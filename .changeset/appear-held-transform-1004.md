---
"@wardic/dom": patch
---

A server-rendered Appear animation now holds a transform key already at its target beside one that moves (#1004). Before, the rule left it out, and since every transform key is drawn in one `transform`, the element jumped while the CSS played, then back once the client took over:

```tsx
<wardic.div initial={{ x: 10, rotate: 0 }} animate={{ x: 10, rotate: 45 }} />
// before: the CSS animation turned it from x 0, and it jumped back to x 10 at hydration
// now: it turns at x 10 throughout
```

A still depth (`transformPerspective`) beside a moving `rotateY` no longer plays flat, and a still `scale: 2` beside a moving `y` no longer shrinks. A still key with a property of its own, such as `opacity`, was already right.
