---
"@wardic/solid": patch
---

`@wardic/solid/three`: a scene's component hydrates.

- **A scene rendered on a server and hydrated left what came after it dead.** Solid matches a server's element to its component by an id counted off its owner, and a memo, an effect or a root made under that owner each takes one. A server's scene makes none of them; a browser's Stage (its wait for the page to settle), a ward with a `show`, a list's rows and a presence each made some, so every element after the scene's hooks asked for an id the server never wrote: a hydration error where the Stage's renderer is a factory, and elsewhere "Hydration key miss", the scene's canvas mounted in a copy off the page and a button after it taking no clicks. What a Stage and an attach make in a browser is made under an owner that counts ids of its own, so a scene's hooks take the ids a server's do, and the page is claimed.
- **`createFrameEffect` runs nothing on a server.** Its compute was run once there, to find its wards.
