---
"@wardic/dom": patch
"@wardic/solid": patch
"@wardic/foldkit": patch
---

Under reduced motion, a leaving element no longer jumps before it fades. The keys that move or resize it (transforms, `width`, `height`, `top`, `left`, `right`, `bottom`) stay where they are while the rest of its exit plays, and land as it goes. So one `exit` such as `{ opacity: 0, y: 8 }` fades in place with the setting on or off, with no second exit variant for reduced motion. That covers:

- an exit under `<Presence>`, on Solid 2, Solid 1 and Foldkit;
- a `show` ward hiding, a list's row, and a `createPresence` value, with the wards that follow them;
- a Stage's Scene object or hook ward leaving.

An exit made only of such keys lands at once, as before. Any animation that isn't a leave still lands them at once, and `respectReducedMotion: false` still animates them. Motion's exits snap as any animation does: this is Wardic's own.
