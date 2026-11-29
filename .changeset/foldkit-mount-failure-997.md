---
"@wardic/foldkit": patch
---

A `w.*` element whose mount fails now stays at its Starting style, as its report says (#997). Before, it was left half-mounted: the next render still animated it, and what it had registered was never released.

```ts
// a w.Text whose Atom throws as it's read
w.div([w.Initial({ x: 0 }), w.Animate({ x: on ? 80 : 50 }), w.Text(broken)])
// before: reported, then a render moved it to 80
// now: reported once, and it stays at x 0 until it leaves
```

- **Inside another `w.*` element or a `w.Presence`,** the failure is now reported on the app's reporters, as at the top. Before, it was thrown into the page as an uncaught error, unreported.
- **Its leaving counts it out of the Provider,** as any element's does: a `w.Provider()` element whose mount failed gives up the root when it leaves, so a later `w.Provider()` isn't refused as a second.
