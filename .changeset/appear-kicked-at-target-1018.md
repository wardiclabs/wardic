---
"@wardic/dom": patch
---

A server-rendered Appear animation now plays a key already at its target that its transition gives a velocity, as the client does (#1018). Before, the server's rule left it out, though the client kicks it: an element whose `x` was kicked by its spring's `velocity` sat still while the CSS played, and one with nothing else to move waited for the JavaScript.

```tsx
<wardic.div initial={{ x: 0, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ x: { type: "spring", velocity: 800 } }} />
// before: the CSS faded it in, x still; at hydration x was kicked
// now: x is kicked from first paint, out and back, as the fade plays
```

A mount that starts at its `animate`, and a velocity of 0, still play no kick.
