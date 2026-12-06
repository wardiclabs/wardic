---
name: wardic-migrate
description: Port Wardic 2.x code on Solid 2 to the hooks (`@wardic/solid/hooks`). Use when code names `w.div` or another `w.*`, `wardic.*`, `ward(config)`, `wardRef`, `<AnimatePresence>`, `createWardic`, `<LazyWardic>`, `usePresence`, `useIsPresent`, `usePresenceData`, `reorderGroup`, `<Reorder.Group>`, `createDragControls`, or the main entry's `createPresence()`.
---

<!-- Copied from @wardic/solid@3.0.0-next.5 by scripts/sync-agent-skills.ts: run `bun run skills` after editing packages/solid/skills or `bun run diagnostics`, and don't edit this copy. -->

# Porting Wardic 2.x to the hooks

Wardic 2.x on Solid 2 is `@wardic/solid`'s elements and components: `w.*`, `wardic.*`, `ward(config)`, `<AnimatePresence>`. The hooks are `@wardic/solid/hooks`: a ward made of runes in the component that draws its Subject. This skill maps the old to the new; write the new as the `wardic-solid` skill says (`node_modules/@wardic/solid/skills/wardic-solid/SKILL.md`), and read it first. API: https://next.wardic.dev/start/solid-2

## Porting

1. **Find the old names** in the code you're porting: `w.` before a tag, `wardic.`, `ward(`, `wardRef`, `AnimatePresence`, `createWardic`, `LazyWardic`, `usePresence`, `useIsPresent`, `usePresenceData`, `PresenceContext`, `reorderGroup`, `reorderItem`, `Reorder.`, `createDragControls`, `WardicProvider`, `WardicConfig`, `LayoutGroup`, and `createPresence(` with nothing in its call.
2. **Port one component at a time.** Each element's motion props become runes, named for what they do and made once; its ward is made in the component's body, or a row's callback, and spread on the element.
3. **Port what's around it** by the map below: presence, lists, reorder, settings.
4. **Check.** The component is ported when:
   - none of step 1's names is left in it;
   - the app typechecks;
   - a development run of it reports no `[WARDIC_…]` code;
   - it passes `wardic-solid`'s own check.

`<WardicProvider>`, `<WardicConfig>`, `<LayoutGroup>`, `<Reorder.*>` and `w.<tag>` still work, built over the hooks, and `wardic.*` works, deprecated: a component not yet ported keeps running beside a ported one.

## The map

### An element: `w.div`, `wardic.div`, `ward(config)`

```tsx before
import { w } from "~/lib/wardic.ts"

<w.li initial={{ opacity: 0 }} animate={{ opacity: 1 }} whileHover={{ y: -4 }} />
```

```tsx solid2
import { createRune, createWard } from "@wardic/solid/hooks"

const fadesIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
const lifts = createRune({ whileHover: { y: -4 } })

function Item() {
  const item = createWard(fadesIn, lifts)
  return <li {...item} />
}
```

`ward(config)` and `w.ward(config)` are `createWard(config)`, imported from the hooks: a config's key may still be an accessor. Its members (`read`, `with`, `next`, `when`, `settled`) are the same.

### A ward given to an element: `wardRef`

```tsx before
const card = ward({ animate: { opacity: 1 } })
<w.article wardRef={card} whileHover={{ scale: 1.02 }} />
```

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

function Card() {
  const card = createWard({ animate: { opacity: 1 } }, { whileHover: { scale: 1.02 } })
  return <article {...card} />
}
```

A hook's ward is spread, never given to `wardRef` (`WARDIC_HOOK_WARD_IN_WARDREF`): the element's own props become runes of the ward.

### A component wrapped: `w.create(Component)`

Spread the ward on the component, and have the component pass `props.ref` and `props.style` to its element. Or give the ward its Subject with a rune's `subject`, when another component renders it.

### A ward on an element the app doesn't render: `ward(config)` called with it

2.x's `const page = ward(config); page(document.documentElement)` becomes a ward given its Subject by `subject`. Nothing renders that Subject, so the ward is made in the hook that holds what it hears, and the hook gives that, as state or the ward's `when` memos, not the ward:

```tsx solid2
import { createEffect, createSignal } from "solid-js"
import { createWard } from "@wardic/solid/hooks"

// The page's pointer: a ward on the page's root, which no component renders, that only listens.
function createPointer() {
  const page = createWard({ subject: () => document.documentElement })
  const [x, setX] = createSignal(0)
  createEffect(page.when("hover"), (info) => {
    setX(info.point.x)
  })
  // What it hears, as state, and the hover's start as a memo for an effect: not the ward.
  return { x, entered: page.when("hoverStart") }
}
```

### Variant children: `card.Provider`, `ward(config, { parent })`

```tsx before
const list = ward({ initial: "hidden", animate: "shown", transition: { staggerChildren: 0.05 } })
<ul {...list}>
  <list.Provider>
    <w.li variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }} />
  </list.Provider>
</ul>
```

```tsx solid2
import { For } from "solid-js"
import { createRune, createWard } from "@wardic/solid/hooks"

const appears = createRune({ variants: { hidden: { opacity: 0 }, shown: { opacity: 1 } } })

function List(props: { items: ReadonlyArray<string> }) {
  const list = createWard({ initial: "hidden", animate: "shown", followers: { stagger: 0.05 } })
  return (
    <ul {...list}>
      <For each={props.items}>
        {(text) => {
          const item = createWard({ follow: list }, appears)
          return <li {...item}>{text}</li>
        }}
      </For>
    </ul>
  )
}
```

A follower names its leader with `follow`, written beside it; the leader times its followers with `followers` (`staggerChildren` is `stagger`, `delayChildren` is `delay`, `when` is `order`).

### What leaves: `<AnimatePresence>`

Choose the hook by who decides that the Subject comes and goes ([lists-and-presence.md](../wardic-solid/lists-and-presence.md)):

| 2.x | The hooks |
| --- | --- |
| `<AnimatePresence>` round one `<Show>` | The ward's own `show`, under `<Show when={ward.mounted()}>` |
| `<AnimatePresence>` round a `<For>` | `createWards(list, ...runes)`, its rows rendered |
| `<AnimatePresence mode="wait">` round one value | `createPresence(ward, value)` |
| `<AnimatePresence>` round children someone else removes | `<Presence>`: `wait`, `pop` (a corner for `anchorX`/`anchorY`), `enter={false}` for `initial={false}`, `affectsLayout` for `presenceAffectsLayout` |
| `onExitComplete` | An effect over `when("exitComplete")`: on the ward, the rows, or a presence scope |

```tsx before
<AnimatePresence>
  <Show when={open()}>
    <w.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
  </Show>
</AnimatePresence>
```

```tsx solid2
import { createSignal, Show } from "solid-js"
import { createRune, createWard } from "@wardic/solid/hooks"

const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })

function Panel() {
  const [open, setOpen] = createSignal(false)
  const panel = createWard({ show: open }, fades)
  return (
    <>
      <button onClick={() => setOpen((was) => !was)}>Toggle</button>
      <Show when={panel.mounted()}>
        <div {...panel} />
      </Show>
    </>
  )
}
```

A ward leaves by its `exit` laid over its `animate`, so a key the exit doesn't name keeps its shown value. Port an exit in its `animate`'s form: 2.x's and Motion's common `animate="visible"` with `exit={{ opacity: 0 }}` is a name with a values map, which can't be laid (`WARDIC_EXIT_FORM_MIXED`); give the exit a variant, `exit: "gone"` with `gone: { opacity: 0 }` among the variants.

### Presence hooks

A ward hears its own leave and can hold it. Where you listen depends on whether its component outlives the leave:

- **A ward your state shows** (its own `show`, a `createWards` row, a `createPresence`'s): its component stays while it leaves, so an effect over `when("exitStart")` runs. Port the `<AnimatePresence>` round the component to one of these where you can, by the table above.
- **A ward kept under `<Presence>`,** for what someone else removes (a router's page): Solid ends its component as its exit starts, before the leave is told, so an effect over its `when` has ended by then (`WARDIC_EXIT_WHEN_UNDER_PRESENCE`). Listen with `next("exitStart")`, or `each` for every leave: they outlive the component.

| 2.x | The hooks |
| --- | --- |
| `useIsPresent()` | `!ward.exiting()` |
| `usePresence()`, its work as the leave starts | Where the leave is heard, above: turn the Subject inert, pause its media, move focus |
| `usePresence()`'s `safeToRemove` | `ward.hold()`, taken there, for work that ends later (a save, another library's exit): the release it returns is `safeToRemove`. Work done at once needs no hold |
| `usePresenceData()` | A function variant's `custom` |
| `PresenceContext`, `usePresenceContext` | Gone: a ward hears its own exits |
| The main entry's `createPresence()`, a handle for `<AnimatePresence ref>` | `createPresenceRef()`, for `<Presence ref>`; or a `createPresenceScope` |

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

// A router's page, under the layout's <Presence>: told it's leaving after Solid has ended it.
function Lesson() {
  const page = createWard({ exit: { opacity: 0 } })
  page.next("exitStart").then(
    () => {
      const release = page.hold()
      void saveDraft().finally(release)
    },
    // It went without leaving, its boundary ended with it: nothing to hold.
    () => {},
  )
  return <article {...page}>…</article>
}
```

`next` rejects with an `AbortError` when the ward goes without leaving (its boundary unmounted, the app ended), so it's given a handler for that; `each` just ends.

### Features and settings: `createWardic`, `<LazyWardic>`, `<WardicProvider>`, `<WardicConfig>`

| 2.x | The hooks |
| --- | --- |
| `createWardic(features)`, its `w` | Nothing: each ward loads the Features its config uses. For Features at once, `makeWard({ features })` in a module of its own; `elements` for its `w` |
| `<LazyWardic features={load}>` | Nothing; or a load among `makeWard`'s `features` |
| `<WardicProvider env features strict>` | Nothing for the DOM. `setupWard({ env, strict })` for the page; `createWardicScope({ env, features })` for a part of it |
| `<WardicConfig transition reducedMotion>` | `createConfigScope({ transition, reducedMotion })`: a rune for a ward, `within` for what it builds; `setupWard` for the whole page |
| `<LayoutGroup id>` | `createLayoutGroup(id)`: a rune for a ward, `within` for what it builds |

See [scopes-and-settings.md](../wardic-solid/scopes-and-settings.md).

### Reorder and drag controls

| 2.x | The hooks |
| --- | --- |
| `<Reorder.Group values onReorder>`, `reorderGroup(config)` | `createReorder({ each, onReorder })`, spread on the list |
| `<Reorder.Item value>`, `reorderItem(list, config)` | `list.item(value)`, a rune of the row's ward |
| `<Reorder.Grip>`, `createDragControls()`, `dragListener={false}` | `createGrip(row)`, a rune of the grip's own ward |
| `onReorderEnd` | An effect over `list.when("reorderEnd")` |

```tsx before
<Reorder.Group axis="y" values={items()} onReorder={setItems}>
  <For each={items()}>{(item) => <Reorder.Item value={item}>{item}</Reorder.Item>}</For>
</Reorder.Group>
```

```tsx solid2
import { createSignal, For } from "solid-js"
import { createReorder, createWard } from "@wardic/solid/hooks"

function Shelf() {
  const [items, setItems] = createSignal(["Linen", "Wool", "Silk"])
  const list = createReorder({ each: items, onReorder: setItems, axis: "y" })
  return (
    <ul {...list}>
      <For each={items()}>
        {(item) => {
          const row = createWard(list.item(item))
          return <li {...row}>{item}</li>
        }}
      </For>
    </ul>
  )
}
```

See [reorder-and-grips.md](../wardic-solid/reorder-and-grips.md).

### What stays

A ward's events (`next`, `each`, `when`, `settled`, `tapped`), `useAnimateLayout`, `createInstantLayoutTransition` and `createResetProjection` (from the hooks), the live values (`createSpring`, `createTransform`, `createScroll`), and every motion key keep their names.
