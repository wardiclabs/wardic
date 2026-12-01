---
"@wardic/core": patch
---

A Renderer can carry a projector (#1030): `@wardic/core/unstable/Projector`'s `attach` puts one on a Renderer's value, and `makerOf` reads it. A projector is one target's own `project`, which projects as the Renderer's does into a patch it keeps and rewrites at its next call. The Flush gate makes one for each target it registers and projects through it, so a target moving every frame is given no new patch. A Renderer without one, such as a Renderer provided in place of an Environment's own, is projected with its `project`, as before.
