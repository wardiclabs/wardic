# A ward's state and events

A ward says what happens to its Subject through reads and events on the ward itself, never through callback props. API: https://next.wardic.dev/reference/solid/hooks/create-ward#members and https://next.wardic.dev/reference/solid/elements/ward-events

## Gestures and motion as state

| Read | `true` while |
| --- | --- |
| `hovering()` | The pointer is over its Subject. |
| `pressing()` | A press is held on it. |
| `dragging()` | A drag is under way. |
| `viewing()` | It's in view, by its `viewport`. |
| `focusing()` | It has the focus. `focusing({ within: true })` counts a focus inside it too; `{ visible: true }` only a keyboard's. |
| `animating()` | An animation of its own is on its way. |
| `shown()`, `mounted()`, `exiting()` | It's shown; it belongs on the page (until its exit has landed); it's leaving. |

Read them where they're followed: in JSX, a memo, an effect, a target's accessor. A read asks for its gesture's Feature as it's first read, so a ward reads `hovering()` with no `whileHover`. `dragging()` asks for nothing: only `drag` makes a ward drag, so on one without it, `dragging()` stays `false`.

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

function Card() {
  const card = createWard({ whileHover: { y: -4 } })
  return <article {...card}>{card.hovering() ? "Over" : "Away"}</article>
}
```

## Events

Each event has three forms:

- **`next(name)`:** a promise of the next one, from the call on: `await card.next("settled")`.
- **`each(name)`:** every one from the call on, for a `for await`.
- **`when(name)`:** a memo of the latest, for an effect: pending until the first, so the effect runs at each one. Read it in an effect, not in JSX, and write the effect's apply as a block (Solid 2 keeps what an apply returns as its cleanup). Anything reactive the apply needs (a row's `item`, a signal) is read in the compute and handed to the apply: read in the apply, it's `STRICT_READ_UNTRACKED`.

```tsx solid2
import { createEffect, createSignal } from "solid-js"
import { createWard } from "@wardic/solid/hooks"

function Thumb() {
  const [taps, setTaps] = createSignal(0)
  const thumb = createWard({ whileTap: { scale: 0.95 } })
  createEffect(thumb.when("tap"), () => {
    setTaps((count) => count + 1)
  })
  return <button {...thumb}>Tapped {taps()} times</button>
}
```

| Event | When |
| --- | --- |
| `settled` | An animation lands. |
| `hoverStart`, `hover`, `hoverEnd` | The pointer comes over, moves on, and leaves. |
| `pressStart`, `tap`, `tapCancel` | A press begins, ends on the Subject, or ends elsewhere. |
| `dragStart`, `drag`, `dragEnd` | A drag starts, moves, and ends. |
| `dragTransitionEnd` | It comes to rest after it's let go. |
| `panSessionStart`, `panStart`, `pan`, `panEnd` | A pan's pointer goes down, it starts, moves, and ends. |
| `viewportEnter`, `viewportLeave` | It comes into view, and leaves it. |
| `focusStart`, `focusEnd` | Its focus look comes on and goes: a keyboard's focus on it, or inside it with `whileFocusWithin`. `{ element, within, focused }`. |
| `layoutStart`, `layoutComplete` | A layout animation starts, and lands. |
| `exitStart`, `exitComplete` | A ward starts to leave, and has gone: heard by `on`, `next` and `each`, not a ward's `when`. |
| `ready` | Every Feature its config uses is on the page: once, and kept. |

A listener asks for its gesture's Feature as a read does (`when("pan")` turns pan on), but a drag's events, which ask for nothing: they hear the drag `drag` starts. `whileDrag` asks for nothing either.

`isPending(() => card.settled())` is "animating"; `ward.read(key)` is a value it draws.

## Who listens where

- **The component, for the page's own business:** an effect over the ward's `when`, beside where the ward is made.
- **A rune, for what it does to its Subject:** its `ref` ([runes.md](runes.md)).
- **A rune that reads or listens to its own ward:** a function rune, whose ward's events are the finished ward's.
- **A list's or a presence's exits:** on what `createWards` returns, or the presence scope or ref ([lists-and-presence.md](lists-and-presence.md)).
