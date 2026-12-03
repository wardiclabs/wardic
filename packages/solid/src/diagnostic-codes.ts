/**
 * The Solid binding's coded diagnostics (solid-next, the skill grill's Q12, Q18): each code it reports
 * (`report` and `misuse`, `./diagnostics.ts`), with what the docs and the `wardic-diagnostics` skill
 * say of it, both generated from here by `scripts/diagnostics.ts`. Imported by nothing an app runs.
 *
 * @module
 */
import type * as Diagnostic from "@wardic/core/unstable/Diagnostic"

export const CODES: ReadonlyArray<Diagnostic.Entry> = [
  {
    code: "WARDIC_GRIP_ROW_DOESNT_DRAG",
    group: "Grips and reorder",
    summary: "A grip was made for a ward that doesn't drag.",
    why: "A grip starts its row's drag: a press on it is one the row's drag hears. A row with no `drag` has no drag to start, so the grip does nothing, and the row can't be moved by it.",
    repair: "Give the row `drag` (`createRune({ drag: \"y\" })`), or a behaviour rune whose ward drags, such as a `createReorder` list's `list.item(value)`. If the row isn't meant to move, give it no grip.",
    example: {
      before: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn)\nconst grip = createWard(createGrip(row as never))',
      after: 'import { createGrip, createWard } from "@wardic/solid/hooks"\n\nconst row = createWard(fadesIn, list.item(value))\nconst grip = createWard(createGrip(row))',
    },
    notes: ["The behaviour-runes grill's Q14, Q20"],
  },
  {
    code: "WARDIC_WARD_ON_TWO_SUBJECTS",
    group: "Refs and spread",
    summary: "One ward was spread on, or given to, a second element while the first is still on the page.",
    why: "A ward drives one Subject at a time: its values, its gestures and its exits are that Subject's. Two elements on one ward would fight over them, so Wardic refuses the second.",
    repair: "Make one ward for each element, where each is drawn: in the `<For>` callback, or in a component of its own. A ward that moves from one element to the next, the first gone before the second arrives, is fine.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst card = createWard(fadesIn)\n<div {...card} />\n<div {...card} />',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nfunction Card() {\n  const card = createWard(fadesIn)\n  return <div {...card} />\n}',
    },
    notes: ["#349's Q5"],
  },
]
