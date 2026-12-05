// The DOM Environment's Interpolators (ADR-0035, *Amendment (#158)*; ADR-0036): core's built-ins, with
// the DOM's colours, and the complex tier given CSS's `var()` as text, through
// `InterpolatorRegistryDomLive`. The colours' own tests are `colors.node.test.ts`. Since #61 the
// complex tier took a string with one or more numbers, and read the digits in a variable's name as
// numbers: `var(--gray-500)` → `var(--gray-600)` blended through `var(--gray-550)`, an undefined
// variable, so the property painted its fallback mid-leg (SK18 in solid's `string-keys.browser.test.tsx`).
import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as DomInterpolators from "@wardic/dom/DomInterpolators"
import { cssComplex } from "../src/internal/complex.ts"
import { expect, layer } from "@effect/vitest"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Interpolator from "@wardic/core/Interpolator"

const at = (fn: (t: number) => unknown) => ({ start: fn(0), first: fn(0.01), half: fn(0.5), end: fn(1) })

layer(DomInterpolators.layer)("the DOM's Interpolators (#158)", (it) => {
  const resolved = (from: unknown, to: unknown) =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      return at(yield* registry.resolve(from, to))
    })

  it.effect("CV1: var(--gray-500) → var(--gray-600) switches at the first frame, not through var(--gray-550)", () =>
    Effect.gen(function* () {
      expect(yield* resolved("var(--gray-500)", "var(--gray-600)")).toEqual({
        start: "var(--gray-500)",
        first: "var(--gray-600)",
        half: "var(--gray-600)",
        end: "var(--gray-600)",
      })
      expect((yield* resolved("var(--space-2)", "var(--space-4)")).half).toBe("var(--space-4)")
      expect((yield* resolved("var(--brand, var(--gray-500))", "var(--gray-600)")).half).toBe("var(--gray-600)")
    }),
  )

  it.effect("CV2: lengths blend around a var() whose name holds digits, and the target's var() is written", () =>
    Effect.gen(function* () {
      expect((yield* resolved("0px 0px 4px var(--shadow-1)", "0px 0px 8px var(--shadow-2)")).half).toBe("0px 0px 6px var(--shadow-2)")
      expect((yield* resolved("calc(var(--gap-1) * 2)", "calc(var(--gap-2) * 4)")).half).toBe("calc(var(--gap-2) * 3)")
      // A different count of var()s can't blend (Motion's mixComplex): a Discrete pair.
      expect((yield* resolved("0px 4px var(--a)", "0px 8px")).half).toBe("0px 8px")
    }),
  )

  it.effect("CU1: a zero written with no unit takes the start's CSS unit, so every frame is a value the browser draws (#1086)", () =>
    Effect.gen(function* () {
      // Tailwind's `shadow-none`: `0 0.5 rgba(…)` on the way before, which the browser drops.
      expect((yield* resolved("0 1px 3px rgba(0, 0, 0, 0.1)", "0 0 #0000")).half).toBe("0 0.5px rgba(0, 0, 0, 0.05)")
      expect(yield* resolved("inset(10%)", "inset(0)")).toEqual({ start: "inset(10%)", first: "inset(9.9%)", half: "inset(5%)", end: "inset(0%)" })
      expect((yield* resolved("4px 4px 8px red", "0 0 0 transparent")).half).toBe("2px 2px 4px rgba(128, 0, 0, 0.5)")
      expect((yield* resolved("rotate(90deg) scale(2)", "rotate(0) scale(1)")).half).toBe("rotate(45deg) scale(1.5)")
      // A path's command isn't a CSS unit: the target's text, as before.
      expect((yield* resolved("M10 10L20 20", "M0 0 L20 20")).half).toBe("M5 5 L20 20")
    }),
  )

  it.effect("CU2: two CSS units of one type blend as a calc(), which the browser resolves as it blends them itself (#1086)", () =>
    Effect.gen(function* () {
      // The browser, through Web Animations: blur(16px), blur(13px), blur(10px) … blur(4px).
      expect(yield* resolved("blur(1em)", "blur(4px)")).toEqual({
        start: "blur(1em)",
        first: "blur(calc(0.99em + 0.04px))",
        half: "blur(calc(0.5em + 2px))",
        end: "blur(4px)",
      })
      expect((yield* resolved("rotate(90deg) scale(2)", "rotate(0.5turn) scale(1)")).half).toBe("rotate(calc(45deg + 0.25turn)) scale(1.5)")
      expect((yield* resolved("inset(10% 20px)", "inset(20px 10%)")).half).toBe("inset(calc(5% + 10px) calc(10px + 5%))")
      expect((yield* resolved("0 1em 2em red", "0 4px 8px blue")).half).toBe("0 calc(0.5em + 2px) calc(1em + 4px) rgb(128, 0, 128)")
      // Two types, a path's commands, and a unit it names against one it doesn't can't blend: the target at the first frame.
      expect((yield* resolved("rotate(90deg) 0px", "rotate(4px) 0px")).first).toBe("rotate(4px) 0px")
      expect((yield* resolved("M5 5L10 10", "M5 5T20 20")).first).toBe("M5 5T20 20")
      expect((yield* resolved("go(100ms) 1", "go(2s) 2")).first).toBe("go(2s) 2")
    }),
  )

  it.effect("CV3 (guard): the other tiers are core's, in core's order, with the DOM's colours before unit (#160)", () =>
    Effect.gen(function* () {
      expect(Arr.map(Interpolator.defaults, (entry) => entry.name)).toEqual(["number", "array", "unit", "complex"])
      expect(Arr.map(DomInterpolators.all, (entry) => entry.name)).toEqual(["number", "array", "color(rgb)", "unit", "complex"])
      expect((yield* resolved("#000000", "#ffffff")).end).toBe("rgb(255, 255, 255)")
      expect((yield* resolved("10px", "20px")).half).toBe("15px")
      expect((yield* resolved("M0,0 L10,10", "M0,0 L20,20")).half).toBe("M0,0 L15,15")
    }),
  )
})

layer(DomInterpolators.layer)("the DOM's complex parse (#158)", (it) => {
  it("CV4: keeps a var() as text, and a lone var() isn't a complex value", () => {
    const decode = cssComplex.parse
    expect(decode("var(--gray-500)")).toEqual(Option.none())
    expect(decode("0px 4px var(--shadow-1)")).toEqual(Option.some({ parts: ["", "px ", "px var(--shadow-1)"], tokens: [0, 4] }))
    expect(decode("calc(var(--gap-1) * 2)")).toEqual(Option.some({ parts: ["calc(var(--gap-1) * ", ")"], tokens: [2] }))
  })
})
