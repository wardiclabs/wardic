---
name: wardic-diagnostics
description: Map a Wardic diagnostic code to its repair. Use when a console warning, a thrown error, a test failure or a captured Solid artifact names a `[WARDIC_…]` code.
---

<!-- Generated from the packages' registries by scripts/diagnostics.ts (`bun run diagnostics`): edit the registry, not this file. -->

# Repairing Wardic code from its diagnostic codes

In development, Wardic reports a broken rule as Solid reports its own: a code, `[WARDIC_…]`, then what happened and how to fix it. Each section below is one code: what it means, why it matters, and the repair. Fix the cause. A code a test makes on purpose is named to its test's gate, never hidden.

## Reading a report

```
[WARDIC_GRIP_ROW_DOESNT_DRAG] createGrip(row): row doesn't drag; give it `drag`, or a behaviour that does.
  in <App> › <Wishlist> › <Row>
  at src/Row.tsx:18:3
```

- **The first line:** the code, then what happened and the fix.
- **`in`:** the components it happened under, root first. A finding from Wardic's frame loop has none.
- **`at`:** where, when the build wrote source locations.
- **A misuse that throws** has the same lines as its error's message.
- **On Solid's diagnostics channel** it's an event with the code, at `warn`, so `@solidjs/diagnostics`' `captureArtifact` records it and a test's `expectDiagnostic` can name it.

## Presence

### WARDIC_PRESENCE_SCOPE_REUSED

A presence scope's `within` was used round a second boundary while the first is still on the page.

**Why:** A presence scope is one boundary: its `exiting()`, `next` and `when` tell of what leaves inside it. Used round two at once, it tells of both as one, so a wait on one ends when the other's exit does.

**Fix:** Make a scope for each boundary, with `createPresenceScope` where each is drawn.

### WARDIC_PRESENCE_WARD_HAS_SHOW

`createPresence(ward, value)` was given a ward that has a `show` of its own, or is a list's row.

**Why:** A presence decides when its ward is on the page and when it leaves. A ward with its own `show`, or a row that its list shows, already has something deciding that, and the two would fight.

**Fix:** Make a ward for the presence alone, with no `show`, and let the presence show it. A list's rows leave by their list: use `createWards` for a list.

### WARDIC_PRESENCE_WARD_TAKEN

A ward given to `createPresence` already has a presence.

**Why:** A presence drives its ward's coming and going. Two presences on one ward would each try to show and remove it.

**Fix:** Make a ward for each presence.

**Before:**

```tsx before
import { createPresence, createWard } from "@wardic/solid/hooks"

const panel = createWard(fadesIn)
const a = createPresence(panel, open)
const b = createPresence(panel, other)
```

**After:**

```tsx solid2
import { createPresence, createWard } from "@wardic/solid/hooks"

const a = createPresence(createWard(fadesIn), open)
const b = createPresence(createWard(fadesIn), other)
```

## Refs and spread

### WARDIC_REF_NOT_CALLED

A ward was spread on a component that never called its `ref`, so no element is its Subject.

**Why:** A ward finds its Subject through the `ref` in its spread. A component that takes the spread but doesn't pass `ref` on to the element it renders leaves the ward with nothing to move: nothing it says moves anything.

**Fix:** In the component, pass `props.ref` to the element it renders (`<div ref={props.ref}>`), or spread its props on that element whole. Or spread the ward on an element of your own.

**Before:**

```tsx before
function Card(props) {
  return <div class="card">{props.children}</div>
}
<Card {...card} />
```

**After:**

```tsx solid2
function Card(props: { ref?: (el: HTMLElement) => void; children?: unknown }) {
  return <div class="card" ref={props.ref}>{props.children as never}</div>
}
```

### WARDIC_SUBJECT_NOT_ONE_ELEMENT

A rune's `subject` didn't resolve to one element.

**Why:** A ward moves one Subject. A `subject` that resolves to nothing, to text, or to several elements leaves it nothing it can drive.

**Fix:** Give `subject` the one element the ward should move, or an accessor of it, or leave `subject` out and spread the ward on that element.

### WARDIC_WARD_ON_TWO_SUBJECTS

One ward was spread on, or given to, a second element while the first is still on the page.

**Why:** A ward drives one Subject at a time: its values, its gestures and its exits are that Subject's. Two elements on one ward would fight over them, so Wardic refuses the second.

**Fix:** Make one ward for each element, where each is drawn: in the `<For>` callback, or in a component of its own. A ward that moves from one element to the next, the first gone before the second arrives, is fine.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const card = createWard(fadesIn)
<div {...card} />
<div {...card} />
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

function Card() {
  const card = createWard(fadesIn)
  return <div {...card} />
}
```

## Follow, variants and config

### WARDIC_FOLLOW_LEADER_UNNAMED

A ward follows a leader that names no states.

**Why:** A follower takes its leader's variant names for the values it doesn't set. A leader whose `animate` and `initial` are values, not names, has no names to give, so the follower's own `variants` never play.

**Fix:** Give the leader `variants` and name its states in `animate` (`animate: "open"`), or give the follower values of its own instead of following.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const panel = createWard({ animate: { opacity: 1 } })
const chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

const panel = createWard({ variants: { open: { opacity: 1 } }, animate: "open" })
const chevron = createWard({ follow: panel, variants: { open: { rotate: 180 } } })
```

## Grips and reorder

### WARDIC_DRAG_NOT_GIVEN

A rune listens to `ward.drag`, but nothing gives the ward a `drag`.

**Why:** `ward.drag`'s samples, keys and measured box are a dragging ward's. With no `drag` key, the ward never drags, so the behaviour listening to it never hears a sample.

**Fix:** Give the ward `drag` (`createRune({ drag: "x" })`), or have the behaviour return `drag` in the rune it makes.

### WARDIC_GRIP_OUTSIDE_ROW

A grip was rendered outside its row's element.

**Why:** A press on a grip reaches its row's drag through the row's element. A grip outside it can't start the drag, and while it's on the page the row drags from its grips alone, so the row can't be dragged at all.

**Fix:** Render the grip inside its row's element, as one of its children.

### WARDIC_GRIP_ROW_DOESNT_DRAG

A grip was made for a ward that doesn't drag.

**Why:** A grip starts its row's drag: a press on it is one the row's drag hears. A row with no `drag` has no drag to start, so the grip does nothing, and the row can't be moved by it.

**Fix:** Give the row `drag` (`createRune({ drag: "y" })`), or a behaviour rune whose ward drags, such as a `createReorder` list's `list.item(value)`. If the row isn't meant to move, give it no grip.

**Before:**

```tsx before
import { createGrip, createWard } from "@wardic/solid/hooks"

const row = createWard(fadesIn)
const grip = createWard(createGrip(row as never))
```

**After:**

```tsx solid2
import { createGrip, createWard } from "@wardic/solid/hooks"

const row = createWard(fadesIn, list.item(value))
const grip = createWard(createGrip(row))
```

## Style

### WARDIC_TRANSFORM_STRING_DROPPED

A `transform` string in `style` was dropped, because the same `style` sets a transform key.

**Why:** Wardic draws `x`, `scale`, `rotate` and the other transform keys as one `transform`, as Motion does. A `transform` string beside them can't join it, so the keys win and the string is ignored, which can move or turn the element in a way its author didn't write.

**Fix:** Give the whole transform as keys (`{ x: 10, scale: 2 }`), or keep the string and leave the keys out of that `style`.

**Before:**

```tsx before
import { createWard } from "@wardic/solid/hooks"

const box = createWard({ style: { transform: "scale(2)", x: 10 } })
```

**After:**

```tsx solid2
import { createWard } from "@wardic/solid/hooks"

const box = createWard({ style: { scale: 2, x: 10 } })
```
