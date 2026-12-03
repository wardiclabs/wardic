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

## Refs and spread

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

## Grips and reorder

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
