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
    why: "An animation moves through the values between its two ends. `10px` and `2em`, two lists of different lengths, or two filters whose functions differ (`blur(4px)` and `saturate(1.5)`), are read by the same interpolator but have no values between them, so Wardic switches at the first frame, as Motion does for values too different to mix. On the page, a longer value's numbers in two units of one type blend as the browser blends them (`blur(1em)` to `blur(4px)`, through a `calc()`), and a filter whose functions start the other's blends too, the shorter list taking the rest at their identity.",
    repair: "Give both ends the same unit (`10px` to `20px`) and the same shape: as many numbers, in the same order. For a filter, the same functions in the same order, or one list the other's first functions, with no `url()` in either.",
    notes: ["ADR-0026 decision 4 and Amendment (#1086), ADR-0035 Amendment (#1085)"],
  },
  {
    code: "WARDIC_CALLBACK_THREW",
    group: "App callbacks",
    summary: "A function the app gave Wardic threw: a callback (`onComplete`, `onExitComplete`, a gesture's), a function variant or delay, a Live value's mixer or dependent, an easing, or an effect run for the app.",
    why: "Wardic catches it so the animation, and everything else, goes on. It logs it at Error with its cause and hands the cause to the app's `ErrorReporter`s. The label after the code names the function that threw; the cause under it is the app's own error. A function that throws on each call is reported once for the run of throws, and again after a call that returns.",
    repair: "Fix the function the label names: the cause's stack points into the app's code.",
    notes: ["ADR-0030 decision 4, ADR-0074 decision 3"],
  },
]
