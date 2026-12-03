/**
 * core's coded diagnostics (solid-next, the skill grill's Q12, Q18): each code core reports
 * (`Diagnostic.report`), with what the docs and the `wardic-diagnostics` skill say of it, both generated
 * from here by `scripts/diagnostics.ts`. Imported by nothing an app runs.
 *
 * @module
 */
import type * as Diagnostic from "../unstable/Diagnostic.ts"

export const CODES: ReadonlyArray<Diagnostic.Entry> = [
  {
    code: "WARDIC_CANT_BLEND",
    group: "Style",
    summary: "Two values an animation moves between can't be blended, so the value switches to the target at the first frame instead of moving.",
    why: "An animation moves through the values between its two ends. `10px` and `2em`, or two lists of different lengths, are read by the same interpolator but have no values between them, so Wardic switches at the first frame, as Motion does for values too different to mix.",
    repair: "Give both ends the same unit (`10px` to `20px`) and the same shape: as many numbers, in the same order.",
    notes: ["ADR-0026 decision 4"],
  },
]
