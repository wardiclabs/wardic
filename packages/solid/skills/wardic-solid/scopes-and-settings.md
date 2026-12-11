# Scopes and settings

API: https://next.wardic.dev/reference/solid/hooks/scopes and https://next.wardic.dev/reference/solid/hooks/make-ward

## Nothing is set up

Importing `@wardic/solid/hooks` gives the page the DOM's Environment, `DomLive`, and every setting at its default. Each ward brings the Features its own config uses (hover, press, focus, inView, pan, drag, layout, colors), each a module fetched the first time a ward asks for it. No provider and no list of Features. A ward's `when("ready")` says when its Features are all there.

| Need | Reach for |
| --- | --- |
| Settings for the whole page: a default `transition`, `reducedMotion`, `appear`, `nonce`, `strict` | `setupWard({ … })`, once, in a module that loads before anything renders |
| Features at once, in the page's own bundle, with nothing loaded later | `makeWard({ features, … })`, once, in a module of its own; its `createWard` and `createWards` bring them, and load no other |
| Settings for some wards: a default `transition`, `reducedMotion`, `skipAnimations` | `createConfigScope({ … })` |
| `layoutId`s that two copies of a component keep apart | `createLayoutGroup(id)` |
| A page of its own inside the page: a test's Environment, an embedded widget | `createWardicScope({ env, features })` |

`<WardicProvider>`, `<WardicConfig>` and `<LayoutGroup>` are utilities over these, for code written that way; new code uses the hooks.

## `make*` once, in a module; `create*` in a component

```tsx solid2
// src/lib/wardic.ts
import { domAnimation } from "@wardic/solid"
import { makeWard } from "@wardic/solid/hooks"

export const wardic = makeWard({ features: domAnimation, strict: true })
export const { createWard, createWards } = wardic
```

Components then import `createWard` from that module. Its wards have those Features and a provider's alone: a key that needs another (`drag`, `layout`, a gesture's) does nothing, nothing is loaded for it, and development warns `WARDIC_FEATURE_MISSING`. `wardic.with(layout)` makes the same hooks with more Features, for a module only some pages import. A page with settings and no Features calls `setupWard` instead.

## A scope builds what's inside it: `within`

A Solid 2 component has no owner of its own, so a context set from its body would land on the owner around it and on every sibling after it. A scope is a value with `within(build)`, Solid's own provider round what it builds: every ward made in `build`, at any depth, is in the scope.

A config scope and a layout group are runes too, for a ward made beside them in the same body, which isn't inside their `within`:

```tsx solid2
import { createConfigScope, createRune, createWard } from "@wardic/solid/hooks"

const calm = createConfigScope({ transition: { type: "tween", duration: 0.6 } })
const lifts = createRune({ whileHover: { y: -4 } })

function Shelf() {
  // This ward, by the scope as a rune; every ward made in `within`, by the scope around it.
  const title = createWard(calm, lifts)
  return (
    <section>
      <h2 {...title}>New in</h2>
      {calm.within(() => <Cards />)}
    </section>
  )
}
```

- **Given as a rune, write the scope first:** a later rune's key wins, so `createWard(calm, { transition: fast })` keeps `fast`.
- **A ward's own key beats every scope it's inside.**
- **A layout group puts a ward's `layoutId` in its namespace:** `createWard(tabs, { layoutId: "underline" })`.

```tsx solid2
import { createLayoutGroup, createWard } from "@wardic/solid/hooks"

function TabBar() {
  const tabs = createLayoutGroup("tabs")
  const underline = createWard(tabs, { layoutId: "underline" })
  return (
    <nav>
      {tabs.within(() => <Tabs />)}
      <span {...underline} />
    </nav>
  )
}
```

- **A Wardic scope is no rune:** a ward is made in it, not given it. Nothing from around it reaches its wards: neither the page's settings nor a config scope's.

## Reduced motion needs no second exit

`reducedMotion` is `"user"` by default. Under it, the keys that move or resize a ward (transforms, `width`, `height`, `top`, `left`, `right`, `bottom`) snap to where they're going, and the rest still animates. A leaving ward holds them where they stand while it fades. That covers an exit under `<Presence>`, a `show` ward hiding, a list's row and a presence's value. So one `exit` such as `{ opacity: 0, y: 8 }` fades in place: don't write a second exit variant without the transform, nor read `createReducedMotionConfig()` to pick one.
