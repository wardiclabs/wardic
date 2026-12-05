/**
 * The DOM Environment's complex values (ADR-0035 *Amendment (#158)*, ADR-0036): core's complex tier,
 * given CSS's `var()`, `url()` and quoted strings as spans of text (#158, #1086) and a colour, by its
 * function, its hex or its name, as a kind of token (#61, #160, #1086). Core names none of them.
 *
 * @module
 */
import * as Interpolator from "@wardic/core/Interpolator"
import { colorsNamed } from "culori/fn"
import * as Arr from "effect/Array"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as Str from "effect/String"
import { type Color, COLOR_TOKEN, cssColor, parseColor } from "./colors.ts"

/**
 * A reference to a custom property, `var(--name)`, with a fallback one bracket level deep (Motion's
 * var token, motion-dom value/types/complex/index.ts `complexRegex` at 16c6122). Inside a complex
 * value it's text: the digits in its name (`--gray-500`) are never numbers (#158).
 */
export const VARIABLE_REFERENCE = /var\s*\(\s*--(?:[\w-]+\s*|[\w-]+\s*,(?:\s*[^)(\s]|\s*\((?:[^)(]|\([^)(]*\))*\))+\s*)\)/

/**
 * A `url()`, its address quoted or not. Inside a complex value it's text: a name or a digit in its
 * address (`url(red.svg)`, `url(img2.png)`) is never a token (#1086).
 */
const URL_REFERENCE = /url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/

/** A quoted string. Inside a complex value it's text, as a `url()` is (#1086). */
const QUOTED_STRING = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/

/**
 * A colour's name inside a longer value (#1086): one of CSS's named colours, or `transparent`, not
 * part of a longer word or a function's name (`tan(`). The names are culori's table, which the sRGB
 * parser `colors.ts` registers reads already. `currentcolor` isn't one: it needs the element.
 */
const COLOR_NAME = new RegExp(String.raw`\b(?:${Arr.join([...Rec.keys(colorsNamed), "transparent"], "|")})(?![\w(-])`)

/**
 * CSS's units (Values and Units 4) by the type they measure, each type's written together in a
 * `calc()` (#1086): lengths with `%`, which a length's place takes beside them; angles; times;
 * frequencies; resolutions. Not `s` or `Q`, which an SVG path writes as commands straight after a
 * number.
 */
const UNIT_TYPES: ReadonlyArray<RegExp> = [
  /%|px|cm|mm|in|pt|pc|r?em|r?ex|r?cap|r?ch|r?ic|r?lh|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max)/,
  /deg|g?rad|turn/,
  /ms/,
  /k?hz/,
  /dp(?:i|cm|px)|x/,
]

/** Each unit type matched whole, in any case. */
const WHOLE_UNIT_TYPES: ReadonlyArray<RegExp> = Arr.map(UNIT_TYPES, (type) => new RegExp(`^(?:${type.source})$`, "i"))

/**
 * CSS's units: each type's, and `fr`, which a `calc()` can't take. A zero written with no unit, `0 0
 * #0000` or `inset(0)`, blending from a number in one of them is written in it, so every frame is a
 * value the browser draws (#1086).
 */
const CSS_UNITS = new RegExp(Arr.join([...Arr.map(UNIT_TYPES, (type) => type.source), "fr"], "|"))

/** Which of the unit types a unit is, by its place among them; `None` for one that's none of them. */
const unitTypeOf = (unit: string): Option.Option<number> => Arr.findFirstIndex(WHOLE_UNIT_TYPES, (type) => type.test(unit))

/**
 * Two numbers in two CSS units of one type, at progress `t`, as a `calc()` the browser resolves
 * (#1086): `blur(1em)` → `blur(4px)` passes `blur(calc(0.5em + 2px))`, which the browser draws as
 * `blur(10px)`, where it blends the pair itself. Each end alone at 0 and 1. On the per-frame path
 * (ADR-0025): statements.
 */
const calcOf = (from: number, fromUnit: string, to: number, toUnit: string) => (t: number): string => {
  if (t === 0) return `${from}${fromUnit}`
  if (t === 1) return `${to}${toUnit}`
  return `calc(${from * (1 - t)}${fromUnit} + ${to * t}${toUnit})`
}

/** Two CSS units written together: as a `calc()` when they're of one type; `None` for two types, or a unit CSS doesn't have. */
const mixCssUnits = (from: number, fromUnit: string, to: number, toUnit: string): Option.Option<(t: number) => string> =>
  Option.flatMap(Option.all([unitTypeOf(fromUnit), unitTypeOf(toUnit)]), ([fromType, toType]) =>
    Option.liftPredicate(calcOf(from, fromUnit, to, toUnit), () => fromType === toType))

/** A colour's name read, in any case: culori reads the names in any case, but `transparent` in lower case alone. */
const parseColorName = (value: unknown): Option.Option<Color> => {
  if (!Predicate.isString(value)) return Option.none()
  return parseColor(Str.toLowerCase(value))
}

/** The DOM's colours, reading a name: `cssColor` by its name, so a name and an `rgb()` pair as two colours. */
const cssColorName: Interpolator.Entry<Color, string> = { ...cssColor, parse: parseColorName }

/**
 * Core's complex Interpolator with the DOM's syntax:
 * - a `var()`, a `url()` or a quoted string is text (#158, #1086): a lone one isn't a complex value,
 *   and two blend only with the same count of them, the target's written as it stands;
 * - a colour is a token (#61, #160) that blends through `cssColor`, in sRGB, so a shadow's colour
 *   fades: a hex, an `rgb()` or `hsl()`, or a name (#1086). Two blend only with the same count of
 *   colours, the n-th with the n-th, and a lone colour is `cssColor`'s, not a complex value;
 * - a zero written with no unit takes the start's CSS unit (#1086): `0 1px 3px` → `0 0` passes
 *   `0 0.5px`, not `0 0.5`;
 * - two CSS units of one type blend as a `calc()` (#1086), the browser resolving it: `blur(1em)` →
 *   `blur(4px)` passes `blur(calc(0.5em + 2px))`. Two types can't blend.
 */
export const cssComplex: Interpolator.Entry<Interpolator.Complex, string> = Interpolator.complexWith({
  text: [VARIABLE_REFERENCE, URL_REFERENCE, QUOTED_STRING],
  tokens: [
    { pattern: COLOR_TOKEN, entry: cssColor },
    { pattern: COLOR_NAME, entry: cssColorName },
  ],
  units: CSS_UNITS,
  mixUnits: mixCssUnits,
})
