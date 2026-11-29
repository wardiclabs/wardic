---
"@wardic/dom": patch
---

A server-rendered Appear animation on a Path (`transition.path`) whose target leaves one axis where it is now takes that axis along the path from its own value, as the client does (#1019). Before, the server ran it from 0 and ended it at 0, so the element jumped while the CSS played and again once the client took over:

```tsx
<wardic.div initial={{ x: 10, y: 0 }} animate={{ x: 10, y: 50 }} transition={{ duration: 0.5, path: arc() }} />
// before: the CSS arc started and ended at x 0
// now: it starts and ends at x 10, bent along the arc between
```

A still axis that isn't a number, a `var()` say, takes no path, as on the client: the other axis runs straight, the still one held.
