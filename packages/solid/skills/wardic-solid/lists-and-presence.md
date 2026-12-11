# Lists, and what leaves

Choose by who decides that the Subject comes and goes. API: https://next.wardic.dev/reference/solid/hooks/presence and https://next.wardic.dev/reference/solid/hooks/create-wards

| What leaves | Its hook |
| --- | --- |
| One Subject, shown or hidden by your state | A ward's own `show` |
| A list's items | `createWards(list, ...runes)` |
| One value at a time, the old one gone before the new one comes | `createPresence(ward, value)` |
| The value now beside the one it replaced | `createWards({ value }, ...runes)` |
| Children someone else removes: a router's page, a slot | `<Presence>`, or `createPresenceScope` |

Each leaves by its ward's `exit` (its `initial` with none; `exit: false` leaves at once), laid over its `animate`: a key the exit doesn't name keeps its shown value, so `exit: "faded"`, naming opacity alone, fades the Subject where it stands, under reduced motion too. Write the exit in its `animate`'s form, a name under a name or a values map under a values map: one of each can't be laid, and is `WARDIC_EXIT_FORM_MIXED`. Under `<Presence>`, a key the exit doesn't name stays where it stood: the same, but for a Subject leaving mid-entrance, which keeps rising here and stops there.

## One Subject: `show`

```tsx solid2
import { createSignal, Show } from "solid-js"
import { createRune, createWard } from "@wardic/solid/hooks"

const risesIn = createRune({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 } })

function Notice() {
  const [open, setOpen] = createSignal(true)
  const notice = createWard({ show: open }, risesIn)
  return (
    <Show when={notice.mounted()}>
      <p {...notice} onClick={() => setOpen(false)}>
        Saved
      </p>
    </Show>
  )
}
```

- Hidden, a `show` ward leaves by its `exit`, laid over its `animate`, then sets `display: none`. `mounted()` stays true until its exit has landed, for a `<Show>` that takes the Subject off the page instead.
- **A `show` ward is never a `layout` ward too:** hidden, it measures as an empty box and travels in from the page's corner. Something that comes and goes inside a layout container leaves the page: `createPresence`, or `createWards({ value })`.
- `pop` takes a leaving `show` ward out of the flow where it is, so what's after it moves up at once.

## A list: `createWards`

```tsx solid2
import { For } from "solid-js"
import { createRune, createWards } from "@wardic/solid/hooks"

const fades = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })

function Toasts(props: { toasts: ReadonlyArray<{ id: string; text: string }> }) {
  const rows = createWards({ each: () => props.toasts, key: (toast) => toast.id }, fades, { pop: "bottom-right" }, (row) => ({ transition: { delay: row.index() * 0.05 } }))
  return <For each={rows()}>{(row) => <li {...row}>{row.item.text}</li>}</For>
}
```

- **The hook makes the rows' wards,** so an item that leaves the list stays in `rows()` until its exit has landed. Render `rows()`, not the list.
- **A function among the runes** is called for each row, with its `item` and `index()`, and gives that row's rune.
- **A row's `item` is reactive,** the latest under its key: read it in JSX, a memo, or an effect's compute, never in an effect's apply. An effect over the row's events reads the item in its compute and hands it on: `createEffect(() => [row.when("settled")(), row.item.id] as const, ([, id]) => { log(id) })`.
- **`key`** matches items when the list is made again (a refetch); **`initial: false`** gives the first rows no entrance; **`wait: true`** has new items wait until the leaving ones have gone.
- Made where the list is drawn, as a ward is.

## One value at a time: `createPresence`

```tsx solid2
import { Show } from "solid-js"
import { createPresence, createWard } from "@wardic/solid/hooks"

function Tabs(props: { tab: string }) {
  const panel = createWard({ initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } })
  const shown = createPresence(panel, () => props.tab)
  return <Show when={shown()} keyed>{(tab) => <div {...panel}>{tab}</div>}</Show>
}
```

The ward is one `createWard` made, with no `show` of its own and not a list's row. `shown()` is the value on the page: the old value's Subject leaves, and only then does the new value's enter, from its `initial`. `undefined`, `null` and `false` show nothing.

## What someone else removes: `<Presence>`

A router's page, or children handed in, are ended by their owner, and every ward inside with them, so what keeps them on the page while they leave sits above them:

```tsx solid2
import type { JSX } from "@solidjs/web"
import { Presence } from "@wardic/solid/hooks"

function Layout(props: { children: JSX.Element }) {
  return <Presence pop>{props.children}</Presence>
}
```

- Each page's motion is its own: a ward on its own root, leaving by its `exit`.
- **A ward made inside what a `<Presence>` takes away hears its leave after its component has ended:** Solid ends the page as its exit starts, before the leave is told. Listen with `page.on("exitStart", fn)`, told wherever the ward is, and take `hold()` there. `next` and `each` hear it too; `next` rejects with an `AbortError` if the page goes without leaving (its boundary unmounted with it).
- **An `exit` still loading as a page leaves can't wait:** its component has ended, so a value made there never lands. The ward leaves at once with no exit (`WARDIC_EXIT_STILL_LOADING`). Make the value above the component, landed before it leaves, or use `createPresence`, whose ward waits for its exit to land.
- The boundary hears every child's leave too: `ref={presence}`, a `createPresenceRef()`, or a `createPresenceScope` made in a module, with `when("exitComplete")`.
- `wait` (one at a time) or `pop` (out of the flow at once), not both; `enter={false}` for no entrance on the first page.
- `inert`: each child that leaves takes no clicks (they pass to what's beneath it) or focus while its exit runs. `createWards` and `createPresence` take `inert: true` too. Return the focus yourself; don't write a wrapper component of your own that sets `inert`.

## Leaving, heard

- A ward hears its own `"exitStart"` and `"exitComplete"`; a list hears its own on what `createWards` returns.
- A ward inside a leaving row or presence value, or a follower with an `exit` of its own, hears `"exitStart"` as that starts to leave and `"exitComplete"` as its own exit lands, its element staying until the row or value goes. One with neither an `animate` nor an `exit` hears both at once.
- A listener `on` adds ends with its ward, not with the component that added it: a component the ward outlives (one it was handed to) stops its own in `onCleanup(stop)`.
- A listener runs with no owner, as an event handler does: it writes the app's state (`card.on("exitComplete", () => setRaised(false))`), and a function it returns is that call's cleanup, run as the next call begins and as the listener ends. An effect or an `onCleanup` made inside one belongs to nothing, and Solid says so (`NO_OWNER_EFFECT`, `NO_OWNER_CLEANUP`, or `PRIMITIVE_IN_EFFECT_CALLBACK` for an event told as it runs its effects): make the effect in the component, over a signal the listener writes.
- What a Subject does as its leave starts (inert, media paused, focus moved) is a `ward.on("exitStart", fn)`, wherever the ward is: shown by a hook, inside a leaving row or value, or under a `<Presence>`. A ward's `when` takes no exits (`WARDIC_EXIT_WHEN`): an effect over one ends with its component, which a leave often outlasts. A list's and a presence's own `when("exitComplete")` stay.
- `ward.hold()`, taken there, keeps a leaving Subject on the page until the release it returns is called: for a save, a CSS transition, another library's exit. Work done at once needs none.

```tsx solid2
import { createSignal } from "solid-js"
import { createWard } from "@wardic/solid/hooks"

function Draft() {
  const [open, setOpen] = createSignal(true)
  const card = createWard({ show: open, exit: { opacity: 0 } })
  card.on("exitStart", () => {
    const release = card.hold()
    void saveDraft().then(release)
  })
  return <article {...card} onClick={() => setOpen(false)} />
}
```
