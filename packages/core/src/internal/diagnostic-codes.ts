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
    code: "WARDIC_SUBJECT_HAS_A_WARD",
    group: "Scenes",
    summary: "A Subject was attached a second ward while the first still has it.",
    why: "Two wards on one Subject would each write its values and each hear its input: what a frame shows would be whichever wrote last. A ward has one Subject at a time, and a Subject one ward. Checked in development builds alone: a scene's attach throws it, and a ward of core's reports it where its binding gives it its checks.",
    repair: "Give one ward the runes of both (`createWard(lifts, glazed)`, or `Rune.join(lifts, glazed)`), or attach the second once the first is detached. A part of a Subject that's a Subject of its own, as a scene's material is of its mesh, can have a ward of its own.",
    example: {
      before: 'import { createWard } from "@wardic/solid/three"\n\nstage.attach(createWard(lifts), vase)\nstage.attach(createWard(glazed), vase)',
      after: 'import { createWard } from "@wardic/solid/three"\n\nstage.attach(createWard(lifts, glazed), vase)',
    },
    notes: ["ADR-0077 (a scene's attach), ADR-0078 decisions 9 and 13 (#1124: core's ward)"],
  },
  {
    code: "WARDIC_RUNE_WITH_INVALID",
    group: "Follow, variants and config",
    summary: "`Rune.withApi(rune, api)`, or Solid's `createRuneWith(rune, api)`, was given something it can't carry: a rune that already carries an API, an API member named `pipe` or like one of the rune's keys, or, on Solid, a bare function.",
    why: "A rune that carries an API is one value that's both: a rune where a ward is given it, and an API where the app calls it. A second API would hide the first; an API member named like a rune key would hide that key from the ward, and one named `pipe` the rune's own `pipe`; a bare function isn't a rune a ward can read. `Rune.withApi` refuses each in every build, `createRuneWith` in development too.",
    repair: "Give it the rune as written, with one API that has every member. Give an API member that clashes another name. On Solid, write a behaviour as `createRune((ward) => …)`.",
    notes: ["ADR-0078 decision 7 (#1124)"],
  },
  {
    code: "WARDIC_CANT_BLEND",
    group: "Style",
    summary: "Two values an animation moves between can't be blended, so the value switches to the target at the first frame instead of moving.",
    why: "An animation moves through the values between its two ends, and two causes leave it none. **Their units or shapes differ:** `10px` and `2em`, two lists of different lengths, or two filters whose functions differ (`blur(4px)` and `saturate(1.5)`), are read by the same interpolator but have no values between them. **No interpolator reads both:** `auto` beside `10px`, `currentColor` beside `#f00`, a `color-mix()` beside a hex, a `calc()` beside a plain length; one end is a value Wardic animates, the other one it can't read alongside it. Either way Wardic switches at the first frame, as Motion does for values too different to mix. The second is said in development alone, once per key and pair; a pair neither end of which is read (`display` from `flex` to `grid`) switches by design and says nothing. On the page, a longer value's numbers in two units of one type blend as the browser blends them (`blur(1em)` to `blur(4px)`, through a `calc()`), and a filter whose functions start the other's blends too, the shorter list taking the rest at their identity.",
    repair: "Write both ends the same way. Give both the same unit (`10px` to `20px`) and the same shape: as many numbers, in the same order. For a filter, the same functions in the same order, or one list the other's first functions, with no `url()` in either. For a keyword or a colour nothing reads beside it, write the value it stands for (`0px` for `auto` where that's what it is, the colour itself for `currentColor`). Where switching is meant, set the key with no animation: `transition: { \"margin-left\": { duration: 0 } }`.",
    example: {
      before: 'import { createWard } from "@wardic/solid/hooks"\n\nconst tab = createWard({ initial: { "margin-left": "auto" }, animate: { "margin-left": "12px" } })',
      after: 'import { createWard } from "@wardic/solid/hooks"\n\nconst tab = createWard({ initial: { "margin-left": "0px" }, animate: { "margin-left": "12px" } })',
    },
    notes: ["ADR-0026 decision 4 and Amendment (#1086), ADR-0035 Amendment (#1085), #1107 (no interpolator reads both)"],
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
