---
"@wardic/solid": minor
---

`@wardic/solid/three`, a new entry: a three.js scene for Solid 2's hooks, wards first. A scene's ward is made as a page's is, with no Stage and no Subject, and its Stage's `attach` gives it both:

```tsx
import { createStage, createWard } from "@wardic/solid/three"

const vase = createWard({ whileHover: { y: 0.12 } })
const stage = createStage({ renderer, scene, camera })
stage.attach(vase, piece)
```

- **`createWard(...runes)`** and `createRune`, as on the page. Before a ward is attached nothing moves: a read gives its runes' `initial` for that name, else the key's identity, else `undefined`; `next`, `each`, `when` and `on` wait; and `animate(ward, …)` starts nothing, resolves at once and says so once in development.
- **`stage.attach(ward, subject, options?)`** is the only way a ward gets its Subject, what's attached first: at once, until the owner it's called under ends. One Subject a ward and one ward a Subject; the Subject may be an accessor.
- **Coming and going:** a `show` ward's Subject is hidden (`visible = false`) once its exit has landed and shown again as it comes back; one whose `show` is off from the start is hidden at once. `visible` is otherwise the app's: it isn't written as a ward is attached, nor as its component ends. Given `parent`, it joins that object while it's on show and leaves once its exit has landed; `dispose: true` then disposes its geometries and materials.
- **The Stage:** the ref that mounts its canvas, `attach`, `invalidate`, `wardic`, and `scene()`, `camera()` and `canvas()`.
- **`animate(ward, target, options?)`**, or a sequence whose steps are wards.

`@wardic/three` and `three` are optional peers: an app with no scene installs neither. `@wardic/three/solid` and its Stage's members stay as they are for now.
