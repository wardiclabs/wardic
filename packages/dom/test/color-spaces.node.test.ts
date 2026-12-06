// The DOM's colour spaces (#511, ADR-0067 decision 5): read through `culori/fn`, sRGB's syntaxes from
// the start, every other CSS colour space once `Color.registerSpaces` has run (the `colors` Feature's).
// This file imports no `culori` bundle, which registers every space as it loads, so what it reads
// before the registration is what an app without the Feature reads.
// - CS1, a hex, `rgb()`, `hsl()`, the colour names and `transparent`, from the start.
// - CS2, a wide-gamut colour isn't one before the registration: the registry reads it as a complex
//   value, its numbers blended as written.
// - CS3, after it, every CSS space is a colour, blended in sRGB as any colour (ADR-0026 *Amendment
//   (#156)*), and the `color(mode)` Interpolator blends in one; registering twice changes nothing.
//   Every registry still open forgets the pairs it resolved before, so a pair that switched blends
//   from then on (#1092), in any provider's.

import * as InterpolatorRegistry from "@wardic/core/InterpolatorRegistry"
import * as Color from "@wardic/dom/Color"
import * as DomInterpolators from "@wardic/dom/DomInterpolators"
import { expect, layer } from "@effect/vitest"
import * as Arr from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Scope from "effect/Scope"

/** #1092's ends: a registered `<color>` (`color-mix(in oklab, …)`) as `getComputedStyle` gives it, and a plain variable's hex. */
const EDGE = "oklab(0.999994 0.0000456 0.0000201 / 0.4)"
const FOCUS = "#f9bd09"

/** Each CSS colour space beyond sRGB's syntaxes, written as CSS writes it. */
const WIDE = [
  "oklch(0.7 0.1 200)",
  "oklab(0.7 -0.05 0.1)",
  "lab(50% 40 30)",
  "lch(50% 40 30)",
  "hwb(120 10% 20%)",
  "color(display-p3 0.2 0.4 0.6)",
  "color(rec2020 0.2 0.4 0.6)",
  "color(a98-rgb 0.2 0.4 0.6)",
  "color(prophoto-rgb 0.2 0.4 0.6)",
  "color(srgb-linear 0.2 0.4 0.6)",
  "color(xyz-d50 0.2 0.4 0.6)",
  "color(xyz-d65 0.2 0.4 0.6)",
  "color(xyz 0.2 0.4 0.6)",
]

const isColor = (value: string): boolean => Option.isSome(Color.parse(value))

layer(DomInterpolators.layer)("the DOM's colour spaces, registered on demand (#511)", (it) => {
  const halfway = (from: string, to: string) =>
    Effect.gen(function* () {
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      return (yield* registry.resolve(from, to))(0.5)
    })

  it.effect("CS1–CS3: sRGB's syntaxes from the start, every other space once registered", () =>
    Effect.gen(function* () {
      // CS1
      expect(Arr.map(["#000", "rgb(0 0 0)", "rgba(0, 0, 0, 0.5)", "hsl(0 100% 50%)", "hsla(0, 100%, 50%, 0.5)", "rebeccapurple", "transparent", "color(srgb 0.2 0.4 0.6)"], isColor)).toEqual(
        Arr.makeBy(8, () => true),
      )
      expect((yield* halfway("#000", "#fff"))).toBe("rgb(128, 128, 128)")

      // CS2
      expect(Arr.map(WIDE, isColor)).toEqual(Arr.makeBy(WIDE.length, () => false))
      expect(yield* halfway("oklch(0.5 0.1 200)", "oklch(0.7 0.3 100)")).toBe("oklch(0.6 0.2 150)")

      // CS3: #1092's pair, a registered `<color>` as the browser computes it against a hex, in this
      // file's registry and in two more, as two providers on one page have; one of them has ended.
      // Each built as a provider's runtime builds its own, with a memo map of its own: under `layer`,
      // `buildWithScope` forks the file's and gives back the file's registry.
      const registry = yield* InterpolatorRegistry.InterpolatorRegistry
      const open = yield* Scope.make()
      const ending = yield* Scope.make()
      const registryIn = (scope: Scope.Scope) =>
        Effect.map(Effect.flatMap(Layer.makeMemoMap, (memo) => Layer.buildWithMemoMap(DomInterpolators.layer, memo, scope)), Context.get(InterpolatorRegistry.InterpolatorRegistry))
      const other = yield* registryIn(open)
      const ended = yield* registryIn(ending)
      expect(new Set([registry, other, ended]).size, "three registries").toBe(3)
      const edgeToFocus = (on: InterpolatorRegistry.InterpolatorRegistry["Service"]) => Effect.map(on.resolve(EDGE, FOCUS), (blend) => blend(0.5))
      expect(yield* edgeToFocus(registry), "no kind reads oklab(): it switches").toBe(FOCUS)
      expect(yield* edgeToFocus(other)).toBe(FOCUS)
      expect(yield* edgeToFocus(ended)).toBe(FOCUS)
      expect(yield* halfway("oklch(0.5 0.1 200)", "oklch(0.7 0.3 100)")).toBe("oklch(0.6 0.2 150)")
      yield* Scope.close(ending, Exit.void)
      Color.registerSpaces()
      // Every registry still open forgets what it resolved before: the spaces are the page's. Halfway
      // from near-white at 0.4 to #f9bd09 at 1: (255+249)/2, (255+189)/2, (255+9)/2, alpha 0.7.
      expect(yield* edgeToFocus(registry)).toBe("rgba(252, 222, 132, 0.7)")
      expect(yield* edgeToFocus(other)).toBe("rgba(252, 222, 132, 0.7)")
      expect(yield* halfway("oklch(0.5 0.1 200)", "oklch(0.7 0.3 100)")).toMatch(/^rgb\(/)
      // One whose scope has ended was let go, so nothing tells it.
      expect(yield* edgeToFocus(ended)).toBe(FOCUS)
      yield* Scope.close(open, Exit.void)
      Color.registerSpaces()
      expect(Arr.map(WIDE, isColor)).toEqual(Arr.makeBy(WIDE.length, () => true))
      expect(yield* halfway("color(display-p3 1 0 0)", "color(display-p3 0 0 1)")).toMatch(/^rgb\(/)
      expect(yield* halfway("oklch(0.5 0.1 200)", "#fff")).toMatch(/^rgb\(/)
      const blend = Option.getOrThrow(Color.interpolator("oklch").blend(Option.getOrThrow(Color.parse("#ff0000")), Option.getOrThrow(Color.parse("#0000ff"))))
      expect(blend(0.5)).toMatch(/^rgb\(/)
      expect(blend(0.5)).not.toBe(Option.getOrThrow(Color.css.blend(Option.getOrThrow(Color.parse("#ff0000")), Option.getOrThrow(Color.parse("#0000ff"))))(0.5))
    }),
  )
})

