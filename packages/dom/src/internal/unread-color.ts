/**
 * A colour only the `colors` Feature reads (#511, decision 7; #1092): the pattern that names one, and
 * what a leg tells when a Variable value resolves to one while the page reads no such space.
 *
 * @module
 */
import * as Context from "effect/Context"
import { constVoid } from "effect/Function"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import { parseColor } from "./colors.ts"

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
// Per leg, a Variable value's resolved end (#460): a regex test, and a parse only for a match.
export const isUnreadColor = (value: unknown): value is string => isWideGamut(value) && Option.isNone(parseColor(value))

/** Told a Variable value (`var(--x)`) and what it resolved to: a colour the page can't read yet. */
export type TellUnreadColor = (variable: string, resolved: string) => void

/**
 * What a leg tells when one of its Variable values resolves to a colour only the `colors` Feature reads,
 * while the page reads none: nothing, unless a binding provides it, as development's word.
 */
// ADR-0067 *Amendment (#1092)*: decision 7's word, for a value written as a `var()`, which the check of
// values as written (`Feature.unreadColorIn`) can't see. Read only on that path.
export const UnreadColor: Context.Reference<TellUnreadColor> = /*#__PURE__*/ Context.Reference<TellUnreadColor>(
  "@wardic/dom/unstable/Feature/UnreadColor",
  { defaultValue: () => constVoid },
)
