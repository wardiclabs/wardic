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

const CSS_SPACES = [modeA98, modeHwb, modeLab, modeLch, modeLrgb, modeOklab, modeOklch, modeP3, modeProphoto, modeRec2020, modeXyz50, modeXyz65]

/**
 * Registers every CSS colour space beyond sRGB's syntaxes: `lab()`, `lch()`, `oklab()`, `oklch()`,
 * `hwb()`, and `color()`'s `display-p3`, `rec2020`, `a98-rgb`, `prophoto-rgb`, `srgb-linear`, `xyz`,
 * `xyz-d50` and `xyz-d65`. From then on such a string is a colour everywhere on the page; before, it
 * isn't one, and a `lab()` value's numbers blend as written. Calling it again does nothing new.
 */
// #511, ADR-0067 decision 5: the spaces culori's `culori/css` registers but for its non-CSS `hsv`, `lab65`
// and `lch65`. The `colors` Feature's.
export const registerSpaces = (): void => {
  Arr.forEach(CSS_SPACES, (mode) => {
    useMode(mode)
  })
}
