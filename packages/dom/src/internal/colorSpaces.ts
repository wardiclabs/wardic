/**
 * Every CSS colour space beyond sRGB's syntaxes, in a module of its own (probe: hooks-first), apart
 * from `colors.ts`, which every app loads. A bundler splits by module, not by function: with the
 * spaces in `colors.ts`, a page that might fetch the `colors` Feature later carried all of them in its
 * first chunk, 13 KB minified, since the module they sat in was already there.
 *
 * @module
 */
/// <reference path="./culori.d.ts" />
import { modeA98, modeHwb, modeLab, modeLch, modeLrgb, modeOklab, modeOklch, modeP3, modeProphoto, modeRec2020, modeXyz50, modeXyz65, useMode } from "culori/fn"
import * as Arr from "effect/Array"
import { spacesNowRegistered } from "./colors.ts"

const CSS_SPACES = [modeA98, modeHwb, modeLab, modeLch, modeLrgb, modeOklab, modeOklch, modeP3, modeProphoto, modeRec2020, modeXyz50, modeXyz65]

/**
 * Registers every CSS colour space beyond sRGB's syntaxes: `lab()`, `lch()`, `oklab()`, `oklch()`,
 * `hwb()`, and `color()`'s `display-p3`, `rec2020`, `a98-rgb`, `prophoto-rgb`, `srgb-linear`, `xyz`,
 * `xyz-d50` and `xyz-d65`. From then on such a string is a colour everywhere on the page; before, it
 * isn't one, and a `lab()` value's numbers blend as written. Every Wardic registry on the page forgets
 * the pairs it resolved before, so a pair that switched at the first frame blends from its next
 * animation on; one already running keeps its blend. Calling it again does nothing new.
 *
 * An app that imports culori's own bundle registers the spaces without calling this, and no registry
 * is told: call it as well.
 */
// #511, ADR-0067 decision 5: the spaces culori's `culori/css` registers but for its non-CSS `hsv`, `lab65`
// and `lch65`. The `colors` Feature's. ADR-0067 *Amendment (#1092)*: every registry, not only the
// provider's whose Feature it was (`colors.ts`' `spacesNowRegistered`).
export const registerSpaces = (): void => {
  Arr.forEach(CSS_SPACES, (mode) => {
    useMode(mode)
  })
  spacesNowRegistered()
}
