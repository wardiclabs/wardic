/**
 * A colour only the `colors` Feature reads (#511, decision 7; #1092): the pattern that names one, and
 * what a leg tells when an end of it is one while the page reads no such space (#1106: any end, a
 * Variable value's, written, or read off the page).
 *
 * @module
 */
import * as Context from "effect/Context"
import { constFalse } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { parseColor, spacesRegistered } from "./colors.ts"

/**
 * A CSS function naming a colour space only the `colors` Feature reads: `oklch()`, `oklab()`, `lab()`,
 * `lch()`, `hwb()`, and `color()` in any space but `srgb`, which the base reads.
 */
const WIDE_GAMUT = /^\s*(?:(?:oklch|oklab|lab|lch|hwb)\(|color\(\s*(?!srgb\s))/i

/** Whether `value` is a string naming a colour space only the `colors` Feature reads. */
export const isWideGamut = (value: unknown): value is string => Predicate.isString(value) && WIDE_GAMUT.test(value)

/**
 * Whether `value` names a colour space only the `colors` Feature reads, and the page can't read it yet:
 * culori's spaces are the page's, so once any provider registers them it reads.
 */
// Per leg, each end of every change (#460, #1106): a regex test, and for a match, while the spaces aren't
// registered, a parse. Once they are, nothing is unread: no parse a change, whatever its colours.
export const isUnreadColor = (value: unknown): value is string => isWideGamut(value) && !spacesRegistered() && Option.isNone(parseColor(value))

/**
 * Told a colour the page can't read yet at an end of a leg's `key`, and that end as written: a `var()`
 * that resolved to it, or the colour itself, written or read off the page. Whether the Feature that
 * reads it is on its way, so the leg holds it a moment.
 */
export type TellUnreadColor = (key: string, colour: string, written: string) => boolean

/**
 * What a leg tells when an end of it is a colour only the `colors` Feature reads, while the page reads
 * none: nothing, and nothing coming, unless a binding provides it, as development's word or the load of
 * `colors`.
 */
// ADR-0067 *Amendment (#1092)*: decision 7's word, for a value written as a `var()`, which the check of
// values as written (`Feature.unreadColorIn`) can't see. #1106: any end, and whether `colors` is coming.
export const UnreadColor: Context.Reference<TellUnreadColor> = /*#__PURE__*/ Context.Reference<TellUnreadColor>(
  "@wardic/dom/unstable/Feature/UnreadColor",
  { defaultValue: () => constFalse },
)
