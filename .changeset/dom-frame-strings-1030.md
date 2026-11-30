---
"@wardic/dom": patch
---

A moving element allocates far less each frame (#1030). Its frames no longer make a style patch: the DOM's Renderer gives each element a projector, whose patch is rewritten in place. Each transform function's text is made once, and a layout animation's transform is built with no array joined. In Node, an element moving `opacity` went from 136 to 48 B per frame, one moving `opacity`, `x` and `y` from 584 to 321 B, and one under a layout animation from 900 to 538 B. What it draws is unchanged, and `DomRenderer.project` returns what it did.
