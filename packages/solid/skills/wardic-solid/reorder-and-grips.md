# Drag to reorder, grips, and behaviours

A reorder is a ward's drag driven by a behaviour, a function rune: `list.item(value)` is Wardic's, and an app can write its own on `ward.drag`. API: https://next.wardic.dev/reference/solid/hooks/reorder

## A reordered list

```tsx solid2
import { createSignal, For } from "solid-js"
import { createReorder, createRune, createWards } from "@wardic/solid/hooks"

const heldUp = createRune({ whileDrag: { scale: 1.03 } })

function Shelf() {
  const [items, setItems] = createSignal([{ name: "Linen" }, { name: "Wool" }, { name: "Silk" }])
  const list = createReorder({ each: items, onReorder: setItems })
  const rows = createWards(items, (row) => list.item(row.item), heldUp)
  return (
    <ul {...list}>
      <For each={rows()}>{(row) => <li {...row}>{row.item.name}</li>}</For>
    </ul>
  )
}
```

- **The list is the app's:** `each` is its order, and `onReorder` is handed the new order as an item passes another, or moves by the keys. Set the list from it.
- **`list.item(value)` is each row's behaviour:** it gives the row `layout`, a drag along the list's axis, the keyboard reorder's tab stop, and its lift.
- **Spread the list on the list's Subject** as it is. Its own style goes in `createReorder({ style })`, never beside the spread, where it would replace the list's. To move the list itself too, give a ward of its own the list as a rune, `createWard(fadesIn, list)`, and spread that ward in its place.
- **Save once, at a reorder's end:** an effect over `list.when("reorderEnd")`, handed `values`.
- **`key`** keeps an item's place and drag when the app makes its list again (a store's copy, a refetch); give the rows' `createWards` the same `key`.
- `createReorder` may be made in the app's hook (its list is a rune with an API); the rows' wards are made in the component.

## A grip: `createGrip(row)`

What the visitor drags a row by. A press on the grip's Subject starts the row's drag; while one of the row's grips is on the page, the row drags from its grips alone. The grip has a ward of its own:

```tsx solid2
import { createSignal, For } from "solid-js"
import { createGrip, createReorder, createRune, createWard } from "@wardic/solid/hooks"

const gripLook = createRune({ whileHover: { opacity: 1 }, style: { opacity: 0.6, cursor: "grab" } })

function Tasks() {
  const [tasks, setTasks] = createSignal(["Glaze", "Fire", "Pack"])
  const list = createReorder({ each: tasks, onReorder: setTasks })
  return (
    <ul {...list}>
      <For each={tasks()}>
        {(task) => {
          // Made in the row's callback, where the row is drawn.
          const row = createWard(list.item(task))
          const grip = createWard(createGrip(row), gripLook)
          return (
            <li {...row}>
              <button {...grip} aria-label="Move">
                ⋮⋮
              </button>
              {task}
            </li>
          )
        }}
      </For>
    </ul>
  )
}
```

- **The row is one that drags:** one of its runes gives `drag` (a behaviour does). A grip of a row that doesn't drag is `WARDIC_GRIP_ROW_DOESNT_DRAG`.
- **Make the grip's ward in the component's body,** before the markup, as above: a server counts the row's grips as each is given to its ward, and a grip's ward made in the markup after its row is too late for it (`WARDIC_GRIP_AFTER_ROW`).
- It writes the `touch-action` for the row's axis; its cursor, `role` and label are the app's.

### A grip anywhere, and its drag controls

A grip can sit outside its row: in a portal, a toolbar or a shadow root. A press on it starts the row's drag as one inside does, and while it's on the page the row drags from its grips alone (Motion's `dragListener={false}`). The grip also carries the row's drag controls, as Motion's drag controls are: `start(event, { snapToCursor, distanceThreshold })`, `stop()` and `cancel()`.

```tsx solid2
import { Portal } from "@solidjs/web"
import { createEffect } from "solid-js"
import { createGrip, createWard } from "@wardic/solid/hooks"

function Notice() {
  const card = createWard({ drag: "x", dragSnapToOrigin: true })
  const grip = createGrip(card)
  // Its own ward, made here, so a server counts it.
  const handle = createWard(grip)
  // Escape anywhere on the page: the drag ends where it is. An effect's, so a server never listens.
  createEffect(
    () => undefined,
    () => {
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") grip.cancel()
      }
      window.addEventListener("keydown", onKeyDown)
      return () => window.removeEventListener("keydown", onKeyDown)
    },
  )
  return (
    <>
      <article {...card}>…</article>
      <Portal>
        <header {...handle}>Drag the notice</header>
      </Portal>
    </>
  )
}
```

- **A drag from another element** (a scrubber's track): call `grip.start(e)` from its `onPointerDown`, the pointer's press event. `snapToCursor` puts the row's centre under the pointer first; `distanceThreshold` is how far it moves before the drag starts (3 px).
- **`stop()`** ends the drag as letting go would: it's released, and `dragEnd` is told. **`cancel()`** ends it where it is: no `dragEnd`, `whileDrag` and `dragging()` off.
- **A grip given to no ward is its controls alone:** the row still drags by its body, and `grip.cancel()` cancels that drag.
- `start` does nothing while the row is off the page, leaving, or already being dragged; `stop` and `cancel`, with no drag on.
- A grip drives its own row alone. Give each row its grip.

## A behaviour of your own: `ward.drag`

A behaviour is a function rune that listens on `ward.drag` and gives the keys that respond, `drag`, `layout` and `lifted`:

```tsx solid2
import { createRune } from "@wardic/solid/hooks"

const swipes = (onSwipe: (dx: number) => void) =>
  createRune((ward) => {
    ward.drag.onSample((sample) => {
      if (sample.phase === "end") onSwipe(sample.offset.x)
    })
    return { drag: "x", dragSnapToOrigin: true }
  })
```

- `onSample` (each sample: `phase`, `point`, `offset`, `delta`, `velocity`), `onKey` (its keys, which make its Subject a tab stop), `onBlur`, `onPress`, and `measured()`, its box.
- `drag` is on a function rune's ward alone. A rune that listens on a ward nothing gives a `drag` is `WARDIC_DRAG_NOT_GIVEN`.
