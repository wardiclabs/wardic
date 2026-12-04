# P3 on effect main (fcf6af9), with a wrapped host (2026-12-04)

PROTOTYPE, throwaway. `../p3-effect-main`'s page, mounted with `Renderer.mount` instead of
`BrowserHost.mount`, on a `Renderer.Host` that wraps the one `BrowserHost.layer()` provides. Every
member passes through. The first one that can write in a flush logs the DOM first (`host-before`),
and `commit` logs it after the inner host's commit (`host-commit`).

Run: `npm install` here, then `node ../run.mjs p3-effect-main-host` from `..`. The log is `result.json`.

**It works, from outside the tree:**

| action | `host-before` (first write: `setEvents`) | `host-commit` |
|---|---|---|
| rotate | `a@0 b@40 c@80 d@120 e@160` (old) | `e@0 a@40 b@80 c@120 d@160` (new) |
| reverse | `e@0 a@40 b@80 c@120 d@160` (old) | `d@0 c@40 b@80 a@120 e@160` (new) |
| remove c | `d@0 c@40 b@80 a@120 e@160` (old) | `d@0 b@40 a@80 e@120` (new) |
| insert z | `d@0 b@40 a@80 e@120` (old) | `z@0 d@40 b@80 a@120 e@160` (new) |

The follow-up flush after each action (Subscriptions restarting) writes too, so it gets its own
`host-before` / `host-commit` pair, with nothing moved.

**What it costs:**

- **The app has to set it up:** its own `Renderer` layer and `Renderer.mount`. A library can't add it
  from inside the tree.
- **It leaves BrowserHost's DOM path.** `Renderer.mount` takes the DOM path only for the host object
  that `BrowserHost` registered in `domHost.doms` (`internal/runtime.ts`, `fromRenderer`). A wrapper is
  another object, so it renders through the generic bridge. The host has only these members
  (`host-keys`): `createElement createText setText normalizeAttrs setAttr setProp insertBefore remove
  parentOf nextOf fits setEvents elements controlled runsMounts commit head dispose`. There's no
  `hydration` ("A host without it builds every node fresh") and no `viewTransition` ("A host without
  it ignores the request").
- **`BrowserHost.mount` and `HtmlHydrate.hydrate` don't read a provided `Renderer`.** `mountRoot`
  builds its own host (`documentOf(container.ownerDocument)`), so a hydrating app can't use a wrapper.
