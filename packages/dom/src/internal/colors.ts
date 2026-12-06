/**
 * The DOM Environment's colours (ADR-0036; ADR-0026 for the Interpolator's shape): CSS Color syntax,
 * parsed through culori, and blended in sRGB by Wardic's own lerp and format, which write culori's
 * strings (ADR-0026 *Amendment (#156)*). Core names no colour syntax; `@wardic/dom` registers its
 * colour Interpolator in its registry (`interpolators.ts`) and names a colour inside a complex value
 * as a kind of token (`COLOR_TOKEN`, #61).
 *
 * Read through `culori/fn`, which registers no colour space by itself (#511, ADR-0067 decision 5):
 * sRGB's syntaxes, a hex, `rgb()`, `hsl()` and the colour names, are registered here, and every other
 * CSS colour space (`oklch()`, `lab()`, `color(display-p3 …)`, `hwb()` …) by {@link registerSpaces},
 * which the bindings' `colors` Feature calls. culori keeps its spaces in one registry for the page, so
 * a space registered once is read everywhere from then on.
 *
 * @module
 */
/// <reference path="./culori.d.ts" />
import {
  formatRgb,
  getMode,
  interpolate as culoriInterpolate,
  modeA98,
  modeHsl,
  modeHwb,
  modeLab,
  modeLch,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeP3,
  modeProphoto,
  modeRec2020,
  modeRgb,
  modeXyz50,
  modeXyz65,
  parse as culoriParse,
  useMode,
} from "culori/fn"
import type * as Interpolator from "@wardic/core/Interpolator"
import * as Scalar from "@wardic/core/Scalar"
import * as Arr from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Iter from "effect/Iterable"
import { identity } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Str from "effect/String"
import * as UndefinedOr from "effect/UndefinedOr"

/** A colour as culori holds it: its colour space (`mode`) and its channels. */
// The DOM's own type, so the declarations it emits don't lean on `culori.d.ts`.
export type Color = { readonly mode: string; readonly [channel: string]: number | string | undefined }

/** A culori colour: an object tagged with its colour space. */
const isColor = (value: unknown): value is Color => Predicate.hasProperty(value, "mode")

/**
 * culori's `parse`, with a throw read as no colour. It throws on a CSS function holding a length,
 * `blur(4px)`, `inset(10px)`, `drop-shadow(0px 0px 4px red)`, and the throw escaped the colour's
 * decode at `resolve`, so the leg failed (#154).
 */
const culoriParseOption = Option.liftThrowable(culoriParse)

/** Parse a colour string, trimmed, or `None` when culori rejects it (`"auto"`, `"#zzz"`) or throws on it (`"blur(4px)"`). */
const parseColorString = (input: string): Option.Option<Color> =>
  Option.filter(Option.flatMap(culoriParseOption(Str.trim(input)), Option.fromUndefinedOr), isColor)

/** A colour string read: a culori colour, or `None` for any other value. A string is a colour when culori reads it, trimmed. */
// ADR-0026; CONTEXT.md's "color string". `Color.parse`, and the colour Interpolator's `parse` (plain
// functions since #511, where they were a Schema codec, `ColorString`).
export const parseColor = (value: unknown): Option.Option<Color> => {
  if (!Predicate.isString(value)) return Option.none()
  return parseColorString(value)
}

/**
 * A colour written as `rgb(…)` or `rgba(…)`, as culori's `formatRgb` writes it, so `"#fff"` reads and
 * writes back as `"rgb(255, 255, 255)"`: what a blend's every frame writes.
 */
// `Color.format`, and the colour Interpolator's `format`.
export const formatColor = (color: Color): string => formatRgb(color)

// --- sRGB, Wardic's own (#156, ADR-0026 *Amendment (#156)*) ------------------------------------
//
// culori's `formatRgb(interpolate([from, to], "rgb")(t))`, string for string, without a colour
// object per frame. Its path, at culori 4.0.2: `t` clamped to [0, 1]; at `t <= 0` the start as
// converted; a channel one end lacks (CSS `none`) takes the other end's; an alpha one end lacks is
// 1 when the other has one (`fixupAlpha`); each channel lerped `a + t * (b - a)` (`Scalar.lerp`'s
// `a + (b - a) * t`, the same bits: multiplication commutes); then each channel byte is
// `round(clamp(v || 0) * 255)`, and `rgb()` is written when alpha is absent or exactly 1, else
// `rgba()` with alpha clamped and rounded to two places, so 0.999 writes `rgba(…, 1)`. A seeded
// differential test against culori pins it (`colors.node.test.ts`).

// sRGB's syntaxes, read by every app (#511): `rgb`'s parsers take a hex, `rgb()` and `rgba()`, the
// colour names and `transparent`; `hsl`'s take `hsl()` and `hsla()`. Registered once, when this module
// loads, as culori's own bundle registers its spaces.
const toRgb = useMode(modeRgb)
useMode(modeHsl)

// Module state (#460, Q7): what each registry open on the page runs to forget the pairs it resolved
// (#1092). culori's spaces are the page's, so registering them tells every registry, whichever
// provider's it is; one leaves as its scope ends (`onSpaces`).
const forgets = new Set<() => void>()

// Module state (#460, Q7): whether the registries have been told, which happens once a page.
let told = false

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
// provider's whose Feature it was.
export const registerSpaces = (): void => {
  Arr.forEach(CSS_SPACES, (mode) => {
    useMode(mode)
  })
  if (told) return
  told = true
  Iter.forEach(forgets, (forget) => forget())
}

/**
 * Has `forget` run when the spaces are first registered on the page ({@link registerSpaces}), until the
 * returned function lets it go: what a registry joins by while its scope is open.
 */
// #1092: `interpolators.ts`'s registry Layer.
export const onSpaces = (forget: () => void): (() => void) => {
  forgets.add(forget)
  return () => {
    forgets.delete(forget)
  }
}

/**
 * Whether the spaces `registerSpaces` registers are registered on the page: by it, or by culori's own
 * bundle, which registers every space as it loads.
 */
// Asked of culori's registry, the page's.
export const spacesRegistered = (): boolean => Predicate.isNotUndefined(getMode("oklch"))

const CSS_SPACES = [modeA98, modeHwb, modeLab, modeLch, modeLrgb, modeOklab, modeOklch, modeP3, modeProphoto, modeRec2020, modeXyz50, modeXyz65]

/** A colour's four channels, resolved once: what the frame lerps. */
interface Channels {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly alpha: number
}

/**
 * One channel of a pair, as culori's piecewise interpolator reads it: both ends, or the end that
 * has it, twice. One neither end has is 0 on both: culori leaves it out, and its format writes 0.
 */
const channelPair = (a: number | undefined, b: number | undefined): readonly [number, number] =>
  UndefinedOr.match(a, {
    onUndefined: () => UndefinedOr.match(b, { onUndefined: () => [0, 0] as const, onDefined: (y) => [y, y] as const }),
    onDefined: (x) => UndefinedOr.match(b, { onUndefined: () => [x, x] as const, onDefined: (y) => [x, y] as const }),
  })

/** An alpha one end lacks is 1, culori's `fixupAlpha`; with neither, 1 on both writes `rgb()`, as culori does. */
const alphaOf = (alpha: number | undefined): number => UndefinedOr.match(alpha, { onUndefined: () => 1, onDefined: identity })

/** A channel's value at 0–1, as culori's format reads it: NaN as 0, then clamped. Per frame: an early return. */
const unitOf = (value: number): number => {
  if (Number.isNaN(value)) return 0
  return Math.max(0, Math.min(1, value))
}

/** A channel as a byte, as culori's `formatRgb` writes it. */
const byteOf = (value: number): number => Math.round(unitOf(value) * 255)

/** An alpha as culori's `formatRgb` writes it: clamped, two decimal places. */
const alphaText = (alpha: number): number => Math.round(unitOf(alpha) * 100) / 100

/** Four channels as culori's `formatRgb` writes them. Per frame: an early return. */
const formatChannels = (r: number, g: number, b: number, alpha: number): string => {
  if (alpha === 1) return `rgb(${byteOf(r)}, ${byteOf(g)}, ${byteOf(b)})`
  return `rgba(${byteOf(r)}, ${byteOf(g)}, ${byteOf(b)}, ${alphaText(alpha)})`
}

/**
 * Two colours' blend in sRGB, on the per-frame path (ADR-0025): `t` clamped as culori clamps it,
 * the start as written at `t <= 0`, and the four lerps formatted. Nothing allocated but the string.
 */
const blendChannels =
  (atStart: string, from: Channels, to: Channels) =>
  (t: number): string => {
    const at = Math.min(Math.max(0, t), 1)
    if (at <= 0) return atStart
    return formatChannels(
      Scalar.lerp(from.r, to.r, at),
      Scalar.lerp(from.g, to.g, at),
      Scalar.lerp(from.b, to.b, at),
      Scalar.lerp(from.alpha, to.alpha, at),
    )
  }

/**
 * Two ends with the same channels: every `t` past 0 writes one string, since `a + t * (a - a)` is
 * `a` (#156). Per frame: an early return.
 */
const holdChannels =
  (atStart: string, same: string) =>
  (t: number): string => {
    if (t <= 0) return atStart
    return same
  }

/** Two channels that are the same on both ends. */
const isSame = ([a, b]: readonly [number, number]): boolean => a === b

/**
 * Two colours' sRGB blend, resolved once when a stream is built: each end converted to sRGB by
 * culori, its channels paired as culori pairs them, and the start's own string for `t <= 0`, by
 * culori's `formatRgb` itself. Two ends with the same channels hold one string.
 */
const srgb = (from: Color, to: Color): ((t: number) => string) => {
  const a = toRgb(from)
  const b = toRgb(to)
  const pairs = [
    channelPair(a.r as number | undefined, b.r as number | undefined),
    channelPair(a.g as number | undefined, b.g as number | undefined),
    channelPair(a.b as number | undefined, b.b as number | undefined),
    [alphaOf(a.alpha as number | undefined), alphaOf(b.alpha as number | undefined)] as const,
  ] as const
  const [[fr, tr], [fg, tg], [fb, tb], [fa, ta]] = pairs
  const atStart = formatRgb(a)
  return Bool.match(Arr.every(pairs, isSame), {
    onTrue: () => holdChannels(atStart, formatChannels(fr, fg, fb, fa)),
    onFalse: () => blendChannels(atStart, { r: fr, g: fg, b: fb, alpha: fa }, { r: tr, g: tg, b: tb, alpha: ta }),
  })
}

/** Two colours' blend through culori in `mode`: `interpolate` once, then a colour object and `formatRgb` per frame. */
const throughCulori = (mode: string, from: Color, to: Color): ((t: number) => string) => {
  const at = culoriInterpolate([from, to], mode)
  return (t: number) => formatRgb(at(t))
}

/**
 * Blends colours in the colour space `mode`: `"rgb"` by default, sRGB, as the browser's own animations
 * blend. `"oklch"` or `"lab"` blend perceptually, once `registerSpaces` has registered them. A string is
 * a colour when culori reads it, trimmed, so a keyword like `"auto"` isn't, and named colours and the
 * modern forms culori knows are. Past the end of a blend a colour holds at its target.
 *
 * @example
 * Color.registerSpaces()
 * yield* registry.register(Color.interpolator("oklch")) // colours now blend in OKLCH
 */
// ADR-0026. A factory, so an app can register the space it prefers over the one `parseColor` and
// `formatColor` use; the DOM's registry uses `"rgb"` (`cssColor`). `blend` resolves the pair once, when a
// stream is built, and the frame writes the string `format` (`formatRgb`) would:
// - `"rgb"` blends with Wardic's own lerp and format (#156, ADR-0026 *Amendment (#156)*), the strings
//   culori writes, with no colour object per frame; two ends of the same colour write one string.
// - Any other mode goes through culori's interpolator, which returns a new colour object on each call.
// Either clamps `t` to [0, 1], as culori does (ADR-0024, decision 5).
export const color = (mode = "rgb"): Interpolator.Entry<Color, string> => ({
  name: `color(${mode})`,
  parse: parseColor,
  format: formatColor,
  blend: (from, to) =>
    Option.some(
      Bool.match(mode === "rgb", {
        onTrue: () => srgb(from, to),
        onFalse: () => throughCulori(mode, from, to),
      }),
    ),
})

/**
 * A colour inside a longer value: a hex, or an `rgb()`, `rgba()`, `hsl()` or `hsla()`, as Motion's colour
 * token is. A named colour, `red`, isn't one, though the DOM's own complex values read names as colours
 * too, by a pattern of their own (#1086).
 */
// Motion's motion-dom value/types/utils/color-regex.ts at 16c6122; #61.
export const COLOR_TOKEN = /#[\da-f]{3,8}|(?:rgb|hsl)a?\((?:-?[\d.]+%?[,\s]+){2}-?[\d.]+%?\s*(?:[,/]\s*)?(?:\b\d+(?:\.\d+)?|\.\d+)?%?\)/

/** The DOM's colours: CSS's colour syntax, blended in sRGB, as the browser's own animations blend. Its registry's colour kind. */
// ADR-0024: as WAAPI blends.
export const cssColor: Interpolator.Entry<Color, string> = color("rgb")
