# Runes

A ward is made of runes, each one job: a fade, a lift, a spring, a list's place. These rules hold for a rune in any Wardic binding; the examples are Solid's hooks. API: https://next.wardic.dev/reference/solid/hooks/runes

## The rules

Each rule's tier says what catches it, as in SKILL.md: **type**, **code**, **runtime** (an error with no Wardic code), or **review**.

1. **A rune says one thing, and has a name for it.** A behaviour's name is a verb (`fadesIn`, `risesIn`, `lifts`, `gives`, `travels`), a transition's an adjective (`springy`, `soft`, `slow`), a factory's what it gives (`card(index)`). No `Rune` suffix. Review.
2. **A rune is a value; a setting makes it a function.** A rune that depends on nothing is a constant. One that takes a setting is a function that returns a rune: `spring(stiffness)`, `dragToClose(close)`. Review.
3. **A rune is fixed once made.** Its keys are the ones it has as it's made, and a plain value in it (a target, a transition, its variants) is meant to stay as it is: the rune is frozen, so setting, adding or deleting a key throws, and in development the data inside it is frozen too. What changes is an accessor, a function or a getter, read where the ward reads it (`animate: () => ({ x: x() })`), or a store. To change a rune, make another, or give the key an accessor. Runtime: a `TypeError`, with no Wardic code.
4. **A behaviour is a rune:** a function rune for what reads or listens to its ward, a `ref` for what it does to its Subject. Never a ward, and never a handler prop. Type, for a handler in a rune's `props`; review otherwise.
5. **Wardic's words fit any host; an Environment's words are its own.** `initial`, `animate`, `exit`, `variants`, `transition`, the `while*` targets, `show`, `follow` and `followers` say motion whatever moves. A page's rune adds the page's (`style`, `layout`, `drag`, `ref`, `props`, `subject`, `tag`, `pop`): such a rune fits a page's ward only. Type: a key a ward doesn't take is an error at its `createWard`.

## Writing one

```tsx solid2
import { createRune, createWard } from "@wardic/solid/hooks"

const fadesIn = createRune({ initial: { opacity: 0 }, animate: { opacity: 1 } })
const lifts = createRune({ whileHover: { y: -4 } })
const springy = createRune({ transition: { type: "spring", stiffness: 400, damping: 28 } })

function Card() {
  const card = createWard(fadesIn, lifts, springy)
  return <article {...card} />
}
```

- **`createRune(config)`** checks a config where it's written, so a rune kept in a constant is checked there. A config written in a ward's own call is checked by that call; a plain object is a rune too.
- **Where it's made** (SKILL.md's rule 4): a module for a constant; once in a hook for one over the hook's state; a function for each Subject for one over which Subject it's on.

```tsx solid2
import { createSignal } from "solid-js"
import { createRune } from "@wardic/solid/hooks"

export function createDisclosure() {
  const [open, setOpen] = createSignal(false)
  // Made once, over the hook's state: every ward given it follows `open`.
  const opens = createRune({ initial: "closed", animate: () => (open() ? "open" : "closed"), variants: { open: { opacity: 1, y: 0 }, closed: { opacity: 0, y: -8 } } })
  return { open, toggle: () => setOpen((was) => !was), opens }
}
```

## A key reading a value still loading

A key's accessor may read an async memo (`animate: () => ({ opacity: stock() })`, `stock` a `createMemo` over a fetch), made in the ward's component or above it. The component renders once; what waits is the key's. API: https://next.wardic.dev/reference/solid/hooks/create-ward#values-still-loading

| Key still loading | What waits |
| --- | --- |
| `initial`, `animate`, `variants`, `drag` | The nearest `<Loading>`, its fallback showing, until it lands; then the ward starts from it. |
| A `while…` key, `viewport` | No `<Loading>`: the element shows at once at its start, and the ward takes it over (entrance, gestures, in-view watch) once it lands. |
| A leader's state name its follower takes | The follower's nearest `<Loading>`. |
| `exit`, on a `show` or `createPresence` ward | Its leave: turned off, it stays shown until the value lands, then leaves by it. |
| `exit`, on a ward a `<Presence>` takes | Nothing can: it leaves at once with no exit, `WARDIC_EXIT_STILL_LOADING`. Make the value above the component, landed before it leaves, or use `createPresence`. |

A function `exit` that names a state hands its followers the name as the ward leaves.

## How runes join

A ward's runes join key by key, a later rune winning:

- `initial`, `animate`, `exit`, the `while*` targets, `transition` and `style` merge their keys when both are objects.
- `variants` merge by name, then key by key.
- Anything else is the later rune's.
- Every rune's `ref` runs; none wins.
- `props` join name by name, a later rune's winning a name.

Give each key in one rune: a key several runes give is merged each time it changes.

## Joining and deriving: `Rune`

`Rune` (from `@wardic/solid/hooks`) is core's module of runes, the same in every binding. Join runes with it, never with a spread: `{ ...dialog, ...closesOnEscape(close) }` drops a key both give where `Rune.join` merges it, and drops every `ref` but the last.

```tsx solid2
import { createRune, Rune } from "@wardic/solid/hooks"

const risesIn = createRune({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } })
const modal = risesIn.pipe(Rune.join(closesOnEscape(close)))                // two runes as one
const softRise = risesIn.pipe(Rune.transition({ type: "spring", bounce: 0 })) // a transition laid over
const risesWithMenu = risesIn.pipe(Rune.named({ initial: "closed", animate: "open" })) // a follower's
```

- **`Rune.join(a, b)`, `Rune.joinAll(runes)`:** joined as a ward joins them, the later winning a key; a ward given the joined rune reads it as the runes given apart.
- **`Rune.transition(t)`:** the rune with `t` laid over its `transition`.
- **`Rune.named({ initial, animate })`:** its targets moved under a leader's variant names, for a ward that follows it, in place of the same targets written again under those names.
- **`Rune.withApi(api)`:** `createRuneWith` as a pipe, last in it.

## Function runes

`createRune((ward) => config)` is a hook's body for each ward it's given to: called once for that ward, as it's made and under its owner, and returning that ward's config.

```tsx solid2
import { createEffect } from "solid-js"
import { createRune } from "@wardic/solid/hooks"

const dragToClose = (close: () => void) =>
  createRune((sheet) => {
    createEffect(sheet.when("dragEnd"), (release) => {
      if (release.offset.y > 120) close()
    })
    return { drag: "y", dragSnapToOrigin: true }
  })
```

- **Its ward's reads and events are the finished ward's:** `ward.hovering()`, `ward.exiting()`, `ward.on("exitComplete", fn)`.
- **A rune that acts as its Subject leaves, whatever takes it away, listens with `ward.on("exitStart", fn)`:** from its body or its `ref`, it hears a `show` ward's leave, a leaving row's and a `<Presence>`'s alike (see [lists-and-presence.md](lists-and-presence.md)).
- **Read them where they're followed:** in a target's accessor, a `props` value, a memo, an effect. Read bare in the body, a read is read once, and too early is `WARDIC_RUNE_READ_TOO_EARLY`.
- **Its ward alone has `drag`,** what it hears of its drag: see [reorder-and-grips.md](reorder-and-grips.md).

## `ref`: what a rune does to its Subject

```tsx solid2
import { createRune } from "@wardic/solid/hooks"

const closesOnEscape = (close: () => void) =>
  createRune({
    ref: (subject) => {
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") close()
      }
      subject.addEventListener("keydown", onKey)
      return () => subject.removeEventListener("keydown", onKey)
    },
  })
```

- **Handed its Subject alone,** once it's on the page. What it returns undoes it, once the Subject is off show.
- **Untracked, as Solid's `ref` is:** to follow a signal, make an effect in a function rune.
- **Its listener hears an event before the page's own handlers.** Take an event with `preventDefault()`, which they then see, never `stopPropagation()`; leave an event that began in a child alone (`event.target !== subject`).

## `props`: what a rune sets on its Subject

```tsx solid2
import { createRune } from "@wardic/solid/hooks"

const toggles = (on: () => boolean) => createRune({ props: { role: "switch", tabindex: 0, "data-on": on } })
```

Attributes alone: a `role`, a `tabindex`, an `aria-` state, a `data-` mark, each a value or an accessor. A handler is a `ref`'s job; `style` and `ref` are a rune's own keys; a state is a `data-` attribute a stylesheet reads, not a `class`.

## A rune with an API: `createRuneWith`

A utility of the app's own hands back one value that's a rune where a ward is given it, and an API where the app calls it:

```tsx solid2
import { createSignal } from "solid-js"
import { createRuneWith } from "@wardic/solid/hooks"

export const createCarousel = (count: number) => {
  const [index, setIndex] = createSignal(0)
  return createRuneWith(
    { get animate() { return { x: `${-index() * 100}%` } }, transition: { type: "spring", bounce: 0 } },
    { index, next: () => setIndex((i) => Math.min(i + 1, count - 1)), prev: () => setIndex((i) => Math.max(i - 1, 0)) },
  )
}
```

The component makes the ward, `createWard({ drag: "x" }, carousel)`, and calls `carousel.next()` from its buttons. An API member named like one of the rune's keys is refused.

## Followers

A ward takes another's variant names with `follow`, written where it's made, beside its leader. The leader times its followers with `followers`:

```tsx solid2
import { createSignal } from "solid-js"
import { createRune, createWard } from "@wardic/solid/hooks"

const turns = createRune({ variants: { open: { rotate: 180 }, closed: { rotate: 0 } } })
const staggered = createRune({ followers: { stagger: 0.05 } })

function Disclosure() {
  const [state, setState] = createSignal<"open" | "closed">("closed")
  const panel = createWard({ initial: "closed", animate: state }, staggered)
  const chevron = createWard({ follow: panel }, turns)
  return (
    <section {...panel}>
      <button onClick={() => setState((was) => (was === "open" ? "closed" : "open"))}>
        <span {...chevron}>⌄</span>
      </button>
    </section>
  )
}
```
