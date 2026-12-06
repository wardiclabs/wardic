/**
 * The **`colors` Feature** (#511, ADR-0067 decision 5), in a module of its own: an app that never
 * imports it ships none of its colour spaces. Its top-level calls are marked pure: without the marks,
 * Rollup kept `registerSpaces` and every space's definition for the callback `Effect.sync` is given,
 * though nothing of the module's was emitted (1 KB gzipped on a Slim element's app).
 *
 * Unstable, for Wardic's own packages: public, with no semver promise.
 *
 * @module
 */
// Unstable: ADR-0071, decision 5. #672 (PR6-Q1): solid's `features/colors.ts`, moved to dom with the Features, for
// every DOM binding.
import * as Color from "../../Color.ts"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Feature from "../Feature.ts"
import * as Keys from "./Keys.ts"

/**
 * Every CSS colour space beyond a hex, `rgb()`, `hsl()` and the colour names, which every element
 * reads: `oklch()`, `lab()`, `lch()`, `oklab()`, `hwb()` and `color()`'s spaces (`display-p3`,
 * `rec2020` …). Blends don't change: every colour blends in sRGB. culori
 * keeps its spaces in one registry for the page, so once one provider, or a server render, registers
 * them, every element on the page reads them, and every provider's registry forgets the pairs it
 * resolved before: a pair that switched at the first frame blends from its next animation on.
 */
export const colors: Feature.Feature<Keys.Colors, true, "colors"> = {
  name: "colors",
  key: Keys.Colors,
  // Every registry on the page forgets the pairs it resolved before (`Color.registerSpaces`): one with a
  // wide-gamut colour read as a complex value then is a colour from now on (decision 8, "from then on";
  // ADR-0067 *Amendment (#1092)*: every provider's, where it was this provider's alone).
  layer: /*#__PURE__*/ Layer.effect(Keys.Colors)(
    /*#__PURE__*/ Effect.sync(() => {
      Color.registerSpaces()
      return true as const
    }),
  ),
  server: Color.registerSpaces,
}
