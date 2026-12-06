---
"@wardic/three": patch
---

A ward the hooks make on a three.js Stage now keeps its config live (solid-next, a prerelease to try; the Stage round, step 1). The colour split copied the config, which read each of the hooks' getters once. So a `show` ward on a scene never left for its exit, and a list's rows and a presence's values never left either. A key given by a getter now stays a getter, split as it's read.
