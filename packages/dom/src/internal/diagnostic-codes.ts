/**
 * dom's coded diagnostics (solid-next, the skill grill's Q12, Q18): each code dom reports
 * (`Diagnostic.report`), with what the docs and the `wardic-diagnostics` skill say of it, both generated
 * from here by `scripts/diagnostics.ts`. Imported by nothing an app runs.
 *
 * @module
 */
import type * as Diagnostic from "@wardic/core/unstable/Diagnostic"

export const CODES: ReadonlyArray<Diagnostic.Entry> = [
  {
    code: "WARDIC_TRANSFORM_STRING_DROPPED",
    group: "Style",
    summary: "A `transform` string in `style` was dropped, because the same `style` sets a transform key.",
    why: "Wardic draws `x`, `scale`, `rotate` and the other transform keys as one `transform`, as Motion does. A `transform` string beside them can't join it, so the keys win and the string is ignored, which can move or turn the element in a way its author didn't write.",
    repair: "Give the whole transform as keys (`{ x: 10, scale: 2 }`), or keep the string and leave the keys out of that `style`.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst box = createWard({ style: { transform: "scale(2)", x: 10 } })',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nconst box = createWard({ style: { scale: 2, x: 10 } })',
    },
    notes: ["#130"],
  },
  {
    code: "WARDIC_REORDER_ITEM_REMOUNTED",
    group: "Grips and reorder",
    summary: "A Reorder item was unmounted and mounted again with the same value in one task.",
    why: "That's what a list keyed by index does when its order changes: each row's element is made again for whichever value lands on it. An element made again starts over, so the item's move doesn't animate from where it was, and a drag on it ends.",
    repair: "Key the items by their value, as the message says: in Solid, a keyed `<For each={items}>`, not `<For keyed={false}>` or `.map`.",
  },
  {
    code: "WARDIC_DRAG_CONTAINER_MISSING",
    group: "Grips and reorder",
    summary: "`dragConstraints` names a container that isn't on the page when a drag starts.",
    why: "A drag is held inside its container's box, measured as the drag starts. With no container there's no box, so that drag runs unconstrained. It's said once for the element; each drag measures again.",
    repair: "Render the container before the element can be dragged, and keep it on the page while it can be. Or give `dragConstraints` a box of numbers, `{ top, left, right, bottom }`.",
    notes: ["#273"],
  },
  {
    code: "WARDIC_LAYOUT_CALLBACK_PROMISE",
    group: "App callbacks",
    summary: "The function given to `animateLayout` returned a promise.",
    why: "`animateLayout(fn)` measures the layout before `fn` runs and again at the end of that task, and animates the difference. An async `fn` stops at its first `await`, so a change it makes after that lands in a later task, unmeasured, and jumps.",
    repair: "Await what you need before calling `animateLayout`, and give it a function that makes the layout change at once.",
    notes: ["#4, ADR-0038"],
  },
]
