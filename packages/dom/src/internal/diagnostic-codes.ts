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
]
